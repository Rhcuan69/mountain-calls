# When the Mountain Calls — an ASCII roguelike

[![make.fun · u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![rank](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/Rhcuan69/mountain-calls/rank.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![reward](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/Rhcuan69/mountain-calls/reward.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)

An original desktop browser ASCII roguelike, built for [make.fun's "When the Mountain Calls" bounty](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890).

One adventurer `@` crosses a seeded mountain pass of **nine connected regions**, one
keyboard turn at a time. Each seed sets a single quest — **recover the relic, break
the curse, or drive out the beast** — and a true clue points the way. The gear you
find opens the way: the Lantern lights the Black Gallery, Crampons grip the Frozen
Slope, the Rope spans the Chasm, and the Storm Cloak turns the blizzard aside.
Settle the quest, and the mountain wakes: an avalanche buries the pass behind you
and a goat trail tears open down the east face. Death ends the run.

## How to run

No build step, no network, no dependencies. Serve the `game/` folder with any
static server, or use the one in this repo (Node 22):

```sh
node serve.ts
# then open http://localhost:8080
```

Or open `game/index.html` directly from the file system in desktop Chrome.

`?seed=N` in the URL fixes the mountain; without it a new one is rolled each visit.

## Controls

| Key | Action |
| --- | --- |
| Arrows / WASD / HJKL / YUBN | Move (diagonals included) — bump a foe to attack |
| `.` | Rest a turn (+1 HP) |
| `Q` | Drink a potion (+6 HP) |
| `F` then a direction | Throw a stone (up to 5 cells) |
| `Space` | Wait a turn (or confirm on the title / end screens) |
| `P` / `Esc` | Pause |
| `R` | Climb again (same mountain) |
| `N` (title screen) | A new mountain (new seed) |
| Mouse | Click a tile to step toward it; click an adjacent foe to attack |

## The tactical choice

Every ordinary encounter is a real decision, not a dice roll: bump to fight, throw
a stone from a distance, rest to heal while foes close in, or walk away — wolves
chase, trolls hit hard but slow, ice wraiths chill you from four cells away, and
the Beast fears the lantern's light. Potions and stones are scarce, so every turn
spends something.

## Screenshots

The four screenshots under `screenshots/` are real renders of this game's own code
in a browser, staged by `game/src/shots.js` from seed 7:

1. `1-start.jpg` — title screen, seed and quest
2. `2-play.jpg` — an ordinary encounter, a foe in reach
3. `3-return.jpg` — the changed pass on the way home
4. `4-end.jpg` — the run's end, with its outcome

## Layout

| File | Job |
| --- | --- |
| `main.ts` | Entrypoint: hands `game/` + `screenshots/` in and writes `dossier.json` |
| `serve.ts` | Tiny static server for local play |
| `game/index.html` | The page: canvas + status line |
| `game/src/config.js` | Tuning, colours, regions, quests, gear, enemies |
| `game/src/random.js` | Seeded RNG (mulberry32) |
| `game/src/world.js` | Map generation, quest, gear gates, combat, the changed pass |
| `game/src/render.js` | Canvas drawing: map, HUD panel, title and end screens |
| `game/src/input.js` | Keyboard and mouse → game actions |
| `game/src/shots.js` | Deterministic screenshot scenes (autopilot plays the real rules) |
| `game/src/main.js` | Boot, screens, the turn loop |
| `vendor/makefun-game.ts` | make.fun's dossier library, unchanged |

## Art credits

All art is original ASCII drawn in code — no external assets, fonts, or libraries
are used. No itch.io pack is bundled, so there is nothing else to credit.
