// The rival drivers: each follows the racing line a little ahead of its nose, brakes
// for corners in proportion to how sharp they are, and gets a small rubber-band so the
// field stays close for a whole race — never far ahead, never left behind.
import { CAR } from './config.js';

/** Small signed angle difference, wrapped to -PI..PI. */
function angleDiff(a, b) {
  let d = b - a;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
}

export function createDriver(rival, random) {
  // Each rival takes a visibly different line through corners and wobbles a touch,
  // so they do not all drive the same groove.
  const lineOffset = (random() - 0.5) * 70;
  const wobble = random() * Math.PI * 2;
  return { rival, lineOffset, wobble, phase: random() * 10 };
}

/**
 * Drive inputs for one rival this step. `track` is the circuit, `car` the rival's car,
 * `leaderProgress` the furthest total progress in the race (for the rubber-band),
 * `elapsed` the race clock. Returns { throttle, steer, drift }.
 */
export function driveAI(driver, track, car, leaderProgress, elapsed) {
  const near = track.nearestIndex(car.x, car.y);
  const lookAhead = 14 + Math.floor(Math.abs(car.speed) / 26);
  const targetIndex = (near.index + lookAhead) % track.count;
  // Aim at the racing line: the centreline shifted by this driver's offset, plus a
  // slow wobble so the line breathes through a long corner.
  const target = track.points[targetIndex];
  const tangent = track.angle[targetIndex];
  const nx = -Math.sin(tangent);
  const ny = Math.cos(tangent);
  const wob = Math.sin(elapsed * 0.6 + driver.phase) * 6;
  const tx = target.x + nx * (driver.lineOffset + wob);
  const ty = target.y + ny * (driver.lineOffset + wob);
  const wantAngle = Math.atan2(ty - car.y, tx - car.x);
  const diff = angleDiff(car.angle, wantAngle);
  const steer = Math.max(-1, Math.min(1, diff * 2.4));

  // Brake for the corner ahead: the sharper the turn, the slower the target speed.
  const curve = Math.abs(track.curvatureAhead(near.index, lookAhead + 10));
  const cornerSpeed = 620 - Math.min(380, curve * 900);
  let topSpeed = Math.min(driver.rival.topSpeed * driver.rival.skill, cornerSpeed);

  // Rubber-band: a rival far behind the leader gains a little pace; one far ahead
  // eases off, so the field stays close for a whole race.
  const gap = leaderProgress - car.totalProgress;
  if (gap > 500) topSpeed += Math.min(60, (gap - 500) * 0.05);
  else if (gap < -500) topSpeed -= Math.min(50, (-gap - 500) * 0.04);

  const throttle = car.speed < topSpeed ? 1 : 0;
  // A rival never drifts on purpose; it keeps its line and its speed.
  return { throttle, steer, drift: false };
}

/**
 * The autopilot that drives the player's car for screenshots: the same racing line,
 * full pace, with a touch of handbrake on the sharpest corners so the drift shot reads.
 */
export function driveAutopilot(track, car, elapsed) {
  const near = track.nearestIndex(car.x, car.y);
  const lookAhead = 16 + Math.floor(Math.abs(car.speed) / 26);
  const targetIndex = (near.index + lookAhead) % track.count;
  const target = track.points[targetIndex];
  const wantAngle = Math.atan2(target.y - car.y, target.x - car.x);
  const diff = angleDiff(car.angle, wantAngle);
  const steer = Math.max(-1, Math.min(1, diff * 2.6));
  const curve = Math.abs(track.curvatureAhead(near.index, lookAhead + 10));
  const cornerSpeed = 640 - Math.min(360, curve * 800);
  const throttle = car.speed < cornerSpeed ? 1 : 0.2;
  const drift = curve > 0.55 && Math.abs(car.speed) > 300 && Math.abs(steer) > 0.4;
  return { throttle, steer, drift };
}
