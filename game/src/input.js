// Keyboard turns: arrows, WASD and HJKL move (QEZC diagonals), '.' waits,
// F brandishes the torch, H chews a herb, ENTER starts, R restarts a run.
import { PHASE, brandish, eatHerb, move, restart, start, wait } from './game.js';

const KEY_DIRS = {
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
  w: 'up', s: 'down', a: 'left', d: 'right',
  k: 'up', j: 'down', h: 'left', l: 'right',
  q: 'upLeft', e: 'upRight', z: 'downLeft', c: 'downRight',
  W: 'up', S: 'down', A: 'left', D: 'right',
  K: 'up', J: 'down', L: 'right',
  Q: 'upLeft', E: 'upRight', Z: 'downLeft', C: 'downRight',
};
// Note: capital H is the herb, not "move left" — Shift+H chews a herb.

/**
 * Attach keyboard play to a live game object. `getGame`/`setGame` let the
 * restart swap the whole run (R after a won or lost run) without rebinding.
 */
export function attachInput(getGame, setGame, rerender) {
  window.addEventListener('keydown', (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    let game = getGame();
    const key = event.key;
    if (key === 'Enter') {
      start(game);
      rerender();
      event.preventDefault();
      return;
    }
    if (key === 'r' || key === 'R') {
      const next = restart(game);
      if (next !== game) {
        setGame(next);
        game = next;
      }
      rerender();
      event.preventDefault();
      return;
    }
    if (game.phase !== PHASE.PLAY) return;
    if (key === 'H') {
      eatHerb(game);
      rerender();
      event.preventDefault();
      return;
    }
    const dir = KEY_DIRS[key];
    if (dir) {
      move(game, dir);
      rerender();
      event.preventDefault();
    } else if (key === '.') {
      wait(game);
      rerender();
      event.preventDefault();
    } else if (key === 'f' || key === 'F') {
      brandish(game);
      rerender();
      event.preventDefault();
    }
  });
}

// Re-exported so main.js can call the actions without importing game.js twice.
export { brandish, eatHerb, move, start, wait };
