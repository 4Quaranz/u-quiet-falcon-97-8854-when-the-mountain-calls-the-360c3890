// Screenshot scenes: each one plays the real rules forward from a fresh
// world for a fixed script of waypoints, steered by a small autopilot that
// re-plans with BFS every turn — so every frame is what a short game really
// looks like, and the same seed always gives the same frame.
//
//   cover     — walk to the signpost in Region 2 and read the true clue
//   encounter — walk into the wolf ground of Region 4 and let the pack close in
//   return    — finish the quest, then stand at the rockfall that barred the road back
//   end       — the whole run: gear, both gates, relic, and the walk home
import { MAP_H, MAP_W, TILE, regionCenter } from './world.js';
import {
  PHASE, brandish, eatHerb, move, playerCanEnter, start, wait as gameWait,
} from './game.js';

const MAX_TURNS_PER_SHOT = 900;

/**
 * Cheapest path from `from` to `to` over tiles the player can use (Dijkstra).
 * Cost is 1 a step, +2 to fight through a beast or break a boulder, and +1
 * for every beast standing next to the step — a mild preference to skirt a
 * pack, never a long detour (wolves hunt, so a detour only buys more bites).
 */
export function findPath(game, from, to) {
  const { world } = game;
  const key = (x, y) => `${x},${y}`;
  const dist = new Map([[key(from.x, from.y), 0]]);
  const prev = new Map();
  const heap = new MinHeap();
  heap.push(0, { x: from.x, y: from.y });
  const isTarget = (x, y) => x === to.x && y === to.y;
  while (heap.size > 0) {
    const cur = heap.pop();
    const curCost = dist.get(key(cur.x, cur.y));
    if (isTarget(cur.x, cur.y)) {
      const path = [];
      let k = key(cur.x, cur.y);
      while (k !== key(from.x, from.y)) {
        const [x, y] = k.split(',').map(Number);
        path.unshift({ x, y });
        k = prev.get(k);
      }
      return path;
    }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (nx < 0 || ny < 0 || nx >= MAP_W || ny >= MAP_H) continue;
      if (!steppable(game, nx, ny)) continue;
      // No corner-cutting through two walls on a diagonal.
      if (dx !== 0 && dy !== 0) {
        if (!playerCanEnter(game, cur.x + dx, cur.y) || !playerCanEnter(game, cur.x, cur.y + dy)) continue;
      }
      let stepCost = 1;
      const t = world.tiles[ny][nx];
      if (t === TILE.BOULDER) stepCost += 2;
      const foe = occupantAt(game, nx, ny);
      if (foe) stepCost += 2;
      stepCost += 1 * foesAdjacentTo(game, nx, ny);
      const nextCost = curCost + stepCost;
      const nk = key(nx, ny);
      if (nextCost < (dist.get(nk) ?? Infinity)) {
        dist.set(nk, nextCost);
        prev.set(nk, key(cur.x, cur.y));
        heap.push(nextCost, { x: nx, y: ny });
      }
    }
  }
  return null;
}

/** The beast standing on (x, y), if any. */
function occupantAt(game, x, y) {
  const { world } = game;
  for (const e of world.enemies) if (e.x === x && e.y === y) return e;
  if (world.beast && world.beast.x === x && world.beast.y === y) return world.beast;
  return null;
}

/** How many beasts stand next to (x, y). */
function foesAdjacentTo(game, x, y) {
  const { world } = game;
  let n = 0;
  for (const e of world.enemies) {
    if (Math.abs(e.x - x) + Math.abs(e.y - y) === 1) n += 1;
  }
  if (world.beast && Math.abs(world.beast.x - x) + Math.abs(world.beast.y - y) === 1) n += 1;
  return n;
}

/** A minimal binary heap of [cost, tile] pairs. */
class MinHeap {
  constructor() {
    this.items = [];
  }

  get size() {
    return this.items.length;
  }

  push(cost, value) {
    this.items.push({ cost, value });
    let i = this.items.length - 1;
    while (i > 0) {
      const parent = Math.floor((i - 1) / 2);
      if (this.items[parent].cost <= this.items[i].cost) break;
      [this.items[parent], this.items[i]] = [this.items[i], this.items[parent]];
      i = parent;
    }
  }

  pop() {
    const top = this.items[0].value;
    const last = this.items.pop();
    if (this.items.length > 0) {
      this.items[0] = last;
      let i = 0;
      for (;;) {
        const left = 2 * i + 1;
        const right = 2 * i + 2;
        let smallest = i;
        if (left < this.items.length && this.items[left].cost < this.items[smallest].cost) smallest = left;
        if (right < this.items.length && this.items[right].cost < this.items[smallest].cost) smallest = right;
        if (smallest === i) break;
        [this.items[smallest], this.items[i]] = [this.items[i], this.items[smallest]];
        i = smallest;
      }
    }
    return top;
  }
}

function walkableTile(game, t) {
  if (t === TILE.WALL || t === TILE.TREE || t === TILE.PEAK) return false;
  if (t === TILE.CHASM) return game.gear.rope || game.returned;
  if (t === TILE.BOULDER) return game.gear.pick;
  return true;
}

/** A tile the autopilot may step (or fight, or break) onto. */
function steppable(game, x, y) {
  const t = game.world.tiles[y][x];
  if (t === TILE.BOULDER) return game.gear.pick;
  if (t === TILE.CHASM) return game.gear.rope || game.returned;
  if (!walkableTile(game, t)) return false;
  return true;
}

/** Enemies within `n` tiles of the player. */
function nearFoes(game, n) {
  const { player, world } = game;
  const foes = world.enemies.filter(
    (e) => Math.abs(e.x - player.x) + Math.abs(e.y - player.y) <= n,
  );
  if (world.beast && Math.abs(world.beast.x - player.x) + Math.abs(world.beast.y - player.y) <= n) {
    foes.push(world.beast);
  }
  return foes;
}

/**
 * One autopilot turn toward `target`: heal or scatter first when pressed,
 * then step along the re-planned path (a bump on the way is an attack, a
 * bump on a boulder with the pick breaks it). `opts.brandish === false`
 * presses on without scattering — for staging an encounter, not fleeing it.
 */
function autopilotTurn(game, target, opts = {}) {
  if (game.phase !== PHASE.PLAY) return false;
  if (game.player.hp <= 12 && game.gear.herbs > 0) {
    eatHerb(game);
    return true;
  }
  const adjacent = nearFoes(game, 1).length;
  if (opts.brandish !== false && (adjacent >= 2 || (adjacent === 1 && game.player.hp <= 16))) {
    brandish(game);
    return true;
  }
  const path = findPath(game, game.player, target);
  if (!path || path.length === 0) return false;
  const next = path[0];
  const dx = Math.sign(next.x - game.player.x);
  const dy = Math.sign(next.y - game.player.y);
  const dir = dx === 1 && dy === 0 ? 'right'
    : dx === -1 && dy === 0 ? 'left'
      : dx === 0 && dy === 1 ? 'down'
        : dx === 0 && dy === -1 ? 'up'
          : dx === 1 && dy === 1 ? 'downRight'
            : dx === 1 && dy === -1 ? 'upRight'
              : dx === -1 && dy === 1 ? 'downLeft' : 'upLeft';
  move(game, dir);
  return true;
}

/** Walk the waypoint list in order; stop early if the run ends. */
function walkWaypoints(game, waypoints, opts = {}) {
  for (const target of waypoints) {
    let guard = 0;
    while (game.phase === PHASE.PLAY && guard < MAX_TURNS_PER_SHOT) {
      guard += 1;
      if (game.player.x === target.x && game.player.y === target.y) break;
      if (!autopilotTurn(game, target, opts)) break;
    }
    if (game.phase !== PHASE.PLAY) break;
  }
}

/** Wait in place until `cond` holds, or `max` turns pass. */
function waitUntil(game, cond, max) {
  let n = 0;
  while (game.phase === PHASE.PLAY && n < max && !cond()) {
    n += 1;
    if (game.player.hp <= 12 && game.gear.herbs > 0) eatHerb(game);
    else if (nearFoes(game, 1).length >= 2) brandish(game);
    else gameWait(game); // hold ground: the pack comes to you
  }
}

/** Nearest tile to (x, y) the player can stand on (the tile itself first). */
export function nearestStandableTile(game, x, y) {
  const key = (ax, ay) => `${ax},${ay}`;
  const seen = new Set([key(x, y)]);
  const queue = [{ x, y }];
  while (queue.length > 0) {
    const cur = queue.shift();
    if (playerCanEnter(game, cur.x, cur.y)) return cur;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (nx < 0 || ny < 0 || nx >= MAP_W || ny >= MAP_H || seen.has(key(nx, ny))) continue;
      seen.add(key(nx, ny));
      queue.push({ x: nx, y: ny });
    }
  }
  return { x, y };
}

/**
 * Set `game` (already started) to the named scene and return the phase the
 * screenshot should show. Any other name stages the cover.
 */
export function stageShot(name, game) {
  start(game);
  const { world } = game;
  if (name === 'encounter') {
    // Wolf Hollow (Region 6): open ground beside its 1-wide pass from Pick
    // Hollow — the pack closes in here, and the pass is the choice.
    // Herbs first: the walk crosses wolf ground.
    const hollow = nearestStandableTile(game, 58, 19);
    walkWaypoints(game, [world.sign, world.herbs[0], hollow]);
    // Close with the pack: step up to the nearest wolf, then to the next —
    // pressing on without scattering, so the frame shows the pack together.
    const closeWith = (wolf, other) => {
      if (!wolf || game.phase !== PHASE.PLAY) return;
      const spots = [[1, 0], [-1, 0], [0, 1], [0, -1]]
        .map(([dx, dy]) => ({ x: wolf.x + dx, y: wolf.y + dy }))
        .filter((p) => playerCanEnter(game, p.x, p.y));
      if (other) {
        spots.sort((a, b) => (Math.abs(a.x - other.x) + Math.abs(a.y - other.y))
          - (Math.abs(b.x - other.x) + Math.abs(b.y - other.y)));
      }
      if (spots.length > 0) walkWaypoints(game, [spots[0]], { brandish: false });
    };
    const wolves = world.enemies
      .filter((e) => e.kind === 'wolf')
      .sort((a, b) => (Math.abs(a.x - game.player.x) + Math.abs(a.y - game.player.y))
        - (Math.abs(b.x - game.player.x) + Math.abs(b.y - game.player.y)));
    closeWith(wolves[0], wolves[1]);
    closeWith(wolves[1], wolves[0]);
    // A short wait for the pack to settle around the player — no more.
    waitUntil(game, () => nearFoes(game, 1).length >= 2, 4);
    return { phase: game.phase };
  }
  if (name === 'return') {
    walkWaypoints(game, [world.sign, world.herbs[0], world.pick, world.rope, world.boulderGate, world.relic]);
    // Stand just inside Wolf Hollow at the rockfall that barred the road back.
    const pass = world.passes['1,1>2,1'];
    if (pass && game.phase === PHASE.PLAY) {
      const atFall = nearestStandableTile(game, pass.x, pass.y + 1);
      walkWaypoints(game, [atFall]);
    }
    return { phase: game.phase };
  }
  if (name === 'end') {
    const herb6 = world.herbs[1];
    // Home by the changed pass: break the rockfall with the pick and come
    // back through Pick Hollow — the Den's three wolves make the long road
    // a worse bet, and the pick earns its keep twice.
    const rockfall = world.passes['1,1>2,1'];
    walkWaypoints(game, [world.sign, world.herbs[0], world.pick, world.rope, world.boulderGate, herb6, world.relic, rockfall, world.camp]);
    return { phase: game.phase };
  }
  // cover
  walkWaypoints(game, [world.sign]);
  return { phase: game.phase };
}

export { regionCenter };
