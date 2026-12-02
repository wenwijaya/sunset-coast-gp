// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between four screens: title, play, paused and race over.
//
// ?seed=N fixes the race. ?shot=start|play|drift|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a
// screenshot. ?mute=1 starts silent.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createTrack } from './track.js';
import { createWorld, PHASE_COUNTDOWN, PHASE_DONE, PHASE_RACE } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const track = createTrack();
const world = createWorld(track, createRandom(seed));
const renderer = createRenderer(canvas, track);
const audio = createAudio();
if (params.get('mute') === '1') audio.toggleMute();

function readBest() {
  try {
    return Number.parseFloat(window.localStorage.getItem(BEST_KEY) ?? '0') || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best lap then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function startRace() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.unlock();
    announce('Race started. Three laps around Sunset Coast.');
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_RESTART && screen !== SCREEN_TITLE) {
      startRace();
      return;
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      startRace();
      return;
    }
    if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Racing.');
    }
  }

  /** A click on the title's START button, or anywhere on the results screen. */
  function handleClick() {
    const click = input.takeClick();
    if (click === null) return;
    audio.unlock();
    const rect = canvas.getBoundingClientRect();
    const nx = (click.x / rect.width) * renderer.viewSize.w;
    const ny = (click.y / rect.height) * renderer.viewSize.h;
    if (screen === SCREEN_TITLE) {
      const b = world.state.startButton;
      if (b && nx >= b.x * renderer.viewSize.w && nx <= (b.x + b.w) * renderer.viewSize.w && ny >= b.y * renderer.viewSize.h && ny <= (b.y + b.h) * renderer.viewSize.h) {
        startRace();
      }
    } else if (screen === SCREEN_OVER) {
      startRace();
    }
  }

  function step() {
    if (screen !== SCREEN_PLAY) return;
    if (world.state.phase === PHASE_COUNTDOWN) {
      world.step(STEP, { throttle: 0, steer: 0, drift: false });
    } else {
      world.step(STEP, input.drive());
    }
    if (world.state.cue === 'count') {
      audio.count();
      world.state.cue = '';
    } else if (world.state.cue === 'go') {
      audio.go();
      world.state.cue = '';
    } else if (world.state.cue === 'finish') {
      audio.finish();
      world.state.cue = '';
    }
    if (world.state.phase === PHASE_DONE) {
      screen = SCREEN_OVER;
      if (world.state.bestLap > 0 && (best === 0 || world.state.bestLap < best)) {
        best = world.state.bestLap;
        saveBest(best);
      }
      announce(`Finished ${world.state.position === 1 ? 'first' : `in position ${world.state.position}`}. Best lap ${world.state.bestLap.toFixed(3)} seconds.`);
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    handleClick();
    if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    audio.update(world.state.player.speed, world.state.player.drift, screen === SCREEN_PLAY && world.state.phase === PHASE_RACE);
    renderer.draw(world.state, screen, best);
  }

  // Leaving the tab pauses a running race rather than letting rivals pull away unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY && world.state.phase === PHASE_RACE) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Sunset Coast GP. Press Enter or click Start Race.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
