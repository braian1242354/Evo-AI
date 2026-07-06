from __future__ import annotations
import asyncio
import logging
import os
import random
import time
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path

import bcrypt
import jwt
from dotenv import load_dotenv
from fastapi import APIRouter, Depends, FastAPI, HTTPException, WebSocket, WebSocketDisconnect, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field
from starlette.middleware.cors import CORSMiddleware

from game_data import (
    ITEMS,
    MAP_SPAWNS,
    MAPS,
    MONSTER_TEMPLATES,
    NPCS,
    RECIPES,
    SOLID_TILES,
    STARTING_INVENTORY,
    xp_for_level,
    TREE, ROCK, WATER,
)

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

mongo_url = os.environ["MONGO_URL"]
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ["DB_NAME"]]

JWT_SECRET = os.environ.get("JWT_SECRET", "steinworld-clone-dev-secret-please-change")
JWT_ALG = "HS256"
JWT_EXPIRE_HOURS = 168

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
log = logging.getLogger("mmo")

app = FastAPI(title="Stein-like MMO")
api = APIRouter(prefix="/api")
bearer = HTTPBearer(auto_error=False)


class RegisterIn(BaseModel):
    username: str = Field(min_length=3, max_length=20)
    password: str = Field(min_length=4, max_length=64)
    gender: str = "male"


class LoginIn(BaseModel):
    username: str
    password: str


def hash_password(pw: str) -> str:
    return bcrypt.hashpw(pw.encode(), bcrypt.gensalt()).decode()


def check_password(pw: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(pw.encode(), hashed.encode())
    except Exception:
        return False


def make_token(user_id: str, username: str) -> str:
    payload = {
        "sub": user_id,
        "username": username,
        "exp": datetime.now(timezone.utc) + timedelta(hours=JWT_EXPIRE_HOURS),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALG)


def decode_token(token: str) -> dict | None:
    try:
        return jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALG])
    except Exception:
        return None


async def current_user(cred: HTTPAuthorizationCredentials = Depends(bearer)) -> dict:
    if not cred:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "missing token")
    data = decode_token(cred.credentials)
    if not data:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "invalid token")
    user = await db.users.find_one({"_id": data["sub"]})
    if not user:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "user not found")
    return user


def new_character(user_id: str, username: str, gender: str) -> dict:
    return {
        "_id": user_id,
        "username": username,
        "gender": gender,
        "level": 1,
        "xp": 0,
        "hp": 50,
        "max_hp": 50,
        "mp": 20,
        "max_mp": 20,
        "gold": 25,
        "map": "farshore",
        "x": MAPS["farshore"]["spawn"]["x"],
        "y": MAPS["farshore"]["spawn"]["y"],
        "dir": "down",
        "inventory": [{"item": i, "qty": 1} for i in STARTING_INVENTORY],
        "equipment": {"weapon": None, "chest": None, "head": None, "shield": None},
        "quests": {},
        "kills": {},
        "guild": None,
        "created": datetime.now(timezone.utc).isoformat(),
    }


def total_damage(char: dict) -> int:
    base = 3 + char["level"] * 2
    w = char["equipment"].get("weapon")
    if w and w in ITEMS:
        base += ITEMS[w].get("damage", 0)
    return base


def total_defense(char: dict) -> int:
    d = 0
    for slot in ("chest", "head"):
        it = char["equipment"].get(slot)
        if it and it in ITEMS:
            d += ITEMS[it].get("defense", 0)
    return d


def maybe_levelup(char: dict) -> bool:
    leveled = False
    while char["xp"] >= xp_for_level(char["level"]):
        char["xp"] -= xp_for_level(char["level"])
        char["level"] += 1
        char["max_hp"] += 10
        char["max_mp"] += 4
        char["hp"] = char["max_hp"]
        char["mp"] = char["max_mp"]
        leveled = True
    return leveled


@api.get("/")
async def root():
    return {"game": "Stein-like MMO", "maps": list(MAPS.keys())}


@api.post("/auth/register")
async def register(inp: RegisterIn):
    if await db.users.find_one({"username_lower": inp.username.lower()}):
        raise HTTPException(400, "username taken")
    uid = str(uuid.uuid4())
    await db.users.insert_one({
        "_id": uid, "username": inp.username,
        "username_lower": inp.username.lower(),
        "password": hash_password(inp.password),
        "created": datetime.now(timezone.utc).isoformat(),
    })
    await db.characters.insert_one(new_character(uid, inp.username, inp.gender))
    return {"token": make_token(uid, inp.username), "username": inp.username}


@api.post("/auth/login")
async def login(inp: LoginIn):
    user = await db.users.find_one({"username_lower": inp.username.lower()})
    if not user or not check_password(inp.password, user["password"]):
        raise HTTPException(401, "invalid credentials")
    return {"token": make_token(user["_id"], user["username"]), "username": user["username"]}


@api.get("/character")
async def get_character(user: dict = Depends(current_user)):
    char = await db.characters.find_one({"_id": user["_id"]})
    if not char:
        char = new_character(user["_id"], user["username"], "male")
        await db.characters.insert_one(char)
    return char


@api.get("/world/map/{map_id}")
async def get_map(map_id: str, user: dict = Depends(current_user)):
    if map_id not in MAPS:
        raise HTTPException(404, "map not found")
    m = MAPS[map_id]
    return {
        "id": map_id, "name": m["name"], "tiles": m["tiles"],
        "portals": m["portals"],
        "npcs": [n for n in NPCS if n["map"] == map_id],
    }


@api.get("/leaderboard")
async def leaderboard(user: dict = Depends(current_user)):
    top_lvl = []
    async for c in db.characters.find({}, {"username": 1, "level": 1, "xp": 1, "gold": 1, "guild": 1}).sort([("level", -1), ("xp", -1)]).limit(10):
        top_lvl.append({"username": c.get("username"), "level": c.get("level", 1), "xp": c.get("xp", 0), "guild": c.get("guild")})
    top_gold = []
    async for c in db.characters.find({}, {"username": 1, "gold": 1}).sort([("gold", -1)]).limit(10):
        top_gold.append({"username": c.get("username"), "gold": c.get("gold", 0)})
    guilds = []
    async for g in db.guilds.find({}):
        guilds.append({"name": g["_id"], "members": len(g.get("members", [])), "xp": g.get("xp", 0)})
    guilds.sort(key=lambda x: (-x["members"], -x["xp"]))
    return {"top_level": top_lvl, "top_gold": top_gold, "top_guilds": guilds[:10]}


@api.get("/world/all")
async def get_all_world(user: dict = Depends(current_user)):
    plots = []
    async for p in db.plots.find({}):
        plots.append(p)
    return {
        "maps": {mid: {"name": m["name"], "tiles": m["tiles"], "portals": m["portals"]} for mid, m in MAPS.items()},
        "npcs": NPCS,
        "items": ITEMS,
        "recipes": RECIPES,
        "plots": plots,
    }


class WorldState:
    def __init__(self):
        self.monsters: dict[str, dict] = {}
        self.players: dict[str, dict] = {}
        self.next_id = 1
        self._spawn_all()

    def _spawn_all(self):
        for map_id, spawns in MAP_SPAWNS.items():
            for tpl, count in spawns:
                for _ in range(count):
                    self._spawn_monster(map_id, tpl)

    def _find_walkable(self, map_id: str) -> tuple[int, int]:
        tiles = MAPS[map_id]["tiles"]
        h, w = len(tiles), len(tiles[0])
        for _ in range(200):
            x, y = random.randint(1, w - 2), random.randint(1, h - 2)
            if tiles[y][x] not in SOLID_TILES:
                return x, y
        return MAPS[map_id]["spawn"]["x"], MAPS[map_id]["spawn"]["y"]

    def _spawn_monster(self, map_id: str, template: str):
        x, y = self._find_walkable(map_id)
        tpl = MONSTER_TEMPLATES[template]
        mid = f"m{self.next_id}"
        self.next_id += 1
        self.monsters[mid] = {
            "id": mid, "template": template, "name": tpl["name"], "map": map_id,
            "x": x, "y": y, "hp": tpl["hp"], "max_hp": tpl["hp"],
            "damage": tpl["damage"], "xp": tpl["xp"], "speed": tpl["speed"],
            "color": tpl["color"], "next_move": time.time() + random.random() * 2,
            "last_attack": 0, "respawn_at": None,
        }

    def is_walkable(self, map_id: str, x: int, y: int) -> bool:
        tiles = MAPS[map_id]["tiles"]
        if x < 0 or y < 0 or y >= len(tiles) or x >= len(tiles[0]):
            return False
        return tiles[y][x] not in SOLID_TILES

    async def broadcast(self, map_id: str, msg: dict, exclude: str | None = None):
        dead = []
        for uid, entry in self.players.items():
            if entry["char"]["map"] != map_id or uid == exclude:
                continue
            try:
                await entry["ws"].send_json(msg)
            except Exception:
                dead.append(uid)
        for uid in dead:
            self.players.pop(uid, None)


world = WorldState()


def _mob_public(m: dict) -> dict:
    return {"id": m["id"], "template": m["template"], "name": m["name"],
            "x": m["x"], "y": m["y"], "hp": m["hp"], "max_hp": m["max_hp"], "color": m["color"]}


def _char_public(c: dict) -> dict:
    return {
        "id": c["_id"], "username": c["username"], "gender": c.get("gender", "male"),
        "level": c["level"], "xp": c["xp"], "hp": c["hp"], "max_hp": c["max_hp"],
        "mp": c["mp"], "max_mp": c["max_mp"], "gold": c["gold"],
        "map": c["map"], "x": c["x"], "y": c["y"], "dir": c.get("dir", "down"),
        "equipment": c["equipment"], "inventory": c["inventory"],
        "quests": c.get("quests", {}), "kills": c.get("kills", {}),
        "guild": c.get("guild"),
        "xp_next": xp_for_level(c["level"]),
    }


async def game_loop():
    while True:
        await asyncio.sleep(0.5)
        now = time.time()
        for mid, mob in list(world.monsters.items()):
            if mob["hp"] <= 0:
                if mob["respawn_at"] and now >= mob["respawn_at"]:
                    tpl = MONSTER_TEMPLATES[mob["template"]]
                    x, y = world._find_walkable(mob["map"])
                    mob["x"], mob["y"] = x, y
                    mob["hp"] = tpl["hp"]
                    mob["respawn_at"] = None
                    await world.broadcast(mob["map"], {"t": "monster_spawn", "m": _mob_public(mob)})
                continue
            aggro_range = 6
            target = None
            best_d = 99
            for uid, entry in world.players.items():
                c = entry["char"]
                if c["map"] != mob["map"]:
                    continue
                d = abs(c["x"] - mob["x"]) + abs(c["y"] - mob["y"])
                if d <= aggro_range and d < best_d:
                    best_d = d
                    target = c
            if now < mob["next_move"]:
                continue
            mob["next_move"] = now + max(0.4, 1.4 - mob["speed"])
            if target:
                if abs(target["x"] - mob["x"]) + abs(target["y"] - mob["y"]) <= 1:
                    if now - mob["last_attack"] > 1.5:
                        mob["last_attack"] = now
                        raw = mob["damage"] - total_defense(target) // 2
                        # Shield block active?
                        if target.get("blocking_until", 0) > now:
                            raw = raw // 2
                        dmg = max(1, raw)
                        target["hp"] = max(0, target["hp"] - dmg)
                        await world.broadcast(mob["map"], {"t": "combat", "attacker": mob["id"], "target": target["_id"], "dmg": dmg, "target_hp": target["hp"]})
                        if target["hp"] <= 0:
                            target["hp"] = target["max_hp"]
                            target["map"] = "farshore"
                            target["x"] = MAPS["farshore"]["spawn"]["x"]
                            target["y"] = MAPS["farshore"]["spawn"]["y"]
                            target["gold"] = max(0, target["gold"] - 5)
                            ent = world.players.get(target["_id"])
                            if ent:
                                await ent["ws"].send_json({"t": "you_died", "char": _char_public(target)})
                            await db.characters.update_one({"_id": target["_id"]}, {"$set": target})
                    continue
                dx = 1 if target["x"] > mob["x"] else (-1 if target["x"] < mob["x"] else 0)
                dy = 1 if target["y"] > mob["y"] else (-1 if target["y"] < mob["y"] else 0)
                if random.random() < 0.5 and dx and world.is_walkable(mob["map"], mob["x"] + dx, mob["y"]):
                    mob["x"] += dx
                elif dy and world.is_walkable(mob["map"], mob["x"], mob["y"] + dy):
                    mob["y"] += dy
                elif dx and world.is_walkable(mob["map"], mob["x"] + dx, mob["y"]):
                    mob["x"] += dx
            else:
                dx, dy = random.choice([(-1, 0), (1, 0), (0, -1), (0, 1), (0, 0)])
                if world.is_walkable(mob["map"], mob["x"] + dx, mob["y"] + dy):
                    mob["x"] += dx
                    mob["y"] += dy
            await world.broadcast(mob["map"], {"t": "monster_moved", "id": mob["id"], "x": mob["x"], "y": mob["y"]})


def _add_item(char: dict, item_id: str, qty: int):
    stackable = ITEMS[item_id]["type"] in ("material", "consumable", "currency")
    if stackable:
        for inv in char["inventory"]:
            if inv["item"] == item_id:
                inv["qty"] += qty
                return
    char["inventory"].append({"item": item_id, "qty": qty})


def _has_item(char: dict, item_id: str) -> bool:
    return any(i["item"] == item_id and i["qty"] > 0 for i in char["inventory"])


def _remove_item(char: dict, item_id: str, qty: int):
    for inv in list(char["inventory"]):
        if inv["item"] == item_id:
            inv["qty"] -= qty
            if inv["qty"] <= 0:
                char["inventory"].remove(inv)
            return


def _update_quests_kill(char: dict, template: str):
    for _qid, q in char["quests"].items():
        if q.get("target") == template and not q.get("done"):
            q["progress"] = q.get("progress", 0) + 1
            if q["progress"] >= q["count"]:
                q["done"] = True


def _update_quests_item(char: dict, item_id: str, qty: int):
    for _qid, q in char["quests"].items():
        if q.get("target_item") == item_id and not q.get("done"):
            q["progress"] = q.get("progress", 0) + qty
            if q["progress"] >= q["count"]:
                q["done"] = True


@app.websocket("/api/ws")
async def ws_endpoint(ws: WebSocket):
    await ws.accept()
    user_id: str | None = None
    try:
        first = await ws.receive_json()
        if first.get("t") != "auth":
            await ws.close(); return
        payload = decode_token(first.get("token", ""))
        if not payload:
            await ws.send_json({"t": "error", "msg": "invalid token"}); await ws.close(); return
        user_id = payload["sub"]
        char = await db.characters.find_one({"_id": user_id})
        if not char:
            await ws.send_json({"t": "error", "msg": "no character"}); await ws.close(); return
        if user_id in world.players:
            try:
                await world.players[user_id]["ws"].close()
            except Exception:
                pass
        world.players[user_id] = {"ws": ws, "char": char}
        await ws.send_json({
            "t": "welcome",
            "char": _char_public(char),
            "players": [_char_public(p["char"]) for p in world.players.values() if p["char"]["map"] == char["map"] and p["char"]["_id"] != user_id],
            "monsters": [_mob_public(m) for m in world.monsters.values() if m["map"] == char["map"] and m["hp"] > 0],
        })
        await world.broadcast(char["map"], {"t": "player_joined", "p": _char_public(char)}, exclude=user_id)

        while True:
            msg = await ws.receive_json()
            t = msg.get("t")
            char = world.players[user_id]["char"]
            if t == "move":
                nx, ny = int(msg["x"]), int(msg["y"])
                d = msg.get("dir", char.get("dir", "down"))
                if abs(nx - char["x"]) + abs(ny - char["y"]) <= 1 and world.is_walkable(char["map"], nx, ny):
                    char["x"], char["y"], char["dir"] = nx, ny, d
                    portaled = False
                    for p in MAPS[char["map"]]["portals"]:
                        if p["x"] == nx and p["y"] == ny:
                            old_map = char["map"]
                            await world.broadcast(old_map, {"t": "player_left", "id": user_id})
                            char["map"] = p["to"]; char["x"] = p["tx"]; char["y"] = p["ty"]
                            await ws.send_json({
                                "t": "map_changed", "map": char["map"], "char": _char_public(char),
                                "players": [_char_public(p2["char"]) for p2 in world.players.values() if p2["char"]["map"] == char["map"] and p2["char"]["_id"] != user_id],
                                "monsters": [_mob_public(m) for m in world.monsters.values() if m["map"] == char["map"] and m["hp"] > 0],
                            })
                            await world.broadcast(char["map"], {"t": "player_joined", "p": _char_public(char)}, exclude=user_id)
                            portaled = True; break
                    if not portaled:
                        await world.broadcast(char["map"], {"t": "player_moved", "id": user_id, "x": nx, "y": ny, "dir": d})
            elif t == "attack":
                target_id = msg.get("id")
                mob = world.monsters.get(target_id)
                weap = char["equipment"].get("weapon")
                is_ranged = weap and ITEMS.get(weap, {}).get("ranged")
                max_range = 4 if is_ranged else 1
                if mob and mob["map"] == char["map"] and mob["hp"] > 0 and abs(mob["x"] - char["x"]) + abs(mob["y"] - char["y"]) <= max_range:
                    dmg = total_damage(char)
                    mob["hp"] = max(0, mob["hp"] - dmg)
                    await world.broadcast(char["map"], {"t": "combat", "attacker": user_id, "target": mob["id"], "dmg": dmg, "target_hp": mob["hp"]})
                    if mob["hp"] <= 0:
                        tpl = MONSTER_TEMPLATES[mob["template"]]
                        gained = []
                        for item_id, chance in tpl["loot"]:
                            if random.random() < chance:
                                qty = random.randint(2, 8) if item_id == "gold" else 1
                                if item_id == "gold":
                                    char["gold"] += qty
                                else:
                                    _add_item(char, item_id, qty)
                                gained.append({"item": item_id, "qty": qty})
                        char["xp"] += mob["xp"]
                        char["kills"][mob["template"]] = char["kills"].get(mob["template"], 0) + 1
                        leveled = maybe_levelup(char)
                        _update_quests_kill(char, mob["template"])
                        mob["respawn_at"] = time.time() + 20
                        await ws.send_json({"t": "loot", "gained": gained, "xp": mob["xp"], "char": _char_public(char), "leveled": leveled})
                        await world.broadcast(char["map"], {"t": "monster_died", "id": mob["id"]})
                        await db.characters.update_one({"_id": user_id}, {"$set": char})
            elif t == "gather":
                nx, ny = int(msg["x"]), int(msg["y"])
                if abs(nx - char["x"]) + abs(ny - char["y"]) <= 1:
                    tile = MAPS[char["map"]]["tiles"][ny][nx]
                    gained_item, qty = None, 0
                    if tile == TREE:
                        gained_item, qty = "wood", random.randint(1, 3)
                    elif tile == ROCK:
                        gained_item, qty = ("iron_ore", 1) if random.random() < 0.4 else ("stone", random.randint(1, 2))
                    elif tile == WATER:
                        if random.random() < 0.5:
                            gained_item, qty = "fish", 1
                    if gained_item:
                        _add_item(char, gained_item, qty)
                        char["xp"] += 3
                        _update_quests_item(char, gained_item, qty)
                        leveled = maybe_levelup(char)
                        await ws.send_json({"t": "gathered", "item": gained_item, "qty": qty, "char": _char_public(char), "leveled": leveled})
                        await db.characters.update_one({"_id": user_id}, {"$set": char})
            elif t == "chat":
                text = str(msg.get("text", ""))[:200]
                if text:
                    await world.broadcast(char["map"], {"t": "chat", "from": char["username"], "text": text})
                    await ws.send_json({"t": "chat", "from": char["username"], "text": text})
            elif t == "equip":
                item_id = msg.get("item")
                if item_id in ITEMS and ITEMS[item_id].get("slot") and _has_item(char, item_id):
                    slot = ITEMS[item_id]["slot"]
                    old = char["equipment"].get(slot)
                    char["equipment"][slot] = item_id
                    _remove_item(char, item_id, 1)
                    if old:
                        _add_item(char, old, 1)
                    await ws.send_json({"t": "char_update", "char": _char_public(char)})
                    await db.characters.update_one({"_id": user_id}, {"$set": char})
            elif t == "unequip":
                slot = msg.get("slot")
                if slot in ("weapon", "chest", "head", "shield"):
                    old = char["equipment"].get(slot)
                    if old:
                        char["equipment"][slot] = None
                        _add_item(char, old, 1)
                        await ws.send_json({"t": "char_update", "char": _char_public(char)})
                        await db.characters.update_one({"_id": user_id}, {"$set": char})
            elif t == "use":
                item_id = msg.get("item")
                if item_id in ITEMS and _has_item(char, item_id):
                    it = ITEMS[item_id]
                    if it.get("heal"):
                        char["hp"] = min(char["max_hp"], char["hp"] + it["heal"])
                        _remove_item(char, item_id, 1)
                    elif it.get("mana"):
                        char["mp"] = min(char["max_mp"], char["mp"] + it["mana"])
                        _remove_item(char, item_id, 1)
                    await ws.send_json({"t": "char_update", "char": _char_public(char)})
                    await db.characters.update_one({"_id": user_id}, {"$set": char})
            elif t == "buy":
                item_id = msg.get("item")
                if item_id in ITEMS:
                    price = ITEMS[item_id].get("value", 999) * 2
                    if char["gold"] >= price:
                        char["gold"] -= price
                        _add_item(char, item_id, 1)
                        await ws.send_json({"t": "char_update", "char": _char_public(char)})
                        await db.characters.update_one({"_id": user_id}, {"$set": char})
            elif t == "sell":
                item_id = msg.get("item")
                if item_id in ITEMS and _has_item(char, item_id):
                    char["gold"] += max(1, ITEMS[item_id].get("value", 1))
                    _remove_item(char, item_id, 1)
                    await ws.send_json({"t": "char_update", "char": _char_public(char)})
                    await db.characters.update_one({"_id": user_id}, {"$set": char})
            elif t == "accept_quest":
                qid = msg.get("qid")
                for n in NPCS:
                    q = n.get("quest")
                    if q and q["id"] == qid and qid not in char["quests"]:
                        char["quests"][qid] = {"progress": 0, "done": False, "claimed": False, **q}
                        await ws.send_json({"t": "char_update", "char": _char_public(char)})
                        await db.characters.update_one({"_id": user_id}, {"$set": char})
                        break
            elif t == "claim_quest":
                qid = msg.get("qid")
                q = char["quests"].get(qid)
                if q and q.get("done") and not q.get("claimed"):
                    q["claimed"] = True
                    char["xp"] += q["reward_xp"]
                    char["gold"] += q["reward_gold"]
                    maybe_levelup(char)
                    await ws.send_json({"t": "char_update", "char": _char_public(char)})
                    await db.characters.update_one({"_id": user_id}, {"$set": char})
            elif t == "ping":
                await ws.send_json({"t": "pong"})
            elif t == "plot_plant":
                nx, ny = int(msg["x"]), int(msg["y"])
                seed_id = msg.get("seed")
                seed = ITEMS.get(seed_id)
                if seed and seed.get("type") == "seed" and _has_item(char, seed_id) and abs(nx - char["x"]) + abs(ny - char["y"]) <= 1:
                    from game_data import DIRT
                    if MAPS[char["map"]]["tiles"][ny][nx] == DIRT:
                        existing = await db.plots.find_one({"map": char["map"], "x": nx, "y": ny})
                        if not existing:
                            _remove_item(char, seed_id, 1)
                            plot = {
                                "_id": str(uuid.uuid4()), "owner": user_id, "map": char["map"],
                                "x": nx, "y": ny, "seed": seed_id, "crop": seed["grows_into"],
                                "planted_at": time.time(), "grow_time": seed["grow_time"],
                            }
                            await db.plots.insert_one(plot)
                            await world.broadcast(char["map"], {"t": "plot_update", "plot": plot})
                            await ws.send_json({"t": "char_update", "char": _char_public(char), "msg": f"Plantou {seed['name']}"})
                            await db.characters.update_one({"_id": user_id}, {"$set": char})
            elif t == "plot_harvest":
                nx, ny = int(msg["x"]), int(msg["y"])
                if abs(nx - char["x"]) + abs(ny - char["y"]) <= 1:
                    plot = await db.plots.find_one({"map": char["map"], "x": nx, "y": ny})
                    if plot and plot["owner"] == user_id and time.time() - plot["planted_at"] >= plot["grow_time"]:
                        _add_item(char, plot["crop"], random.randint(2, 4))
                        char["xp"] += 8
                        maybe_levelup(char)
                        await db.plots.delete_one({"_id": plot["_id"]})
                        await world.broadcast(char["map"], {"t": "plot_remove", "x": nx, "y": ny})
                        await ws.send_json({"t": "char_update", "char": _char_public(char), "msg": f"Colheu {ITEMS[plot['crop']]['name']}!"})
                        await db.characters.update_one({"_id": user_id}, {"$set": char})
            elif t == "block":
                char["blocking_until"] = time.time() + 3.0
                await ws.send_json({"t": "block_active"})
            elif t == "multishot":
                weap = char["equipment"].get("weapon")
                if weap and ITEMS.get(weap, {}).get("ranged") and char["mp"] >= 5:
                    char["mp"] -= 5
                    dir_ = char.get("dir", "down")
                    dxs = {"up": (0, -1), "down": (0, 1), "left": (-1, 0), "right": (1, 0)}[dir_]
                    dmg = total_damage(char)
                    hit_count = 0
                    for step in range(1, 5):
                        tx = char["x"] + dxs[0] * step
                        ty = char["y"] + dxs[1] * step
                        for mob in world.monsters.values():
                            if mob["map"] == char["map"] and mob["hp"] > 0 and mob["x"] == tx and mob["y"] == ty:
                                mob["hp"] = max(0, mob["hp"] - dmg)
                                await world.broadcast(char["map"], {"t": "combat", "attacker": user_id, "target": mob["id"], "dmg": dmg, "target_hp": mob["hp"]})
                                if mob["hp"] <= 0:
                                    char["xp"] += mob["xp"]
                                    mob["respawn_at"] = time.time() + 20
                                    await world.broadcast(char["map"], {"t": "monster_died", "id": mob["id"]})
                                hit_count += 1
                                if hit_count >= 3: break
                        if hit_count >= 3: break
                    maybe_levelup(char)
                    await ws.send_json({"t": "char_update", "char": _char_public(char)})
                    await db.characters.update_one({"_id": user_id}, {"$set": char})
            elif t == "chat_global":
                text = str(msg.get("text", ""))[:200]
                if text:
                    payload = {"t": "chat", "from": char["username"], "text": text, "global": True}
                    for uid2, ent2 in world.players.items():
                        try:
                            await ent2["ws"].send_json(payload)
                        except Exception:
                            pass
            elif t == "spell":
                spell = msg.get("spell")
                if spell == "fireball" and char["mp"] >= 8:
                    dir_ = char.get("dir", "down")
                    dxs = {"up": (0, -1), "down": (0, 1), "left": (-1, 0), "right": (1, 0)}[dir_]
                    hits = []
                    dmg = total_damage(char) + 10 + char["level"] * 2
                    for step in range(1, 5):
                        tx = char["x"] + dxs[0] * step
                        ty = char["y"] + dxs[1] * step
                        for mob in world.monsters.values():
                            if mob["map"] == char["map"] and mob["hp"] > 0 and mob["x"] == tx and mob["y"] == ty:
                                mob["hp"] = max(0, mob["hp"] - dmg)
                                hits.append(mob["id"])
                                if mob["hp"] <= 0:
                                    tpl = MONSTER_TEMPLATES[mob["template"]]
                                    for item_id, ch in tpl["loot"]:
                                        if random.random() < ch:
                                            qty = random.randint(2, 8) if item_id == "gold" else 1
                                            if item_id == "gold":
                                                char["gold"] += qty
                                            else:
                                                _add_item(char, item_id, qty)
                                    char["xp"] += mob["xp"]
                                    char["kills"][mob["template"]] = char["kills"].get(mob["template"], 0) + 1
                                    _update_quests_kill(char, mob["template"])
                                    mob["respawn_at"] = time.time() + 20
                                    await world.broadcast(char["map"], {"t": "monster_died", "id": mob["id"]})
                    char["mp"] -= 8
                    maybe_levelup(char)
                    await world.broadcast(char["map"], {"t": "spell_cast", "from": user_id, "spell": "fireball", "dir": dir_, "x": char["x"], "y": char["y"]})
                    for mid_h in hits:
                        mob = world.monsters.get(mid_h)
                        if mob:
                            await world.broadcast(char["map"], {"t": "combat", "attacker": user_id, "target": mob["id"], "dmg": dmg, "target_hp": mob["hp"]})
                    await ws.send_json({"t": "char_update", "char": _char_public(char)})
                    await db.characters.update_one({"_id": user_id}, {"$set": char})
                elif spell == "heal" and char["mp"] >= 10:
                    char["mp"] -= 10
                    char["hp"] = min(char["max_hp"], char["hp"] + 30 + char["level"] * 3)
                    await ws.send_json({"t": "char_update", "char": _char_public(char)})
                    await world.broadcast(char["map"], {"t": "spell_cast", "from": user_id, "spell": "heal", "x": char["x"], "y": char["y"]})
                    await db.characters.update_one({"_id": user_id}, {"$set": char})
            elif t == "craft":
                item_id = msg.get("item")
                if item_id in RECIPES:
                    r = RECIPES[item_id]
                    have = all(sum(i["qty"] for i in char["inventory"] if i["item"] == mid) >= q for mid, q in r["materials"].items())
                    if have and char["gold"] >= r["gold"]:
                        for mid, q in r["materials"].items():
                            _remove_item(char, mid, q)
                        char["gold"] -= r["gold"]
                        _add_item(char, item_id, 1)
                        await ws.send_json({"t": "char_update", "char": _char_public(char), "crafted": item_id})
                        await db.characters.update_one({"_id": user_id}, {"$set": char})
    except WebSocketDisconnect:
        pass
    except Exception as e:
        log.exception("ws error: %s", e)
    finally:
        if user_id and user_id in world.players:
            c = world.players[user_id]["char"]
            await db.characters.update_one({"_id": user_id}, {"$set": c})
            await world.broadcast(c["map"], {"t": "player_left", "id": user_id})
            world.players.pop(user_id, None)


app.include_router(api)
app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get("CORS_ORIGINS", "*").split(","),
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
async def startup():
    asyncio.create_task(game_loop())
    log.info("Game loop started")


@app.on_event("shutdown")
async def shutdown():
    client.close()
