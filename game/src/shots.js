// Staged scenes and the autopilot for FARLIGHT. The autopilot flies the
// exact same world.update the browser loop drives, on a fixed timestep, so
// the staged screenshots show real play and the seed sweep measures the real
// game. No browser globals at import time.
import { CONFIG } from './config.js';

const DT = 1 / 30;

function clampAngle(d) {
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

// Steer toward a point: turn at full rate, thrust when roughly on course,
// ease off close in while fast so the ship can settle.
function steerTo(ship, tx, ty) {
  const dx = tx - ship.x;
  const dy = ty - ship.y;
  const dist = Math.hypot(dx, dy);
  const speed = Math.hypot(ship.vx, ship.vy);
  const want = Math.atan2(dy, dx);
  const diff = clampAngle(want - ship.angle);
  const input = { left: false, right: false, thrust: false, scan: false, navTarget: null };
  if (diff > 0.1) input.right = true;
  else if (diff < -0.1) input.left = true;
  // Cruise at ~210 px/s: thrust only while under the cruise speed (or while
  // slow close in), so the ship coasts on damping instead of burning fuel
  // at full throttle the whole way.
  if (Math.abs(diff) < 0.7 && speed < 210 && (dist > 150 || speed < 120)) input.thrust = true;
  return { input, dist, speed };
}

function nearestScoop(world, ship) {
  let best = null;
  let bestD = Infinity;
  world.worlds.forEach((w) => {
    if (!w.scoop) return;
    const d = Math.hypot(w.x - ship.x, w.y - ship.y);
    if (d < bestD) {
      bestD = d;
      best = w;
    }
  });
  return best ? { world: best, dist: bestD } : null;
}

// One autopilot decision: returns the input for this step.
function pilotInput(world) {
  const s = world.state;
  const ship = s.ship;

  // Fuel first, always: a ship that runs dry on the way home loses with all
  // five beacons in the hold. Refuel at the nearest gas giant (or the
  // station if it is closer) until the tanks are over 85.
  if (s.fuel < 40) {
    const scoop = nearestScoop(world, ship);
    const stationD = Math.hypot(world.station.x - ship.x, world.station.y - ship.y);
    if (scoop && scoop.dist < stationD) {
      const { input, dist } = steerTo(ship, scoop.world.x, scoop.world.y);
      if (dist < scoop.world.r + CONFIG.scoopRange) {
        // Sit on the giant and scoop until the tanks are full.
        return { left: false, right: false, thrust: false, scan: false, navTarget: null };
      }
      return input;
    }
    const { input } = steerTo(ship, world.station.x, world.station.y);
    return input;
  }

  // All beacons secured: go home and dock.
  if (s.beacons >= CONFIG.beaconCount) {
    const st = world.station;
    const d = Math.hypot(st.x - ship.x, st.y - ship.y);
    const speed = Math.hypot(ship.vx, ship.vy);
    if (d < CONFIG.dockRadius && speed < CONFIG.dockSpeed) {
      return { left: false, right: false, thrust: false, scan: false, navTarget: null };
    }
    // Gentle approach: only thrust while slow and aligned.
    const { input } = steerTo(ship, st.x, st.y);
    if (d < 220 && speed > 45) input.thrust = false;
    return input;
  }

  // Otherwise: fly to the nearest unscanned world and scan it.
  const near = world.nearestWorld(ship.x, ship.y, true);
  if (!near) {
    // Nothing left to scan but beacons remain (should not happen): head east.
    return steerTo(ship, ship.x + 800, ship.y).input;
  }
  const w = near.world;
  const { input, dist } = steerTo(ship, w.x, w.y);
  if (dist < w.r + CONFIG.scanRange) {
    // In range: hold still and scan instead of flying through the world.
    return { left: false, right: false, thrust: false, scan: true, navTarget: null };
  }
  return input;
}

// Fly the world headlessly until it ends or the step budget runs out.
// Returns the final screen: 'won', 'lost', or 'playing'.
export function runAutopilot(world, maxSeconds = 600) {
  const steps = Math.floor(maxSeconds / DT);
  for (let i = 0; i < steps; i += 1) {
    if (world.state.over) break;
    // Refuelling pause: while scooping, hold still until the tanks refill.
    const s = world.state;
    const input = pilotInput(world);
    world.update(DT, input);
    if (s.scooping && s.fuel < 85 && s.beacons < CONFIG.beaconCount) {
      // Keep scooping: stay put next to the giant.
      let guard = 0;
      while (s.fuel < 85 && !s.over && guard < 30 * 60) {
        world.update(DT, { left: false, right: false, thrust: false, scan: false, navTarget: null });
        guard += 1;
      }
    }
  }
  return world.state.screen;
}

// Stage one named scene on a fresh world and hand back a small scene object
// the renderer and the driver use. The world keeps simulating only where the
// scene needs it; 'end' flies the whole run with the autopilot.
export function stageShot(name, world) {
  const s = world.state;
  if (name === 'start') {
    s.screen = 'title';
    return { screen: 'title', name };
  }
  if (name === 'play') {
    world.start();
    // Fly until about 25 s in, mid-scan on the next world after the first —
    // far enough into the scan that the dashed ring reads on camera.
    const steps = Math.floor(90 / DT);
    for (let i = 0; i < steps; i += 1) {
      if (s.over) break;
      if (s.time >= 25 && s.stats.scanned >= 1 && s.scanning && s.scanning.progress > 0.4) break;
      world.update(DT, pilotInput(world));
    }
    return { screen: 'playing', name };
  }
  if (name === 'discovery') {
    world.start();
    // Fly further out — mid-scan on a later world, several scans in.
    const steps = Math.floor(150 / DT);
    for (let i = 0; i < steps; i += 1) {
      if (s.over) break;
      if (s.time >= 55 && s.stats.scanned >= 4 && s.scanning && s.scanning.progress > 0.4) break;
      world.update(DT, pilotInput(world));
    }
    // The banner shows the latest scan line, like a discovery callout.
    const lastScan = [...s.log].reverse().find((e) => e.text.includes('—'));
    if (lastScan) {
      s.banner = lastScan.text;
      s.bannerAt = s.time;
    }
    return { screen: 'playing', name };
  }
  if (name === 'end') {
    world.start();
    const screen = runAutopilot(world, 600);
    return { screen, name };
  }
  throw new Error(`unknown shot ${name}`);
}
