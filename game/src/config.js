// Tuning and colours for FARLIGHT. One place holds every number the rules
// and the renderer agree on, so balancing is a single edit here.
export const CONFIG = {
  viewW: 1280,
  viewH: 720,

  // Flight
  turnRate: 3.4, // rad per second
  thrustAccel: 300, // px per second squared
  damping: 0.55, // velocity decay per second
  maxSpeed: 320,
  thrustFuel: 2.4, // fuel per second of thrust
  fuelMax: 100,
  hullMax: 100,
  shipRadius: 10,

  // Scanning
  scanRange: 130, // beyond a world's radius
  scanTime: 1.6, // seconds of holding to chart a world
  dataNormal: 40,
  dataHazard: 80,
  hazardHull: 5,
  anomalyBonus: 20,

  // Fuel and repair
  scoopRate: 30, // fuel per second near a gas giant
  scoopRange: 60, // beyond a gas giant's radius
  dockRadius: 90,
  dockSpeed: 60, // must be slower than this to dock
  dockFuelRate: 25,
  dockRepairRate: 10,
  fuelWarn: 30,
  hullWarn: 25,

  // Asteroids
  asteroidCount: 5, // per system
  asteroidOrbit: 520,
  asteroidRadius: 14,
  asteroidDamage: 5,
  strikeCooldown: 1.0,

  // The Shroud
  shroudStartX: -1500,
  shroudSpeed: 5.5, // px per second, eastward: reaches Meridian Station at ~209 s
  shroudPushback: 700, // px the eddy pushes the wall back

  // World layout
  systemGap: 2600,
  worldCount: 12,
  beaconCount: 5,
};

export const COLORS = {
  space: '#070b16',
  spaceEdge: '#0b1226',
  star: '#ffffff',
  gold: '#f5c04e',
  goldDim: '#c9a24a',
  amber: '#ffb347',
  green: '#5cd67f',
  greenDim: '#3f9e5c',
  red: '#ff5c5c',
  redDim: '#b03a3a',
  white: '#e8ecf4',
  dim: '#9aa3b8',
  faint: '#6b7488',
  panel: 'rgba(10, 16, 32, 0.72)',
  panelEdge: '#26314f',
  hull: '#dfe6f2',
  shroud: '#a03d8f',
  navLine: '#f5c04e',
};
