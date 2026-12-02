// The screenshot scenes behind ?shot=start|play|drift|end. Each one plays the real
// rules forward from a fresh world for a fixed time, steered by the autopilot, so the
// frame is what a short game really looks like and the same seed always gives the same
// frame. The start scene shows the grid on the title screen; play shows a mid-race
// chase; drift catches the player sliding through the hairpin; end shows the results
// table after a full race.
import { STEP } from './config.js';
import { driveAutopilot } from './ai.js';
import { PHASE_DONE } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 2;
const PLAY_SECONDS = 24;
const DRIFT_SECONDS = 15;
const END_LIMIT_SECONDS = 420;

/** Drive `world` forward for `seconds` with the autopilot on the player's car. */
function autopilotFor(world, seconds) {
  const steps = Math.floor(seconds / STEP);
  for (let index = 0; index < steps; index += 1) {
    world.step(STEP, driveAutopilot(world.track, world.state.player, world.state.time));
    if (world.state.phase === PHASE_DONE) break;
  }
}

/**
 * Drive `world` forward for `seconds` with the autopilot holding the handbrake through
 * every real corner, so the drift scene catches the player sliding with smoke.
 */
function autopilotDrift(world, seconds) {
  const steps = Math.floor(seconds / STEP);
  for (let index = 0; index < steps; index += 1) {
    const drive = driveAutopilot(world.track, world.state.player, world.state.time);
    const near = world.track.nearestIndex(world.state.player.x, world.state.player.y);
    const curve = Math.abs(world.track.curvatureAhead(near.index, 20));
    if (curve > 0.3 && Math.abs(world.state.player.speed) > 240) drive.drift = true;
    world.step(STEP, drive);
    if (world.state.phase === PHASE_DONE) break;
  }
}

/**
 * Set `world` to the named scene (start, play, drift or end; any other name is start)
 * and return the screen to draw over it and the best lap to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'drift' && name !== 'end') {
    for (let index = 0; index < START_SECONDS / STEP; index += 1) {
      world.step(STEP, { throttle: 0, steer: 0, drift: false });
    }
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'play') {
    autopilotFor(world, PLAY_SECONDS);
    return { screen: SCREEN_PLAY, best: world.state.bestLap };
  }
  if (name === 'drift') {
    autopilotDrift(world, DRIFT_SECONDS);
    return { screen: SCREEN_PLAY, best: world.state.bestLap };
  }
  autopilotFor(world, END_LIMIT_SECONDS);
  return { screen: world.state.phase === PHASE_DONE ? SCREEN_OVER : SCREEN_PLAY, best: world.state.bestLap };
}
