import { useEffect, useRef, useState, useCallback } from "react";
import axios from "axios";
import { TILE_SIZE, drawTile, drawCharacter, drawMonster, drawNPC, drawItemIcon, TILES } from "../game/sprites";
import { sfx, startAmbient, stopAmbient } from "../game/audio";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const WS_URL = `${process.env.REACT_APP_BACKEND_URL.replace(/^http/, "ws")}/api/ws`;

export default function Game({ token, onLogout }) {
  const canvasRef = useRef(null);
  const wsRef = useRef(null);
  const stateRef = useRef({
    char: null,
    otherPlayers: {},
    monsters: {},
    mapData: null,
    allMaps: null,
    npcs: [],
    items: {},
    cameraX: 0,
    cameraY: 0,
    animT: 0,
    lastMove: 0,
    floating: [],
  });

  const [char, setChar] = useState(null);
  const [chat, setChat] = useState([]);
  const [chatInput, setChatInput] = useState("");
  const [chatGlobal, setChatGlobal] = useState(false);
  const [chatMode, setChatMode] = useState("local"); // local | global | guild
  const [showGuild, setShowGuild] = useState(false);
  const [showLb, setShowLb] = useState(false);
  const [lbData, setLbData] = useState(null);
  const [audioOn, setAudioOn] = useState(true);
  const [showInventory, setShowInventory] = useState(false);
  const [showQuests, setShowQuests] = useState(false);
  const [dialogNpc, setDialogNpc] = useState(null);
  const [mapName, setMapName] = useState("");
  const [connected, setConnected] = useState(false);
  const [hoverInfo, setHoverInfo] = useState(null);

  const send = (obj) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(obj));
    }
  };

  const addFloating = (text, x, y, color) => {
    stateRef.current.floating.push({ text, x, y, color, born: performance.now() });
  };

  const addChat = (m) => setChat((c) => [...c.slice(-100), m]);

  // Load world data + connect ws
  useEffect(() => {
    let ws;
    (async () => {
      try {
        startAmbient();
        const w = await axios.get(`${API}/world/all`, { headers: { Authorization: `Bearer ${token}` } });
        stateRef.current.allMaps = w.data.maps;
        stateRef.current.npcs = w.data.npcs;
        stateRef.current.items = w.data.items;
        stateRef.current.recipes = w.data.recipes || {};
        stateRef.current.plots = w.data.plots || [];

        ws = new WebSocket(WS_URL);
        wsRef.current = ws;
        ws.onopen = () => {
          ws.send(JSON.stringify({ t: "auth", token }));
          setConnected(true);
        };
        ws.onclose = () => setConnected(false);
        ws.onerror = () => setConnected(false);
        ws.onmessage = (ev) => {
          const m = JSON.parse(ev.data);
          handleMessage(m);
        };
      } catch (e) {
        console.error(e);
      }
    })();
    return () => { if (ws) ws.close(); };
    // eslint-disable-next-line
  }, [token]);

  const handleMessage = useCallback((m) => {
    const st = stateRef.current;
    switch (m.t) {
      case "welcome":
      case "map_changed": {
        st.char = m.char;
        setChar(m.char);
        const md = st.allMaps[m.char.map] || st.allMaps[m.map];
        st.mapData = md;
        setMapName(md.name);
        st.otherPlayers = {};
        (m.players || []).forEach((p) => (st.otherPlayers[p.id] = p));
        st.monsters = {};
        (m.monsters || []).forEach((mo) => (st.monsters[mo.id] = mo));
        if (m.t === "welcome") addChat({ from: "Sistema", text: `Bem-vindo a ${md.name}!`, sys: true });
        else addChat({ from: "Sistema", text: `Entrou em ${md.name}`, sys: true });
        break;
      }
      case "player_joined":
        st.otherPlayers[m.p.id] = m.p;
        addChat({ from: "Sistema", text: `${m.p.username} entrou`, sys: true });
        break;
      case "player_left":
        delete st.otherPlayers[m.id];
        break;
      case "player_moved": {
        const p = st.otherPlayers[m.id];
        if (p) { p.x = m.x; p.y = m.y; p.dir = m.dir; }
        break;
      }
      case "monster_moved": {
        const mo = st.monsters[m.id];
        if (mo) { mo.x = m.x; mo.y = m.y; }
        break;
      }
      case "monster_spawn":
        st.monsters[m.m.id] = m.m;
        break;
      case "monster_died":
        delete st.monsters[m.id];
        break;
      case "combat": {
        if (m.target && st.monsters[m.target]) {
          st.monsters[m.target].hp = m.target_hp;
          addFloating(`-${m.dmg}`, st.monsters[m.target].x, st.monsters[m.target].y, "#ff5050");
          sfx.hit();
        }
        if (m.target === st.char?.id) {
          st.char.hp = m.target_hp;
          setChar({ ...st.char });
          addFloating(`-${m.dmg}`, st.char.x, st.char.y, "#ff5050");
          sfx.hit();
        }
        break;
      }
      case "loot": {
        st.char = m.char; setChar(m.char);
        if (m.leveled) { addChat({ from: "Sistema", text: `LEVEL UP! Nível ${m.char.level}!`, sys: true }); sfx.levelup(); }
        m.gained.forEach((g) => {
          const it = st.items[g.item];
          addChat({ from: "Loot", text: `+${g.qty} ${it?.name || g.item}`, sys: true });
        });
        addFloating(`+${m.xp} XP`, m.char.x, m.char.y, "#f0c040");
        sfx.coin();
        break;
      }
      case "gathered": {
        st.char = m.char; setChar(m.char);
        const it = st.items[m.item];
        addChat({ from: "Coleta", text: `+${m.qty} ${it?.name || m.item}`, sys: true });
        if (m.leveled) { addChat({ from: "Sistema", text: `LEVEL UP! Nível ${m.char.level}!`, sys: true }); sfx.levelup(); }
        sfx.gather();
        break;
      }
      case "char_update":
        st.char = m.char; setChar(m.char);
        if (m.msg) addChat({ from: "Sistema", text: m.msg, sys: true });
        break;
      case "you_died": {
        st.char = m.char; setChar(m.char);
        addChat({ from: "Sistema", text: "Você morreu! Retornando à cidade.", sys: true });
        const md = st.allMaps[m.char.map];
        st.mapData = md; setMapName(md.name);
        sfx.death();
        break;
      }
      case "chat":
        addChat({ from: m.from, text: m.text, global: m.global, guild: m.guild });
        sfx.chat();
        break;
      case "spell_cast": {
        const cx = m.x * TILE_SIZE + TILE_SIZE / 2;
        const cy = m.y * TILE_SIZE + TILE_SIZE / 2;
        stateRef.current.effects = stateRef.current.effects || [];
        stateRef.current.effects.push({ type: m.spell, x: cx, y: cy, dir: m.dir, born: performance.now() });
        if (m.spell === "heal") sfx.heal(); else sfx.spell();
        break;
      }
      case "plot_update": {
        const plots = stateRef.current.plots || [];
        const i = plots.findIndex((p) => p.map === m.plot.map && p.x === m.plot.x && p.y === m.plot.y);
        if (i >= 0) plots[i] = m.plot; else plots.push(m.plot);
        stateRef.current.plots = plots;
        break;
      }
      case "plot_remove": {
        stateRef.current.plots = (stateRef.current.plots || []).filter((p) => !(p.map === st.char.map && p.x === m.x && p.y === m.y));
        break;
      }
      default: break;
    }
  }, []);

  // Input handling
  useEffect(() => {
    const onKey = (e) => {
      if (document.activeElement?.tagName === "INPUT") return;
      const st = stateRef.current;
      if (!st.char) return;
      const now = performance.now();
      if (now - st.lastMove < 130) return;

      let dx = 0, dy = 0, dir = st.char.dir;
      if (e.key === "ArrowUp" || e.key === "w" || e.key === "W") { dy = -1; dir = "up"; }
      else if (e.key === "ArrowDown" || e.key === "s" || e.key === "S") { dy = 1; dir = "down"; }
      else if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") { dx = -1; dir = "left"; }
      else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") { dx = 1; dir = "right"; }
      else if (e.key === " ") {
        sfx.attack();
        const fx = st.char.x + (dir === "left" ? -1 : dir === "right" ? 1 : 0);
        const fy = st.char.y + (dir === "up" ? -1 : dir === "down" ? 1 : 0);
        // Check ranged weapon: look in facing direction up to 4 tiles for a monster
        const w = st.items[st.char.equipment?.weapon];
        if (w?.ranged) {
          const dxs = { up: [0,-1], down: [0,1], left: [-1,0], right: [1,0] }[dir];
          for (let step = 1; step <= 4; step++) {
            const tx = st.char.x + dxs[0] * step;
            const ty = st.char.y + dxs[1] * step;
            const mob = Object.values(st.monsters).find((mo) => mo.x === tx && mo.y === ty && mo.hp > 0);
            if (mob) { send({ t: "attack", id: mob.id }); return; }
          }
        }
        const mob = Object.values(st.monsters).find((mo) => mo.x === fx && mo.y === fy && mo.hp > 0);
        if (mob) { send({ t: "attack", id: mob.id }); return; }
        const npc = st.npcs.find((n) => n.map === st.char.map && n.x === fx && n.y === fy);
        if (npc) { setDialogNpc(npc); return; }
        send({ t: "gather", x: fx, y: fy });
        return;
      } else if (e.key === "i" || e.key === "I") { setShowInventory((v) => !v); return; }
      else if (e.key === "q" || e.key === "Q") { setShowQuests((v) => !v); return; }
      else if (e.key === "Enter") {
        const inp = document.querySelector('[data-testid="chat-input"]');
        inp?.focus();
        return;
      } else if (e.key >= "1" && e.key <= "9") {
        const idx = parseInt(e.key) - 1;
        const invSlot = st.char.inventory[idx];
        if (invSlot) {
          const it = st.items[invSlot.item];
          if (it?.type === "consumable") send({ t: "use", item: invSlot.item });
          else if (it?.slot) send({ t: "equip", item: invSlot.item });
        }
        return;
      } else return;
      st.lastMove = now;
      st.char.dir = dir;
      const nx = st.char.x + dx, ny = st.char.y + dy;
      // Update walk phase
      st.walkPhase = ((st.walkPhase || 0) + 1) % 4;
      sfx.step();
      send({ t: "move", x: nx, y: ny, dir });
      st.char.x = nx; st.char.y = ny;
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line
  }, []);

  // Render loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener("resize", resize);
    let raf;
    const loop = (t) => {
      const st = stateRef.current;
      st.animT = t;
      ctx.imageSmoothingEnabled = false;
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      if (!st.mapData || !st.char) {
        raf = requestAnimationFrame(loop);
        return;
      }
      const tiles = st.mapData.tiles;
      const mapH = tiles.length, mapW = tiles[0].length;
      // Camera centers on player
      const camX = st.char.x * TILE_SIZE + TILE_SIZE / 2 - canvas.width / 2;
      const camY = st.char.y * TILE_SIZE + TILE_SIZE / 2 - canvas.height / 2;
      st.cameraX = camX; st.cameraY = camY;

      const startTx = Math.max(0, Math.floor(camX / TILE_SIZE));
      const endTx = Math.min(mapW, Math.ceil((camX + canvas.width) / TILE_SIZE));
      const startTy = Math.max(0, Math.floor(camY / TILE_SIZE));
      const endTy = Math.min(mapH, Math.ceil((camY + canvas.height) / TILE_SIZE));

      // draw base tiles (avoid tree/rock on first pass — draw underneath as grass)
      for (let y = startTy; y < endTy; y++) {
        for (let x = startTx; x < endTx; x++) {
          const t = tiles[y][x];
          const px = x * TILE_SIZE - camX;
          const py = y * TILE_SIZE - camY;
          if (t === TILES.TREE || t === TILES.ROCK || t === TILES.FLOWER) {
            drawTile(ctx, TILES.GRASS, px, py);
          } else {
            drawTile(ctx, t, px, py);
          }
        }
      }
      // Draw portals overlay
      st.mapData.portals?.forEach((p) => {
        const px = p.x * TILE_SIZE - camX;
        const py = p.y * TILE_SIZE - camY;
        ctx.fillStyle = "rgba(240,192,64,0.4)";
        ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
        ctx.strokeStyle = "#f0c040";
        ctx.lineWidth = 2;
        ctx.strokeRect(px + 1, py + 1, TILE_SIZE - 2, TILE_SIZE - 2);
      });
      // Draw plots (crops)
      const nowT = performance.now() / 1000;
      (st.plots || []).filter((p) => p.map === st.char.map).forEach((p) => {
        const px = p.x * TILE_SIZE - camX;
        const py = p.y * TILE_SIZE - camY;
        const age = nowT - (p.planted_at || 0);
        const ready = age >= p.grow_time;
        const stage = Math.min(3, Math.floor((age / p.grow_time) * 4));
        // small plant sprite
        ctx.fillStyle = ready ? "#f0c040" : "#3a7a2a";
        for (let i = 0; i <= stage; i++) {
          ctx.fillRect(px + 8 + i * 4, py + 22 - i * 3, 3, 6 + i * 2);
        }
        if (ready) {
          ctx.strokeStyle = "#f0c040"; ctx.lineWidth = 2;
          ctx.strokeRect(px + 2, py + 2, TILE_SIZE - 4, TILE_SIZE - 4);
        }
      });
      // NPCs
      st.npcs.filter((n) => n.map === st.char.map).forEach((n) => {
        const px = n.x * TILE_SIZE - camX;
        const py = n.y * TILE_SIZE - camY;
        drawNPC(ctx, px, py, n);
      });
      // decorative tiles (trees, rocks, flowers) drawn after base
      for (let y = startTy; y < endTy; y++) {
        for (let x = startTx; x < endTx; x++) {
          const t = tiles[y][x];
          if (t === TILES.TREE || t === TILES.ROCK || t === TILES.FLOWER) {
            const px = x * TILE_SIZE - camX;
            const py = y * TILE_SIZE - camY;
            drawTile(ctx, t, px, py);
          }
        }
      }
      // Monsters
      Object.values(st.monsters).forEach((mo) => {
        if (mo.hp <= 0) return;
        const px = mo.x * TILE_SIZE - camX;
        const py = mo.y * TILE_SIZE - camY;
        drawMonster(ctx, px, py, mo);
      });
      // Other players
      Object.values(st.otherPlayers).forEach((p) => {
        const px = p.x * TILE_SIZE - camX;
        const py = p.y * TILE_SIZE - camY;
        drawCharacter(ctx, px, py, {
          shirt: "#c94a4a", pants: "#3a3a5a",
          name: p.username, hp: p.hp, maxHp: p.max_hp,
          dir: p.dir, equipment: p.equipment,
        });
      });
      // Self
      const spx = st.char.x * TILE_SIZE - camX;
      const spy = st.char.y * TILE_SIZE - camY;
      drawCharacter(ctx, spx, spy, {
        shirt: "#4a7ac9", pants: "#5a3a20",
        name: st.char.username, hp: st.char.hp, maxHp: st.char.max_hp,
        dir: st.char.dir, equipment: st.char.equipment,
        walkPhase: (st.walkPhase || 0) % 2 ? 1 : 2,
      });

      // Floating texts
      const now = performance.now();
      // Spell effects
      st.effects = (st.effects || []).filter((f) => now - f.born < 700);
      st.effects.forEach((f) => {
        const age = (now - f.born) / 700;
        const sx = f.x - camX, sy = f.y - camY;
        if (f.type === "fireball") {
          const d = f.dir || "down";
          const dxs = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[d] || [0, 1];
          for (let step = 1; step <= 4; step++) {
            const px = sx + dxs[0] * step * TILE_SIZE;
            const py = sy + dxs[1] * step * TILE_SIZE;
            ctx.globalAlpha = (1 - age) * 0.9;
            ctx.fillStyle = "#ff8020";
            ctx.beginPath(); ctx.arc(px, py, 10 + age * 6, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = "#ffff40";
            ctx.beginPath(); ctx.arc(px, py, 6, 0, Math.PI * 2); ctx.fill();
          }
        } else if (f.type === "heal") {
          ctx.globalAlpha = 1 - age;
          ctx.strokeStyle = "#40ff80"; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.arc(sx, sy, 20 + age * 30, 0, Math.PI * 2); ctx.stroke();
        }
        ctx.globalAlpha = 1;
      });
      st.floating = st.floating.filter((f) => now - f.born < 1200);
      st.floating.forEach((f) => {
        const age = (now - f.born) / 1200;
        const px = f.x * TILE_SIZE - camX + 16;
        const py = f.y * TILE_SIZE - camY - age * 40;
        ctx.font = "bold 14px 'Press Start 2P', monospace";
        ctx.textAlign = "center";
        ctx.globalAlpha = 1 - age;
        ctx.fillStyle = "#000";
        ctx.fillText(f.text, px + 1, py + 1);
        ctx.fillStyle = f.color;
        ctx.fillText(f.text, px, py);
        ctx.globalAlpha = 1;
      });

      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("resize", resize); };
  }, []);

  // Chat send
  const sendChat = (e) => {
    e?.preventDefault();
    if (chatInput.trim()) {
      const type = chatMode === "global" ? "chat_global" : chatMode === "guild" ? "guild_chat" : "chat";
      send({ t: type, text: chatInput.trim() });
      setChatInput("");
    }
  };

  // Canvas click -> move toward or interact
  const onCanvasClick = (e) => {
    const st = stateRef.current;
    if (!st.char) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const wx = Math.floor((e.clientX - rect.left + st.cameraX) / TILE_SIZE);
    const wy = Math.floor((e.clientY - rect.top + st.cameraY) / TILE_SIZE);
    // adjacent monster? attack
    const mob = Object.values(st.monsters).find((mo) => mo.x === wx && mo.y === wy && mo.hp > 0);
    const dist = Math.abs(wx - st.char.x) + Math.abs(wy - st.char.y);
    if (mob && dist <= 1) { send({ t: "attack", id: mob.id }); return; }
    const npc = st.npcs.find((n) => n.map === st.char.map && n.x === wx && n.y === wy);
    if (npc && dist <= 1) { setDialogNpc(npc); return; }
  };

  if (!connected && !char) {
    // Show loading overlay but keep canvas mounted
  }

  const items = stateRef.current.items;
  const c = char || {};

  return (
    <div className="game-root" data-testid="game-root">
      <div className="game-canvas-wrap">
        <canvas ref={canvasRef} className="game-canvas" onClick={onCanvasClick} data-testid="game-canvas" />

        {/* HUD */}
        <div className="hud-topleft" data-testid="player-hud">
          <div className="hud-name">{c.username} <span style={{ color: "#d4af37" }}>Lv {c.level}</span></div>
          <div className="hud-bar"><div className="hud-bar-fill hp" style={{ width: `${(c.hp / c.max_hp) * 100}%` }} /><div className="hud-bar-text">{c.hp}/{c.max_hp}</div></div>
          <div className="hud-bar"><div className="hud-bar-fill mp" style={{ width: `${(c.mp / c.max_mp) * 100}%` }} /><div className="hud-bar-text">{c.mp}/{c.max_mp}</div></div>
          <div className="hud-bar"><div className="hud-bar-fill xp" style={{ width: `${(c.xp / (c.xp_next || 1)) * 100}%` }} /><div className="hud-bar-text">XP {c.xp}/{c.xp_next}</div></div>
          <div style={{ marginTop: 4, color: "#d4af37" }}>💰 {c.gold}</div>
        </div>

        {mapName && <div className="map-hint" data-testid="map-name">{mapName}</div>}

        <div className="controls-hint">
          <b>WASD/Setas</b> mover<br />
          <b>Espaço</b> atacar/coletar/falar<br />
          <b>F</b> fireball &nbsp; <b>H</b> heal<br />
          <b>B</b> bloquear (escudo) &nbsp; <b>R</b> tiro múltiplo<br />
          <b>P</b> plantar/colher (fazenda)<br />
          <b>I</b> inv &nbsp; <b>Q</b> quests &nbsp; <b>1-9</b> hotbar &nbsp; <b>Enter</b> chat
        </div>

        {/* Chat */}
        <div className="chat-box" data-testid="chat-box">
          <div className="chat-log">
            {chat.map((m, i) => (
              <div key={i} className={`chat-msg ${m.sys ? "system" : ""}`}
                style={m.global ? { color: "#ffb020" } : m.guild ? { color: "#7fd08f" } : {}}>
                <span className="from">[{m.global ? "GLOBAL " : m.guild ? "GUILDA " : ""}{m.from}]</span> {m.text}
              </div>
            ))}
          </div>
          <form className="chat-input-row" onSubmit={sendChat}>
            <button type="button" className="chat-send"
              style={{ background: chatMode === "global" ? "#a63020" : chatMode === "guild" ? "#3a6a2a" : "#5a3a20" }}
              onClick={() => setChatMode(chatMode === "local" ? "global" : chatMode === "global" ? "guild" : "local")}
              data-testid="chat-toggle-global">
              {chatMode.toUpperCase()}
            </button>
            <input data-testid="chat-input" className="chat-input" value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder={`Mensagem ${chatMode}...`} maxLength={200} />
            <button className="chat-send" type="submit">ENVIAR</button>
          </form>
        </div>

        {/* Hotbar (first 9 inventory) */}
        <div className="hotbar" data-testid="hotbar">
          {Array.from({ length: 9 }).map((_, i) => {
            const slot = c.inventory?.[i];
            const item = slot ? items[slot.item] : null;
            return (
              <div key={i} className="hotbar-slot"
                onClick={() => {
                  if (!slot) return;
                  if (item?.type === "consumable") send({ t: "use", item: slot.item });
                  else if (item?.slot) send({ t: "equip", item: slot.item });
                }}
                data-testid={`hotbar-slot-${i}`}>
                <span className="key">{i + 1}</span>
                {item && <ItemIcon icon={item.icon} />}
                {slot && slot.qty > 1 && <span className="qty">{slot.qty}</span>}
              </div>
            );
          })}
        </div>

        <div className="side-buttons">
          <div className="side-btn" data-testid="btn-inventory" onClick={() => setShowInventory((v) => !v)}>INV</div>
          <div className="side-btn" data-testid="btn-quests" onClick={() => setShowQuests((v) => !v)}>QUEST</div>
          <div className="side-btn" data-testid="btn-guild" onClick={() => setShowGuild((v) => !v)}>GUILD</div>
          <div className="side-btn" data-testid="btn-lb" onClick={async () => {
            const r = await axios.get(`${API}/leaderboard`, { headers: { Authorization: `Bearer ${token}` } });
            setLbData(r.data); setShowLb(true);
          }}>RANK</div>
          <div className="side-btn" data-testid="btn-audio" onClick={() => {
            setAudioOn((v) => { if (v) stopAmbient(); else startAmbient(); return !v; });
          }}>{audioOn ? "SOM" : "MUDO"}</div>
          <div className="side-btn logout-btn" data-testid="btn-logout" onClick={onLogout}>SAIR</div>
        </div>

        {showInventory && <InventoryPanel char={c} items={items} onClose={() => setShowInventory(false)} send={send} />}
        {showQuests && <QuestsPanel char={c} onClose={() => setShowQuests(false)} send={send} />}
        {showGuild && <GuildPanel char={c} onClose={() => setShowGuild(false)} send={send} />}
        {dialogNpc && <NpcDialog npc={dialogNpc} char={c} items={items} onClose={() => setDialogNpc(null)} send={send} />}
      </div>
    </div>
  );
}

function ItemIcon({ icon }) {
  const ref = useRef(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const ctx = c.getContext("2d");
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, c.width, c.height);
    drawItemIcon(ctx, { icon }, 0, 0, 32);
  }, [icon]);
  return <canvas ref={ref} width={32} height={32} />;
}

function InventoryPanel({ char, items, onClose, send }) {
  return (
    <div className="panel" style={{ top: 60, right: 76, width: 380 }} data-testid="panel-inventory">
      <div className="panel-header">INVENTÁRIO<span className="panel-close" onClick={onClose} data-testid="close-inv">X</span></div>
      <div className="panel-body">
        <div style={{ display: "flex", gap: 12, marginBottom: 12 }}>
          <div>
            <div className="equip-label">Cabeça</div>
            <div className="equip-slot" onClick={() => char.equipment.head && send({ t: "unequip", slot: "head" })}>
              {char.equipment.head && <ItemIcon icon={items[char.equipment.head]?.icon} />}
            </div>
          </div>
          <div>
            <div className="equip-label">Peito</div>
            <div className="equip-slot" onClick={() => char.equipment.chest && send({ t: "unequip", slot: "chest" })}>
              {char.equipment.chest && <ItemIcon icon={items[char.equipment.chest]?.icon} />}
            </div>
          </div>
          <div>
            <div className="equip-label">Arma</div>
            <div className="equip-slot" onClick={() => char.equipment.weapon && send({ t: "unequip", slot: "weapon" })}>
              {char.equipment.weapon && <ItemIcon icon={items[char.equipment.weapon]?.icon} />}
            </div>
          </div>
          <div>
            <div className="equip-label">Escudo</div>
            <div className="equip-slot" onClick={() => char.equipment.shield && send({ t: "unequip", slot: "shield" })}>
              {char.equipment.shield && <ItemIcon icon={items[char.equipment.shield]?.icon} />}
            </div>
          </div>
        </div>
        <div style={{ marginBottom: 6, fontSize: 18 }}>Itens ({char.inventory?.length || 0}):</div>
        <div className="inv-grid">
          {(char.inventory || []).map((inv, i) => {
            const it = items[inv.item];
            return (
              <div key={i} className="inv-cell" title={it?.name}
                onClick={() => {
                  if (it?.type === "consumable") send({ t: "use", item: inv.item });
                  else if (it?.slot) send({ t: "equip", item: inv.item });
                }}>
                <ItemIcon icon={it?.icon} />
                {inv.qty > 1 && <span className="qty">{inv.qty}</span>}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function QuestsPanel({ char, onClose, send }) {
  const quests = Object.values(char.quests || {});
  return (
    <div className="panel" style={{ top: 60, right: 76, width: 400 }} data-testid="panel-quests">
      <div className="panel-header">MISSÕES<span className="panel-close" onClick={onClose}>X</span></div>
      <div className="panel-body">
        {quests.length === 0 && <div>Nenhuma missão. Fale com NPCs (indicador "!") para receber uma.</div>}
        {quests.map((q) => (
          <div key={q.id} className="quest-item">
            <div>
              <div><b>{q.title}</b></div>
              <div style={{ fontSize: 16 }}>{q.desc}</div>
              <div style={{ fontSize: 16, color: "#5a3a20" }}>Progresso: {q.progress}/{q.count}</div>
            </div>
            {q.done && !q.claimed && <button onClick={() => send({ t: "claim_quest", qid: q.id })}>Reivindicar</button>}
            {q.claimed && <span style={{ color: "#3a7a2a" }}>✓</span>}
          </div>
        ))}
      </div>
    </div>
  );
}

function NpcDialog({ npc, char, items, recipes, onClose, send }) {
  const [tab, setTab] = useState(npc.shop ? "shop" : npc.crafter ? "craft" : "dialog");
  const hasQty = (id) => (char.inventory || []).filter((i) => i.item === id).reduce((s, i) => s + i.qty, 0);
  return (
    <div className="panel npc-dialog" data-testid="panel-npc">
      <div className="panel-header">{npc.name}<span className="panel-close" onClick={onClose}>X</span></div>
      <div className="panel-body">
        {tab === "dialog" && (
          <>
            <div style={{ marginBottom: 12 }}>{npc.dialog}</div>
            {npc.quest && !char.quests[npc.quest.id] && (
              <button className="btn-primary" onClick={() => { send({ t: "accept_quest", qid: npc.quest.id }); onClose(); }}>
                Aceitar missão: {npc.quest.title}
              </button>
            )}
            {npc.quest && char.quests[npc.quest.id]?.done && !char.quests[npc.quest.id]?.claimed && (
              <button className="btn-primary" onClick={() => { send({ t: "claim_quest", qid: npc.quest.id }); onClose(); }}>
                Reivindicar recompensa!
              </button>
            )}
            {npc.shop && <button className="btn-primary" style={{ marginTop: 8 }} onClick={() => setTab("shop")}>Ver loja</button>}
            {npc.crafter && <button className="btn-primary" style={{ marginTop: 8 }} onClick={() => setTab("craft")}>Ver receitas</button>}
          </>
        )}
        {tab === "craft" && (
          <>
            <div style={{ display: "flex", gap: 6, marginBottom: 10 }}>
              <button className="login-tab active" onClick={() => setTab("craft")}>FORJAR</button>
              <button className="login-tab" onClick={() => setTab("dialog")}>FALAR</button>
            </div>
            {Object.entries(recipes).map(([iid, r]) => {
              const it = items[iid];
              const canCraft = char.gold >= r.gold && Object.entries(r.materials).every(([m, q]) => hasQty(m) >= q);
              return (
                <div key={iid} className="shop-item" style={{ flexDirection: "column", alignItems: "flex-start" }}>
                  <div><b>{it?.name}</b> — {r.gold}💰</div>
                  <div style={{ fontSize: 16 }}>
                    {Object.entries(r.materials).map(([m, q]) => (
                      <span key={m} style={{ marginRight: 8, color: hasQty(m) >= q ? "#3a7a2a" : "#a63020" }}>
                        {items[m]?.name}: {hasQty(m)}/{q}
                      </span>
                    ))}
                  </div>
                  <button style={{ alignSelf: "flex-end" }} onClick={() => send({ t: "craft", item: iid })} disabled={!canCraft}>Forjar</button>
                </div>
              );
            })}
          </>
        )}
        {tab === "shop" && (
          <>
            <div style={{ display: "flex", gap: 6, marginBottom: 10 }}>
              <button className="login-tab active" onClick={() => setTab("shop")}>COMPRAR</button>
              <button className="login-tab" onClick={() => setTab("sell")}>VENDER</button>
              <button className="login-tab" onClick={() => setTab("dialog")}>FALAR</button>
            </div>
            {npc.shop.map((iid) => {
              const it = items[iid];
              const price = (it?.value || 999) * 2;
              return (
                <div key={iid} className="shop-item">
                  <div><b>{it?.name}</b> — {price}💰</div>
                  <button onClick={() => send({ t: "buy", item: iid })} disabled={char.gold < price}>Comprar</button>
                </div>
              );
            })}
          </>
        )}
        {tab === "sell" && (
          <>
            <div style={{ display: "flex", gap: 6, marginBottom: 10 }}>
              <button className="login-tab" onClick={() => setTab("shop")}>COMPRAR</button>
              <button className="login-tab active" onClick={() => setTab("sell")}>VENDER</button>
              <button className="login-tab" onClick={() => setTab("dialog")}>FALAR</button>
            </div>
            {(char.inventory || []).map((inv, i) => {
              const it = items[inv.item];
              if (!it || it.type === "currency") return null;
              return (
                <div key={i} className="shop-item">
                  <div><b>{it.name}</b> x{inv.qty} — {it.value}💰</div>
                  <button onClick={() => send({ t: "sell", item: inv.item })}>Vender 1</button>
                </div>
              );
            })}
          </>
        )}
      </div>
    </div>
  );
}

function GuildPanel({ char, onClose, send }) {
  const [name, setName] = useState("");
  return (
    <div className="panel" style={{ top: 60, right: 76, width: 380 }} data-testid="panel-guild">
      <div className="panel-header">GUILDA<span className="panel-close" onClick={onClose}>X</span></div>
      <div className="panel-body">
        {char.guild ? (
          <>
            <div style={{ marginBottom: 12 }}>Você é membro da guilda: <b>{char.guild}</b></div>
            <div style={{ fontSize: 18, color: "#5a3a20" }}>
              Use o chat com botão GUILD para conversar com os membros. Todos os membros compartilham o nome da guilda no topo do personagem.
            </div>
          </>
        ) : (
          <>
            <div style={{ marginBottom: 12 }}>Você não pertence a nenhuma guilda.</div>
            <div style={{ marginBottom: 6 }}>Criar (custa 100💰):</div>
            <input className="field-input" value={name} onChange={(e) => setName(e.target.value)}
              placeholder="Nome da guilda" maxLength={20} data-testid="guild-name-input" />
            <div style={{ display: "flex", gap: 6 }}>
              <button className="btn-primary" style={{ flex: 1 }}
                onClick={() => name.trim() && send({ t: "guild_create", name: name.trim() })}
                data-testid="guild-create">CRIAR</button>
              <button className="btn-primary" style={{ flex: 1, background: "#4a7ac9" }}
                onClick={() => name.trim() && send({ t: "guild_join", name: name.trim() })}
                data-testid="guild-join">ENTRAR</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// end
