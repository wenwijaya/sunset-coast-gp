// Every tuning number, colour and the track shape in one place. The world is a fixed
// 2600x1700 logical area; the renderer scales it to the window, so no rule below depends
// on the screen size. The track is a closed loop of Catmull-Rom control points.

export const WORLD = { width: 2600, height: 1700 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Laps in a race. */
export const LAPS = 3;

/** Half the road's width, in world units. */
export const ROAD_HALF = 58;

/** How many points the spline is sampled into (one per ~4 world units). */
export const TRACK_SAMPLES = 640;

/** Checkpoints around the loop a car must pass, in order, for a lap to count. */
export const CHECKPOINTS = 8;

export const CAR = {
  length: 46,
  width: 24,
  /** Top speed on the road, px/s. */
  maxSpeed: 640,
  /** Top speed when off the road. */
  offRoadMax: 250,
  accel: 430,
  brake: 780,
  reverseMax: 190,
  /** Steering rate at standstill-ish speeds, rad/s; falls off as speed rises. */
  steerRate: 2.9,
  /** Extra yaw while the handbrake is held. */
  driftSteer: 1.7,
  /** Fraction of speed kept per second while drifting (a little slide). */
  driftGrip: 0.55,
  offRoadGrip: 0.45,
};

/** Rival cars: name, colour, body shape, top speed and cornering skill. */
export const RIVALS = [
  { name: 'Mira', color: '#e5534b', dark: '#a8322b', shape: 'hatch', topSpeed: 618, skill: 0.94 },
  { name: 'Danu', color: '#f2c94c', dark: '#b8932a', shape: 'pickup', topSpeed: 606, skill: 0.9 },
  { name: 'Sari', color: '#7ee081', dark: '#4a9e52', shape: 'coupe', topSpeed: 626, skill: 0.97 },
];

export const PLAYER = { name: 'You', color: '#4fc3f7', dark: '#2a7fb8', shape: 'formula' };

/**
 * The Sunset Coast circuit: a loop with a long start straight, a hairpin, fast esses,
 * a sweeping coastal corner and a tight final chicane. Points are ordered clockwise
 * around the loop; the start/finish line sits between the last and first points.
 */
export const TRACK_POINTS = [
  { x: 420, y: 1380 },
  { x: 1050, y: 1420 },
  { x: 1700, y: 1400 },
  { x: 2150, y: 1280 },
  { x: 2320, y: 1020 },
  { x: 2260, y: 720 },
  { x: 1980, y: 520 },
  { x: 1620, y: 620 },
  { x: 1380, y: 880 },
  { x: 1120, y: 1080 },
  { x: 900, y: 820 },
  { x: 760, y: 520 },
  { x: 560, y: 340 },
  { x: 330, y: 520 },
  { x: 300, y: 900 },
  { x: 340, y: 1150 },
];

export const PALETTE = {
  grass: '#3d7a44',
  grassDark: '#356b3b',
  sand: '#d9c08a',
  sea: '#2b6cb0',
  seaDeep: '#245a94',
  asphalt: '#3a3f47',
  asphaltEdge: '#2c3038',
  curbRed: '#d94f3d',
  curbWhite: '#f2f0e8',
  line: '#f5f3ea',
  startLine: '#111111',
  text: '#f4f6f8',
  muted: '#aab3bd',
  panel: 'rgba(16, 20, 28, 0.78)',
  gold: '#f2c94c',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best lap is kept between visits (this browser only). */
export const BEST_KEY = 'sunset-coast-gp.best-lap';
