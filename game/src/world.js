// The mountain: nine seeded regions, one pass, one quest.
// Layout: regions 1..9 in a 3x3 grid. Each region is 24x12 tiles; a single
// wall column/row separates neighbours, pierced by one 1-wide pass gap.
// The pass IS the tactic: a gap is the only place one adventurer can hold
// against a pack.
//
//   1 Base Camp   2 Signpost Ridge  3 Rope Crag
//   4 The Chasm   5 Pick Hollow     6 Wolf Hollow
//   7 Eagle Roost 8 The Den         9 The Summit
import { makeRng, randInt } from './random.js';

export const REGION_W = 24;
export const REGION_H = 12;
export const MAP_W = 3 * REGION_W + 2; // 74
export const MAP_H = 3 * REGION_H + 2; // 38

export const TILE = {
  WALL: '#',
  FLOOR: '.',
  TREE: 'T',
  PEAK: '^',
  CHASM: '~',
  BOULDER: 'O',
  ICE: '-', // the frozen chasm, after the pass changes
  CAMP: 'H',
  SIGN: '?',
  ROPE: '=',
  PICK: '/',
  HERB: '+',
  RELIC: '%',
  SHRINE: 'o',
  SHRINE_LIT: '*',
};

export const REGION_NAMES = [
  'Base Camp', 'Signpost Ridge', 'Rope Crag',
  'The Chasm', 'Pick Hollow', 'Wolf Hollow',
  "Eagle's Roost", 'The Den', 'The Summit',
];

export const QUESTS = ['relic', 'curse', 'beast'];

export const QUEST_TEXT = {
  relic: 'Recover the Sun Relic from the Summit (Region 9), then return to Base Camp.',
  curse: 'Break the curse: light the three shrine stones (Regions 5, 7, 9) with your torch, then return to Base Camp.',
  beast: 'Drive out the beast of the Summit (Region 9) — defeat it, or drive it off with your torch — then return to Base Camp.',
};

export const CLUE_TEXT = {
  relic: "Old climber's note: 'The Sun Relic waits on the Summit. The short road east is barred by a boulder — bring a pick from Pick Hollow — or cross the Chasm with a rope from Rope Crag.'",
  curse: "Old climber's note: 'Three shrine stones hold the curse: Pick Hollow, Eagle's Roost, the Summit. Only torchlight wakes them. Mind the wolves in the Den.'",
  beast: "Old climber's note: 'The beast nests on the Summit. It fears fire — brandish your torch twice at close range, or fight it head-on. Come back by the long road if the pass falls.'",
};

/** Region (cx, cy) origin in tile coords. */
export function regionOrigin(cx, cy) {
  return { x: cx * (REGION_W + 1), y: cy * (REGION_H + 1) };
}

/** Region number (1..9) of a tile, or 0 outside the mountain. */
export function regionOf(x, y) {
  if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) return 0;
  const cx = Math.floor(x / (REGION_W + 1));
  const cy = Math.floor(y / (REGION_H + 1));
  if (x % (REGION_W + 1) === REGION_W || y % (REGION_H + 1) === REGION_H) return 0;
  return cy * 3 + cx + 1;
}

export function regionCenter(n) {
  const cx = (n - 1) % 3;
  const cy = Math.floor((n - 1) / 3);
  const o = regionOrigin(cx, cy);
  return { x: o.x + Math.floor(REGION_W / 2), y: o.y + Math.floor(REGION_H / 2) };
}

/**
 * Build the mountain for `seed`. Returns the world: tiles (array of rows of
 * chars), items, enemies, quest, clue, and the named places the game and the
 * screenshot autopilot steer by.
 */
export function buildWorld(seed) {
  const rng = makeRng(seed);
  const quest = QUESTS[seed % 3];

  // Retry the scatter until every key place is reachable (gearless routes
  // to the rope, the pick and the Summit must exist by design).
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const world = buildOnce(makeRng(seed * 31 + attempt * 7 + 1), quest, seed);
    if (worldReachable(world)) return world;
  }
  // Extremely unlikely fallback: a bare mountain with no scatter at all.
  return buildOnce(makeRng(seed * 31 + 99991), quest, seed, true);
}

function buildOnce(rng, quest, seed, bare = false) {
  const tiles = [];
  for (let y = 0; y < MAP_H; y += 1) {
    tiles.push(new Array(MAP_W).fill(TILE.FLOOR));
  }
  const set = (x, y, ch) => { tiles[y][x] = ch; };
  const at = (x, y) => tiles[y][x];

  // Outer wall.
  for (let x = 0; x < MAP_W; x += 1) { set(x, 0, TILE.WALL); set(x, MAP_H - 1, TILE.WALL); }
  for (let y = 0; y < MAP_H; y += 1) { set(0, y, TILE.WALL); set(MAP_W - 1, y, TILE.WALL); }
  // Separator walls between regions.
  for (let y = 1; y < MAP_H - 1; y += 1) { set(REGION_W, y, TILE.WALL); set(2 * REGION_W + 1, y, TILE.WALL); }
  for (let x = 1; x < MAP_W - 1; x += 1) { set(x, REGION_H, TILE.WALL); set(x, 2 * REGION_H + 1, TILE.WALL); }

  // One 1-wide pass gap per neighbouring pair. The gap row/column is seeded.
  const passes = {};
  const gapRow = (cy) => regionOrigin(0, cy).y + 2 + randInt(rng, 0, REGION_H - 5);
  const gapCol = (cx) => regionOrigin(cx, 0).x + 2 + randInt(rng, 0, REGION_W - 5);
  const hGap = (cx, cy, row) => { set(cx * (REGION_W + 1) + REGION_W, row, TILE.FLOOR); passes[`${cx},${cy}>${cx + 1},${cy}`] = { x: cx * (REGION_W + 1) + REGION_W, y: row }; };
  const vGap = (cx, cy, col) => { set(col, cy * (REGION_H + 1) + REGION_H, TILE.FLOOR); passes[`${cx},${cy}>${cx},${cy + 1}`] = { x: col, y: cy * (REGION_H + 1) + REGION_H }; };
  for (let cy = 0; cy < 3; cy += 1) {
    hGap(0, cy, gapRow(cy));
    hGap(1, cy, gapRow(cy));
  }
  for (let cx = 0; cx < 3; cx += 1) {
    vGap(cx, 0, gapCol(cx));
    vGap(cx, 1, gapCol(cx));
  }

  // The Chasm (region 4): a vertical band of open chasm the rope crosses.
  // It splits region 4 in two: west (from Base Camp / Eagle's Roost) and
  // east (to Pick Hollow). No bridge: the rope IS the way across.
  const r4 = regionOrigin(0, 1);
  const chasmX = [r4.x + 11, r4.x + 12];
  const chasmTiles = [];
  for (const x of chasmX) {
    for (let y = r4.y; y < r4.y + REGION_H; y += 1) {
      set(x, y, TILE.CHASM);
      chasmTiles.push({ x, y });
    }
  }

  // The boulder gate: the pass from Rope Crag (3) down to Wolf Hollow (6)
  // is barred by a boulder. Only the pick from Pick Hollow breaks it.
  const gate = passes['2,0>2,1'];
  set(gate.x, gate.y, TILE.BOULDER);
  const boulderGate = { x: gate.x, y: gate.y };

  // Scatter: pines and peaks, kept off passes, the chasm, the gate and the
  // named places (checked again by the reachability retry).
  const reserved = new Set();
  const reserve = (x, y) => reserved.add(`${x},${y}`);
  for (const p of Object.values(passes)) reserve(p.x, p.y);
  for (const t of chasmTiles) reserve(t.x, t.y);
  reserve(boulderGate.x, boulderGate.y);
  const scatter = (region, count, ch) => {
    const o = regionOrigin((region - 1) % 3, Math.floor((region - 1) / 3));
    let placed = 0;
    let guard = 0;
    while (placed < count && guard < 300) {
      guard += 1;
      const x = o.x + randInt(rng, 1, REGION_W - 2);
      const y = o.y + randInt(rng, 1, REGION_H - 2);
      if (at(x, y) !== TILE.FLOOR || reserved.has(`${x},${y}`)) continue;
      set(x, y, ch);
      reserve(x, y);
      placed += 1;
    }
  };
  if (!bare) {
    for (let n = 1; n <= 9; n += 1) {
      scatter(n, 7, TILE.TREE);
      scatter(n, 3, TILE.PEAK);
    }
    // A few loose boulders to break with the pick (optional shortcuts).
    scatter(5, 2, TILE.BOULDER);
    scatter(8, 2, TILE.BOULDER);
  }

  // Named places.
  const camp = regionCenter(1);
  set(camp.x, camp.y, TILE.CAMP);
  const sign = { x: regionOrigin(1, 0).x + 12, y: regionOrigin(1, 0).y + 6 };
  set(sign.x, sign.y, TILE.SIGN);
  const rope = { x: regionOrigin(2, 0).x + 6, y: regionOrigin(2, 0).y + 4 };
  set(rope.x, rope.y, TILE.ROPE);
  const pickSpot = { x: regionOrigin(1, 1).x + 17, y: regionOrigin(1, 1).y + 7 };
  set(pickSpot.x, pickSpot.y, TILE.PICK);
  const herbs = [
    { x: regionOrigin(1, 0).x + 19, y: regionOrigin(1, 0).y + 9 },
    { x: regionOrigin(2, 1).x + 5, y: regionOrigin(2, 1).y + 3 },
    { x: regionOrigin(1, 2).x + 11, y: regionOrigin(1, 2).y + 8 },
  ];
  for (const h of herbs) set(h.x, h.y, TILE.HERB);

  // Quest target in the Summit (region 9).
  const summit = regionCenter(9);
  let relic = null;
  let shrines = [];
  let beast = null;
  if (quest === 'relic') {
    relic = { x: summit.x + 4, y: summit.y - 2 };
    set(relic.x, relic.y, TILE.RELIC);
  } else if (quest === 'curse') {
    shrines = [
      { x: regionOrigin(1, 1).x + 5, y: regionOrigin(1, 1).y + 3, lit: false },
      { x: regionOrigin(0, 2).x + 18, y: regionOrigin(0, 2).y + 5, lit: false },
      { x: summit.x - 3, y: summit.y + 2, lit: false },
    ];
    for (const s of shrines) set(s.x, s.y, TILE.SHRINE);
  } else {
    beast = { x: summit.x + 2, y: summit.y, hp: 30, maxHp: 30, driven: 0 };
    set(beast.x, beast.y, 'B');
  }

  // Beasts: wolves hunt in packs; eagles own the Roost.
  const enemies = [];
  const placeEnemy = (region, kind, hp, dmg, count, sense) => {
    const o = regionOrigin((region - 1) % 3, Math.floor((region - 1) / 3));
    let placed = 0;
    let guard = 0;
    while (placed < count && guard < 400) {
      guard += 1;
      const x = o.x + randInt(rng, 1, REGION_W - 2);
      const y = o.y + randInt(rng, 1, REGION_H - 2);
      if (at(x, y) !== TILE.FLOOR || reserved.has(`${x},${y}`)) continue;
      if (kind === 'wolf' && x >= chasmX[0] && x <= chasmX[1]) continue;
      enemies.push({ kind, x, y, hp, maxHp: hp, dmg, sense, glyph: kind === 'wolf' ? 'w' : 'e' });
      reserve(x, y);
      placed += 1;
    }
  };
  placeEnemy(4, 'wolf', 8, 3, 2, 7);
  placeEnemy(6, 'wolf', 8, 3, 2, 7);
  placeEnemy(8, 'wolf', 8, 3, 3, 7);
  placeEnemy(7, 'eagle', 6, 3, 2, 8);

  // Player starts at the camp.
  const playerStart = { x: camp.x, y: camp.y + 1 };

  return {
    tiles, quest, camp, sign, rope, pick: pickSpot, herbs,
    relic, shrines, beast, enemies, chasmTiles, boulderGate, passes,
    playerStart, seed,
  };
}

/** Tiles the player can ever stand on, ignoring gear (rope / pick routes). */
export function potentialWalkable(world, x, y) {
  if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) return false;
  const t = world.tiles[y][x];
  return t !== TILE.WALL && t !== TILE.TREE && t !== TILE.PEAK;
}

/** True when every key place is reachable from the camp on the potential map. */
export function worldReachable(world) {
  const keys = [world.sign, world.rope, world.pick, regionCenter(9), regionCenter(5), regionCenter(7)];
  const seen = new Set();
  const queue = [{ x: world.playerStart.x, y: world.playerStart.y }];
  seen.add(`${world.playerStart.x},${world.playerStart.y}`);
  while (queue.length > 0) {
    const cur = queue.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      const key = `${nx},${ny}`;
      if (seen.has(key) || !potentialWalkable(world, nx, ny)) continue;
      seen.add(key);
      queue.push({ x: nx, y: ny });
    }
  }
  return keys.every((k) => seen.has(`${k.x},${k.y}`));
}
