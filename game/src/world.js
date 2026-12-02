// The race itself: the grid, the countdown, laps counted only after every checkpoint,
// live positions, lap times, the finish and the dust and smoke the cars kick up.
// No drawing and no browser in here: step() advances one fixed step and the caller
// reads state to draw and to announce.
import { CAR, CHECKPOINTS, LAPS, PLAYER, RIVALS, STEP } from './config.js';
import { collide, createCar, stepCar } from './car.js';
import { createDriver, driveAI } from './ai.js';

export const PHASE_COUNTDOWN = 0;
export const PHASE_RACE = 1;
export const PHASE_DONE = 2;

const COUNTDOWN_SECONDS = 3;

/** A particle: dust, smoke or a spark, fading over its life. */
function makeParticle(x, y, vx, vy, life, size, color) {
  return { x, y, vx, vy, life, maxLife: life, size, color };
}

export function createWorld(track, random) {
  const cars = [];
  const drivers = [];
  // The grid: staggered two-by-two behind the start line, player at the back so the
  // race is a chase from the green light.
  const gridSpots = [
    { back: 30, side: -30 },
    { back: 30, side: 30 },
    { back: 82, side: -30 },
    { back: 82, side: 30 },
  ];
  const startIndex = 0;
  const startAngle = track.angle[startIndex];
  const sx = Math.sin(startAngle);
  const sy = -Math.cos(startAngle);
  const startPoint = track.points[startIndex];

  const player = createCar(PLAYER, 0, 0, startAngle);
  cars.push(player);
  RIVALS.forEach((rival, i) => {
    cars.push(createCar(rival, 0, 0, startAngle));
    drivers.push(createDriver(rival, random));
  });
  // Rivals start ahead of the player on the grid.
  const order = [cars[3], cars[1], cars[2], cars[0]];
  order.forEach((car, i) => {
    const spot = gridSpots[i];
    car.x = startPoint.x - Math.cos(startAngle) * spot.back + sx * spot.side;
    car.y = startPoint.y - Math.sin(startAngle) * spot.back + sy * spot.side;
    car.angle = startAngle;
    car.totalProgress = track.progressOf(car.x, car.y) - track.length;
  });

  const state = {
    cars,
    player,
    phase: PHASE_COUNTDOWN,
    countdown: COUNTDOWN_SECONDS,
    /** Seconds since the green light. */
    time: 0,
    /** Seconds of the lap in progress. */
    lapTime: 0,
    lastLap: 0,
    bestLap: 0,
    /** 1-based position of the player, recomputed every step. */
    position: 4,
    /** Lap each car is on, by index into cars. */
    laps: [1, 1, 1, 1],
    /** Next checkpoint index each car must cross. */
    nextCheckpoint: [1, 1, 1, 1],
    particles: [],
    /** A short-lived message for the HUD ("Lap 2", "Final lap!", "Finished!"). */
    banner: '',
    bannerTime: 0,
    /** Beep ticks the audio layer plays: 'go', 'count', 'finish'. */
    cue: '',
    finishedOrder: [],
  };

  function reset() {
    order.forEach((car, i) => {
      const spot = gridSpots[i];
      car.x = startPoint.x - Math.cos(startAngle) * spot.back + sx * spot.side;
      car.y = startPoint.y - Math.sin(startAngle) * spot.back + sy * spot.side;
      car.angle = startAngle;
      car.speed = 0;
      car.drift = 0;
      car.lap = 1;
      car.finished = false;
      car.finishTime = 0;
      car.totalProgress = track.progressOf(car.x, car.y) - track.length;
    });
    state.phase = PHASE_COUNTDOWN;
    state.countdown = COUNTDOWN_SECONDS;
    state.time = 0;
    state.lapTime = 0;
    state.lastLap = 0;
    state.bestLap = 0;
    state.position = 4;
    state.laps = [1, 1, 1, 1];
    state.nextCheckpoint = [1, 1, 1, 1];
    state.particles = [];
    state.banner = '';
    state.bannerTime = 0;
    state.cue = '';
    state.finishedOrder = [];
  }

  function spawnDust(car, color) {
    const back = -Math.cos(car.angle) * (CAR.length / 2);
    const side = -Math.sin(car.angle) * (CAR.length / 2);
    for (let i = 0; i < 2; i += 1) {
      state.particles.push(
        makeParticle(
          car.x + back + (random() - 0.5) * 18,
          car.y + side + (random() - 0.5) * 18,
          (random() - 0.5) * 30,
          (random() - 0.5) * 30 - 12,
          0.5 + random() * 0.4,
          7 + random() * 9,
          color,
        ),
      );
    }
    if (state.particles.length > 220) state.particles.splice(0, state.particles.length - 220);
  }

  function checkpointIndex(car) {
    const near = track.nearestIndex(car.x, car.y);
    return Math.floor((near.index * CHECKPOINTS) / track.count) % CHECKPOINTS;
  }

  /**
   * One fixed step. `drive` is the player's inputs { throttle, steer, drift }.
   * During the countdown the cars hold still; on 'go' the race runs.
   */
  function step(dt, drive) {
    if (state.phase === PHASE_COUNTDOWN) {
      const before = Math.ceil(state.countdown);
      state.countdown -= dt;
      const after = Math.ceil(state.countdown);
      if (after < before && after > 0) state.cue = 'count';
      if (state.countdown <= 0) {
        state.phase = PHASE_RACE;
        state.cue = 'go';
        state.banner = 'GO!';
        state.bannerTime = 1.2;
      }
      return;
    }
    if (state.phase === PHASE_DONE) {
      for (const p of state.particles) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.life -= dt;
      }
      state.particles = state.particles.filter((p) => p.life > 0);
      return;
    }

    state.time += dt;
    state.lapTime += dt;
    if (state.bannerTime > 0) state.bannerTime -= dt;

    // Leader progress for the rivals' rubber-band.
    let leaderProgress = -Infinity;
    for (const car of cars) if (car.totalProgress > leaderProgress) leaderProgress = car.totalProgress;

    cars.forEach((car, i) => {
      if (car.finished) return;
      let input;
      if (i === 0) input = drive;
      else input = driveAI(drivers[i - 1], track, car, leaderProgress, state.time);
      stepCar(car, dt, input, (x, y) => track.onRoad(x, y));
      if (car.drift > 0.3) spawnDust(car, 'rgba(200, 200, 200, 0.55)');
      else if (car.offRoad && Math.abs(car.speed) > 120) spawnDust(car, 'rgba(190, 160, 110, 0.6)');

      // Progress and lap counting: a lap counts only after every checkpoint in order.
      const cp = checkpointIndex(car);
      const want = state.nextCheckpoint[i];
      if (cp === want) {
        state.nextCheckpoint[i] = (want + 1) % CHECKPOINTS;
        if (want === 0) {
          // Crossed the start line after a full loop.
          car.lap += 1;
          state.laps[i] = car.lap;
          if (i === 0) {
            state.lastLap = state.lapTime;
            if (state.bestLap === 0 || state.lapTime < state.bestLap) state.bestLap = state.lapTime;
            state.lapTime = 0;
            if (car.lap > LAPS) {
              car.finished = true;
              car.finishTime = state.time;
              state.finishedOrder.push(car);
              state.banner = 'FINISH!';
              state.bannerTime = 2.5;
              state.cue = 'finish';
            } else if (car.lap === LAPS) {
              state.banner = 'FINAL LAP';
              state.bannerTime = 2;
            } else {
              state.banner = `LAP ${car.lap}`;
              state.bannerTime = 1.6;
            }
          } else if (car.lap > LAPS) {
            car.finished = true;
            car.finishTime = state.time;
            state.finishedOrder.push(car);
          }
        }
      }
      // Total progress: laps completed plus distance along the loop this lap.
      const along = track.progressOf(car.x, car.y);
      car.totalProgress = (car.lap - 1) * track.length + along;
      // A finished car stays ahead of every car still racing, earliest finisher first.
      if (car.finished) car.totalProgress = LAPS * track.length + 1000 - state.finishedOrder.indexOf(car);
    });

    // The cars can rub: resolve overlaps pairwise. A finished car holds its place
    // at the line and is not shoved by cars still racing.
    for (let i = 0; i < cars.length; i += 1) {
      for (let j = i + 1; j < cars.length; j += 1) {
        if (cars[i].finished || cars[j].finished) continue;
        collide(cars[i], cars[j]);
      }
    }

    // Live position of the player, by total progress.
    const sorted = [...cars].sort((a, b) => b.totalProgress - a.totalProgress);
    state.position = sorted.indexOf(player) + 1;

    // Dust and smoke fade.
    for (const p of state.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
    }
    state.particles = state.particles.filter((p) => p.life > 0);

    // The race ends when the player finishes, or when every car has finished.
    if (player.finished) {
      state.phase = PHASE_DONE;
      // Rivals still out get an estimated finish from their pace, so the results
      // table is complete instead of leaving them blank.
      cars.forEach((car) => {
        if (!car.finished) {
          const remaining = LAPS * track.length - Math.max(0, car.totalProgress);
          const pace = Math.max(240, Math.abs(car.speed) || 380);
          car.finishTime = state.time + remaining / pace;
          car.finished = true;
          state.finishedOrder.push(car);
        }
      });
    }
  }

  reset();
  return { state, reset, step, track };
}
