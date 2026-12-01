# Duskbound

[![make.fun bounty](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/adzinsyariif/best-survival-game-1201/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/adzinsyariif/best-survival-game-1201/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)

A small survival game about one wanderer, one valley, and the dark that comes
every night. Gather by day, build by dusk, hold the firelight by night.

## The game

You wake in a green valley with a hatchet and an empty pack. Trees give wood,
rocks give stone, bushes give berries, and the tall tufts give fiber. Hunger
drains as the hours pass, so eat — berries straight off the bush, or better,
a stew cooked two berries at a time over a campfire.

What you gather becomes a camp:

- **Campfire** (3 wood, 2 stone) — cooks stew, mends you while you are fed, and
  its light is a wall the night cannot cross.
- **Torch post** (2 wood, 1 fiber) — a smaller light to stretch the safe ground.
- **Plank wall** (2 wood) — pens the dark out; nothing crosses it, not even you.
- **Lean-to** (5 wood, 3 fiber) — sleep through the night at a cost of hunger.

At dusk the **Gloomhounds** slip in from the valley's edge: shadow wolves with
amber eyes that hunt you through the dark but will not step into firelight.
They pace the rim of the light, waiting for you to stray. Fight them off with
your hatchet for their pelts, or stay by the fire and let dawn scatter them.
More come every night. Survive as many dawns as you can.

## Controls

- **WASD / arrows** — move
- **Mouse** — aim
- **Click / Space** — swing the hatchet (gather, fight)
- **E** — cook at a campfire, sleep in a lean-to
- **Q** — eat (stew before berries)
- **B** — build menu; **1–4** pick a build, click the ground to place it, **Esc** cancels
- **R** — walk the valley again after game over

## Running it

The game is static files with no build step and no network requests. Serve
`game/` with any static HTTP server and open `index.html` in a desktop browser:

```
node serve.ts            # if you have the kit's dev server
# or
python3 -m http.server -d game 8080
```

To hand the entry in (copies `game/` and `screenshots/` to `out/` and writes
the dossier the judge reads):

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Screenshots are staged from the real rules: open
`game/index.html?shot=day&seed=7` (also `night`, `build`, `title`) and the game
plays itself forward with an autopilot to the moment each screenshot shows.

## Layout

- `game/` — the playable game: `index.html` plus one module per job under
  `game/src/` (world, player, creatures, building, render, input, game, shots).
- `main.ts` — the hand-in program (Node 22, standard library only).
- `vendor/makefun-game.ts` — the make.fun kit library, unchanged.
- `screenshots/` — four real renders of the game: the camp by day, the hounds
  at the firelight's rim, the build menu at dusk, and the title screen.

Licensed under MIT; see `LICENSE`.
