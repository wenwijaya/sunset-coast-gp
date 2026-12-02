// The circuit: a Catmull-Rom spline through the control points, sampled into a dense
// polyline, with helpers the cars and the renderer share — nearest point on the loop,
// distance along the loop, curvature ahead, and whether a point is on the road.
import { CHECKPOINTS, ROAD_HALF, TRACK_POINTS, TRACK_SAMPLES } from './config.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x: 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    y: 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
  };
}

function buildSamples() {
  const pts = TRACK_POINTS;
  const n = pts.length;
  const samples = [];
  const per = Math.floor(TRACK_SAMPLES / n);
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let k = 0; k < per; k += 1) samples.push(catmullRom(p0, p1, p2, p3, k / per));
  }
  return samples;
}

/** Distance between two points. */
function dist(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}

export function createTrack() {
  const points = buildSamples();
  const count = points.length;
  // Cumulative distance along the loop, and the total length.
  const cum = new Array(count + 1);
  cum[0] = 0;
  for (let i = 1; i <= count; i += 1) cum[i] = cum[i - 1] + dist(points[i - 1], points[i % count]);
  const length = cum[count];

  // Tangent angle at each sample, for placing cars and drawing the road.
  const angle = new Array(count);
  for (let i = 0; i < count; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % count];
    angle[i] = Math.atan2(b.y - a.y, b.x - a.x);
  }

  /**
   * Nearest sample index to (x, y). Scans the whole loop; cheap enough at 640 samples
   * for four cars at 60 Hz, and exact enough for progress and off-road tests.
   */
  function nearestIndex(x, y) {
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < count; i += 1) {
      const dx = points[i].x - x;
      const dy = points[i].y - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return { index: best, dist: Math.sqrt(bestD) };
  }

  /** Distance along the loop (0..length) of the nearest point to (x, y). */
  function progressOf(x, y) {
    const near = nearestIndex(x, y);
    return cum[near.index];
  }

  /** True when (x, y) is on the asphalt. */
  function onRoad(x, y) {
    return nearestIndex(x, y).dist <= ROAD_HALF;
  }

  /**
   * Signed curvature a short way ahead of sample `index`: positive when the road turns
   * left. The AI brakes in proportion to it; the player sees it as the corner ahead.
   */
  function curvatureAhead(index, ahead) {
    const a = angle[index];
    const b = angle[(index + ahead) % count];
    let d = b - a;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    return d;
  }

  /** The checkpoint sample indices a car must cross, in order, for a lap to count. */
  const checkpoints = [];
  for (let i = 0; i < CHECKPOINTS; i += 1) checkpoints.push(Math.floor((i * count) / CHECKPOINTS));

  return { points, count, length, cum, angle, nearestIndex, progressOf, onRoad, curvatureAhead, checkpoints };
}
