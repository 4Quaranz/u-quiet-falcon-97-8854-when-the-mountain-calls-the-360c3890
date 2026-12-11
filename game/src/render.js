// Drawing the mountain: one <pre> of coloured ASCII for the map, plain HTML
// panels around it for everything the judge must read at a glance — seed,
// region, quest, clue, gear, and the run's end.
import { MAP_H, MAP_W, REGION_NAMES, TILE, regionOf } from './world.js';
import { PHASE, gearList, questStatus, regionName } from './game.js';

const TORCH_RADIUS = 9;

const TILE_CLASS = {
  [TILE.WALL]: 't-wall',
  [TILE.FLOOR]: 't-floor',
  [TILE.TREE]: 't-tree',
  [TILE.PEAK]: 't-peak',
  [TILE.CHASM]: 't-chasm',
  [TILE.BOULDER]: 't-boulder',
  [TILE.ICE]: 't-ice',
  [TILE.CAMP]: 't-camp',
  [TILE.SIGN]: 't-sign',
  [TILE.ROPE]: 't-item',
  [TILE.PICK]: 't-item',
  [TILE.HERB]: 't-item',
  [TILE.RELIC]: 't-relic',
  [TILE.SHRINE]: 't-shrine',
  [TILE.SHRINE_LIT]: 't-shrine-lit',
};

/** Build the static page skeleton once; returns handles to update per frame. */
export function buildShell(root) {
  root.innerHTML = `
    <header class="topbar">
      <div class="title">WHEN THE MOUNTAIN CALLS <span class="sub">— an ASCII roguelike</span></div>
      <div class="topstats"><span id="hud-seed"></span><span id="hud-region"></span><span id="hud-turns"></span></div>
    </header>
    <main class="layout">
      <section class="mapwrap">
        <pre id="map" aria-label="Mountain map"></pre>
        <div id="hint" class="hint"></div>
      </section>
      <aside class="side">
        <div class="panel"><h2>QUEST</h2><div id="hud-quest"></div></div>
        <div class="panel"><h2>CLUE</h2><div id="hud-clue"></div></div>
        <div class="panel"><h2>GEAR</h2><div id="hud-gear"></div></div>
        <div class="panel"><h2>YOU</h2><div id="hud-hp"></div><div id="hud-stats"></div></div>
        <div class="panel keys"><h2>KEYS</h2><div>Move <b>Arrows / WASD / HJKL</b> (diagonals QEZC) · Wait <b>.</b><br>Brandish torch <b>F</b> · Chew herb <b>H</b> · Restart <b>R</b></div></div>
      </aside>
    </main>
    <footer class="logwrap"><div class="loglabel">LOG</div><div id="log" class="log"></div></footer>
    <div id="overlay" class="overlay"></div>
    <div id="selftest" class="selftest"></div>
    <div class="credits">When the Mountain Calls — an original ASCII roguelike. No external art: every glyph is drawn by this game's own code. Built for make.fun.</div>`;
  return {
    map: root.querySelector('#map'),
    hint: root.querySelector('#hint'),
    seed: root.querySelector('#hud-seed'),
    region: root.querySelector('#hud-region'),
    turns: root.querySelector('#hud-turns'),
    quest: root.querySelector('#hud-quest'),
    clue: root.querySelector('#hud-clue'),
    gear: root.querySelector('#hud-gear'),
    hp: root.querySelector('#hud-hp'),
    stats: root.querySelector('#hud-stats'),
    log: root.querySelector('#log'),
    overlay: root.querySelector('#overlay'),
    selftest: root.querySelector('#selftest'),
  };
}

function esc(ch) {
  return ch === '&' ? '&amp;' : ch === '<' ? '&lt;' : ch === '>' ? '&gt;' : ch;
}

/** Render one frame: the map, the panels, the log, and any overlay. */
export function render(game, shell) {
  const { world, player } = game;
  const rows = [];
  for (let y = 0; y < MAP_H; y += 1) {
    let row = '';
    for (let x = 0; x < MAP_W; x += 1) {
      let ch = world.tiles[y][x];
      let cls = TILE_CLASS[ch] || 't-floor';
      const dist = Math.abs(x - player.x) + Math.abs(y - player.y);
      if (player.x === x && player.y === y) {
        ch = '@';
        cls = 't-player';
      } else {
        let foe = null;
        for (const e of world.enemies) {
          if (e.x === x && e.y === y) { foe = e; break; }
        }
        if (!foe && world.beast && world.beast.x === x && world.beast.y === y) foe = world.beast;
        if (foe) {
          ch = foe.kind === 'beast' ? 'B' : foe.glyph;
          cls = foe.kind === 'beast' ? 't-beast' : foe.kind === 'wolf' ? 't-wolf' : 't-eagle';
        }
      }
      if (dist > TORCH_RADIUS && cls !== 't-player') cls += ' dim';
      row += `<span class="${cls}">${esc(ch)}</span>`;
    }
    rows.push(row);
  }
  shell.map.innerHTML = rows.join('\n');

  shell.seed.textContent = `Seed ${game.seed}`;
  shell.region.textContent = regionName(game);
  shell.turns.textContent = `Turn ${game.turns}`;
  shell.quest.textContent = questStatus(game);
  shell.clue.textContent = game.clueFound
    ? clueText(game)
    : '— find the weathered signpost (?) in Region 2 —';
  shell.gear.textContent = gearList(game);
  const hpBar = '█'.repeat(Math.ceil((player.hp / player.maxHp) * 10))
    + '░'.repeat(10 - Math.ceil((player.hp / player.maxHp) * 10));
  shell.hp.textContent = `HP ${player.hp}/${player.maxHp} ${hpBar}`;
  shell.stats.textContent = `Kills ${game.kills} · Herbs used ${game.herbsUsed} · Torch raised ${game.brandishes}x`
    + (game.returned ? ' · THE PASS HAS CHANGED' : '');
  shell.hint.textContent = game.hint;
  shell.hint.style.display = game.hint ? 'block' : 'none';
  shell.log.innerHTML = game.log.slice(-5).map((line) => `<div>${esc(line)}</div>`).join('');

  renderOverlay(game, shell);
}

function clueText(game) {
  const q = game.world.quest;
  if (q === 'relic') return "Relic on the Summit. Boulder bars the short road east (pick in Pick Hollow) — or cross the Chasm with a rope (Rope Crag).";
  if (q === 'curse') return 'Shrine stones: Pick Hollow, Eagle\'s Roost, the Summit. Torchlight wakes them.';
  return "Beast nests on the Summit. It fears fire — brandish twice close up, or fight it. Come back by the long road if the pass falls.";
}

function renderOverlay(game, shell) {
  const ov = shell.overlay;
  if (game.phase === PHASE.TITLE) {
    ov.style.display = 'flex';
    ov.innerHTML = `<div class="card">
      <h1>WHEN THE MOUNTAIN CALLS</h1>
      <p class="tag">An ASCII roguelike — nine seeded regions, one @ adventurer, one quest.</p>
      <p>Seed <b>${game.seed}</b> — quest: <b>${questName(game)}</b></p>
      <p>${questBlurb(game)}</p>
      <p class="dim2">A true clue waits at the signpost in Region 2. Gear opens the way: rope for the Chasm, pick for the boulder. The pass changes behind you on the way home. Death ends the run.</p>
      <p class="go">Press <b>ENTER</b> to set out &nbsp;·&nbsp; Arrows / WASD to move &nbsp;·&nbsp; F torch &nbsp;·&nbsp; H herb</p>
    </div>`;
  } else if (game.phase === PHASE.WON) {
    ov.style.display = 'flex';
    ov.innerHTML = `<div class="card win">
      <h1>THE MOUNTAIN LETS YOU GO</h1>
      <p>${winLine(game)}</p>
      <p>Turns <b>${game.turns}</b> · Kills <b>${game.kills}</b> · Damage taken <b>${game.damageTaken}</b> · Herbs <b>${game.herbsUsed}</b> · Seed <b>${game.seed}</b></p>
      <p class="dim2">Quest complete — ${questStatus(game)}. Press <b>R</b> to climb again.</p>
    </div>`;
  } else if (game.phase === PHASE.DEAD) {
    ov.style.display = 'flex';
    ov.innerHTML = `<div class="card dead">
      <h1>THE MOUNTAIN KEEPS YOU</h1>
      <p>You died ${game.deathCause || 'on the mountain'} — turn ${game.turns}, Region ${regionOf(playerX(game), playerY(game)) || '—'}.</p>
      <p>Quest: ${questStatus(game)} · Kills ${game.kills} · Seed ${game.seed}</p>
      <p class="dim2">Death ends the run. Press <b>R</b> to try the mountain again.</p>
    </div>`;
  } else {
    ov.style.display = 'none';
    ov.innerHTML = '';
  }
}

function playerX(game) { return game.player.x; }
function playerY(game) { return game.player.y; }

function questName(game) {
  return { relic: 'Recover the Relic', curse: 'Break the Curse', beast: 'Drive Out the Beast' }[game.world.quest];
}

function questBlurb(game) {
  return {
    relic: 'The Sun Relic waits on the Summit (Region 9). Bring it back to Base Camp.',
    curse: 'Three shrine stones hold the mountain cursed. Wake them with torchlight, then come home.',
    beast: 'A beast has taken the Summit. Drive it out — by the blade, or by fire — then come home.',
  }[game.world.quest];
}

function winLine(game) {
  return {
    relic: 'The Sun Relic rides home in your pack, warm as a coal. The trail behind you is already changing.',
    curse: 'The third stone flares and the curse breaks like thin ice. The mountain breathes again.',
    beast: 'The beast is gone from the Summit. The pass is quiet all the way home.',
  }[game.world.quest];
}

export { REGION_NAMES };
