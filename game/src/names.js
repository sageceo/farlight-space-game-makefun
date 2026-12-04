// Names for the Veridia Reach: every system, world and discovery is named here, so
// no name in the game is borrowed from another game, film or book.

export const CHARTER = 'Meridian Charter';
export const SHIP_NAME = 'Kestrel';
export const REACH = 'Veridia Reach';
export const HOME_STATION = 'Meridian Station';

/** The seven systems of the Reach, west to east, as the map lays them out. */
export const SYSTEMS = [
  { name: 'Meridian', tag: 'Home system' },
  { name: 'Thale', tag: 'Dust belt' },
  { name: 'Voss', tag: 'Gas giant' },
  { name: 'Ilya', tag: 'Ice fields' },
  { name: 'Sable', tag: 'Dark worlds' },
  { name: 'Ostran', tag: 'The Derelict' },
  { name: 'Nyx', tag: 'Far edge' },
];

/** Worlds per system, in the order they are charted. */
export const WORLDS = {
  Meridian: [
    { name: 'Hearth', kind: 'terran', trait: 'terraced farms under a amber sky' },
  ],
  Thale: [
    { name: 'Dunemere', kind: 'desert', trait: 'ferric dunes that sing in the wind' },
    { name: 'Cindral', kind: 'volcanic', trait: 'cryovolcanoes venting bright gas' },
  ],
  Voss: [
    { name: 'Voss Prime', kind: 'giant', trait: 'banded storms wider than worlds' },
    { name: 'Kettle', kind: 'moon', trait: 'tidal caverns full of black ice' },
  ],
  Ilya: [
    { name: 'Ferrux', kind: 'mineral', trait: 'glass deserts of frozen silica' },
    { name: "Glacier's Tear", kind: 'ice', trait: 'methane lakes under a cracked shell' },
  ],
  Sable: [
    { name: 'Umbra', kind: 'dark', trait: 'bioluminescent reefs in the night sea' },
    { name: 'Lumen', kind: 'bright', trait: 'fungal forests that glow at dusk' },
  ],
  Ostran: [
    { name: 'Carrow', kind: 'rocky', trait: 'ancient basalt arches, unweathered' },
    { name: 'The Derelict', kind: 'wreck', trait: 'a silent ark, cold for a century' },
  ],
  Nyx: [
    { name: 'Eventide', kind: 'twilight', trait: 'a permanent sunset on one face' },
    { name: 'Last Light', kind: 'far', trait: 'auroras over a world of deep water' },
  ],
};

/** What a scan can find on a world that is not a beacon. */
export const FINDINGS = {
  mineral: [
    'ferric dunes',
    'glass deserts of frozen silica',
    'seams of bright ore',
    'crystal fields',
  ],
  bio: [
    'bioluminescent reefs',
    'fungal forests that glow at dusk',
    'migrating spore clouds',
    'tidepool colonies',
  ],
  hazard: [
    'corrosive atmosphere',
    'seismic unrest',
    'radiation belts',
    'unstable crust',
  ],
  anomaly: [
    'a signal cache',
    'an old star chart',
    'a shroud eddy',
    'a buried relay',
  ],
};

/** Flavour lines for the log when a beacon is secured. */
export const BEACON_LINES = [
  'Beacon secured. The Charter lights one more candle.',
  'Beacon secured. Somewhere, a map gets less blank.',
  'Beacon secured. The Reach is listening back.',
  'Beacon secured. One more light in the dark.',
  'Beacon secured. The Charter holds.',
];
