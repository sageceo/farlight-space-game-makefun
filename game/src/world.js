// The world of FARLIGHT: the Reach, the ship, and the rules. Pure simulation —
// no browser globals at import time, so the headless autopilot and the
// browser loop both drive the same code through world.update(dt, input).
import { CONFIG } from './config.js';
import { SYSTEMS, WORLDS, BEACON_LINE, CHART_LINE, EDDY_LINE, ALL_BEACONS_LINE, DOCK_LINE, SCOOP_LINE, INTRO_LINES } from './names.js';
import { makeRng } from './random.js';

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function fmtClock(t) {
  const s = Math.max(0, Math.floor(t));
  const m = Math.floor(s / 60);
  return `T+${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function createWorld(seed) {
  const rng = makeRng(seed);
  const systems = SYSTEMS.map((def, i) => ({
    ...def,
    x: i * CONFIG.systemGap,
    y: rng.range(-260, 260),
  }));

  // Worlds sit on seeded orbits around their system's star.
  const worlds = WORLDS.map((def) => {
    const sys = systems[def.system];
    const orbit = rng.range(260, 430);
    const angle = rng.range(0, Math.PI * 2);
    return {
      ...def,
      system: def.system,
      x: sys.x + Math.cos(angle) * orbit,
      y: sys.y + Math.sin(angle) * orbit * 0.62,
      scanned: false,
      beacon: false,
      anomaly: null,
      scanProgress: 0,
    };
  });

  // Five beacons: one world in each of five different systems, never Meridian.
  const beaconSystems = rng.shuffle([1, 2, 3, 4, 5, 6]).slice(0, CONFIG.beaconCount);
  beaconSystems.forEach((sysIndex) => {
    const candidates = worlds.filter((w) => w.system === sysIndex);
    rng.pick(candidates).beacon = true;
  });

  // Two anomalies on non-beacon, non-home worlds.
  const anomalyPool = rng.shuffle(worlds.filter((w) => !w.beacon && w.system !== 0));
  anomalyPool[0].anomaly = 'chart';
  anomalyPool[1].anomaly = 'eddy';

  // Asteroid belts: five rocks per system, drifting on slow orbits.
  const asteroids = [];
  systems.forEach((sys) => {
    for (let i = 0; i < CONFIG.asteroidCount; i += 1) {
      const angle = rng.range(0, Math.PI * 2);
      asteroids.push({
        system: systems.indexOf(sys),
        angle,
        orbit: CONFIG.asteroidOrbit + rng.range(-70, 70),
        speed: rng.range(0.02, 0.06) * (rng.next() < 0.5 ? 1 : -1),
        x: 0,
        y: 0,
        r: CONFIG.asteroidRadius,
      });
    }
  });

  const station = { x: systems[0].x - 350, y: systems[0].y + 180 };

  const state = {
    seed,
    screen: 'title', // title | playing | paused | won | lost
    time: 0,
    fuel: CONFIG.fuelMax,
    hull: CONFIG.hullMax,
    data: 0,
    beacons: 0,
    distance: 0,
    won: false,
    over: false,
    endLine: '',
    docked: false,
    scooping: false,
    scanning: null, // the world currently being scanned
    shroudX: CONFIG.shroudStartX,
    shroudSeconds: 0,
    banner: null,
    bannerAt: 0,
    status: '',
    log: [],
    stats: { scanned: 0, strikes: 0 },
    strikeImmuneUntil: 0,
  };

  const world = {
    state,
    systems,
    worlds,
    asteroids,
    station,
    rng,
    update,
    log,
    start,
    togglePause,
    restart,
  };

  function log(text, kind = 'info') {
    state.log.push({ t: state.time, text, kind });
    if (state.log.length > 40) state.log.splice(0, state.log.length - 40);
  }

  function start() {
    state.screen = 'playing';
  }

  function togglePause() {
    if (state.screen === 'playing') state.screen = 'paused';
    else if (state.screen === 'paused') state.screen = 'playing';
  }

  function restart() {
    // Rebuild in place: keep this state object's identity (every closure
    // holds it) and swap its fields for a fresh run's.
    const fresh = createWorld(seed);
    Object.keys(state).forEach((k) => delete state[k]);
    Object.assign(state, fresh.state);
    world.systems = fresh.systems;
    world.worlds = fresh.worlds;
    world.asteroids = fresh.asteroids;
    world.station = fresh.station;
    world.rng = fresh.rng;
    state.screen = 'title';
  }

  // The ship lives on the state so the driver and the renderer read it the
  // same way: state.ship = { x, y, vx, vy, angle }.
  state.ship = {
    x: station.x,
    y: station.y + 120,
    vx: 0,
    vy: 0,
    angle: 0,
  };
  // The Shroud countdown and the opening log lines are true from the start,
  // so the title screen already shows them.
  state.shroudSeconds = (state.ship.x - CONFIG.shroudStartX) / CONFIG.shroudSpeed;
  INTRO_LINES.forEach((line) => log(line, 'info'));

  function nearestWorld(x, y, onlyUnscanned) {
    let best = null;
    let bestD = Infinity;
    world.worlds.forEach((w) => {
      if (onlyUnscanned && w.scanned) return;
      const d = Math.hypot(w.x - x, w.y - y);
      if (d < bestD) {
        bestD = d;
        best = w;
      }
    });
    return best ? { world: best, dist: bestD } : null;
  }

  function finishScan(w) {
    w.scanned = true;
    w.scanProgress = 0;
    state.stats.scanned += 1;
    const gain = w.hazard ? CONFIG.dataHazard : CONFIG.dataNormal;
    state.data += gain;
    if (w.hazard) {
      state.hull = Math.max(0, state.hull - CONFIG.hazardHull);
      log(`${w.name} — ${w.line}`, 'warn');
    } else {
      log(`${w.name} — ${w.line}`, 'info');
    }
    if (w.anomaly === 'chart') {
      state.data += CONFIG.anomalyBonus;
      log(CHART_LINE, 'good');
      state.banner = 'Old star chart — the beacons lie further east';
      state.bannerAt = state.time;
    } else if (w.anomaly === 'eddy') {
      state.data += CONFIG.anomalyBonus;
      state.shroudX -= CONFIG.shroudPushback;
      log(EDDY_LINE, 'good');
      state.banner = 'Shroud eddy — the wall falls back';
      state.bannerAt = state.time;
    }
    if (w.beacon) {
      state.beacons += 1;
      log(BEACON_LINE(w.name), 'good');
      log(`Beacons ${state.beacons} of 5.`, 'good');
      state.banner = `${w.name}: Beacon secured`;
      state.bannerAt = state.time;
      if (state.beacons >= CONFIG.beaconCount) {
        log(ALL_BEACONS_LINE, 'good');
      }
    }
    if (state.hull <= 0) endRun(false, 'Hull breach — Kestrel is lost.');
  }

  function endRun(won, line) {
    state.won = won;
    state.over = true;
    state.screen = won ? 'won' : 'lost';
    state.endLine = line;
    log(line, won ? 'good' : 'bad');
  }

  // One simulation step. input: { left, right, thrust, scan, navTarget }
  // where navTarget is { x, y } in world space or null. Tap-to-fly is
  // resolved by input.js before this runs: when no turn/thrust key is held,
  // it fills left/right/thrust from the nav target.
  function update(dt, input) {
    if (state.screen !== 'playing') return;
    const ship = state.ship;
    state.time += dt;

    // Steering and thrust.
    if (input.left) ship.angle -= CONFIG.turnRate * dt;
    if (input.right) ship.angle += CONFIG.turnRate * dt;
    let thrusting = false;
    if (input.thrust && state.fuel > 0) {
      ship.vx += Math.cos(ship.angle) * CONFIG.thrustAccel * dt;
      ship.vy += Math.sin(ship.angle) * CONFIG.thrustAccel * dt;
      state.fuel = Math.max(0, state.fuel - CONFIG.thrustFuel * dt);
      thrusting = true;
    }
    const damp = Math.exp(-CONFIG.damping * dt);
    ship.vx *= damp;
    ship.vy *= damp;
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > CONFIG.maxSpeed) {
      ship.vx = (ship.vx / speed) * CONFIG.maxSpeed;
      ship.vy = (ship.vy / speed) * CONFIG.maxSpeed;
    }
    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;
    ship.x = clamp(ship.x, -900, 16800);
    ship.y = clamp(ship.y, -1400, 1400);
    state.distance += Math.hypot(ship.vx, ship.vy) * dt;
    state.thrusting = thrusting;

    // Asteroids drift on their orbits; a hit costs hull and bounces the ship.
    world.asteroids.forEach((a) => {
      const sys = world.systems[a.system];
      a.angle += a.speed * dt;
      a.x = sys.x + Math.cos(a.angle) * a.orbit;
      a.y = sys.y + Math.sin(a.angle) * a.orbit * 0.6;
    });
    if (state.time >= state.strikeImmuneUntil) {
      for (const a of world.asteroids) {
        const d = Math.hypot(a.x - ship.x, a.y - ship.y);
        if (d < a.r + CONFIG.shipRadius) {
          state.hull = Math.max(0, state.hull - CONFIG.asteroidDamage);
          state.stats.strikes += 1;
          state.strikeImmuneUntil = state.time + CONFIG.strikeCooldown;
          const push = Math.atan2(ship.y - a.y, ship.x - a.x);
          ship.vx = Math.cos(push) * 140;
          ship.vy = Math.sin(push) * 140;
          a.angle += 0.6;
          log('Asteroid strike. Hull -5.', 'bad');
          state.banner = 'Asteroid strike — hull -5';
          state.bannerAt = state.time;
          break;
        }
      }
    }
    if (state.hull <= 0) {
      endRun(false, 'Hull breach — Kestrel is lost.');
      return;
    }

    // Docking at Meridian Station: slow and close refuels and repairs.
    const st = world.station;
    const dockD = Math.hypot(st.x - ship.x, st.y - ship.y);
    const curSpeed = Math.hypot(ship.vx, ship.vy);
    state.docked = dockD < CONFIG.dockRadius && curSpeed < CONFIG.dockSpeed;
    if (state.docked) {
      state.fuel = Math.min(CONFIG.fuelMax, state.fuel + CONFIG.dockFuelRate * dt);
      state.hull = Math.min(CONFIG.hullMax, state.hull + CONFIG.dockRepairRate * dt);
      state.status = DOCK_LINE;
      if (state.beacons >= CONFIG.beaconCount) {
        endRun(true, 'Charter complete. The Reach is mapped. Welcome home, pilot.');
        return;
      }
    }

    // Scooping at a gas giant refuels while near it.
    state.scooping = false;
    world.worlds.forEach((w) => {
      if (!w.scoop) return;
      if (Math.hypot(w.x - ship.x, w.y - ship.y) < w.r + CONFIG.scoopRange) {
        state.scooping = true;
        state.fuel = Math.min(CONFIG.fuelMax, state.fuel + CONFIG.scoopRate * dt);
      }
    });
    if (state.scooping && !state.docked) state.status = SCOOP_LINE;

    // Scanning: hold near a world to chart it.
    state.scanning = null;
    const near = nearestWorld(ship.x, ship.y, false);
    if (near && near.dist < near.world.r + CONFIG.scanRange && !near.world.scanned) {
      const w = near.world;
      if (input.scan) {
        w.scanProgress += dt / CONFIG.scanTime;
        state.scanning = { world: w, progress: Math.min(1, w.scanProgress) };
        if (w.scanProgress >= 1) finishScan(w);
      } else {
        w.scanProgress = Math.max(0, w.scanProgress - (dt / CONFIG.scanTime) * 2);
      }
    } else {
      world.worlds.forEach((w) => {
        if (!w.scanned) w.scanProgress = Math.max(0, w.scanProgress - (dt / CONFIG.scanTime) * 2);
      });
    }

    // The Shroud advances from the west.
    state.shroudX += CONFIG.shroudSpeed * dt;
    state.shroudSeconds = Math.max(0, (ship.x - state.shroudX) / CONFIG.shroudSpeed);
    if (state.shroudX >= ship.x - 10) {
      endRun(false, 'The Shroud took the Kestrel.');
      return;
    }

    // Status line and warnings.
    if (!state.docked && !state.scooping) {
      if (state.fuel <= 0 && curSpeed < 8) {
        endRun(false, 'Out of fuel, adrift in the dark.');
        return;
      }
      if (state.fuel <= CONFIG.fuelWarn) state.status = 'Fuel low — scoop a gas giant or dock at the station.';
      else if (state.shroudSeconds < 30) state.status = 'The Shroud is close — keep moving east.';
      else if (state.beacons >= CONFIG.beaconCount) state.status = 'All beacons secured — dock at Meridian Station.';
      else state.status = '';
    }
    if (state.banner && state.time - state.bannerAt > 4) state.banner = null;
  }

  // Expose the helpers the renderer and the autopilot need.
  world.fmtClock = fmtClock;
  world.angleDiff = angleDiff;
  world.nearestWorld = nearestWorld;
  world.endRun = endRun;

  return world;
}
