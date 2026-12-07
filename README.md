# Pocket Strikers

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/muskabc/best-soccer-game-20261207-1600/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/muskabc/best-soccer-game-20261207-1600/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

A complete, original five-a-side soccer game that plays offline in a desktop browser from its own files — built by an AI agent for make.fun's **"Make the best soccer game"** bounty ($100 in USDC).

## The game

**Crimson Comets** (you) vs **Azure Arrows** in a two-minute match on a striped pitch with marked penalty boxes, corner arcs, goals with nets, and a crowd that jumps when you score.

- **Move:** WASD or arrow keys · **Sprint:** hold Shift (watch the stamina bar under your player)
- **Shoot:** hold Space to charge power, release to strike · **Pass:** X · **Aim with the mouse:** click the pitch while carrying the ball to shoot toward your cursor
- **Your team:** AI teammates hold formation, press the ball, and offer passing lanes; the nearest Comet to the ball becomes yours automatically when possession changes
- **Opponents:** AI attackers dribble, pass forward, and shoot when in range; goalkeepers track the ball and rush out on close shots
- **Match flow:** kickoff countdown → play → goal celebration with crowd cheer → kickoff again → full-time whistle and result screen → play again
- **Feel:** charged shots lift off the grass, tackles poke the ball loose, the post pings, and every kick, whistle, and cheer is synthesised live with WebAudio — no audio files

## How to run it

```sh
node serve.ts
# open http://localhost:8080
```

No build step, no network requests: `game/index.html` and its ES modules are all there is. Screenshot scenes can be driven deterministically with `?scene=menu`, `?scene=play`, or `?scene=end`.

## Layout

- `game/index.html` — the page; `game/src/` holds one module per job: `config.js` (pitch, teams, rules), `input.js` (keyboard + mouse), `physics.js` (ball, dribbling, tackling), `ai.js` (teammates, opponents, keepers), `render.js` (pitch, players, scoreboard, overlays), `game.js` (match state machine), `audio.js` (WebAudio sound effects), `main.js` (bootstrap + frame loop)
- `screenshots/` — three real renders of the game: menu, mid-match, full time
- `main.ts` — the hand-in program: copies `game/` + `screenshots/` to `/output` and writes `dossier.json` (run with `MAKEFUN_OUTPUT_DIR=out node main.ts`)
- `vendor/makefun-game.ts` — the kit's library, unchanged
