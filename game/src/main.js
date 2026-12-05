// Browser bootstrap for FARLIGHT: build the world, run the loop, wire input,
// sound and the staged-shot mode the screenshot driver uses. The simulation
// itself lives in world.js; this file only drives it and paints it.
import { CONFIG } from './config.js';
import { createWorld } from './world.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { draw } from './render.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const seedParam = Number(params.get('seed'));
const seed = Number.isFinite(seedParam) && seedParam > 0 ? Math.floor(seedParam) : 7;
const shotName = params.get('shot');

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = CONFIG.viewW;
canvas.height = CONFIG.viewH;

let world = createWorld(seed);
const audio = createAudio();

// The camera follows the ship; screen (sx, sy) maps to world (x, y).
const view = { camX: world.state.ship.x, camY: world.state.ship.y };
function toWorld(sx, sy) {
  const wx = sx - CONFIG.viewW / 2 + view.camX;
  const wy = sy - CONFIG.viewH / 2 + view.camY;
  const hit = world.nearestWorld(wx, wy, false);
  return { x: wx, y: wy, world: hit && hit.dist < hit.world.r + 40 ? hit.world : null };
}

const input = createInput(canvas, toWorld);

// What the play-test driver and the screenshots read.
window.__farlight = { state: world.state, world };
window.__shotReady = false;

let lastBeacons = 0;
let lastScanned = 0;
let wasDocked = false;
let lastBlip = 0;

function frame(now, dt) {
  const edges = input.consumeEdges();
  const s = world.state;

  if (edges.mute) audio.toggle();
  if (s.screen === 'title' && (edges.enter || edges.click)) {
    world.start();
  } else if ((s.screen === 'won' || s.screen === 'lost') && (edges.enter || edges.click)) {
    world.restart(); // same object, rebuilt in place
    window.__farlight.state = world.state;
    window.__farlight.world = world;
    lastBeacons = 0;
    lastScanned = 0;
    wasDocked = false;
  } else if (edges.pause && (s.screen === 'playing' || s.screen === 'paused')) {
    world.togglePause();
  }

  if (s.screen === 'playing') {
    const resolved = input.resolve(s.ship);
    world.update(dt, resolved);
    // Sound follows the simulation.
    audio.setThrust(Boolean(s.thrusting));
    if (s.scanning && now - lastBlip > 260) {
      lastBlip = now;
      audio.scanBlip(s.scanning.progress);
    }
    if (s.stats.scanned > lastScanned) {
      lastScanned = s.stats.scanned;
      audio.scanDone();
    }
    if (s.beacons > lastBeacons) {
      lastBeacons = s.beacons;
      audio.beacon();
    }
    if (s.docked && !wasDocked) audio.dock();
    wasDocked = s.docked;
    if ((s.hull <= CONFIG.hullWarn || s.shroudSeconds < 30) && s.screen === 'playing') {
      audio.alarm(now);
    }
  } else {
    audio.setThrust(false);
  }

  view.camX = s.ship.x;
  view.camY = s.ship.y;
  draw(ctx, world, view, input, audio.enabled);
}

// Staged-shot mode: build the scene, paint it once, and tell the driver.
if (shotName) {
  const scene = stageShot(shotName, world);
  view.camX = world.state.ship.x;
  view.camY = world.state.ship.y;
  draw(ctx, world, view, input, audio.enabled);
  window.__farlight.state = world.state;
  window.__shotReady = true;
  // Keep repainting the frozen frame so the capture always finds it painted.
  const repaint = () => {
    draw(ctx, world, view, input, audio.enabled);
    requestAnimationFrame(repaint);
  };
  requestAnimationFrame(repaint);
} else {
  let last = performance.now();
  const loop = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    frame(now, dt);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
