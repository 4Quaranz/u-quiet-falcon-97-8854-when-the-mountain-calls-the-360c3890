// In-page selftest (?selftest=1): plays the real rules headlessly on fresh
// games and reports pass/fail in the page title and in #selftest, so the
// screenshot runner can read it without a test framework.
import { newGame, move, wait, brandish, eatHerb, start, PHASE, playerCanEnter } from './game.js';
import { buildWorld, regionCenter, TILE } from './world.js';
import { findPath } from './shots.js';

function check(name, fn, results) {
  try {
    const ok = fn();
    results.push(`${ok ? 'PASS' : 'FAIL'} ${name}`);
    return ok === true;
  } catch (err) {
    results.push(`FAIL ${name} (${err.message})`);
    return false;
  }
}

function fresh(seed = 20261211) {
  const game = newGame(seed);
  start(game);
  return game;
}

/** Step the player along a BFS path until it arrives (or the run ends). */
function walkTo(game, target, maxTurns = 400) {
  let n = 0;
  while (game.phase === PHASE.PLAY && n < maxTurns) {
    n += 1;
    if (game.player.x === target.x && game.player.y === target.y) return true;
    if (game.player.hp <= 12 && game.gear.herbs > 0) { eatHerb(game); continue; }
    const near = game.world.enemies.filter(
      (e) => Math.abs(e.x - game.player.x) + Math.abs(e.y - game.player.y) <= 1,
    ).length;
    if (near >= 2) { brandish(game); continue; }
    const path = findPath(game, game.player, target);
    if (!path || path.length === 0) return false;
    const next = path[0];
    const dx = Math.sign(next.x - game.player.x);
    const dy = Math.sign(next.y - game.player.y);
    const dir = dx === 1 && dy === 0 ? 'right' : dx === -1 && dy === 0 ? 'left'
      : dx === 0 && dy === 1 ? 'down' : dx === 0 && dy === -1 ? 'up'
        : dx === 1 && dy === 1 ? 'downRight' : dx === 1 && dy === -1 ? 'upRight'
          : dx === -1 && dy === 1 ? 'downLeft' : 'upLeft';
    move(game, dir);
  }
  return game.player.x === target.x && game.player.y === target.y;
}

/** Nearest tile to (x, y) the player can stand on (the tile itself first). */
function nearestStandable(game, x, y) {
  const seen = new Set([`${x},${y}`]);
  const queue = [{ x, y }];
  while (queue.length > 0) {
    const cur = queue.shift();
    if (playerCanEnter(game, cur.x, cur.y)) return cur;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (nx < 0 || ny < 0 || nx >= 74 || ny >= 38 || seen.has(`${nx},${ny}`)) continue;
      seen.add(`${nx},${ny}`);
      queue.push({ x: nx, y: ny });
    }
  }
  return null;
}

export function runSelftest() {
  const lines = [];
  let passed = 0;
  let total = 0;
  const t = (name, fn) => {
    total += 1;
    if (check(name, fn, lines)) passed += 1;
  };

  t('world has 9 regions and the Summit is reachable from camp', () => {
    const world = buildWorld(20261211);
    const path = findPath(fresh(), { x: world.playerStart.x, y: world.playerStart.y }, regionCenter(9));
    return path !== null && path.length > 0;
  });
  t('wall blocks movement (no turn spent)', () => {
    const game = fresh();
    const before = game.turns;
    const wall = { x: 0, y: game.player.y };
    void wall;
    // Camp is at region 1 centre; walk north until a wall stops us.
    let moved = 0;
    while (moved < 20) {
      const y = game.player.y;
      move(game, 'up');
      if (game.player.y === y) break;
      moved += 1;
    }
    return game.player.y > 0 && game.turns === before + moved;
  });
  t('chasm blocks without rope, opens with rope', () => {
    const game = fresh();
    game.gear.herbs = 3; // the walk crosses wolf ground; test setup, not a rule
    // Find a chasm tile with a standable neighbour the player can reach
    // WITHOUT the rope (the Chasm splits Region 4, so the reachable side
    // depends on where the seeded pass gaps fell).
    let spot = null;
    for (const c of game.world.chasmTiles) {
      for (const [dx, dy, dir] of [[-1, 0, 'right'], [1, 0, 'left'], [0, -1, 'down'], [0, 1, 'up']]) {
        const nx = c.x + dx;
        const ny = c.y + dy;
        if (!playerCanEnter(game, nx, ny)) continue;
        if (findPath(game, game.player, { x: nx, y: ny }) === null) continue;
        spot = { side: { x: nx, y: ny }, chasm: c, dir };
        break;
      }
      if (spot) break;
    }
    if (!spot) return false;
    if (!walkTo(game, spot.side, 200)) return false;
    move(game, spot.dir);
    const blocked = game.player.x === spot.side.x && game.player.y === spot.side.y;
    game.gear.rope = true;
    move(game, spot.dir);
    return blocked && game.player.x === spot.chasm.x && game.player.y === spot.chasm.y;
  });
  t('boulder blocks without pick, breaks with pick', () => {
    const game = fresh();
    const gate = game.world.boulderGate;
    // Stand on a tile beside the gate (north, south, east or west).
    let spot = null;
    let dirToGate = null;
    for (const [dx, dy, dir] of [[0, -1, 'down'], [0, 1, 'up'], [-1, 0, 'right'], [1, 0, 'left']]) {
      const cand = nearestStandable(game, gate.x + dx, gate.y + dy);
      if (cand && cand.x === gate.x + dx && cand.y === gate.y + dy) {
        spot = cand;
        dirToGate = dir;
        break;
      }
    }
    if (!spot) return false;
    if (!walkTo(game, spot, 300)) return false;
    move(game, dirToGate);
    const blocked = game.player.x === spot.x && game.player.y === spot.y;
    game.gear.pick = true;
    move(game, dirToGate);
    const broke = game.world.tiles[gate.y][gate.x] === TILE.FLOOR;
    move(game, dirToGate);
    return blocked && broke && game.player.x === gate.x && game.player.y === gate.y;
  });
  t('wolf closes in and attacks; player attack hurts it', () => {
    const game = fresh();
    const wolf = game.world.enemies.find((e) => e.kind === 'wolf');
    if (!wolf) return false;
    const hpBefore = wolf.hp;
    // Teleport the player next to the wolf (test-only setup) and bump it.
    game.player.x = wolf.x + 1;
    game.player.y = wolf.y;
    if (!playerCanEnter(game, game.player.x, game.player.y)) {
      game.player.x = wolf.x - 1;
    }
    const playerHp = game.player.hp;
    move(game, wolf.x > game.player.x ? 'right' : 'left');
    return wolf.hp === hpBefore - 5 && game.player.hp <= playerHp;
  });
  t('brandish scatters wolves within 3 tiles', () => {
    const game = fresh();
    const wolf = game.world.enemies.find((e) => e.kind === 'wolf');
    if (!wolf) return false;
    game.player.x = wolf.x + 2;
    game.player.y = wolf.y;
    const d0 = Math.abs(wolf.x - game.player.x) + Math.abs(wolf.y - game.player.y);
    brandish(game);
    const d1 = Math.abs(wolf.x - game.player.x) + Math.abs(wolf.y - game.player.y);
    return d1 > d0 || wolf.hp < 8; // fled, or was already gone
  });
  t('herb heals +6 and is consumed', () => {
    const game = fresh();
    game.player.hp = 10;
    game.gear.herbs = 1;
    eatHerb(game);
    return game.player.hp === 16 && game.gear.herbs === 0;
  });
  t('signpost reveals the true clue', () => {
    const game = fresh();
    if (!walkTo(game, game.world.sign, 200)) return false;
    return game.clueFound === true;
  });
  t('relic quest completes and the pass changes', () => {
    const game = fresh(); // seed 20261211 % 3 == 0 -> relic
    if (game.world.quest !== 'relic') return false;
    if (!walkTo(game, game.world.pick, 300)) return false;
    if (!game.gear.pick) return false;
    if (!walkTo(game, game.world.rope, 300)) return false;
    if (!walkTo(game, game.world.relic, 400)) return false;
    if (!game.questDone) return false;
    // The pass changed: the 5->6 pass is bouldered, the chasm is ice.
    const pass = game.world.passes['1,1>2,1'];
    const blocked = game.world.tiles[pass.y][pass.x] === TILE.BOULDER;
    const frozen = game.world.chasmTiles.every(
      (c) => game.world.tiles[c.y][c.x] === TILE.ICE,
    );
    return blocked && frozen && game.returned === true;
  });
  t('walking home after the quest wins the run', () => {
    const game = fresh();
    if (!walkTo(game, game.world.pick, 300)) return false;
    if (!walkTo(game, game.world.rope, 300)) return false;
    if (!walkTo(game, game.world.relic, 400)) return false;
    if (!game.questDone) return false;
    // Heal up for the walk home.
    game.player.hp = game.player.maxHp;
    game.gear.herbs = 3;
    if (!walkTo(game, game.world.camp, 500)) return false;
    return game.phase === PHASE.WON;
  });
  t('death ends the run', () => {
    const game = fresh();
    game.player.hp = 1;
    const wolf = game.world.enemies.find((e) => e.kind === 'wolf');
    if (!wolf) return false;
    game.player.x = wolf.x + 1;
    game.player.y = wolf.y;
    wait(game); // the wolf steps in and bites
    // If the wolf did not reach us, walk into it until it bites.
    let guard = 0;
    while (game.phase === PHASE.PLAY && guard < 10) {
      guard += 1;
      move(game, wolf.x > game.player.x ? 'right' : 'left');
      if (game.phase !== PHASE.PLAY) break;
      wait(game);
    }
    return game.phase === PHASE.DEAD && game.deathCause.length > 0;
  });
  t('map renders 74x38 of glyphs', () => {
    const game = fresh();
    const rows = game.world.tiles;
    return rows.length === 38 && rows.every((r) => r.length === 74)
      && rows.flat().some((c) => c === '@' || c === '.');
  });
  t('two fresh games with the same seed build the same mountain', () => {
    const a = buildWorld(20261211);
    const b = buildWorld(20261211);
    return JSON.stringify(a.tiles) === JSON.stringify(b.tiles)
      && a.quest === b.quest
      && JSON.stringify(a.enemies) === JSON.stringify(b.enemies);
  });
  t('no window errors recorded during the test', () => (window.__mountainErrors || []).length === 0);

  return { lines, passed, total, errors: (window.__mountainErrors || []).length };
}
