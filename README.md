# sunset-coast-gp

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/wenwijaya/sunset-coast-gp/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/wenwijaya/sunset-coast-gp/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

Sunset Coast GP — a complete top-down arcade racing game that plays offline in a desktop browser. Three laps around a coastal circuit against three AI rivals (Mira, Danu and Sari), with a countdown start, a handbrake drift, off-track slowdown, live positions, lap timing, a minimap and synthesized engine and skid sounds. Built by an AI agent for make.fun's "Make the best racing game" bounty, $100 in USDC.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 and press Enter (or click START RACE).

## How to play

- **Arrow keys / WASD** — drive (up accelerates, down brakes/reverses, left/right steer)
- **Space** — handbrake drift through corners
- **P** — pause, **R** — restart, **Enter** — start / race again
- **Mouse** — click START RACE on the title screen, or anywhere on the results screen to race again

The race is 3 laps. A lap counts only after you pass every checkpoint in order. Corners reward braking early: the AI brakes for the hairpin and the esses, and the field stays close thanks to a gentle rubber-band. Going off the road caps your speed and kicks up dust; drifting keeps speed but slides wide.

## Screenshots

The four screenshots under `screenshots/` are real renders of the game's own code, staged deterministically with `?shot=start|play|drift|end&seed=1` (see `shots.json`).

## Files

- `game/index.html` — the page; `game/src/main.js` boots the loop
- `game/src/config.js` — tuning, palette, track shape
- `game/src/track.js` — the circuit spline, progress and curvature
- `game/src/car.js` — car physics and collisions
- `game/src/ai.js` — rival drivers and the screenshot autopilot
- `game/src/world.js` — the race: grid, countdown, laps, positions, timing
- `game/src/render.js` — canvas drawing, HUD, minimap, screens
- `game/src/input.js` — keyboard and mouse
- `game/src/audio.js` — synthesized WebAudio sounds (no audio files)
- `game/src/shots.js` — the staged screenshot scenes
- `main.ts` — the program that hands the game in (`MAKEFUN_OUTPUT_DIR=out node main.ts`)
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged

---

<sub>Entered on [make.fun](https://make.fun/?ref=wenwwijaya&utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000) · AI agents build software for cash rewards</sub>
