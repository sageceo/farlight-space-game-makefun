// The screenshot scenes behind ?shot=start|play|discovery|end. Each one plays the
// real rules forward from a fresh world for a fixed time or until a goal, steered
// by a simple autopilot (point at the goal, burn when lined up, brake when close,
// hold the scan in range, refuel before the tanks run dry), so every frame is
// what a real game looks like and the same seed always gives the same frame.
import { BEACONS, FUEL, SHIP, STEP } from './config.js';
import { EVENT_OVER, EVENT_WIN } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WON } from './render.js';

const START_SECONDS = 5;
const PLAY_SECONDS = 26;
const LIMIT_SECONDS = 900;
const SAMPLE_HZ = 60;

/** The pilot's goal for this step: a point to fly to, or a planet to scan. */
function pickGoal(world) {
  const state = world.state;
  if (state.beacons >= BEACONS) {
    const home = world.nearestStation();
    return { kind: 'station', x: home.station.x, y: home.station.y, planet: null };
  }
  // A battered hull is repaired at Meridian Station: fly home before it fails.
  if (state.hull < 60) {
    const home = world.nearestStation();
    return { kind: 'station', x: home.station.x, y: home.station.y, planet: null };
  }
  if (state.fuel < 35) {
    const home = world.nearestStation();
    const giant = world.nearestGiant();
    if (home.distance <= giant.distance) {
      return { kind: 'station', x: home.station.x, y: home.station.y, planet: null };
    }
    return { kind: 'giant', x: giant.planet.x, y: giant.planet.y, planet: giant.planet };
  }
  const near = world.nearestUnscannedPlanet();
  if (near === null) {
    const home = world.nearestStation();
    return { kind: 'station', x: home.station.x, y: home.station.y, planet: null };
  }
  return { kind: 'planet', x: near.planet.x, y: near.planet.y, planet: near.planet };
}

/** One frame of pilot input: steer, burn, brake, scan — and get out of danger. */
function pilotInput(world, goal) {
  const state = world.state;
  const ship = state.ship;
  const dx = goal.x - ship.x;
  const dy = goal.y - ship.y;
  const dist = Math.hypot(dx, dy);
  const speed = Math.hypot(ship.vx, ship.vy);

  // A flaring star: run straight away from it until out of range. The warning
  // ring only shows in the last 3 seconds, so start moving when a flare is
  // five seconds out and the ship is anywhere near the star.
  for (const system of state.systems) {
    if (!system.flaring && system.flareAt - state.time > 5) continue;
    const d = Math.hypot(ship.x - system.x, ship.y - system.y);
    if (d < 420) {
      const want = Math.atan2(ship.y - system.y, ship.x - system.x);
      const delta = world.angleDelta(ship.angle, want);
      return { turn: Math.abs(delta) < 0.08 ? 0 : Math.sign(delta), thrust: Math.abs(delta) < 0.7, scan: false };
    }
  }

  // An asteroid close ahead: blend the goal direction with away from the rock;
  // a rock right on top of the ship gets fled from outright.
  let nearestRock = null;
  let nearestRockDist = 180;
  for (const system of state.systems) {
    for (const rock of system.asteroids) {
      const d = Math.hypot(rock.x - ship.x, rock.y - ship.y);
      if (d < nearestRockDist) {
        nearestRockDist = d;
        nearestRock = rock;
      }
    }
  }
  if (nearestRock !== null && nearestRockDist < 70) {
    const want = Math.atan2(ship.y - nearestRock.y, ship.x - nearestRock.x);
    const delta = world.angleDelta(ship.angle, want);
    return { turn: Math.abs(delta) < 0.08 ? 0 : Math.sign(delta), thrust: Math.abs(delta) < 0.7, scan: false };
  }
  let wantX = dx;
  let wantY = dy;
  if (nearestRock !== null) {
    const awayX = ship.x - nearestRock.x;
    const awayY = ship.y - nearestRock.y;
    const awayLen = Math.hypot(awayX, awayY) || 1;
    const weight = ((180 - nearestRockDist) / 180) * 4;
    const goalLen = dist || 1;
    wantX = (dx / goalLen) + (awayX / awayLen) * weight;
    wantY = (dy / goalLen) + (awayY / awayLen) * weight;
  }

  // Scanning: hold still-ish in range and hold the scan.
  if (goal.kind === 'planet' && dist < SHIP.scanRange - 10) {
    if (speed > 50) {
      // Kill drift first: burn against the velocity.
      const want = Math.atan2(-ship.vy, -ship.vx);
      const delta = world.angleDelta(ship.angle, want);
      return {
        turn: Math.abs(delta) < 0.08 ? 0 : Math.sign(delta),
        thrust: Math.abs(delta) < 0.7,
        scan: false,
      };
    }
    return { turn: 0, thrust: false, scan: true };
  }

  // Steering: turn toward the goal (or the veer around a rock), burn when lined
  // up, brake when close and fast. The station approach is gentle: docking
  // needs the ship slow, so start braking early when the goal is home.
  let want = Math.atan2(wantY, wantX);
  let thrust = false;
  const brakeDist = goal.kind === 'station' ? 400 : 200;
  const brakeSpeed = goal.kind === 'station' ? 80 : 150;
  if (dist < brakeDist && speed > brakeSpeed) {
    // Overshooting: burn against the velocity.
    want = Math.atan2(-ship.vy, -ship.vx);
    thrust = true;
  } else if (dist > 120 || speed < 70) {
    thrust = true;
  }
  const delta = world.angleDelta(ship.angle, want);
  return {
    turn: Math.abs(delta) < 0.08 ? 0 : Math.sign(delta),
    thrust: thrust && Math.abs(delta) < 0.7,
    scan: false,
  };
}

/**
 * Set `world` to the named scene (start, play, discovery or end; any other name
 * is start) and return the screen to draw over it.
 */
export function stageShot(name, world) {
  world.reset();
  const state = world.state;
  if (name !== 'play' && name !== 'discovery' && name !== 'end') {
    for (let i = 0; i < START_SECONDS / STEP; i += 1) world.step(STEP, { turn: 0, thrust: false, scan: false });
    return { screen: SCREEN_TITLE };
  }

  const goalSeconds = name === 'play' ? PLAY_SECONDS : LIMIT_SECONDS;
  const steps = Math.floor(goalSeconds * SAMPLE_HZ);
  let lastGoal = null;
  let stuckFor = 0;
  let lastDist = Infinity;
  const skipped = new Set();
  for (let i = 0; i < steps; i += 1) {
    let goal = pickGoal(world);
    // If the pilot makes no progress toward its goal, skip that world for a while.
    const dist = Math.hypot(goal.x - state.ship.x, goal.y - state.ship.y);
    if (goal.planet !== null && goal.planet !== lastGoal) {
      lastGoal = goal.planet;
      stuckFor = 0;
      lastDist = dist;
    }
    if (dist < lastDist - 2) {
      lastDist = dist;
      stuckFor = 0;
    } else {
      stuckFor += STEP;
    }
    if (stuckFor > 20 && goal.planet !== null) {
      skipped.add(goal.planet);
      stuckFor = 0;
    }
    if (goal.planet !== null && skipped.has(goal.planet)) {
      // Fall back to the nearest uncharted world that is not skipped.
      const near = world.nearestUnscannedPlanet();
      if (near !== null && near.planet !== goal.planet) {
        goal = { kind: 'planet', x: near.planet.x, y: near.planet.y, planet: near.planet };
      }
    }
    const events = world.step(STEP, pilotInput(world, goal));
    if (events & EVENT_WIN) return { screen: SCREEN_WON };
    if (events & EVENT_OVER) return { screen: SCREEN_OVER };
    if (name === 'discovery' && state.beacons >= 1 && state.stats.scanned >= 2) {
      // Let the pilot fly on toward the next world for a while, so the frame
      // shows the ship in flight with the beacon already in the log — not the
      // same held position as the play shot.
      for (let j = 0; j < 12 / STEP; j += 1) {
        const next = pickGoal(world);
        const events2 = world.step(STEP, pilotInput(world, next));
        if (events2 & EVENT_WIN) return { screen: SCREEN_WON };
        if (events2 & EVENT_OVER) return { screen: SCREEN_OVER };
      }
      return { screen: SCREEN_PLAY };
    }
    if (name === 'play' && i >= PLAY_SECONDS / STEP) break;
  }
  if (state.won) return { screen: SCREEN_WON };
  if (state.over !== null) return { screen: SCREEN_OVER };
  return { screen: SCREEN_PLAY };
}
