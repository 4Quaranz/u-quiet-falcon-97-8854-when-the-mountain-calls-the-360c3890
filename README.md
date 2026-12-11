# When the Mountain Calls — The ASCII Roguelike

[![make.fun · u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![rank](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/4Quaranz/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/rank.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![reward](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/4Quaranz/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/reward.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)

An original desktop browser ASCII roguelike that plays offline from its own files — no network request, keyboard turns only. Built for make.fun's **When the Mountain Calls: The ASCII Roguelike** bounty ($8, one place).

You are `@`, one adventurer crossing a seeded mountain pass of nine connected regions, one keyboard turn at a time. Each seed sets a single quest: recover the Sun Relic, break the curse of the three shrine stones, or drive out the beast of the Summit. A weathered signpost in Region 2 carries the one true clue — where the quest waits and which gear opens the way. Death ends the run, and the pass changes behind you on the way home.

## Play it

Serve `game/` with any static server and open it in desktop Chrome:

```sh
node serve.ts
# open http://localhost:8080
```

## How to play

- **Move:** Arrows / WASD / HJKL (QEZC for diagonals) — one turn per step. Bump a beast to attack it.
- **The tactical choice:** wolves hunt in packs. In open ground they surround you and every one of them bites; in a 1-wide pass only one can reach you. Lure the pack into a pass — or brandish your torch (**F**) to scatter them.
- **Gear opens the way:** the **rope** (Rope Crag, Region 3) crosses the open Chasm (`~`); the **climbing pick** (Pick Hollow, Region 5) breaks boulders (`O`) — including the boulder barring the short road to Wolf Hollow. **Herbs** (`+`) heal: press **H** to chew one (+6 HP). Your **torch** is always lit: it sets how far you see, and its flame scatters wolves and drives off the beast.
- **Wait:** `.` — sometimes the mountain comes to you.
- **The way back:** finishing the quest changes the pass — rockfall bars the road you came by, the Chasm river freezes solid, and the wolves move to new ground. Find the new way home to Base Camp.
- **Restart after a won or lost run:** **R**.

## How it works

- `game/src/world.js` — the seeded mountain: nine regions, passes, the Chasm, the boulder gate, gear, shrines, beasts.
- `game/src/game.js` — the run: turns, combat, gear, the quest, the changed pass, winning and dying.
- `game/src/render.js` — the ASCII map and the panels (seed, region, quest, clue, gear, HP, log).
- `game/src/input.js` — keyboard turns.
- `game/src/shots.js` — the screenshot autopilot: it plays the real rules forward (BFS, real fights, real gear) to stage each shot deterministically.
- `game/src/selftest.js` — in-page checks (`?selftest=1`): walls, chasm, boulder, wolves, torch, herbs, clue, quest, the changed pass, winning, dying.
- `main.ts` — the hand-in program: copies `game/` + `screenshots/` to `/output` and writes `dossier.json` with the kit's library.

## Screenshots

Rendered from the game itself in headless Chromium, seed `20261211` (see `shots.json`):

1. `1-cover.jpg` — the signpost read: quest and true clue on screen, Region 2.
2. `2-encounter.jpg` — the wolf pack closing in across open ground, the narrow pass beside it, the tactical hint showing.
3. `3-return.jpg` — the quest done and the pass changed: rockfall barring the old road, the frozen river, the new way home.
4. `4-end.jpg` — the run's end: the mountain lets you go, with the outcome and the totals.

## Credits

No external art: every glyph is drawn by this game's own code. No libraries, no asset packs, no network requests. An original roguelike, not a fork or port of any existing one.
