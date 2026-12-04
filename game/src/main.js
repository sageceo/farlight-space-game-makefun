// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. The game moves between five screens: title, play, paused,
// game over and victory.
//
// ?seed=N fixes the Reach. ?shot=start|play|discovery|end (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, FUEL, HULL, STEP } from './config.js';
import { createWorld, EVENT_BEACON, EVENT_CACHE, EVENT_DOCK, EVENT_FLARE, EVENT_HIT, EVENT_OVER, EVENT_SCAN, EVENT_WIN } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WON } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(seed);
const renderer = createRenderer(canvas);
const audio = createAudio();

/** The run's best charter, kept between visits: "5 beacons · 240 data · 4:12". */
function readBest() {
  try {
    return window.localStorage.getItem(BEST_KEY) || null;
  } catch {
    return null;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, value);
  } catch {
    // Storage can be off (private windows): the best then lasts this visit only.
  }
}

/** A small debug handle for play-testing: state, screen and seed, read-only. */
window.__farlight = {
  get state() { return world.state; },
  get seed() { return seed; },
};

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, { best: readBest(), muted: audio.isMuted(), navTarget: null });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let navTarget = null;
  let wasThrusting = false;
  let wasScanning = false;
  let warnedFuel = false;
  let warnedHull = false;

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    navTarget = null;
    warnedFuel = false;
    warnedHull = false;
    screen = SCREEN_PLAY;
    audio.unlock();
    audio.click();
    announce('Playing. Chart the Reach: scan worlds, secure 5 beacons, come home.');
  }

  function endGame(won) {
    screen = won ? SCREEN_WON : SCREEN_OVER;
    audio.setThrust(false);
    audio.setScan(-1);
    const summary = `${world.state.beacons} beacons · ${Math.round(world.state.data)} data · ${Math.floor(world.state.time / 60)}:${String(Math.floor(world.state.time % 60)).padStart(2, '0')}`;
    if (won) {
      audio.win();
      best = summary;
      saveBest(best);
      announce(`Charter complete. ${summary}.`);
    } else {
      audio.lose();
      announce(`Game over. ${summary}.`);
    }
  }

  function handleEvents(events) {
    if (events & EVENT_SCAN) audio.chime();
    if (events & EVENT_BEACON) audio.beacon();
    if (events & EVENT_HIT) audio.hit();
    if (events & EVENT_FLARE) audio.flare();
    if (events & EVENT_DOCK) audio.dock();
    if (events & EVENT_CACHE) audio.cache();
    if (events & EVENT_WIN) endGame(true);
    else if (events & EVENT_OVER) endGame(false);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      audio.setMuted(!audio.isMuted());
    }
    if (actions & ACTION_CONFIRM) {
      audio.unlock();
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WON) {
        startGame();
        return;
      }
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        audio.setThrust(false);
        audio.setScan(-1);
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    }
    // Clicks on the map mark a navigation target (play screen only).
    if (screen === SCREEN_PLAY) {
      input.takeClicks().forEach((click) => {
        const worldPoint = renderer.worldFromScreen(click.x, click.y);
        navTarget = worldPoint;
      });
    } else {
      input.takeClicks();
    }

    // Fixed-step simulation.
    let elapsed = Math.min(MAX_FRAME, (now - last) / 1000);
    last = now;
    if (screen === SCREEN_PLAY) {
      accumulator += elapsed;
      while (accumulator >= STEP) {
        accumulator -= STEP;
        const events = world.step(STEP, {
          turn: input.turn(),
          thrust: input.thrust(),
          scan: input.scan(),
        });
        handleEvents(events);
        if (screen !== SCREEN_PLAY) break;
      }
      // Sound follows the ship.
      const thrusting = world.state.ship.thrusting;
      if (thrusting !== wasThrusting) {
        audio.setThrust(thrusting);
        wasThrusting = thrusting;
      }
      const scanning = world.state.scan.planet !== null && world.state.scan.progress > 0;
      if (scanning !== wasScanning || scanning) {
        audio.setScan(scanning ? world.state.scan.progress : -1);
        wasScanning = scanning;
      }
      // Low-fuel and low-hull warnings, each once until recovered.
      if (world.state.fuel < FUEL.lowWarning && !warnedFuel) {
        warnedFuel = true;
        audio.alarm();
        announce('Fuel low.');
      } else if (world.state.fuel >= FUEL.lowWarning + 10) warnedFuel = false;
      if (world.state.hull < HULL.lowWarning && !warnedHull) {
        warnedHull = true;
        audio.alarm();
        announce('Hull critical.');
      } else if (world.state.hull >= HULL.lowWarning + 10) warnedHull = false;
    }

    renderer.draw(world.state, screen, { best, muted: audio.isMuted(), navTarget });
  }

  announce('FARLIGHT. Press Enter or click to launch.');
  requestAnimationFrame(frame);
}

if (shot !== null) runShot(shot);
else runGame();
