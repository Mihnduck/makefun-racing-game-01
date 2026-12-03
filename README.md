# Ember Coast Grand Prix — make.fun entry

[![Competition](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![Rank](https://make.fun/badge/best-racing-game-20261202-2000/Mihnduck/makefun-racing-game-01/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![Reward](https://make.fun/badge/best-racing-game-20261202-2000/Mihnduck/makefun-racing-game-01/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

An entry for the make.fun bounty [Make the best racing game](https://make.fun/bounty/best-racing-game-20261202-2000).

Bounty: https://make.fun/bounty/best-racing-game-20261202-2000

## The game

**Ember Coast Grand Prix** — an original top-down 2D racing game, vanilla
JavaScript on canvas, no libraries, no network requests.

- A coastal circuit you can recognise from one screenshot: a long start
  straight, a fast right-hand sweeper, a dipping top straight, an S through
  the middle, and a tight left hairpin.
- 3 laps against three rivals who drive differently: Marlowe is fast on the
  straights, Okafor brakes latest into corners, Lindqvist is steady
  everywhere — so the field stays close for a whole race.
- Arcade handling with real feel: brake early for corners, drift hard turns
  (skid marks included), grass drags you down, cyan boost pads fire you down
  the straights.
- HUD: lap counter, live position, speed, race timer, best lap, minimap.
- Countdown start (3-2-1-GO), live lap banners, finish results panel.
- Keyboard: arrows / WASD to drive, P pause, R restart, Enter start.

## Layout

- `main.ts` — the entry program: copies `game/` + `screenshots/` to
  `/output` and writes `/output/dossier.json` with the vendored make.fun
  library.
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.
- `game/index.html` — the page; `game/src/` — one file per job:
  `config.js` (tuning), `random.js` (seeded RNG), `track.js` (the circuit),
  `car.js` (physics + AI steering), `race.js` (laps, positions, clock),
  `input.js` (keyboard), `render.js` (canvas + HUD + minimap),
  `shots.js` (staged screenshot scenes), `main.js` (boot + loop).
- `screenshots/` — 4 real renders of the game's own code, staged with
  `?shot=start|play|battle|end` and captured in a headless browser.

## Play it

```sh
node serve.ts
# open http://localhost:8080
```

## Hand it in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Screenshots

The cover (`1-start.jpg`) shows the GO! moment at the start line; `2-play.jpg`
is lap 2 mid-race; `3-battle.jpg` is a lap-3 dice for the lead; `4-finish.jpg`
is the results panel after the chequered flag. All four are real frames of
the game, staged deterministically with `?shot=…&seed=20261202`.
