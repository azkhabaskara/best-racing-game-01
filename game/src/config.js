// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical area;
// the renderer scales it to the window, so no rule below depends on the screen size. The whole
// circuit fits in the view, so the track reads from a single screenshot.
export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Laps in one race. */
export const LAPS = 3;

/** Control points of the circuit centreline, clockwise. The start/finish straight is the
 *  top edge, between points 0 and 1, so the grid lines up on a straight the camera can read. */
export const TRACK_POINTS = [
  { x: 300, y: 150 },
  { x: 700, y: 120 },
  { x: 1050, y: 180 },
  { x: 1120, y: 380 },
  { x: 1000, y: 580 },
  { x: 760, y: 640 },
  { x: 520, y: 560 },
  { x: 380, y: 620 },
  { x: 180, y: 520 },
  { x: 150, y: 320 },
  { x: 190, y: 200 },
];

/** How many samples the centreline is split into, and how wide the road is. */
export const TRACK = {
  samples: 420,
  roadHalf: 58,
  kerb: 10,
};

/** Car tuning. Speeds are px/s; km/h shown is speed * KMH (a road car at 400 px/s reads ~200). */
export const CAR = {
  length: 30,
  width: 16,
  accel: 420,
  brake: 620,
  reverseAccel: 220,
  maxSpeed: 430,
  maxReverse: 120,
  /** Steering rate at full lock, rad/s; it falls as speed rises so the car stays drivable. */
  steerRate: 3.1,
  /** How much speed a hard turn scrubs off (drift feel). */
  turnDrag: 0.55,
  /** Off-road (grass) limits: slower top speed and weaker pull. */
  offroadMax: 150,
  offroadAccel: 0.45,
  /** Radius used for car-to-car bumps. */
  radius: 15,
};

/** km/h shown per px/s of speed. */
export const KMH = 0.55;

export const AI = {
  /** Top speed of each AI car as a share of the player's, so the field stays close. */
  speedShare: [0.94, 0.88, 0.82],
  /** How far ahead (px along the track) each AI aims its steering. */
  lookahead: [150, 130, 110],
  /** Rubber-banding: an AI behind the player gains up to this share of extra speed. */
  catchup: 0.05,
  /** Lateral offset from the centreline each AI prefers, so they hold their own lines. */
  lane: [-26, 24, 0],
};

export const PALETTE = {
  backdrop: '#10160f',
  grass: '#3d7a34',
  grassDark: '#356b2d',
  grassLight: '#478a3c',
  road: '#3a3f46',
  roadEdge: '#2c3036',
  kerbRed: '#d8443a',
  kerbWhite: '#f2efe6',
  startLine: '#f5f5f5',
  startDark: '#1c1c1c',
  player: '#ff5a2a',
  playerDark: '#c73a12',
  ai: ['#2f7fe0', '#37b24d', '#f2c233'],
  aiDark: ['#1d5cb0', '#238a35', '#c79a12'],
  tyre: '#16181c',
  text: '#f4f6f2',
  muted: '#b9c4b4',
  panel: '#20261f',
  accent: '#ffb02e',
  speed: '#7fe07f',
  smoke: 'rgba(235,235,235,0.55)',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best race time is kept between visits (this browser only). */
export const BEST_KEY = 'ember-circuit.best';
