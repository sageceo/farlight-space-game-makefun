// FARLIGHT — every tuning number, colour and label in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** The charted region of the Veridia Reach, in world units. */
export const MAP = { width: 4800, height: 3000 };

export const SHIP = {
  radius: 14,
  turnSpeed: 3.4, // radians per second
  thrust: 240, // world units per second squared
  drag: 0.12, // velocity lost per second while coasting
  maxSpeed: 430,
  scanRange: 170, // world units from a planet's centre to hold a scan
  dockRange: 120, // world units from the station to dock
  scoopRange: 210, // world units from a gas giant's centre to scoop fuel
};

export const FUEL = {
  max: 100,
  burnPerSecond: 0.9, // at full thrust
  stationRate: 12, // per second while docked at a station
  scoopRate: 7, // per second while scooping a gas giant
  cacheAmount: 30, // fuel a cache pickup restores
  lowWarning: 25,
};

export const HULL = {
  max: 100,
  asteroidHit: 5,
  flareHit: 8,
  hazardScan: 5, // hull lost scanning a hazardous world
  stormPerSecond: 2, // hull lost per second inside the Shroud
  repairRate: 12, // per second while docked at a station
  repairCost: 1, // data spent per hull point repaired
  lowWarning: 30,
};

export const SCAN = {
  seconds: 2.5, // hold-to-scan time on a world
  decayPerSecond: 0.6, // progress lost per second out of range
  dataMineral: 40,
  dataBio: 65,
  dataHazard: 80,
  dataBeacon: 120,
  dataAnomaly: 55,
};

/** The Shroud: a wall of dead signal advancing from the map's west edge. */
export const SHROUD = {
  startX: -300, // world x where the front begins
  speed: 9, // world units per second
  calmSeconds: 30, // how long an anomaly's calm holds the front
};

export const STARS = {
  flareEvery: 26, // seconds between a star's flares
  flareWarn: 3, // seconds of warning ring before a flare lands
  flareRange: 280, // world units from the star a flare reaches
  gravity: 26, // pull inside a star's well, world units per second squared
  gravityRange: 320,
};

export const BEACONS = 5; // Charter Beacons to secure before the run home

export const ASTEROID = {
  fieldCount: 2,
  perField: 18,
  radiusMin: 9,
  radiusMax: 22,
  driftMax: 10,
};

/** Seconds of real play the win screen counts as the run's time. */
export const PALETTE = {
  space: '#070a16',
  spaceEdge: '#0b1024',
  star: '#e8ecf7',
  starDim: '#8b93b8',
  nebulaA: '#1c2450',
  nebulaB: '#3a1c4d',
  nebulaC: '#0e2a33',
  ship: '#ffd166',
  shipGlow: '#ff9f43',
  thrust: '#7dd7ff',
  fuel: '#3ddc97',
  hull: '#ff6b6b',
  data: '#7dd7ff',
  beacon: '#ffd166',
  station: '#9be7ff',
  gasGiant: '#e8a34c',
  panel: 'rgba(10, 15, 32, 0.82)',
  panelEdge: '#2a3556',
  text: '#eef1f5',
  muted: '#8b93b8',
  dim: '#5b6480',
  shroud: '#120a24',
  shroudEdge: '#7b2fbe',
  scanRing: '#7dd7ff',
  logGood: '#3ddc97',
  logWarn: '#ffb454',
  logBad: '#ff6b6b',
  title: '#ffd166',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
export const FONT_MONO = '"SF Mono", ui-monospace, "Cascadia Mono", Menlo, monospace';

/** Where the best charter is kept between visits (this browser only). */
export const BEST_KEY = 'farlight.best';
