"""Static game world data: maps, monsters, items, NPCs, quests, resources."""
from __future__ import annotations
import random

# Tile types
GRASS = 0
DIRT = 1
WATER = 2
STONE = 3
SAND = 4
WOOD_FLOOR = 5
WALL = 6
TREE = 7
ROCK = 8
FLOWER = 9
BRIDGE = 10
DOOR = 11
PATH = 12
DARK_GRASS = 13
CAVE_FLOOR = 14
LAVA = 15

# Which tiles block movement
SOLID_TILES = {WATER, WALL, TREE, ROCK, LAVA}


def _empty_map(w: int, h: int, fill: int = GRASS) -> list[list[int]]:
    return [[fill for _ in range(w)] for _ in range(h)]


def _rect(m, x, y, w, h, tile):
    for j in range(y, min(y + h, len(m))):
        for i in range(x, min(x + w, len(m[0]))):
            m[j][i] = tile


def _border(m, tile):
    h, w = len(m), len(m[0])
    for i in range(w):
        m[0][i] = tile
        m[h - 1][i] = tile
    for j in range(h):
        m[j][0] = tile
        m[j][w - 1] = tile


def _generate_farshore():
    w, h = 60, 45
    m = _empty_map(w, h, GRASS)
    # Paths
    _rect(m, 0, 20, w, 4, PATH)
    _rect(m, 28, 0, 4, h, PATH)
    # Fountain / plaza
    _rect(m, 26, 18, 8, 8, STONE)
    _rect(m, 29, 21, 2, 2, WATER)
    # Houses
    for hx, hy in [(6, 6), (18, 6), (44, 6), (6, 30), (44, 30), (18, 32)]:
        _rect(m, hx, hy, 8, 6, WOOD_FLOOR)
        _rect(m, hx, hy, 8, 1, WALL)
        _rect(m, hx, hy + 5, 8, 1, WALL)
        _rect(m, hx, hy, 1, 6, WALL)
        _rect(m, hx + 7, hy, 1, 6, WALL)
        m[hy + 5][hx + 3] = DOOR
    # Farm plots area next to Rosa: patch of dirt (tillable)
    _rect(m, 40, 12, 12, 8, DIRT)
    # Trees decorative
    rng = random.Random(1)
    for _ in range(80):
        x, y = rng.randint(1, w - 2), rng.randint(1, h - 2)
        if m[y][x] == GRASS:
            m[y][x] = TREE
    # Flowers
    for _ in range(40):
        x, y = rng.randint(1, w - 2), rng.randint(1, h - 2)
        if m[y][x] == GRASS:
            m[y][x] = FLOWER
    _border(m, TREE)
    return m


def _generate_forest():
    w, h = 70, 55
    m = _empty_map(w, h, GRASS)
    rng = random.Random(2)
    # Denser trees
    for _ in range(400):
        x, y = rng.randint(1, w - 2), rng.randint(1, h - 2)
        if m[y][x] == GRASS:
            m[y][x] = TREE
    # Small pond
    _rect(m, 15, 20, 6, 5, WATER)
    # Paths crossing
    for i in range(w):
        if m[27][i] != WATER:
            m[27][i] = PATH
    # Darker grass patches
    for _ in range(100):
        x, y = rng.randint(1, w - 2), rng.randint(1, h - 2)
        if m[y][x] == GRASS:
            m[y][x] = DARK_GRASS
    _border(m, TREE)
    return m


def _generate_mine():
    w, h = 55, 50
    m = _empty_map(w, h, CAVE_FLOOR)
    rng = random.Random(3)
    # Rocks scattered
    for _ in range(200):
        x, y = rng.randint(1, w - 2), rng.randint(1, h - 2)
        m[y][x] = ROCK
    # Lava pools
    for _ in range(5):
        x, y = rng.randint(3, w - 5), rng.randint(3, h - 5)
        _rect(m, x, y, 3, 2, LAVA)
    _border(m, WALL)
    return m


def _generate_beach():
    w, h = 65, 40
    m = _empty_map(w, h, SAND)
    # Ocean bottom half
    _rect(m, 0, 25, w, h - 25, WATER)
    # Sand islands
    _rect(m, 20, 27, 6, 3, SAND)
    _rect(m, 40, 30, 5, 4, SAND)
    rng = random.Random(4)
    # Palms
    for _ in range(30):
        x, y = rng.randint(1, w - 2), rng.randint(1, 22)
        if m[y][x] == SAND:
            m[y][x] = TREE
    # Rocks
    for _ in range(15):
        x, y = rng.randint(1, w - 2), rng.randint(1, 22)
        if m[y][x] == SAND:
            m[y][x] = ROCK
    _border(m, WATER)
    return m


def _generate_dungeon():
    w, h = 50, 45
    m = _empty_map(w, h, CAVE_FLOOR)
    rng = random.Random(7)
    _border(m, WALL)
    # rooms with walls between
    for x in range(5, w - 5, 12):
        for y in range(5, h - 5, 10):
            _rect(m, x, y, 8, 6, STONE)
    # lava rivers
    for i in range(w):
        if i % 5 != 0:
            m[22][i] = LAVA if i % 3 else CAVE_FLOOR
    # scattered rocks
    for _ in range(60):
        x, y = rng.randint(1, w - 2), rng.randint(1, h - 2)
        if m[y][x] == CAVE_FLOOR:
            m[y][x] = ROCK
    return m


MAPS = {
    "farshore": {
        "name": "Farshore Town",
        "tiles": _generate_farshore(),
        "spawn": {"x": 30, "y": 24},
        "portals": [
            {"x": 58, "y": 22, "to": "forest", "tx": 3, "ty": 27},
            {"x": 30, "y": 1, "to": "mine", "tx": 27, "ty": 47},
            {"x": 1, "y": 22, "to": "beach", "tx": 62, "ty": 20},
        ],
    },
    "forest": {
        "name": "Whispering Forest",
        "tiles": _generate_forest(),
        "spawn": {"x": 3, "y": 27},
        "portals": [{"x": 1, "y": 27, "to": "farshore", "tx": 57, "ty": 22}],
    },
    "mine": {
        "name": "Deep Mine",
        "tiles": _generate_mine(),
        "spawn": {"x": 27, "y": 47},
        "portals": [
            {"x": 27, "y": 48, "to": "farshore", "tx": 30, "ty": 2},
            {"x": 5, "y": 5, "to": "dungeon", "tx": 3, "ty": 3},
        ],
    },
    "beach": {
        "name": "Sunny Beach",
        "tiles": _generate_beach(),
        "spawn": {"x": 62, "y": 20},
        "portals": [{"x": 63, "y": 20, "to": "farshore", "tx": 2, "ty": 22}],
    },
    "dungeon": {
        "name": "Dragon's Lair",
        "tiles": _generate_dungeon(),
        "spawn": {"x": 3, "y": 3},
        "portals": [{"x": 1, "y": 3, "to": "mine", "tx": 5, "ty": 5}],
    },
}

# Monster templates
MONSTER_TEMPLATES = {
    "slime": {"name": "Slime", "hp": 25, "damage": 3, "xp": 8, "speed": 0.6, "color": "#7ac74f", "loot": [("slime_gel", 0.7), ("gold", 0.9)]},
    "wolf": {"name": "Grey Wolf", "hp": 55, "damage": 8, "xp": 20, "speed": 1.2, "color": "#8b8b8b", "loot": [("wolf_fang", 0.5), ("gold", 0.9)]},
    "bandit": {"name": "Bandit", "hp": 90, "damage": 14, "xp": 40, "speed": 1.0, "color": "#a0522d", "loot": [("leather", 0.6), ("gold", 1.0)]},
    "goblin": {"name": "Goblin", "hp": 45, "damage": 6, "xp": 15, "speed": 0.9, "color": "#5e8b3a", "loot": [("gold", 1.0), ("goblin_ear", 0.4)]},
    "bat": {"name": "Cave Bat", "hp": 20, "damage": 5, "xp": 10, "speed": 1.4, "color": "#4a4a4a", "loot": [("bat_wing", 0.5)]},
    "troll": {"name": "Rock Troll", "hp": 180, "damage": 22, "xp": 90, "speed": 0.5, "color": "#7a6b4f", "loot": [("gold", 1.0), ("stone", 0.9)]},
    "crab": {"name": "Sand Crab", "hp": 35, "damage": 5, "xp": 12, "speed": 0.7, "color": "#d9622d", "loot": [("crab_shell", 0.6), ("gold", 0.8)]},
    "dragon": {"name": "Ancient Dragon", "hp": 800, "damage": 45, "xp": 500, "speed": 0.6, "color": "#c02020", "loot": [("dragon_scale", 1.0), ("gold", 1.0), ("gold", 1.0), ("gold", 1.0)]},
}

# Monster spawns per map: (template, count)
MAP_SPAWNS = {
    "farshore": [],
    "forest": [("slime", 12), ("wolf", 6), ("goblin", 5), ("bandit", 2)],
    "mine": [("bat", 10), ("goblin", 6), ("troll", 3)],
    "beach": [("crab", 10), ("slime", 4)],
    "dungeon": [("dragon", 1), ("goblin", 8), ("bat", 6)],
}

# Item definitions
ITEMS = {
    "slime_gel": {"name": "Slime Gel", "type": "material", "value": 3, "icon": "gel"},
    "wolf_fang": {"name": "Wolf Fang", "type": "material", "value": 8, "icon": "fang"},
    "leather": {"name": "Leather", "type": "material", "value": 10, "icon": "leather"},
    "goblin_ear": {"name": "Goblin Ear", "type": "material", "value": 5, "icon": "ear"},
    "bat_wing": {"name": "Bat Wing", "type": "material", "value": 6, "icon": "wing"},
    "stone": {"name": "Stone", "type": "material", "value": 4, "icon": "stone"},
    "crab_shell": {"name": "Crab Shell", "type": "material", "value": 7, "icon": "shell"},
    "wood": {"name": "Wood", "type": "material", "value": 2, "icon": "wood"},
    "iron_ore": {"name": "Iron Ore", "type": "material", "value": 12, "icon": "ore"},
    "fish": {"name": "Fresh Fish", "type": "material", "value": 8, "icon": "fish"},
    "gold": {"name": "Gold Coin", "type": "currency", "value": 1, "icon": "coin"},
    "wooden_sword": {"name": "Wooden Sword", "type": "weapon", "slot": "weapon", "damage": 5, "value": 20, "icon": "sword_w"},
    "iron_sword": {"name": "Iron Sword", "type": "weapon", "slot": "weapon", "damage": 12, "value": 80, "icon": "sword_i"},
    "steel_sword": {"name": "Steel Sword", "type": "weapon", "slot": "weapon", "damage": 22, "value": 200, "icon": "sword_s"},
    "leather_armor": {"name": "Leather Armor", "type": "armor", "slot": "chest", "defense": 4, "value": 40, "icon": "armor_l"},
    "iron_armor": {"name": "Iron Armor", "type": "armor", "slot": "chest", "defense": 10, "value": 150, "icon": "armor_i"},
    "leather_helm": {"name": "Leather Helm", "type": "armor", "slot": "head", "defense": 2, "value": 25, "icon": "helm_l"},
    "iron_helm": {"name": "Iron Helm", "type": "armor", "slot": "head", "defense": 6, "value": 90, "icon": "helm_i"},
    "hp_potion": {"name": "Health Potion", "type": "consumable", "heal": 40, "value": 15, "icon": "potion_r"},    "mp_potion": {"name": "Mana Potion", "type": "consumable", "mana": 30, "value": 15, "icon": "potion_b"},
    "dragon_scale": {"name": "Dragon Scale", "type": "material", "value": 80, "icon": "scale"},
    "dragon_sword": {"name": "Dragon Sword", "type": "weapon", "slot": "weapon", "damage": 40, "value": 500, "icon": "sword_d"},
    "dragon_armor": {"name": "Dragon Armor", "type": "armor", "slot": "chest", "defense": 20, "value": 400, "icon": "armor_d"},
    "wooden_shield": {"name": "Wooden Shield", "type": "armor", "slot": "shield", "defense": 3, "value": 25, "icon": "shield_w"},
    "iron_shield": {"name": "Iron Shield", "type": "armor", "slot": "shield", "defense": 8, "value": 100, "icon": "shield_i"},
    "short_bow": {"name": "Short Bow", "type": "weapon", "slot": "weapon", "damage": 8, "ranged": True, "value": 60, "icon": "bow_s"},
    "long_bow": {"name": "Long Bow", "type": "weapon", "slot": "weapon", "damage": 18, "ranged": True, "value": 180, "icon": "bow_l"},
    "wheat_seed": {"name": "Wheat Seed", "type": "seed", "grows_into": "wheat", "grow_time": 45, "value": 3, "icon": "seed"},
    "carrot_seed": {"name": "Carrot Seed", "type": "seed", "grows_into": "carrot", "grow_time": 60, "value": 4, "icon": "seed"},
    "wheat": {"name": "Wheat", "type": "material", "value": 8, "icon": "wheat"},
    "carrot": {"name": "Carrot", "type": "material", "value": 12, "icon": "carrot"},
}

# Crafting recipes: item -> {materials: {id: qty}, gold_cost}
RECIPES = {
    "iron_sword": {"materials": {"wood": 2, "iron_ore": 3}, "gold": 30},
    "steel_sword": {"materials": {"iron_ore": 5, "stone": 3}, "gold": 100},
    "iron_armor": {"materials": {"iron_ore": 6, "leather": 2}, "gold": 80},
    "iron_helm": {"materials": {"iron_ore": 3, "leather": 1}, "gold": 40},
    "dragon_sword": {"materials": {"dragon_scale": 3, "iron_ore": 10}, "gold": 300},
    "dragon_armor": {"materials": {"dragon_scale": 5, "leather": 5}, "gold": 250},
}

# NPCs (id, map, x, y, name, dialog, shop items)
NPCS = [
    {"id": "npc_wanderfoot", "map": "farshore", "x": 30, "y": 26, "name": "Holman Wanderfoot",
     "dialog": "Bem-vindo a Farshore, aventureiro! Explore a floresta a leste, mas cuidado com lobos e bandidos.",
     "quest": {"id": "q1", "title": "Caçador Iniciante", "desc": "Mate 5 slimes na floresta.", "target": "slime", "count": 5, "reward_xp": 50, "reward_gold": 30}},
    {"id": "npc_blacksmith", "map": "farshore", "x": 14, "y": 30, "name": "Ferreiro Grimm",
     "dialog": "Armas e armaduras da melhor qualidade!",
     "shop": ["wooden_sword", "iron_sword", "steel_sword", "leather_armor", "iron_armor", "leather_helm", "iron_helm", "wooden_shield", "iron_shield", "short_bow", "long_bow"]},
    {"id": "npc_alchemist", "map": "farshore", "x": 46, "y": 8, "name": "Alquimista Vera",
     "dialog": "Poções frescas para sua jornada!",
     "shop": ["hp_potion", "mp_potion"]},
    {"id": "npc_mineboss", "map": "mine", "x": 27, "y": 45, "name": "Capataz Bran",
     "dialog": "As profundezas escondem trolls e riquezas. Traga-me 10 minérios de ferro. A passagem para o Covil do Dragão está a nordeste (5,5).",
     "quest": {"id": "q2", "title": "Mineirador", "desc": "Colete 10 minérios de ferro.", "target_item": "iron_ore", "count": 10, "reward_xp": 120, "reward_gold": 100}},
    {"id": "npc_farmer", "map": "farshore", "x": 44, "y": 8, "name": "Fazendeira Rosa",
     "dialog": "Vendo sementes! Cave a terra próxima da minha casa (tiles de dirt) e plante para colher!",
     "shop": ["wheat_seed", "carrot_seed"]},
    {"id": "npc_crafter", "map": "farshore", "x": 16, "y": 30, "name": "Artesão Kord",
     "dialog": "Traga materiais brutos e eu forjarei equipamentos poderosos para você!",
     "crafter": True},
]

STARTING_INVENTORY = ["wooden_sword", "hp_potion", "hp_potion"]

# XP curve
def xp_for_level(lvl: int) -> int:
    return int(50 * (lvl ** 1.6))
