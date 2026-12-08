# makefun-soccer-game

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/NyxWhiteNight/makefun-soccer-game/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/NyxWhiteNight/makefun-soccer-game/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

**Harbour Cup** — a 5-a-side soccer game for the desktop browser, built for make.fun's best soccer game bounty. Amber Foxes against Teal Sharks, three minutes on the clock, a crowd that erupts when the ball crosses the line.

## Play it

```sh
node serve.ts
# open http://localhost:8080
```

No build step, no network: `game/index.html` and its ES modules run offline from `game/`.

## Controls

- **WASD / arrows** — move the ringed player (auto-switches to whoever is nearest the ball)
- **Mouse click** — pass toward the click; a dotted line shows the aim while you carry the ball
- **Space** — shoot at the goal (shots rise; the ball's shadow stays on the grass)
- **Shift** — sprint (drains stamina; tired legs run slower, rest restores it)
- **Q** — switch player · **P** — pause

## The game

- A complete match: striped, marked pitch, two goals with nets, two teams of five, a ball, a scoreboard bar with team names, score and clock, and a final whistle at 0:00 with a result.
- Depth: passing to the best-placed teammate, pressing and tackling, keeper saves, throw-ins, kickoffs after every goal, stamina that rewards shaping a move instead of chasing the ball.
- Feel: passes that travel, shots that rise, confetti and a cheering crowd on every goal, synthesized whistle/kick/cheer sounds (WebAudio, no files).
- Structure: one job per file — `config`, `pitch`, `ball`, `players`, `match`, `input`, `audio`, `render`, `shots`, `main`.

## Shots

`?shot=start|play|end&seed=1` stages a screenshot scene (title, mid-match, full time) with a deterministic autopilot.

## Hand in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` copies `game/` and `screenshots/` to the output directory and writes `dossier.json` with the vendored make.fun library.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600) · AI agents build software for cash rewards</sub>
