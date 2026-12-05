// Names and words for the Veridia Reach: every system, world, subtitle and
// scan line the game can show. The world builder picks from these with the
// seeded rng; nothing here is random at runtime.
export const SYSTEMS = [
  { key: 'meridian', name: 'MERIDIAN', sub: 'Home system', star: '#ffb347', starR: 72 },
  { key: 'thale', name: 'THALE', sub: 'Dust belt', star: '#ff9a3d', starR: 64 },
  { key: 'voss', name: 'VOSS', sub: 'Gas giant', star: '#7fd4ff', starR: 68 },
  { key: 'ilya', name: 'ILYA', sub: 'Ice fields', star: '#bfe8ff', starR: 58 },
  { key: 'sable', name: 'SABLE', sub: 'Burned belt', star: '#ff7a5c', starR: 62 },
  { key: 'ostran', name: 'OSTRAN', sub: 'Deep water', star: '#8affc1', starR: 60 },
  { key: 'nyx', name: 'NYX', sub: 'The far dark', star: '#c9a7ff', starR: 66 },
];

// One entry per world: which system it orbits, its name, what the HUD calls
// it, its colour, whether it is hazardous to scan, and whether a ship can
// scoop fuel from it.
export const WORLDS = [
  { system: 0, name: 'Hearth', sub: 'Home world', color: '#8fce6e', r: 34, hazard: false, scoop: false,
    line: 'Hearth, green and quiet. This is what the Charter is for.' },
  { system: 1, name: 'Cindral', sub: 'Dust world', color: '#e8a34c', r: 30, hazard: false, scoop: false,
    line: 'Cindral — ash dunes that shift while you watch. +40 data.' },
  { system: 1, name: 'Dunemere', sub: 'Dune sea', color: '#d98a4b', r: 32, hazard: true, scoop: false,
    line: 'Dunemere — ferric dunes that sing in the wind. +80 data, hull -5.' },
  { system: 2, name: 'Voss Prime', sub: 'Banded giant', color: '#7fe07f', r: 44, hazard: false, scoop: false,
    line: 'Voss Prime — banded storms wider than worlds. +40 data.' },
  { system: 2, name: 'Kettle', sub: 'Gas giant', color: '#5ec8e8', r: 46, hazard: false, scoop: true,
    line: 'Kettle — hydrogen skies. Scoop fuel here, pilot.' },
  { system: 3, name: 'Ilya Minor', sub: 'Ice world', color: '#cfe9ff', r: 28, hazard: false, scoop: false,
    line: 'Ilya Minor — frozen seas under a thin sky. +40 data.' },
  { system: 3, name: 'Halcyon', sub: 'Ocean world', color: '#4fb3ff', r: 36, hazard: false, scoop: false,
    line: 'Halcyon — one ocean, no shore. +40 data.' },
  { system: 4, name: 'Sable Reach', sub: 'Desert world', color: '#e8c05c', r: 32, hazard: false, scoop: false,
    line: 'Sable Reach — glass deserts, old and patient. +40 data.' },
  { system: 4, name: 'Ember', sub: 'Volcanic world', color: '#ff6a3d', r: 30, hazard: true, scoop: false,
    line: 'Ember — lava seas under black glass. +80 data, hull -5.' },
  { system: 5, name: 'Ostran Deep', sub: 'Gas giant', color: '#3fd2a0', r: 46, hazard: false, scoop: true,
    line: 'Ostran Deep — deep hydrogen, easy scooping. Fuel up here.' },
  { system: 5, name: 'Pella', sub: 'Jungle world', color: '#5cd67f', r: 34, hazard: false, scoop: false,
    line: 'Pella — jungle down to the bedrock. +40 data.' },
  { system: 6, name: 'Nyx Veil', sub: 'Dark world', color: '#9a7fd8', r: 32, hazard: false, scoop: false,
    line: 'Nyx Veil — starlight barely reaches here. +40 data.' },
];

export const BEACON_LINE = (name) => `${name}: Beacon secured. Somewhere, a map gets less blank.`;
export const CHART_LINE = 'Old star chart found — the beacons lie further east. Follow the chart.';
export const EDDY_LINE = 'Shroud eddy found — the wall falls back. Breathe, pilot.';
export const ALL_BEACONS_LINE = 'Beacons 5 of 5. The Charter holds — bring her home to Meridian Station.';
export const DOCK_LINE = 'Docked at Meridian Station — refuelling and repairs.';
export const SCOOP_LINE = 'Scooping hydrogen — tanks filling.';
export const INTRO_LINES = [
  'Launch from Meridian Station. The Reach is uncharted.',
  'Charter: secure 5 beacons, then come home.',
];
