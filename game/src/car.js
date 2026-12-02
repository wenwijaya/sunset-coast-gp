// One car's physics: arcade handling with acceleration, braking, reverse, steering
// that bites less at speed, a handbrake drift, and off-road slowdown. No drawing and
// no browser in here: step() advances one fixed step from driver inputs.
import { CAR } from './config.js';

export function createCar(spec, x, y, angle) {
  const car = {
    name: spec.name,
    color: spec.color,
    dark: spec.dark,
    shape: spec.shape,
    topSpeed: spec.topSpeed ?? CAR.maxSpeed,
    skill: spec.skill ?? 1,
    x,
    y,
    angle,
    speed: 0,
    /** 0..1 while sliding sideways (handbrake); feeds smoke and sound. */
    drift: 0,
    offRoad: false,
    /** Total race progress: laps * track length + distance along the loop. */
    totalProgress: 0,
    lap: 1,
    finished: false,
    finishTime: 0,
  };
  return car;
}

/**
 * One fixed step. `drive` is { throttle: -1..1, steer: -1..1, drift: boolean }.
 * `onRoad` reports whether the car is on asphalt. Returns nothing; the car mutates.
 */
export function stepCar(car, dt, drive, onRoad) {
  car.offRoad = !onRoad(car.x, car.y);
  const grip = car.offRoad ? CAR.offRoadGrip : 1;
  const maxSpeed = Math.min(car.topSpeed, car.offRoad ? CAR.offRoadMax : car.topSpeed);

  if (drive.throttle > 0) {
    car.speed += CAR.accel * drive.throttle * dt * grip;
  } else if (drive.throttle < 0) {
    if (car.speed > 5) car.speed -= CAR.brake * dt;
    else car.speed += CAR.accel * 0.5 * drive.throttle * dt;
  }
  // Rolling drag, stronger off the road.
  const drag = car.offRoad ? 0.9 : 0.25;
  car.speed -= car.speed * drag * dt;
  if (car.speed > maxSpeed) car.speed = Math.max(maxSpeed, car.speed - CAR.brake * 1.4 * dt);
  if (car.speed < -CAR.reverseMax) car.speed = -CAR.reverseMax;

  // Steering bites with speed but less at the very top; the handbrake sharpens it.
  const speedFactor = Math.min(1, Math.abs(car.speed) / 260);
  const steerRate = CAR.steerRate * (0.45 + 0.55 * (1 - Math.min(1, Math.abs(car.speed) / car.topSpeed)));
  const steer = drive.steer * steerRate * speedFactor * (drive.drift ? 1 + CAR.driftSteer : 1);
  car.angle += steer * dt * (car.speed >= 0 ? 1 : -1);

  // Drift: the car keeps most of its speed but slides wide; without it the car grips.
  const wantDrift = drive.drift && Math.abs(car.speed) > 180 && drive.steer !== 0 ? 1 : 0;
  car.drift += (wantDrift - car.drift) * Math.min(1, dt * 6);
  if (car.drift > 0.25) car.speed -= car.speed * (1 - CAR.driftGrip) * car.drift * dt * 0.8;

  car.x += Math.cos(car.angle) * car.speed * dt;
  car.y += Math.sin(car.angle) * car.speed * dt;
}

/** Push two overlapping cars apart. The car behind cannot shove through the car ahead: it
 * matches the leader's speed instead, so the field rubs without turning into a traffic
 * jam that bleeds everyone's speed. The car ahead is never slowed by the contact. */
export function collide(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.sqrt(dx * dx + dy * dy);
  const min = CAR.length * 0.72;
  if (d === 0 || d >= min) return;
  const push = (min - d) / 2;
  const nx = dx / d;
  const ny = dy / d;
  a.x -= nx * push;
  a.y -= ny * push;
  b.x += nx * push;
  b.y += ny * push;
  const ahead = a.totalProgress >= b.totalProgress ? a : b;
  const behind = ahead === a ? b : a;
  if (behind.speed > ahead.speed) behind.speed = ahead.speed;
}
