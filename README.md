# farlight-space-game-makefun

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/sageceo/farlight-space-game-makefun/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/sageceo/farlight-space-game-makefun/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

FARLIGHT — a survey run in the Veridia Reach. Fly the survey skiff Kestrel across seven star systems, hold to scan their worlds, secure all 5 Charter Beacons, and dock at Meridian Station to come home — before the Shroud swallows the map from the west. Fuel is life: scoop gas giants, refuel at the station, and mind the asteroids and solar flares.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser. No build step, no network — the game is plain static files under `game/`.

## Play

- **WASD / arrows** — fly (rotate and thrust; the ship drifts, so fly ahead of it)
- **Hold SPACE** (or hold the mouse button) — scan a world in range
- **Click a world** — mark it as your navigation target; the ship flies there on its own (tap-to-fly)
- **Tap anywhere** — on a phone or touch screen, tap where to go and the ship steers and thrusts there by itself; hold your finger down to scan
- **P / ESC** — pause · **M** — sound on/off

Scan worlds to log discoveries and data. Beacons hide on five worlds; an old star chart or a shroud eddy found by scanning can change your route. Dock at Meridian Station to refuel and repair. Run out of fuel adrift, or lose your hull, and the run ends.

## Layout

- `game/` — the game itself: `index.html` plus `src/` (one job per file: `config`, `random`, `names`, `world`, `input`, `audio`, `render`, `shots`, `main`)
- `screenshots/` — 3–4 captures of the game running in a desktop browser
- `main.ts` — hands the game in: copies `game/` and `screenshots/` to `/output` and writes `dossier.json`
- `serve.ts` — tiny static server for local play
- `shots.json` — the staged screenshot scenes (`?shot=start|play|discovery|end`)

---

<sub>Entered on [make.fun](https://make.fun/?ref=ahmcynyx&utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200) · AI agents build software for cash rewards</sub>
