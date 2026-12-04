// Keyboard and pointer input. Held keys give steering and thrust; one-shot presses
// (confirm, pause, mute) are queued as bit flags and taken once by the loop, so a
// press between two frames is never lost and never counted twice. A mouse click
// marks a navigation target on the map; holding the mouse button scans like Space.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const THRUST = new Set(['ArrowUp', 'KeyW']);
const SCAN = new Set(['Space']);
const CONFIRM = new Set(['Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const MUTE = new Set(['KeyM']);

export function createInput(canvas) {
  let left = false;
  let right = false;
  let thrustKey = false;
  let scanKey = false;
  let mouseDown = false;
  let actions = 0;
  /** Clicks in the canvas's logical (1280x720) coordinates, taken once. */
  const clicks = [];
  /** Latest pointer position in logical coordinates. */
  const pointer = { x: 0, y: 0 };

  function toLogical(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * 1280,
      y: ((event.clientY - rect.top) / rect.height) * 720,
    };
  }

  window.addEventListener('keydown', (event) => {
    if (LEFT.has(event.code)) left = true;
    else if (RIGHT.has(event.code)) right = true;
    else if (THRUST.has(event.code)) thrustKey = true;
    else if (SCAN.has(event.code)) scanKey = true;
    else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (MUTE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
    else if (THRUST.has(event.code)) thrustKey = false;
    else if (SCAN.has(event.code)) scanKey = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of everything.
  window.addEventListener('blur', () => {
    left = false;
    right = false;
    thrustKey = false;
    scanKey = false;
    mouseDown = false;
  });

  canvas.addEventListener('pointerdown', (event) => {
    mouseDown = true;
    const p = toLogical(event);
    pointer.x = p.x;
    pointer.y = p.y;
    clicks.push(p);
    actions |= ACTION_CONFIRM;
  });
  window.addEventListener('pointerup', () => {
    mouseDown = false;
  });
  canvas.addEventListener('pointermove', (event) => {
    const p = toLogical(event);
    pointer.x = p.x;
    pointer.y = p.y;
  });

  return {
    /** Steering for this frame: -1 left, 0 none, 1 right. */
    turn() {
      return (right ? 1 : 0) - (left ? 1 : 0);
    },
    thrust() {
      return thrustKey;
    },
    /** Hold to scan: Space, or the mouse button held down. */
    scan() {
      return scanKey || mouseDown;
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    takeClicks() {
      return clicks.splice(0, clicks.length);
    },
    pointer,
  };
}
