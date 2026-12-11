// Bootstrap: read the seed from the URL, build the run, draw it, and play.
//   ?seed=20261211        a fixed mountain (default: a fresh random one)
//   ?shot=cover|encounter|return|end   stage a screenshot scene (deterministic)
//   ?selftest=1           run the in-page checks and report them in the title
import { newGame, start, PHASE } from './game.js';
import { buildShell, render } from './render.js';
import { attachInput } from './input.js';
import { stageShot } from './shots.js';
import { runSelftest } from './selftest.js';

const params = new URLSearchParams(window.location.search);
const seedParam = params.get('seed');
const seed = seedParam === null ? (Date.now() % 2147483647) : (Number(seedParam) || 20261211);

let game = newGame(seed);
const shell = buildShell(document.getElementById('app'));
const rerender = () => render(game, shell);
attachInput(() => game, (next) => { game = next; }, rerender);

window.addEventListener('error', (event) => {
  window.__mountainErrors = window.__mountainErrors || [];
  window.__mountainErrors.push(String(event.message || event.error));
});

if (params.get('selftest') === '1') {
  const result = runSelftest();
  shell.selftest.textContent = result.lines.join('\n');
  document.title = `SELFTEST ${result.passed}/${result.total}${result.errors === 0 ? '' : ` ERRORS:${result.errors}`}`;
  render(game, shell);
} else if (params.get('shot')) {
  const shot = params.get('shot');
  stageShot(shot, game);
  render(game, shell);
  document.title = `SHOT ${shot} READY phase=${game.phase} turns=${game.turns} hp=${game.player.hp}`;
} else {
  render(game, shell);
}
