// Input for FARLIGHT: keyboard plus pointer, and the tap-to-fly steering that
// lets a phone or touch-screen player fly by tapping where to go.
//
// Tap-to-fly rule: tapping/clicking the map sets a navigation target. While
// no keyboard turn or thrust key is held, the ship auto-steers and thrusts
// toward that target. Keyboard keys always win while they are held; when
// they are released, tap-to-fly resumes. Holding the pointer down also
// scans when a world is in range.
import { CONFIG } from './config.js';

export function createInput(canvas, toWorld) {
  const keys = new Set();
  const input = {
    left: false,
    right: false,
    thrust: false,
    scan: false,
    navTarget: null, // { x, y } in world space, or null
    pointerHeld: false,
    pointerDownAt: 0,
    justPressedEnter: false,
    justPressedPause: false,
    justPressedMute: false,
    justClicked: false,
  };

  function keyName(e) {
    return e.code;
  }

  window.addEventListener('keydown', (e) => {
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    if (e.repeat) return;
    keys.add(keyName(e));
    if (e.code === 'Enter') input.justPressedEnter = true;
    if (e.code === 'KeyP' || e.code === 'Escape') input.justPressedPause = true;
    if (e.code === 'KeyM') input.justPressedMute = true;
  });
  window.addEventListener('keyup', (e) => keys.delete(keyName(e)));
  window.addEventListener('blur', () => keys.clear());

  function canvasPoint(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * CONFIG.viewW,
      y: ((e.clientY - rect.top) / rect.height) * CONFIG.viewH,
    };
  }

  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    const p = canvasPoint(e);
    const w = toWorld(p.x, p.y);
    input.navTarget = { x: w.x, y: w.y, world: w.world || null };
    input.pointerHeld = true;
    input.pointerDownAt = performance.now();
    input.justClicked = true;
  });
  window.addEventListener('pointerup', () => {
    input.pointerHeld = false;
  });
  window.addEventListener('pointercancel', () => {
    input.pointerHeld = false;
  });
  // Keep the pointer position live so a held finger keeps its target fresh.
  canvas.addEventListener('pointermove', (e) => {
    if (!input.pointerHeld) return;
    const p = canvasPoint(e);
    const w = toWorld(p.x, p.y);
    input.navTarget = { x: w.x, y: w.y, world: w.world || null };
  });

  // Resolve one frame of input into the shape world.update expects.
  // ship: { x, y, vx, vy, angle }. Returns
  // { left, right, thrust, scan, navTarget, tapFlying }.
  input.resolve = function resolve(ship) {
    const keyLeft = keys.has('ArrowLeft') || keys.has('KeyA');
    const keyRight = keys.has('ArrowRight') || keys.has('KeyD');
    const keyThrust = keys.has('ArrowUp') || keys.has('KeyW');
    const keyScan = keys.has('Space');

    let left = keyLeft;
    let right = keyRight;
    let thrust = keyThrust;
    let tapFlying = false;

    // Tap-to-fly: only when the player is not steering with the keyboard.
    if (input.navTarget && !keyLeft && !keyRight && !keyThrust) {
      const dx = input.navTarget.x - ship.x;
      const dy = input.navTarget.y - ship.y;
      const dist = Math.hypot(dx, dy);
      // Holding on a world that is already in scan range: stop flying and
      // scan instead of buzzing through it at full speed.
      if (input.pointerHeld && input.navTarget.world) {
        const w = input.navTarget.world;
        if (Math.hypot(w.x - ship.x, w.y - ship.y) < w.r + CONFIG.scanRange) {
          return { left: false, right: false, thrust: false, scan: true, navTarget: input.navTarget, tapFlying: false };
        }
      }
      const speed = Math.hypot(ship.vx, ship.vy);
      if (dist < 60) {
        input.navTarget = null; // arrived
      } else {
        const want = Math.atan2(dy, dx);
        let diff = want - ship.angle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        if (diff > 0.08) right = true;
        else if (diff < -0.08) left = true;
        // Thrust when roughly on course; ease off close in while fast so
        // the ship can settle on the target instead of overshooting it.
        if (Math.abs(diff) < 0.7 && (dist > 150 || speed < 120)) thrust = true;
        tapFlying = true;
      }
    }

    const scan = keyScan || input.pointerHeld;
    return { left, right, thrust, scan, navTarget: input.navTarget, tapFlying };
  };

  // Edge-triggered flags are consumed once per frame by the main loop.
  input.consumeEdges = function consumeEdges() {
    const edges = {
      enter: input.justPressedEnter,
      pause: input.justPressedPause,
      mute: input.justPressedMute,
      click: input.justClicked,
    };
    input.justPressedEnter = false;
    input.justPressedPause = false;
    input.justPressedMute = false;
    input.justClicked = false;
    return edges;
  };

  return input;
}
