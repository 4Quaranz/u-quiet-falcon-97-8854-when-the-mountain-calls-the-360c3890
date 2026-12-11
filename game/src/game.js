// The run: one adventurer, one keyboard turn at a time.
// Every action costs a turn; after it, the mountain answers (the beasts
// move). Death ends the run. Finishing the quest changes the pass, and only
// the walk home ends the story.
import { makeRng, randInt } from './random.js';
import {
  MAP_H, MAP_W, TILE, buildWorld, regionOf,
} from './world.js';

export const PHASE = {
  TITLE: 'title',
  PLAY: 'play',
  WON: 'won',
  DEAD: 'dead',
};

const DIRS = {
  up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0],
  upLeft: [-1, -1], upRight: [1, -1], downLeft: [-1, 1], downRight: [1, 1],
};

export function newGame(seed) {
  const world = buildWorld(seed);
  const rng = makeRng(seed * 101 + 7);
  const game = {
    seed,
    world,
    rng,
    phase: PHASE.TITLE,
    player: {
      x: world.playerStart.x, y: world.playerStart.y,
      hp: 20, maxHp: 20,
    },
    gear: { torch: true, rope: false, pick: false, herbs: 0 },
    questDone: false,
    clueFound: false,
    returned: false, // the pass has changed
    turns: 0,
    kills: 0,
    damageTaken: 0,
    herbsUsed: 0,
    brandishes: 0,
    deathCause: '',
    log: [],
    hint: '',
  };
  say(game, 'The mountain calls. Press ENTER to set out from Base Camp.');
  say(game, `Seed ${seed} — one quest: ${world.quest}. Find the signpost in Region 2.`);
  return game;
}

export function say(game, text) {
  game.log.push(text);
  if (game.log.length > 60) game.log.splice(0, game.log.length - 60);
}

/** What stands on a tile: 'player', an enemy object, the beast, or null. */
function occupant(game, x, y) {
  const { player, world } = game;
  if (player.x === x && player.y === y) return 'player';
  for (const e of world.enemies) if (e.x === x && e.y === y) return e;
  if (world.beast && world.beast.x === x && world.beast.y === y) return world.beast;
  return null;
}

/** Can the player step onto (x, y) right now (gear counted)? */
export function playerCanEnter(game, x, y) {
  if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) return false;
  const t = game.world.tiles[y][x];
  if (t === TILE.WALL || t === TILE.TREE || t === TILE.PEAK) return false;
  if (t === TILE.CHASM) return game.gear.rope || game.returned; // rope, or the frozen river
  if (t === TILE.BOULDER) return false; // bump it with the pick instead
  return true;
}

/** Can a wolf step onto (x, y)? Wolves never cross open chasm. */
function wolfCanEnter(game, x, y) {
  if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) return false;
  const t = game.world.tiles[y][x];
  if (t === TILE.WALL || t === TILE.TREE || t === TILE.PEAK || t === TILE.BOULDER) return false;
  if (t === TILE.CHASM) return game.returned; // frozen after the change
  return occupant(game, x, y) === null;
}

/** Eagles fly: walls and peaks stop them, chasm and boulders do not. */
function eagleCanEnter(game, x, y) {
  if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) return false;
  const t = game.world.tiles[y][x];
  if (t === TILE.WALL || t === TILE.PEAK) return false;
  return occupant(game, x, y) === null;
}

function manhattan(ax, ay, bx, by) {
  return Math.abs(ax - bx) + Math.abs(ay - by);
}

/** The tile the player is standing on, for pickups and quest triggers. */
function onTile(game) {
  const { player, world, gear } = game;
  const t = world.tiles[player.y][player.x];
  if (t === TILE.ROPE && !gear.rope) {
    gear.rope = true;
    world.tiles[player.y][player.x] = TILE.FLOOR;
    say(game, 'You coil the rope. The Chasm can be crossed now — any ~ tile, with the rope.');
  } else if (t === TILE.PICK && !gear.pick) {
    gear.pick = true;
    world.tiles[player.y][player.x] = TILE.FLOOR;
    say(game, 'You take the climbing pick. Bump a boulder [O] to break it — the barred pass to Wolf Hollow, and any loose rock.');
  } else if (t === TILE.HERB) {
    gear.herbs += 1;
    world.tiles[player.y][player.x] = TILE.FLOOR;
    say(game, `You gather mountain herbs (+) — ${gear.herbs} in your pack. Press H to chew one (+6 HP).`);
  } else if (t === TILE.SIGN && !game.clueFound) {
    game.clueFound = true;
    say(game, `You read the weathered signpost. ${worldClue(game)}`);
  } else if (t === TILE.RELIC && world.quest === 'relic' && !game.questDone) {
    world.tiles[player.y][player.x] = TILE.FLOOR;
    finishQuest(game, 'The Sun Relic is yours — heavy, warm, humming. Now walk home: Base Camp, Region 1.');
  } else if (t === TILE.SHRINE && world.quest === 'curse') {
    const shrine = world.shrines.find((s) => s.x === player.x && s.y === player.y);
    if (shrine && !shrine.lit) {
      shrine.lit = true;
      world.tiles[player.y][player.x] = TILE.SHRINE_LIT;
      const lit = world.shrines.filter((s) => s.lit).length;
      say(game, `Torchlight wakes the shrine stone (${lit}/3 lit).`);
      if (lit === 3) finishQuest(game, 'The third stone flares — the curse breaks like thin ice. Walk home: Base Camp, Region 1.');
    }
  } else if (t === TILE.CAMP && game.questDone && game.phase === PHASE.PLAY) {
    game.phase = PHASE.WON;
    say(game, 'You step back into Base Camp with the quest done. The mountain lets you go.');
  }
}

function worldClue(game) {
  return game.world.quest === 'relic'
    ? "Old climber's note: 'The Sun Relic waits on the Summit. The short road east is barred by a boulder — bring a pick from Pick Hollow — or cross the Chasm with a rope from Rope Crag.'"
    : game.world.quest === 'curse'
      ? "Old climber's note: 'Three shrine stones hold the curse: Pick Hollow, Eagle's Roost, the Summit. Only torchlight wakes them. Mind the wolves in the Den.'"
      : "Old climber's note: 'The beast nests on the Summit. It fears fire — brandish your torch twice at close range, or fight it head-on. Come back by the long road if the pass falls.'";
}

function finishQuest(game, text) {
  game.questDone = true;
  say(game, text);
  changeThePass(game);
}

/**
 * The return journey: the pass changes behind you. Rockfall bars the pass
 * you came by (5→6), the Chasm freezes into a walkable river, and the
 * wolves move to new ground. The way back is never the way in.
 */
function changeThePass(game) {
  const { world } = game;
  game.returned = true;
  // Rockfall: boulders fall into the pass between Pick Hollow (5) and Wolf
  // Hollow (6) — the pass the player most likely came by.
  const pass = world.passes['1,1>2,1'];
  if (pass) {
    world.tiles[pass.y][pass.x] = TILE.BOULDER;
    // A second stone beside it, so the gap reads as truly blocked.
    const side = world.tiles[pass.y][pass.x - 1] === TILE.FLOOR
      ? { x: pass.x - 1, y: pass.y } : { x: pass.x + 1, y: pass.y };
    if (world.tiles[side.y][side.x] === TILE.FLOOR) world.tiles[side.y][side.x] = TILE.BOULDER;
  }
  // The river freezes: every chasm tile becomes walkable ice.
  for (const c of world.chasmTiles) {
    if (world.tiles[c.y][c.x] === TILE.CHASM) world.tiles[c.y][c.x] = TILE.ICE;
  }
  // The wolves migrate: two move into Pick Hollow, one into the Roost.
  const migrants = [
    { region: 5, kind: 'wolf', hp: 8, dmg: 3, sense: 7 },
    { region: 5, kind: 'wolf', hp: 8, dmg: 3, sense: 7 },
    { region: 7, kind: 'wolf', hp: 8, dmg: 3, sense: 7 },
  ];
  for (const m of migrants) {
    const o = { x: ((m.region - 1) % 3) * 25, y: Math.floor((m.region - 1) / 3) * 13 };
    let placed = false;
    for (let tries = 0; tries < 60 && !placed; tries += 1) {
      const x = o.x + randInt(game.rng, 2, 21);
      const y = o.y + randInt(game.rng, 2, 9);
      if (world.tiles[y][x] === TILE.FLOOR && occupant(game, x, y) === null) {
        world.enemies.push({
          kind: 'wolf', x, y, hp: m.hp, maxHp: m.hp, dmg: m.dmg, sense: m.sense, glyph: 'w',
        });
        placed = true;
      }
    }
  }
  say(game, 'THE PASS HAS CHANGED — rockfall bars the road you came by; the Chasm river has frozen solid, and the wolves have moved to new ground.');
}

/** Player attacks the enemy on (x, y). */
function attack(game, enemy) {
  const dmg = 5;
  enemy.hp -= dmg;
  game.turns += 1;
  const name = enemy.kind === 'beast' ? 'the beast' : enemy.kind === 'wolf' ? 'a wolf' : 'an eagle';
  if (enemy.hp <= 0) {
    say(game, `You strike ${name} for ${dmg} — it falls.`);
    removeEnemy(game, enemy);
    game.kills += 1;
    if (enemy.kind === 'beast') {
      finishQuest(game, 'The beast is driven from the Summit — the mountain is quiet. Walk home: Base Camp, Region 1.');
    }
  } else {
    say(game, `You strike ${name} for ${dmg} (${enemy.hp} HP left).`);
  }
  enemiesAct(game);
}

function removeEnemy(game, enemy) {
  const { world } = game;
  if (enemy.kind === 'beast') {
    world.tiles[enemy.y][enemy.x] = TILE.FLOOR;
    world.beast = null;
    return;
  }
  const i = world.enemies.indexOf(enemy);
  if (i >= 0) world.enemies.splice(i, 1);
}

/** Brandish the torch: wolves and eagles within 3 tiles flee; the beast flinches. */
export function brandish(game) {
  const { player, world } = game;
  game.turns += 1;
  game.brandishes += 1;
  let scattered = 0;
  for (const e of world.enemies) {
    if (manhattan(player.x, player.y, e.x, e.y) <= 3) {
      flee(game, e, 3);
      scattered += 1;
    }
  }
  if (world.beast && manhattan(player.x, player.y, world.beast.x, world.beast.y) <= 2) {
    world.beast.driven += 1;
    say(game, `You thrust the torch at the beast — it recoils (${world.beast.driven}/2). Once more and it will flee.`);
    if (world.beast.driven >= 2) {
      say(game, 'The beast turns and plunges down the far slope, gone for good.');
      removeEnemy(game, world.beast);
      finishQuest(game, 'The beast is driven from the Summit — the mountain is quiet. Walk home: Base Camp, Region 1.');
      enemiesAct(game);
      return;
    }
  } else if (scattered === 0) {
    say(game, 'You brandish the torch — nothing close enough to scare.');
  } else {
    say(game, `You brandish the torch — ${scattered} beast${scattered > 1 ? 's scatter' : ' scatters'} from the flame.`);
  }
  enemiesAct(game);
}

/** Push an enemy away from the player by up to `steps` tiles. */
function flee(game, enemy, steps) {
  const canEnter = enemy.kind === 'eagle' ? eagleCanEnter : wolfCanEnter;
  for (let s = 0; s < steps; s += 1) {
    const dx = Math.sign(enemy.x - game.player.x);
    const dy = Math.sign(enemy.y - game.player.y);
    const options = [];
    if (dx !== 0) options.push([dx, 0]);
    if (dy !== 0) options.push([0, dy]);
    if (dx !== 0 && dy !== 0) options.push([dx, dy]);
    let moved = false;
    for (const [ox, oy] of options) {
      if (canEnter(game, enemy.x + ox, enemy.y + oy)) {
        enemy.x += ox;
        enemy.y += oy;
        moved = true;
        break;
      }
    }
    if (!moved) break;
  }
}

/** Chew a herb: +6 HP. */
export function eatHerb(game) {
  if (game.gear.herbs <= 0) {
    say(game, 'No herbs in your pack — gather the green + shoots.');
    return;
  }
  if (game.player.hp >= game.player.maxHp) {
    say(game, 'You are already hale — save the herbs for a worse hour.');
    return;
  }
  game.gear.herbs -= 1;
  game.herbsUsed += 1;
  game.player.hp = Math.min(game.player.maxHp, game.player.hp + 6);
  game.turns += 1;
  say(game, `You chew bitter herbs (+6 HP, now ${game.player.hp}/${game.player.maxHp}).`);
  enemiesAct(game);
}

/** After the player's turn, every beast takes its step. */
function enemiesAct(game) {
  const { player, world } = game;
  if (game.phase !== PHASE.PLAY) return;
  for (const e of [...world.enemies]) {
    if (game.phase !== PHASE.PLAY) break;
    enemyStep(game, e);
  }
  if (world.beast && game.phase === PHASE.PLAY) enemyStep(game, world.beast);
  updateHint(game);
}

/** One beast's move: attack if adjacent, hunt if close, else wander. */
function enemyStep(game, enemy) {
  const { player } = game;
  const canEnter = enemy.kind === 'eagle' ? eagleCanEnter : wolfCanEnter;
  const dist = manhattan(player.x, player.y, enemy.x, enemy.y);
  if (dist === 1) {
    player.hp -= enemy.dmg;
    game.damageTaken += enemy.dmg;
    const name = enemy.kind === 'beast' ? 'The beast' : enemy.kind === 'wolf' ? 'A wolf' : 'An eagle';
    say(game, `${name} bites for ${enemy.dmg} (HP ${Math.max(0, player.hp)}/${player.maxHp}).`);
    if (player.hp <= 0) {
      player.hp = 0;
      game.phase = PHASE.DEAD;
      game.deathCause = enemy.kind === 'beast' ? 'torn down by the beast of the Summit'
        : enemy.kind === 'wolf' ? 'brought down by wolves in the open ground'
          : 'struck down by an eagle of the Roost';
      say(game, 'Darkness closes in. The mountain keeps you.');
    }
    return;
  }
  const steps = enemy.kind === 'eagle' ? 2 : 1;
  for (let s = 0; s < steps; s += 1) {
    if (manhattan(player.x, player.y, enemy.x, enemy.y) === 1) break;
    let dx = 0;
    let dy = 0;
    if (dist <= enemy.sense) {
      dx = Math.sign(player.x - enemy.x);
      dy = Math.sign(player.y - enemy.y);
    } else {
      const d = [[1, 0], [-1, 0], [0, 1], [0, -1]][randInt(game.rng, 0, 3)];
      dx = d[0];
      dy = d[1];
    }
    const options = [];
    if (dx !== 0 && dy !== 0) options.push([dx, 0], [0, dy], [dx, dy]);
    else if (dx !== 0) options.push([dx, 0], [0, 1], [0, -1]);
    else if (dy !== 0) options.push([0, dy], [1, 0], [-1, 0]);
    else options.push([1, 0], [-1, 0], [0, 1], [0, -1]);
    for (const [ox, oy] of options) {
      if (canEnter(game, enemy.x + ox, enemy.y + oy)) {
        enemy.x += ox;
        enemy.y += oy;
        break;
      }
    }
  }
}

/** The tactical hint: shown while a pack can surround the player. */
function updateHint(game) {
  const { player, world } = game;
  const near = world.enemies.filter((e) => manhattan(player.x, player.y, e.x, e.y) <= 4).length
    + (world.beast && manhattan(player.x, player.y, world.beast.x, world.beast.y) <= 4 ? 1 : 0);
  if (near >= 2) {
    game.hint = 'A pack closes in across open ground — they can surround you here. Fall back to a 1-wide pass (only one can reach you), or brandish your torch [F].';
  } else if (near === 1) {
    game.hint = 'One beast near. Fight it where it cannot be joined — a narrow pass, or torch [F] to scatter it.';
  } else {
    game.hint = '';
  }
}

/** Move the player one step; bump attacks, boulders break with the pick. */
export function move(game, dirName) {
  if (game.phase !== PHASE.PLAY) return;
  const [dx, dy] = DIRS[dirName];
  const nx = game.player.x + dx;
  const ny = game.player.y + dy;
  // No cutting corners: a diagonal step needs both shoulders clear.
  if (dx !== 0 && dy !== 0) {
    if (!playerCanEnter(game, game.player.x + dx, game.player.y)
      || !playerCanEnter(game, game.player.x, game.player.y + dy)) {
      say(game, 'You cannot cut that corner — sheer rock on both sides.');
      return;
    }
  }
  const foe = occupant(game, nx, ny);
  if (foe && foe !== 'player') {
    attack(game, foe);
    return;
  }
  const t = game.world.tiles[ny] && game.world.tiles[ny][nx];
  if (t === TILE.BOULDER) {
    if (game.gear.pick) {
      game.world.tiles[ny][nx] = TILE.FLOOR;
      game.turns += 1;
      say(game, 'Your pick bites — the boulder splits and the way opens.');
      enemiesAct(game);
    } else {
      say(game, 'A boulder bars the way. You need the climbing pick — it lies in Pick Hollow (Region 5).');
    }
    return;
  }
  if (!playerCanEnter(game, nx, ny)) {
    if (t === TILE.CHASM) say(game, 'Open chasm — you need the rope from Rope Crag (Region 3) to cross.');
    else if (t === TILE.WALL || t === TILE.PEAK) say(game, 'Sheer mountain. No way through.');
    else if (t === TILE.TREE) say(game, 'A pine blocks the way — go around.');
    return;
  }
  game.player.x = nx;
  game.player.y = ny;
  game.turns += 1;
  onTile(game);
  if (game.phase === PHASE.PLAY) enemiesAct(game);
}

/** Wait one turn. */
export function wait(game) {
  if (game.phase !== PHASE.PLAY) return;
  game.turns += 1;
  say(game, 'You hold still, listening to the mountain.');
  enemiesAct(game);
}

/** Start the run from the title screen. */
export function start(game) {
  if (game.phase === PHASE.TITLE) {
    game.phase = PHASE.PLAY;
    say(game, 'You shoulder your pack and step onto the trail. The mountain is listening.');
    updateHint(game);
  }
}

/** Restart after a won or lost run (same seed, fresh mountain). */
export function restart(game) {
  if (game.phase === PHASE.WON || game.phase === PHASE.DEAD) {
    const fresh = newGame(game.seed);
    fresh.phase = PHASE.PLAY;
    return fresh;
  }
  return game;
}

export function regionName(game) {
  const n = regionOf(game.player.x, game.player.y);
  return n === 0 ? 'The Pass' : `Region ${n} — ${['Base Camp', 'Signpost Ridge', 'Rope Crag', 'The Chasm', 'Pick Hollow', 'Wolf Hollow', "Eagle's Roost", 'The Den', 'The Summit'][n - 1]}`;
}

export function questStatus(game) {
  const q = game.world.quest;
  if (q === 'relic') return game.questDone ? 'Relic recovered — return to Base Camp' : 'Recover the Sun Relic (Region 9)';
  if (q === 'curse') {
    const lit = game.world.shrines.filter((s) => s.lit).length;
    return game.questDone ? 'Curse broken — return to Base Camp' : `Light the shrine stones (${lit}/3)`;
  }
  return game.questDone ? 'Beast driven out — return to Base Camp' : 'Drive out the beast (Region 9)';
}

export function gearList(game) {
  const g = [];
  if (game.gear.torch) g.push('Torch (lit)');
  if (game.gear.rope) g.push('Rope');
  if (game.gear.pick) g.push('Pick');
  if (game.gear.herbs > 0) g.push(`Herbs x${game.gear.herbs}`);
  return g.length > 0 ? g.join(' · ') : '—';
}
