# Tidechart Labyrinth

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/luckyind2020/best-maze-game-20261212-1200/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/luckyind2020/best-maze-game-20261212-1200/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

An original offline browser maze game. You are a lantern-carrying cartographer
charting three dusk coastal stone gardens that the sea is slowly taking back.
Your parchment **Tidechart fills in cell by cell** as you walk — explored paths
are inked onto the map panel while the rest stays lost in sea-fog.

## How to play

- **Gather every Tide Shard ◆** in the depth: the glowing exit gate stays
  chained shut until the last shard is in your satchel, then it unseals with a
  beam of light and an **EXIT OPEN** banner.
- **Mind the tide 🌊** — on a rising cycle the low paths flood (watch the tide
  gauge on your chart); flooded cells drag at your boots and slow you down.
- **Avoid the wisps 👻** patrolling the corridors: a touch costs **+5 seconds**
  and brushes you back to your last checkpoint (the landing flag, or the last
  shard you gathered).
- Three depths, each larger than the last — **I · Shallow Garden** (3 shards),
  **II · Drowned Court** (4), **III · The Sunken Chart** (5) — with more wisps
  and a faster, higher tide. Every run is **timed and step-counted**; charting
  ≥75% of a garden earns a surveyor's time bonus, and finishing all three
  depths earns a letter grade (S–D) against par.
- The compass (**H**, 3 per depth) points along the shortest route to the
  nearest shard — or to the gate once it is open.

## Controls

| Input | Action |
|---|---|
| `WASD` / arrow keys | Move (smooth, lantern in hand) |
| Mouse click on a cell | Walk there automatically (BFS pathfinding) |
| `H` | Compass hint (limited per depth) |
| `P` / `Esc` | Pause |
| `R` | Restart the depth |
| `M` | Mute / unmute the synthesised sound |
| `Enter` | Start / descend / continue |

Sound is fully synthesised with WebAudio (footsteps, shard chimes, gate bells,
surf ambience) — no audio files. The whole game is static files under `game/`
with zero network requests, so it plays completely offline in a desktop browser.

## Run it

```sh
node serve.ts            # serves game/ on http://localhost:8080
node serve.ts --port 8907
```

Deterministic screenshot setups (same seed, same garden):

```
?shot=start&seed=7   ?shot=play&seed=7   ?shot=map&seed=7   ?shot=end&seed=7
```

## Layout

- `game/index.html` — page shell (canvas + screen-reader status line)
- `game/src/maze.js` — seeded maze generation, BFS distances/paths, shard & tide-pool placement
- `game/src/levels.js` — the three depths, grading, time formatting
- `game/src/render.js` — all canvas art: dusk garden, parchment chart, HUD, screens
- `game/src/audio.js` — WebAudio synth sound bank
- `game/src/main.js` — game state, movement/collision, wisps, tide, input, shot setups
- `main.ts` — hands the entry in (copies `game/` + `screenshots/`, writes `dossier.json`)
- `screenshots/` — 1-start, 2-play, 3-map, 4-end

<sub>Built for the <a href="https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200">make.fun bounty best-maze-game-20261212-1200</a> · MIT licensed</sub>
