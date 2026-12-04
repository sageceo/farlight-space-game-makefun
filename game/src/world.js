// FARLIGHT's world: the map of the Veridia Reach, the ship, and every rule that
// moves them — thrust and drift, fuel, scanning, the Shroud, flares, asteroids,
// beacons and the run home. One fixed step (STEP) advances it; the renderer only
// draws what this file owns.

import {
  ASTEROID,
  BEACONS,
  FIELD,
  FUEL,
  HULL,
  MAP,
  SCAN,
  SHIP,
  SHROUD,
  STARS,
  STEP,
} from './config.js';
import { createRandom, int, pick, range } from './random.js';
import {
  BEACON_LINES,
  FINDINGS,
  HOME_STATION,
  SYSTEMS,
  WORLDS,
} from './names.js';

export const EVENT_NONE = 0;
export const EVENT_SCAN = 1;
export const EVENT_BEACON = 2;
export const EVENT_HIT = 4;
export const EVENT_FLARE = 8;
export const EVENT_DOCK = 16;
export const EVENT_WIN = 32;
export const EVENT_OVER = 64;
export const EVENT_CACHE = 128;
export const EVENT_ANOMALY = 256;
export const EVENT_SCOOP = 512;
export const EVENT_SCAN_START = 1024;

const TAU = Math.PI * 2;

/** System x/y anchors, west to east, with a little seeded jitter at build. */
const ANCHORS = [
  { x: 450, y: 1500 },
  { x: 1150, y: 900 },
  { x: 1750, y: 2100 },
  { x: 2350, y: 800 },
  { x: 2950, y: 1900 },
  { x: 3600, y: 1000 },
  { x: 4300, y: 1600 },
];

const STAR_HUES = [38, 28, 190, 150, 265, 330, 210];

/** Systems whose planets can hide a Charter Beacon. */
const BEACON_SYSTEMS = ['Thale', 'Voss', 'Ilya', 'Sable', 'Nyx'];

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function angleTo(ax, ay, bx, by) {
  return Math.atan2(by - ay, bx - ax);
}

/** Shortest signed turn from `from` to `to`, in radians. */
export function angleDelta(from, to) {
  let d = (to - from) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}

export function formatTime(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(total / 60);
  const secs = total % 60;
  return `T+${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function createWorld(seed) {
  const random = createRandom(seed);
  const state = {
    time: 0,
    fuel: FUEL.max,
    hull: HULL.max,
    data: 0,
    beacons: 0,
    chartRevealed: false,
    shroudX: SHROUD.startX,
    shroudCalmUntil: 0,
    ship: { x: 0, y: 0, vx: 0, vy: 0, angle: 0, thrusting: false, invulnerable: 0 },
    systems: [],
    caches: [],
    particles: [],
    log: [],
    scan: { planet: null, progress: 0 },
    docked: false,
    scooping: false,
    inShroud: false,
    won: false,
    over: null,
    stats: { scanned: 0, distance: 0, flares: 0 },
  };

  function log(text, kind) {
    state.log.push({ t: formatTime(state.time), text, kind: kind ?? 'info' });
    if (state.log.length > 8) state.log.shift();
  }

  function spawnParticles(x, y, count, colour, speed) {
    for (let i = 0; i < count; i += 1) {
      if (state.particles.length > 220) return;
      const a = random() * TAU;
      const s = range(random, speed * 0.3, speed);
      state.particles.push({
        x, y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        life: range(random, 0.4, 0.9),
        maxLife: 0.9,
        colour,
        size: range(random, 1.5, 3.5),
      });
    }
  }

  function build() {
    state.systems = SYSTEMS.map((def, index) => {
      const anchor = ANCHORS[index];
      const x = anchor.x + range(random, -60, 60);
      const y = anchor.y + range(random, -60, 60);
      const system = {
        name: def.name,
        tag: def.tag,
        x, y,
        starRadius: range(random, 46, 62),
        starHue: STAR_HUES[index],
        flareAt: range(random, 18, 30),
        flareWarnAt: 0,
        flaring: false,
        planets: [],
        station: null,
        asteroids: [],
      };
      const worlds = WORLDS[def.name];
      worlds.forEach((w, wi) => {
        const angle = range(random, 0, TAU);
        const orbit = w.kind === 'giant' ? 300 : range(random, 150, 260);
        const planet = {
          name: w.name,
          kind: w.kind,
          trait: w.trait,
          x: x + Math.cos(angle) * orbit,
          y: y + Math.sin(angle) * orbit,
          radius: w.kind === 'giant' ? 52 : w.kind === 'moon' ? 16 : range(random, 24, 34),
          hue: int(random, 0, 359),
          scanned: false,
          hasBeacon: false,
          finding: null,
          anomaly: null,
        };
        system.planets.push(planet);
      });
      if (def.name === 'Meridian') {
        system.station = { name: HOME_STATION, x: x + 190, y: y - 120 };
        system.planets[0].scanned = true; // Hearth is charted before launch.
      }
      if (def.name === 'Ilya' || def.name === 'Ostran') {
        for (let i = 0; i < ASTEROID.perField; i += 1) {
          const a = random() * TAU;
          const r = range(random, 320, 560);
          system.asteroids.push({
            x: x + Math.cos(a) * r,
            y: y + Math.sin(a) * r,
            vx: range(random, -ASTEROID.driftMax, ASTEROID.driftMax),
            vy: range(random, -ASTEROID.driftMax, ASTEROID.driftMax),
            radius: range(random, ASTEROID.radiusMin, ASTEROID.radiusMax),
            spin: range(random, -0.6, 0.6),
            angle: random() * TAU,
          });
        }
      }
      return system;
    });

    // One beacon per beacon system, on a non-giant world.
    BEACON_SYSTEMS.forEach((name) => {
      const system = state.systems.find((s) => s.name === name);
      const candidates = system.planets.filter((p) => p.kind !== 'giant');
      pick(random, candidates).hasBeacon = true;
    });

    // Every other world gets a finding; anomalies hide among them.
    state.systems.forEach((system) => {
      system.planets.forEach((planet) => {
        if (planet.scanned || planet.hasBeacon) return;
        const roll = random();
        if (roll < 0.38) planet.finding = 'mineral';
        else if (roll < 0.62) planet.finding = 'bio';
        else if (roll < 0.8) planet.finding = 'hazard';
        else {
          planet.finding = 'anomaly';
          planet.anomaly = pick(random, ['cache', 'chart', 'calm']);
        }
      });
    });

    state.ship.x = state.systems[0].station.x;
    state.ship.y = state.systems[0].station.y + 90;
    state.ship.angle = -Math.PI / 2;
    log('Launch from Meridian Station. The Reach is uncharted.', 'info');
    log('Charter: secure 5 beacons, then come home.', 'good');
  }

  function nearestUnscannedPlanet() {
    let best = null;
    let bestD = Infinity;
    state.systems.forEach((system) => {
      system.planets.forEach((planet) => {
        if (planet.scanned) return;
        const d = distance(state.ship.x, state.ship.y, planet.x, planet.y);
        if (d < bestD) {
          bestD = d;
          best = planet;
        }
      });
    });
    return best === null ? null : { planet: best, distance: bestD };
  }

  function nearestStation() {
    const home = state.systems[0];
    return {
      station: home.station,
      distance: distance(state.ship.x, state.ship.y, home.station.x, home.station.y),
    };
  }

  function nearestGiant() {
    const voss = state.systems.find((s) => s.name === 'Voss');
    const giant = voss.planets.find((p) => p.kind === 'giant');
    return {
      planet: giant,
      distance: distance(state.ship.x, state.ship.y, giant.x, giant.y),
    };
  }

  function completeScan(planet) {
    planet.scanned = true;
    state.stats.scanned += 1;
    let events = EVENT_SCAN;
    const label = `${planet.name} — ${planet.trait}`;
    if (planet.hasBeacon) {
      state.beacons += 1;
      state.data += SCAN.dataBeacon;
      log(`${planet.name}: ${pick(random, BEACON_LINES)}`, 'good');
      log(`Beacons ${state.beacons} of ${BEACONS}.`, 'good');
      spawnParticles(planet.x, planet.y, 26, '#ffd166', 120);
      events |= EVENT_BEACON;
    } else if (planet.finding === 'mineral') {
      state.data += SCAN.dataMineral;
      log(`Scanned ${label}. +${SCAN.dataMineral} data.`, 'info');
    } else if (planet.finding === 'bio') {
      state.data += SCAN.dataBio;
      log(`Scanned ${label}. +${SCAN.dataBio} data.`, 'info');
    } else if (planet.finding === 'hazard') {
      state.data += SCAN.dataHazard;
      state.hull = Math.max(0, state.hull - HULL.hazardScan);
      log(`Scanned ${label}. +${SCAN.dataHazard} data, hull -${HULL.hazardScan}.`, 'warn');
      spawnParticles(state.ship.x, state.ship.y, 14, '#ff6b6b', 90);
      events |= EVENT_HIT;
    } else if (planet.finding === 'anomaly') {
      state.data += SCAN.dataAnomaly;
      events |= EVENT_ANOMALY;
      if (planet.anomaly === 'cache') {
        const a = random() * TAU;
        state.caches.push({
          x: planet.x + Math.cos(a) * 320,
          y: planet.y + Math.sin(a) * 320,
          taken: false,
        });
        log(`Scanned ${label}. A fuel cache is marked nearby.`, 'good');
      } else if (planet.anomaly === 'chart') {
        state.chartRevealed = true;
        log(`Scanned ${label}. An old star chart marks the beacon systems.`, 'good');
      } else {
        state.shroudCalmUntil = state.time + SHROUD.calmSeconds;
        log(`Scanned ${label}. A shroud eddy holds the front for ${SHROUD.calmSeconds}s.`, 'good');
      }
    }
    return events;
  }

  function step(dt, input) {
    if (state.won || state.over) return EVENT_NONE;
    let events = EVENT_NONE;
    const ship = state.ship;
    state.time += dt;

    // Steering and thrust.
    ship.angle += (input.turn ?? 0) * SHIP.turnSpeed * dt;
    const wantThrust = Boolean(input.thrust) && state.fuel > 0;
    ship.thrusting = wantThrust;
    if (wantThrust) {
      ship.vx += Math.cos(ship.angle) * SHIP.thrust * dt;
      ship.vy += Math.sin(ship.angle) * SHIP.thrust * dt;
      state.fuel = Math.max(0, state.fuel - FUEL.burnPerSecond * dt);
      if (random() < 0.6) {
        state.particles.push({
          x: ship.x - Math.cos(ship.angle) * 16,
          y: ship.y - Math.sin(ship.angle) * 16,
          vx: -Math.cos(ship.angle) * 90 + range(random, -20, 20),
          vy: -Math.sin(ship.angle) * 90 + range(random, -20, 20),
          life: 0.35, maxLife: 0.35,
          colour: '#7dd7ff', size: 2.5,
        });
      }
    }

    // Star gravity wells.
    state.systems.forEach((system) => {
      const d = distance(ship.x, ship.y, system.x, system.y);
      if (d < STARS.gravityRange && d > system.starRadius + 10) {
        const pull = STARS.gravity * (1 - d / STARS.gravityRange);
        ship.vx += ((system.x - ship.x) / d) * pull * dt;
        ship.vy += ((system.y - ship.y) / d) * pull * dt;
      }
    });

    // Drag and speed cap.
    const drag = Math.max(0, 1 - SHIP.drag * dt);
    ship.vx *= drag;
    ship.vy *= drag;
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > SHIP.maxSpeed) {
      ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
      ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
    }
    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;
    state.stats.distance += speed * dt;
    if (ship.invulnerable > 0) ship.invulnerable -= dt;

    // Map bounds: a soft wall at the Reach's edge.
    if (ship.x < 40) { ship.x = 40; ship.vx = Math.abs(ship.vx) * 0.5; }
    if (ship.x > MAP.width - 40) { ship.x = MAP.width - 40; ship.vx = -Math.abs(ship.vx) * 0.5; }
    if (ship.y < 40) { ship.y = 40; ship.vy = Math.abs(ship.vy) * 0.5; }
    if (ship.y > MAP.height - 40) { ship.y = MAP.height - 40; ship.vy = -Math.abs(ship.vy) * 0.5; }

    // The Shroud advances, unless an eddy holds it.
    if (state.time < state.shroudCalmUntil) {
      // Held: the front waits.
    } else {
      state.shroudX += SHROUD.speed * dt;
    }
    state.inShroud = ship.x < state.shroudX + 30;
    if (state.inShroud) {
      state.hull = Math.max(0, state.hull - HULL.stormPerSecond * dt);
    }

    // Solar flares: warned, then they land.
    state.systems.forEach((system) => {
      if (system.flaring) {
        if (state.time >= system.flareAt) {
          system.flaring = false;
          system.flareAt = state.time + STARS.flareEvery + range(random, 0, 10);
          state.stats.flares += 1;
          if (distance(ship.x, ship.y, system.x, system.y) < STARS.flareRange) {
            state.hull = Math.max(0, state.hull - HULL.flareHit);
            log(`Solar flare from ${system.name}. Hull -${HULL.flareHit}.`, 'bad');
            spawnParticles(ship.x, ship.y, 18, '#ff9f43', 130);
            events |= EVENT_FLARE | EVENT_HIT;
          }
        }
      } else if (state.time >= system.flareAt - STARS.flareWarn) {
        system.flaring = true;
        system.flareWarnAt = state.time;
      }
    });

    // Asteroids drift and hit.
    state.systems.forEach((system) => {
      system.asteroids.forEach((rock) => {
        rock.x += rock.vx * dt;
        rock.y += rock.vy * dt;
        rock.angle += rock.spin * dt;
        if (rock.x < system.x - 620) rock.vx = Math.abs(rock.vx);
        if (rock.x > system.x + 620) rock.vx = -Math.abs(rock.vx);
        if (rock.y < system.y - 620) rock.vy = Math.abs(rock.vy);
        if (rock.y > system.y + 620) rock.vy = -Math.abs(rock.vy);
        if (ship.invulnerable <= 0 && distance(ship.x, ship.y, rock.x, rock.y) < rock.radius + SHIP.radius) {
          state.hull = Math.max(0, state.hull - HULL.asteroidHit);
          ship.invulnerable = 1.5;
          const a = angleTo(rock.x, rock.y, ship.x, ship.y);
          ship.vx += Math.cos(a) * 120;
          ship.vy += Math.sin(a) * 120;
          log(`Asteroid strike. Hull -${HULL.asteroidHit}.`, 'bad');
          spawnParticles(ship.x, ship.y, 16, '#ff6b6b', 110);
          events |= EVENT_HIT;
        }
      });
    });

    // Docking at Meridian Station: fuel, repairs, and the run home.
    const station = nearestStation();
    state.docked = station.distance < SHIP.dockRange && speed < 90;
    if (state.docked) {
      if (state.fuel < FUEL.max) {
        state.fuel = Math.min(FUEL.max, state.fuel + FUEL.stationRate * dt);
        events |= EVENT_DOCK;
      }
      if (state.hull < HULL.max && state.data >= 1) {
        const repair = Math.min(HULL.repairRate * dt, HULL.max - state.hull, state.data / HULL.repairCost);
        state.hull += repair;
        state.data -= repair * HULL.repairCost;
      }
      if (state.beacons >= BEACONS && !state.won) {
        state.won = true;
        events |= EVENT_WIN;
        log('Charter complete. The Reach is mapped. Welcome home, pilot.', 'good');
      }
    }

    // Gas-giant scooping: slow and close fills the tanks.
    const giant = nearestGiant();
    state.scooping = giant.distance < SHIP.scoopRange && speed < 130 && state.fuel < FUEL.max;
    if (state.scooping) {
      state.fuel = Math.min(FUEL.max, state.fuel + FUEL.scoopRate * dt);
      events |= EVENT_SCOOP;
    }

    // Fuel caches.
    state.caches.forEach((cache) => {
      if (!cache.taken && distance(ship.x, ship.y, cache.x, cache.y) < 34) {
        cache.taken = true;
        state.fuel = Math.min(FUEL.max, state.fuel + FUEL.cacheAmount);
        log(`Fuel cache recovered. +${FUEL.cacheAmount} fuel.`, 'good');
        spawnParticles(cache.x, cache.y, 20, '#3ddc97', 100);
        events |= EVENT_CACHE;
      }
    });

    // Scanning: hold the scan on the nearest uncharted world in range.
    const near = nearestUnscannedPlanet();
    const inRange = near !== null && near.distance < SHIP.scanRange;
    if (Boolean(input.scan) && inRange && !state.inShroud) {
      if (state.scan.planet !== near.planet) {
        state.scan.planet = near.planet;
        state.scan.progress = 0;
        events |= EVENT_SCAN_START;
      }
      state.scan.progress += dt / SCAN.seconds;
      if (state.scan.progress >= 1) {
        state.scan.progress = 0;
        state.scan.planet = null;
        events |= completeScan(near.planet);
      }
    } else {
      if (state.scan.planet !== null) {
        state.scan.progress = Math.max(0, state.scan.progress - SCAN.decayPerSecond * dt);
        if (state.scan.progress === 0) state.scan.planet = null;
      }
    }

    // Particles age.
    state.particles = state.particles.filter((p) => {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      return p.life > 0;
    });

    // Endings.
    if (state.hull <= 0) {
      state.over = 'hull';
      events |= EVENT_OVER;
      log('Hull failure. The Kestrel goes dark.', 'bad');
    } else if (state.fuel <= 0 && speed < 6 && !state.docked && !state.scooping) {
      state.over = 'adrift';
      events |= EVENT_OVER;
      log('Tanks dry. Adrift in the Reach.', 'bad');
    }
    return events;
  }

  function reset() {
    const fresh = createWorld(seed);
    // Rebuild in place so every holder of `state` keeps working.
    Object.keys(state).forEach((k) => delete state[k]);
    Object.assign(state, fresh.state);
  }

  build();

  return {
    state,
    step,
    reset,
    log,
    nearestUnscannedPlanet,
    nearestStation,
    nearestGiant,
    distance,
    angleTo,
    angleDelta,
  };
}
