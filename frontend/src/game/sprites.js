// Tile constants match backend game_data.py
export const TILES = {
  GRASS: 0, DIRT: 1, WATER: 2, STONE: 3, SAND: 4,
  WOOD_FLOOR: 5, WALL: 6, TREE: 7, ROCK: 8, FLOWER: 9,
  BRIDGE: 10, DOOR: 11, PATH: 12, DARK_GRASS: 13,
  CAVE_FLOOR: 14, LAVA: 15,
};

export const TILE_SIZE = 32;

// Pixel palette per tile
const TILE_STYLES = {
  0:  { base: "#6ab04c", dots: ["#5a9a3c", "#7fbf5c"] },        // grass
  1:  { base: "#8b6f3a", dots: ["#a68752"] },                    // dirt
  2:  { base: "#3a7ad4", dots: ["#5a9adc", "#2050a0"] },         // water
  3:  { base: "#8a8a8a", dots: ["#6f6f6f"] },                    // stone
  4:  { base: "#e6d089", dots: ["#c9b06a"] },                    // sand
  5:  { base: "#b8894a", dots: ["#9c7038"] },                    // wood floor
  6:  { base: "#4a4a4a", dots: ["#2a2a2a"] },                    // wall
  7:  { base: "#2a5a1e", dots: ["#3f7a2f", "#1a4010"] },         // tree
  8:  { base: "#7a7a7a", dots: ["#5a5a5a", "#9a9a9a"] },         // rock
  9:  { base: "#6ab04c", dots: ["#e04a6a", "#f0c040"] },         // flowers
  10: { base: "#8b6f3a", dots: ["#a68752"] },                    // bridge
  11: { base: "#5a3a20", dots: ["#8b5a2b"] },                    // door
  12: { base: "#c9a06b", dots: ["#a68752"] },                    // path
  13: { base: "#4a8a3c", dots: ["#3a6a2c"] },                    // dark grass
  14: { base: "#5a4a3a", dots: ["#3a2a1a"] },                    // cave floor
  15: { base: "#e04020", dots: ["#f0a020", "#a02000"] },         // lava
};

// Deterministic per-tile pseudo random
function h(x, y) {
  return ((x * 374761393) ^ (y * 668265263)) >>> 0;
}

export function drawTile(ctx, tile, px, py) {
  const s = TILE_STYLES[tile] || TILE_STYLES[0];
  ctx.fillStyle = s.base;
  ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
  // Deterministic decorative dots
  const seed = h(px, py);
  const dots = 6;
  for (let i = 0; i < dots; i++) {
    const r = ((seed >> (i * 3)) & 0xffff) / 0xffff;
    const r2 = ((seed >> (i * 3 + 5)) & 0xffff) / 0xffff;
    const dx = Math.floor(r * TILE_SIZE);
    const dy = Math.floor(r2 * TILE_SIZE);
    ctx.fillStyle = s.dots[i % s.dots.length];
    ctx.fillRect(px + dx, py + dy, 2, 2);
  }

  if (tile === TILES.TREE) {
    // Trunk
    ctx.fillStyle = "#5a3a20";
    ctx.fillRect(px + 13, py + 20, 6, 10);
    // Foliage circle
    ctx.fillStyle = "#2a5a1e";
    ctx.beginPath();
    ctx.arc(px + 16, py + 14, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#3f7a2f";
    ctx.beginPath();
    ctx.arc(px + 12, py + 12, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#1a4010";
    ctx.beginPath();
    ctx.arc(px + 20, py + 16, 5, 0, Math.PI * 2);
    ctx.fill();
  } else if (tile === TILES.ROCK) {
    ctx.fillStyle = "#5a5a5a";
    ctx.fillRect(px + 4, py + 8, 24, 20);
    ctx.fillStyle = "#7a7a7a";
    ctx.fillRect(px + 6, py + 10, 20, 14);
    ctx.fillStyle = "#9a9a9a";
    ctx.fillRect(px + 8, py + 12, 6, 6);
  } else if (tile === TILES.FLOWER) {
    ctx.fillStyle = "#e04a6a";
    ctx.fillRect(px + 12, py + 12, 3, 3);
    ctx.fillRect(px + 15, py + 15, 3, 3);
    ctx.fillStyle = "#f0c040";
    ctx.fillRect(px + 20, py + 20, 3, 3);
  } else if (tile === TILES.WALL) {
    ctx.fillStyle = "#3a3a3a";
    ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
    ctx.fillStyle = "#5a5a5a";
    ctx.fillRect(px + 1, py + 1, TILE_SIZE - 2, 14);
    ctx.fillRect(px + 1, py + 17, TILE_SIZE - 2, 14);
    ctx.fillStyle = "#2a2a2a";
    ctx.fillRect(px, py + 15, TILE_SIZE, 2);
  } else if (tile === TILES.DOOR) {
    ctx.fillStyle = "#5a3a20";
    ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
    ctx.fillStyle = "#8b5a2b";
    ctx.fillRect(px + 4, py + 4, TILE_SIZE - 8, TILE_SIZE - 4);
    ctx.fillStyle = "#f0c040";
    ctx.fillRect(px + 22, py + 16, 3, 3);
  }
}

// Draw a character sprite (top-down)
export function drawCharacter(ctx, px, py, opts = {}) {
  const {
    skin = "#f4c68a",
    shirt = "#4a7ac9",
    pants = "#5a3a20",
    hair = "#3a2a1a",
    name = "",
    hp = 1, maxHp = 1,
    dir = "down",
    isEnemy = false,
    equipment = {},
    walkPhase = 0,
  } = opts;
  const legOff = walkPhase === 1 ? 1 : walkPhase === 2 ? -1 : 0;

  // Shadow
  ctx.fillStyle = "rgba(0,0,0,0.3)";
  ctx.beginPath();
  ctx.ellipse(px + 16, py + 30, 10, 3, 0, 0, Math.PI * 2);
  ctx.fill();

  // Legs (with walk anim)
  ctx.fillStyle = pants;
  ctx.fillRect(px + 10, py + 20 + legOff, 5, 8);
  ctx.fillRect(px + 17, py + 20 - legOff, 5, 8);
  // Boots
  ctx.fillStyle = "#3a2a1a";
  ctx.fillRect(px + 10, py + 27 + legOff, 5, 3);
  ctx.fillRect(px + 17, py + 27 - legOff, 5, 3);
  // Body
  ctx.fillStyle = equipment.chest ? getEquipColor(equipment.chest, shirt) : shirt;
  ctx.fillRect(px + 8, py + 12, 16, 10);
  // Arms
  ctx.fillStyle = skin;
  ctx.fillRect(px + 5, py + 12, 4, 8);
  ctx.fillRect(px + 23, py + 12, 4, 8);
  // Head
  ctx.fillStyle = skin;
  ctx.fillRect(px + 10, py + 3, 12, 10);
  // Hair
  ctx.fillStyle = equipment.head ? "#8a6a3a" : hair;
  if (dir === "down" || dir === "left" || dir === "right") {
    ctx.fillRect(px + 9, py + 2, 14, 4);
    ctx.fillRect(px + 9, py + 3, 3, 6);
    ctx.fillRect(px + 20, py + 3, 3, 6);
  } else {
    ctx.fillRect(px + 9, py + 2, 14, 8);
  }
  // Face - eyes
  if (dir !== "up") {
    ctx.fillStyle = "#1a1a1a";
    if (dir === "left") {
      ctx.fillRect(px + 11, py + 8, 2, 2);
    } else if (dir === "right") {
      ctx.fillRect(px + 19, py + 8, 2, 2);
    } else {
      ctx.fillRect(px + 12, py + 8, 2, 2);
      ctx.fillRect(px + 18, py + 8, 2, 2);
    }
  }
  // Weapon
  if (equipment.weapon) {
    ctx.fillStyle = "#8a8a8a";
    if (dir === "right") {
      ctx.fillRect(px + 27, py + 12, 3, 10);
      ctx.fillStyle = "#5a3a20";
      ctx.fillRect(px + 27, py + 20, 3, 3);
    } else if (dir === "left") {
      ctx.fillRect(px + 2, py + 12, 3, 10);
      ctx.fillStyle = "#5a3a20";
      ctx.fillRect(px + 2, py + 20, 3, 3);
    } else {
      ctx.fillRect(px + 25, py + 10, 3, 12);
      ctx.fillStyle = "#5a3a20";
      ctx.fillRect(px + 25, py + 20, 3, 3);
    }
  }

  // Name label
  if (name) {
    ctx.font = "bold 12px 'Press Start 2P', monospace";
    ctx.textAlign = "center";
    ctx.fillStyle = "#000";
    ctx.fillText(name, px + 16 + 1, py - 6 + 1);
    ctx.fillStyle = isEnemy ? "#ff6060" : "#f4e4bc";
    ctx.fillText(name, px + 16, py - 6);
  }

  // HP bar
  const barW = 30;
  const hpPct = Math.max(0, hp / maxHp);
  ctx.fillStyle = "#2a1a10";
  ctx.fillRect(px + 1, py - 4, barW, 3);
  ctx.fillStyle = isEnemy ? "#d43a2a" : "#5abf3a";
  ctx.fillRect(px + 1, py - 4, barW * hpPct, 3);
}

function getEquipColor(item, def) {
  const map = { leather_armor: "#8b5a2b", iron_armor: "#8a8a8a" };
  return map[item] || def;
}

// Draw monster
export function drawMonster(ctx, px, py, mob) {
  const { template, color, hp, max_hp, name } = mob;
  ctx.fillStyle = "rgba(0,0,0,0.3)";
  ctx.beginPath();
  ctx.ellipse(px + 16, py + 30, 10, 3, 0, 0, Math.PI * 2);
  ctx.fill();

  if (template === "slime") {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(px + 16, py + 22, 12, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#1a1a1a";
    ctx.fillRect(px + 11, py + 20, 2, 2);
    ctx.fillRect(px + 19, py + 20, 2, 2);
  } else if (template === "wolf") {
    ctx.fillStyle = color;
    ctx.fillRect(px + 8, py + 14, 18, 12);
    ctx.fillRect(px + 22, py + 10, 8, 8);
    ctx.fillStyle = "#f00";
    ctx.fillRect(px + 27, py + 12, 2, 2);
  } else if (template === "bandit") {
    drawCharacter(ctx, px, py, { shirt: color, pants: "#3a2a1a", hair: "#1a1a1a", name: name, hp, maxHp: max_hp, isEnemy: true });
    return;
  } else if (template === "goblin") {
    ctx.fillStyle = color;
    ctx.fillRect(px + 10, py + 8, 12, 14);
    ctx.fillRect(px + 12, py + 22, 3, 6);
    ctx.fillRect(px + 17, py + 22, 3, 6);
    ctx.fillStyle = "#f00";
    ctx.fillRect(px + 13, py + 12, 2, 2);
    ctx.fillRect(px + 17, py + 12, 2, 2);
  } else if (template === "bat") {
    ctx.fillStyle = color;
    ctx.fillRect(px + 12, py + 12, 8, 8);
    ctx.fillRect(px + 4, py + 14, 8, 4);
    ctx.fillRect(px + 20, py + 14, 8, 4);
    ctx.fillStyle = "#f00";
    ctx.fillRect(px + 14, py + 15, 2, 2);
    ctx.fillRect(px + 18, py + 15, 2, 2);
  } else if (template === "troll") {
    ctx.fillStyle = color;
    ctx.fillRect(px + 6, py + 6, 20, 22);
    ctx.fillStyle = "#3a2a1a";
    ctx.fillRect(px + 10, py + 10, 3, 3);
    ctx.fillRect(px + 19, py + 10, 3, 3);
    ctx.fillStyle = "#fff";
    ctx.fillRect(px + 12, py + 20, 2, 3);
  } else if (template === "crab") {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(px + 16, py + 20, 12, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(px + 4, py + 18, 4, 3);
    ctx.fillRect(px + 24, py + 18, 4, 3);
    ctx.fillStyle = "#000";
    ctx.fillRect(px + 12, py + 17, 2, 2);
    ctx.fillRect(px + 18, py + 17, 2, 2);
  } else if (template === "dragon") {
    // Big red dragon (2x size, drawn centered)
    ctx.fillStyle = "#801010";
    ctx.fillRect(px - 12, py - 12, 56, 48);
    ctx.fillStyle = color;
    ctx.fillRect(px - 8, py - 8, 48, 40);
    // Wings
    ctx.fillStyle = "#601010";
    ctx.fillRect(px - 20, py + 4, 12, 16);
    ctx.fillRect(px + 40, py + 4, 12, 16);
    // Eyes
    ctx.fillStyle = "#ff0";
    ctx.fillRect(px + 2, py, 4, 4);
    ctx.fillRect(px + 26, py, 4, 4);
    ctx.fillStyle = "#000";
    ctx.fillRect(px + 3, py + 1, 2, 2);
    ctx.fillRect(px + 27, py + 1, 2, 2);
    // Teeth
    ctx.fillStyle = "#fff";
    ctx.fillRect(px + 8, py + 18, 3, 6);
    ctx.fillRect(px + 20, py + 18, 3, 6);
  } else {
    ctx.fillStyle = color;
    ctx.fillRect(px + 8, py + 8, 16, 20);
  }

  ctx.font = "bold 11px 'Press Start 2P', monospace";
  ctx.textAlign = "center";
  ctx.fillStyle = "#000";
  ctx.fillText(name, px + 16 + 1, py - 5 + 1);
  ctx.fillStyle = "#ff8080";
  ctx.fillText(name, px + 16, py - 5);
  const hpPct = Math.max(0, hp / max_hp);
  ctx.fillStyle = "#2a1a10";
  ctx.fillRect(px + 1, py - 3, 30, 3);
  ctx.fillStyle = "#d43a2a";
  ctx.fillRect(px + 1, py - 3, 30 * hpPct, 3);
}

// NPC uses drawCharacter with distinctive palette
export function drawNPC(ctx, px, py, npc) {
  drawCharacter(ctx, px, py, {
    shirt: "#d4a54f", pants: "#6b4a2f", hair: "#5a3a20",
    name: npc.name, hp: 1, maxHp: 1,
  });
  // Quest indicator
  if (npc.quest) {
    ctx.fillStyle = "#f0c040";
    ctx.font = "bold 20px 'Press Start 2P', monospace";
    ctx.textAlign = "center";
    ctx.fillText("!", px + 16, py - 18);
  } else if (npc.shop) {
    ctx.fillStyle = "#f0c040";
    ctx.font = "bold 16px 'Press Start 2P', monospace";
    ctx.textAlign = "center";
    ctx.fillText("$", px + 16, py - 18);
  }
}

// Item icons for inventory/hotbar
export function drawItemIcon(ctx, item, px, py, size = 32) {
  if (!item) return;
  const s = size / 32;
  const bg = "#00000000";
  ctx.fillStyle = bg;
  const iconMap = {
    gel: () => { ctx.fillStyle = "#7ac74f"; ctx.beginPath(); ctx.arc(px + 16 * s, py + 20 * s, 10 * s, 0, Math.PI * 2); ctx.fill(); },
    fang: () => { ctx.fillStyle = "#f4f4d4"; ctx.beginPath(); ctx.moveTo(px + 16 * s, py + 4 * s); ctx.lineTo(px + 22 * s, py + 26 * s); ctx.lineTo(px + 10 * s, py + 26 * s); ctx.fill(); },
    leather: () => { ctx.fillStyle = "#8b5a2b"; ctx.fillRect(px + 4 * s, py + 8 * s, 24 * s, 20 * s); },
    ear: () => { ctx.fillStyle = "#5e8b3a"; ctx.beginPath(); ctx.ellipse(px + 16 * s, py + 16 * s, 6 * s, 10 * s, 0, 0, Math.PI * 2); ctx.fill(); },
    wing: () => { ctx.fillStyle = "#4a4a4a"; ctx.fillRect(px + 4 * s, py + 12 * s, 24 * s, 8 * s); },
    stone: () => { ctx.fillStyle = "#7a7a7a"; ctx.fillRect(px + 6 * s, py + 10 * s, 20 * s, 16 * s); },
    shell: () => { ctx.fillStyle = "#d9622d"; ctx.beginPath(); ctx.arc(px + 16 * s, py + 20 * s, 10 * s, Math.PI, 0); ctx.fill(); },
    wood: () => { ctx.fillStyle = "#8b5a2b"; ctx.fillRect(px + 4 * s, py + 12 * s, 24 * s, 8 * s); ctx.fillStyle = "#5a3a20"; ctx.fillRect(px + 4 * s, py + 12 * s, 24 * s, 2 * s); },
    ore: () => { ctx.fillStyle = "#5a5a8a"; ctx.fillRect(px + 6 * s, py + 8 * s, 20 * s, 18 * s); ctx.fillStyle = "#8a8ab0"; ctx.fillRect(px + 8 * s, py + 10 * s, 6 * s, 4 * s); },
    fish: () => { ctx.fillStyle = "#5aa0d4"; ctx.beginPath(); ctx.ellipse(px + 14 * s, py + 16 * s, 10 * s, 6 * s, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillRect(px + 22 * s, py + 12 * s, 6 * s, 8 * s); },
    coin: () => { ctx.fillStyle = "#d4af37"; ctx.beginPath(); ctx.arc(px + 16 * s, py + 16 * s, 10 * s, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = "#8b7020"; ctx.font = `bold ${12 * s}px monospace`; ctx.textAlign = "center"; ctx.fillText("$", px + 16 * s, py + 20 * s); },
    sword_w: () => { ctx.fillStyle = "#8b5a2b"; ctx.fillRect(px + 14 * s, py + 4 * s, 4 * s, 20 * s); ctx.fillStyle = "#5a3a20"; ctx.fillRect(px + 10 * s, py + 22 * s, 12 * s, 4 * s); },
    sword_i: () => { ctx.fillStyle = "#c0c0c0"; ctx.fillRect(px + 14 * s, py + 2 * s, 4 * s, 20 * s); ctx.fillStyle = "#5a3a20"; ctx.fillRect(px + 10 * s, py + 20 * s, 12 * s, 4 * s); ctx.fillRect(px + 15 * s, py + 24 * s, 2 * s, 4 * s); },
    sword_s: () => { ctx.fillStyle = "#e0e0e8"; ctx.fillRect(px + 14 * s, py + 2 * s, 4 * s, 22 * s); ctx.fillStyle = "#d4af37"; ctx.fillRect(px + 10 * s, py + 20 * s, 12 * s, 4 * s); },
    armor_l: () => { ctx.fillStyle = "#8b5a2b"; ctx.fillRect(px + 6 * s, py + 6 * s, 20 * s, 20 * s); ctx.fillStyle = "#5a3a20"; ctx.fillRect(px + 14 * s, py + 6 * s, 4 * s, 20 * s); },
    armor_i: () => { ctx.fillStyle = "#8a8a8a"; ctx.fillRect(px + 6 * s, py + 6 * s, 20 * s, 20 * s); ctx.fillStyle = "#5a5a5a"; ctx.fillRect(px + 14 * s, py + 6 * s, 4 * s, 20 * s); },
    helm_l: () => { ctx.fillStyle = "#8b5a2b"; ctx.fillRect(px + 6 * s, py + 8 * s, 20 * s, 14 * s); ctx.fillRect(px + 8 * s, py + 4 * s, 16 * s, 6 * s); },
    helm_i: () => { ctx.fillStyle = "#8a8a8a"; ctx.fillRect(px + 6 * s, py + 8 * s, 20 * s, 14 * s); ctx.fillRect(px + 8 * s, py + 4 * s, 16 * s, 6 * s); },
    potion_r: () => { ctx.fillStyle = "#a63030"; ctx.fillRect(px + 10 * s, py + 12 * s, 12 * s, 14 * s); ctx.fillStyle = "#8b5a2b"; ctx.fillRect(px + 12 * s, py + 6 * s, 8 * s, 8 * s); },
    potion_b: () => { ctx.fillStyle = "#3a7ad4"; ctx.fillRect(px + 10 * s, py + 12 * s, 12 * s, 14 * s); ctx.fillStyle = "#8b5a2b"; ctx.fillRect(px + 12 * s, py + 6 * s, 8 * s, 8 * s); },
    scale: () => { ctx.fillStyle = "#c02020"; ctx.beginPath(); ctx.arc(px + 16 * s, py + 16 * s, 10 * s, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = "#801010"; ctx.fillRect(px + 12 * s, py + 12 * s, 8 * s, 8 * s); },
    sword_d: () => { ctx.fillStyle = "#c02020"; ctx.fillRect(px + 14 * s, py + 2 * s, 4 * s, 22 * s); ctx.fillStyle = "#f0c040"; ctx.fillRect(px + 10 * s, py + 20 * s, 12 * s, 4 * s); ctx.fillStyle = "#fff"; ctx.fillRect(px + 15 * s, py + 4 * s, 2 * s, 8 * s); },
    armor_d: () => { ctx.fillStyle = "#c02020"; ctx.fillRect(px + 6 * s, py + 6 * s, 20 * s, 20 * s); ctx.fillStyle = "#801010"; ctx.fillRect(px + 14 * s, py + 6 * s, 4 * s, 20 * s); ctx.fillStyle = "#f0c040"; ctx.fillRect(px + 12 * s, py + 12 * s, 8 * s, 4 * s); },
    shield_w: () => { ctx.fillStyle = "#8b5a2b"; ctx.beginPath(); ctx.moveTo(px + 16 * s, py + 4 * s); ctx.lineTo(px + 26 * s, py + 12 * s); ctx.lineTo(px + 16 * s, py + 28 * s); ctx.lineTo(px + 6 * s, py + 12 * s); ctx.closePath(); ctx.fill(); ctx.fillStyle = "#5a3a20"; ctx.fillRect(px + 14 * s, py + 12 * s, 4 * s, 10 * s); },
    shield_i: () => { ctx.fillStyle = "#a0a0b0"; ctx.beginPath(); ctx.moveTo(px + 16 * s, py + 4 * s); ctx.lineTo(px + 26 * s, py + 12 * s); ctx.lineTo(px + 16 * s, py + 28 * s); ctx.lineTo(px + 6 * s, py + 12 * s); ctx.closePath(); ctx.fill(); ctx.fillStyle = "#5a5a6a"; ctx.fillRect(px + 14 * s, py + 12 * s, 4 * s, 10 * s); },
    bow_s: () => { ctx.strokeStyle = "#8b5a2b"; ctx.lineWidth = 3 * s; ctx.beginPath(); ctx.arc(px + 20 * s, py + 16 * s, 12 * s, Math.PI * 0.5, Math.PI * 1.5); ctx.stroke(); ctx.strokeStyle = "#f4e4bc"; ctx.lineWidth = 1 * s; ctx.beginPath(); ctx.moveTo(px + 20 * s, py + 4 * s); ctx.lineTo(px + 20 * s, py + 28 * s); ctx.stroke(); },
    bow_l: () => { ctx.strokeStyle = "#5a3a20"; ctx.lineWidth = 4 * s; ctx.beginPath(); ctx.arc(px + 22 * s, py + 16 * s, 14 * s, Math.PI * 0.5, Math.PI * 1.5); ctx.stroke(); ctx.strokeStyle = "#f4e4bc"; ctx.lineWidth = 1 * s; ctx.beginPath(); ctx.moveTo(px + 22 * s, py + 2 * s); ctx.lineTo(px + 22 * s, py + 30 * s); ctx.stroke(); },
    seed: () => { ctx.fillStyle = "#8b6f3a"; ctx.beginPath(); ctx.ellipse(px + 16 * s, py + 18 * s, 6 * s, 8 * s, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = "#5a4a2a"; ctx.fillRect(px + 14 * s, py + 12 * s, 4 * s, 4 * s); },
    wheat: () => { ctx.fillStyle = "#d4b04f"; ctx.fillRect(px + 12 * s, py + 4 * s, 8 * s, 22 * s); ctx.fillStyle = "#f0d070"; for (let i = 0; i < 4; i++) { ctx.fillRect(px + 10 * s, py + (6 + i * 5) * s, 12 * s, 3 * s); } },
    carrot: () => { ctx.fillStyle = "#e07030"; ctx.beginPath(); ctx.moveTo(px + 16 * s, py + 28 * s); ctx.lineTo(px + 8 * s, py + 8 * s); ctx.lineTo(px + 24 * s, py + 8 * s); ctx.closePath(); ctx.fill(); ctx.fillStyle = "#3a7a2a"; ctx.fillRect(px + 12 * s, py + 2 * s, 8 * s, 6 * s); },
  };
  const fn = iconMap[item.icon];
  if (fn) fn();
  else {
    ctx.fillStyle = "#8b5a2b";
    ctx.fillRect(px + 4 * s, py + 4 * s, 24 * s, 24 * s);
  }
}
