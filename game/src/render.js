// FARLIGHT's renderer: one canvas, one logical field (1280x720) scaled to the
// window. It draws the Reach — parallax starfield, the Shroud, systems, planets,
// the Kestrel, the HUD and the log — and the title, pause, over and victory
// screens over the live world.

import { BEACONS, FIELD, FONT, FONT_MONO, FUEL, HULL, MAP, PALETTE, SHIP } from './config.js';
import { CHARTER, REACH, SHIP_NAME } from './names.js';
import { formatTime } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WON = 'won';

const TAU = Math.PI * 2;

/** A tiny hash of a string, for per-planet decoration that never flickers. */
function hashString(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const camera = { x: 0, y: 0 };
  const decor = new WeakMap();

  // Parallax starfield, fixed for the life of the page.
  const layers = [0.25, 0.5, 0.85].map((factor, li) => {
    const rnd = mulberry(1000 + li * 77);
    const stars = [];
    for (let i = 0; i < 90; i += 1) {
      stars.push({
        x: rnd() * FIELD.width,
        y: rnd() * FIELD.height,
        r: 0.6 + rnd() * (li === 2 ? 1.6 : 1.1),
        a: 0.25 + rnd() * 0.6,
        tw: rnd() * TAU,
      });
    }
    return { factor, stars };
  });
  const nebulae = (() => {
    const rnd = mulberry(4242);
    const list = [];
    const colours = [PALETTE.nebulaA, PALETTE.nebulaB, PALETTE.nebulaC];
    for (let i = 0; i < 14; i += 1) {
      list.push({
        x: rnd() * MAP.width,
        y: rnd() * MAP.height,
        r: 260 + rnd() * 420,
        colour: colours[i % colours.length],
      });
    }
    return list;
  })();

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = canvas.clientWidth || FIELD.width;
    const h = canvas.clientHeight || FIELD.height;
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(canvas.width / FIELD.width, 0, 0, canvas.height / FIELD.height, 0, 0);
  }

  function planetDecor(planet) {
    let d = decor.get(planet);
    if (d) return d;
    const rnd = mulberry(hashString(planet.name));
    d = {
      craters: Array.from({ length: 5 }, () => ({
        x: (rnd() - 0.5) * 1.1,
        y: (rnd() - 0.5) * 1.1,
        r: 0.12 + rnd() * 0.2,
      })),
      bands: Array.from({ length: 4 }, () => ({
        y: (rnd() - 0.5) * 1.4,
        h: 0.08 + rnd() * 0.14,
        a: 0.12 + rnd() * 0.2,
      })),
    };
    decor.set(planet, d);
    return d;
  }

  function worldFromScreen(lx, ly) {
    return { x: camera.x + lx, y: camera.y + ly };
  }

  function bar(x, y, w, h, fraction, colour, label, value) {
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = colour;
    ctx.fillRect(x + 1, y + 1, Math.max(0, (w - 2) * Math.min(1, Math.max(0, fraction))), h - 2);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, w, h);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `600 11px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + 6, y + h / 2 + 0.5);
    ctx.textAlign = 'right';
    ctx.fillText(value, x + w - 6, y + h / 2 + 0.5);
    ctx.restore();
  }

  function wrapText(text, maxWidth, font) {
    ctx.font = font;
    const words = text.split(' ');
    const lines = [];
    let line = '';
    words.forEach((word) => {
      const test = line === '' ? word : `${line} ${word}`;
      if (ctx.measureText(test).width > maxWidth && line !== '') {
        lines.push(line);
        line = word;
      } else {
        line = test;
      }
    });
    if (line !== '') lines.push(line);
    return lines;
  }

  function drawStarfield(time) {
    ctx.fillStyle = PALETTE.space;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    layers.forEach((layer) => {
      const ox = (camera.x * layer.factor) % FIELD.width;
      const oy = (camera.y * layer.factor) % FIELD.height;
      layer.stars.forEach((s) => {
        let x = s.x - ox;
        let y = s.y - oy;
        if (x < 0) x += FIELD.width;
        if (y < 0) y += FIELD.height;
        const twinkle = 0.75 + 0.25 * Math.sin(time * 1.7 + s.tw);
        ctx.globalAlpha = s.a * twinkle;
        ctx.fillStyle = PALETTE.star;
        ctx.beginPath();
        ctx.arc(x, y, s.r, 0, TAU);
        ctx.fill();
      });
    });
    ctx.globalAlpha = 1;
  }

  function drawNebulae() {
    nebulae.forEach((n) => {
      const sx = n.x - camera.x;
      const sy = n.y - camera.y;
      if (sx < -n.r || sx > FIELD.width + n.r || sy < -n.r || sy > FIELD.height + n.r) return;
      const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, n.r);
      g.addColorStop(0, n.colour);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(sx, sy, n.r, 0, TAU);
      ctx.fill();
    });
    ctx.globalAlpha = 1;
  }

  function drawShroud(state) {
    const sx = state.shroudX - camera.x;
    if (sx > FIELD.width) return;
    ctx.save();
    ctx.fillStyle = PALETTE.shroud;
    ctx.globalAlpha = 0.88;
    ctx.fillRect(0, 0, Math.max(0, sx), FIELD.height);
    ctx.globalAlpha = 1;
    // The front's edge: a violet wall with drifting wisps.
    const edge = ctx.createLinearGradient(sx - 26, 0, sx + 6, 0);
    edge.addColorStop(0, 'rgba(123,47,190,0)');
    edge.addColorStop(0.7, 'rgba(123,47,190,0.55)');
    edge.addColorStop(1, 'rgba(200,140,255,0.9)');
    ctx.fillStyle = edge;
    ctx.fillRect(sx - 26, 0, 32, FIELD.height);
    ctx.fillStyle = '#c88cff';
    ctx.font = `700 13px ${FONT_MONO}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    if (sx > 90) ctx.fillText('THE SHROUD', 14, 690);
    ctx.restore();
  }

  function drawPlanet(planet) {
    const sx = planet.x - camera.x;
    const sy = planet.y - camera.y;
    if (sx < -90 || sx > FIELD.width + 90 || sy < -90 || sy > FIELD.height + 90) return;
    const d = planetDecor(planet);
    const hue = planet.hue;
    ctx.save();
    ctx.translate(sx, sy);
    // Atmosphere rim.
    const glow = ctx.createRadialGradient(0, 0, planet.radius * 0.7, 0, 0, planet.radius * 1.35);
    glow.addColorStop(0, 'rgba(0,0,0,0)');
    glow.addColorStop(1, `hsla(${hue}, 70%, 60%, 0.35)`);
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, planet.radius * 1.35, 0, TAU);
    ctx.fill();
    // Body.
    const body = ctx.createRadialGradient(-planet.radius * 0.35, -planet.radius * 0.4, planet.radius * 0.1, 0, 0, planet.radius);
    const light = planet.kind === 'giant' ? 62 : planet.kind === 'dark' ? 16 : 48;
    body.addColorStop(0, `hsl(${hue}, 55%, ${light + 18}%)`);
    body.addColorStop(1, `hsl(${hue}, 60%, ${Math.max(8, light - 16)}%)`);
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(0, 0, planet.radius, 0, TAU);
    ctx.fill();
    // Kind dressing.
    if (planet.kind === 'giant') {
      d.bands.forEach((b) => {
        ctx.globalAlpha = b.a;
        ctx.fillStyle = b.y > 0 ? '#ffffff' : '#7a4a21';
        ctx.fillRect(-planet.radius, b.y * planet.radius, planet.radius * 2, b.h * planet.radius);
      });
      ctx.globalAlpha = 1;
    } else {
      d.craters.forEach((c) => {
        ctx.globalAlpha = 0.25;
        ctx.fillStyle = '#000000';
        ctx.beginPath();
        ctx.arc(c.x * planet.radius, c.y * planet.radius, c.r * planet.radius, 0, TAU);
        ctx.fill();
      });
      ctx.globalAlpha = 1;
    }
    if (planet.kind === 'dark') {
      ctx.fillStyle = '#9ff5d2';
      for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * TAU + 0.4;
        ctx.globalAlpha = 0.5 + 0.4 * Math.sin(i * 2.1);
        ctx.beginPath();
        ctx.arc(Math.cos(a) * planet.radius * 0.55, Math.sin(a) * planet.radius * 0.55, 1.8, 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    // Beacon worlds shimmer gold once charted; uncharted ones hide it.
    if (planet.hasBeacon && planet.scanned) {
      ctx.strokeStyle = PALETTE.beacon;
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.arc(0, 0, planet.radius + 7, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    // Name.
    ctx.fillStyle = 'rgba(238,241,245,0.92)';
    ctx.font = `600 12px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(planet.name.toUpperCase(), 0, planet.radius + 8);
    ctx.restore();
  }

  function drawSystem(system, state, time) {
    const sx = system.x - camera.x;
    const sy = system.y - camera.y;
    if (sx > -420 && sx < FIELD.width + 420 && sy > -420 && sy < FIELD.height + 420) {
      // Star glow and disc.
      const glow = ctx.createRadialGradient(sx, sy, 0, sx, sy, system.starRadius * 3.2);
      glow.addColorStop(0, `hsla(${system.starHue}, 95%, 62%, 0.5)`);
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(sx, sy, system.starRadius * 3.2, 0, TAU);
      ctx.fill();
      const body = ctx.createRadialGradient(sx - 8, sy - 10, 2, sx, sy, system.starRadius);
      body.addColorStop(0, '#fff7d6');
      body.addColorStop(0.55, `hsl(${system.starHue}, 95%, 64%)`);
      body.addColorStop(1, `hsl(${system.starHue}, 90%, 42%)`);
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.arc(sx, sy, system.starRadius, 0, TAU);
      ctx.fill();
      // Flare warning ring.
      if (system.flaring) {
        const pulse = 0.5 + 0.5 * Math.sin(time * 9);
        ctx.strokeStyle = `rgba(255,159,67,${0.35 + 0.45 * pulse})`;
        ctx.lineWidth = 2.5;
        ctx.setLineDash([10, 8]);
        ctx.beginPath();
        ctx.arc(sx, sy, 280, 0, TAU);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#ffb454';
        ctx.font = `700 12px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.fillText('SOLAR FLARE', sx, sy - system.starRadius - 26);
      }
      ctx.fillStyle = 'rgba(238,241,245,0.85)';
      ctx.font = `700 13px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(system.name.toUpperCase(), sx, sy + system.starRadius + 8);
      ctx.fillStyle = PALETTE.dim;
      ctx.font = `11px ${FONT}`;
      ctx.fillText(system.tag, sx, sy + system.starRadius + 24);
    }
    system.planets.forEach(drawPlanet);
    if (system.station) {
      const stx = system.station.x - camera.x;
      const sty = system.station.y - camera.y;
      ctx.save();
      ctx.translate(stx, sty);
      ctx.strokeStyle = PALETTE.station;
      ctx.lineWidth = 2;
      ctx.strokeRect(-22, -9, 44, 18);
      ctx.beginPath();
      ctx.moveTo(-22, 0);
      ctx.lineTo(-30, 0);
      ctx.moveTo(22, 0);
      ctx.lineTo(30, 0);
      ctx.stroke();
      ctx.fillStyle = PALETTE.station;
      ctx.beginPath();
      ctx.arc(0, 0, 4, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(238,241,245,0.92)';
      ctx.font = `600 12px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText('MERIDIAN STATION', 0, 16);
      ctx.restore();
    }
    system.asteroids.forEach((rock) => {
      const rx = rock.x - camera.x;
      const ry = rock.y - camera.y;
      if (rx < -40 || rx > FIELD.width + 40 || ry < -40 || ry > FIELD.height + 40) return;
      ctx.save();
      ctx.translate(rx, ry);
      ctx.rotate(rock.angle);
      ctx.fillStyle = '#6b7280';
      ctx.beginPath();
      for (let i = 0; i < 7; i += 1) {
        const a = (i / 7) * TAU;
        const r = rock.radius * (0.75 + 0.25 * Math.sin(i * 2.7 + rock.radius));
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#3f4552';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
    });
  }

  function drawShip(state, time) {
    const ship = state.ship;
    const sx = ship.x - camera.x;
    const sy = ship.y - camera.y;
    ctx.save();
    ctx.translate(sx, sy);
    // Engine glow.
    if (ship.thrusting) {
      const flicker = 0.7 + 0.3 * Math.sin(time * 40);
      const g = ctx.createRadialGradient(-16, 0, 0, -16, 0, 26 * flicker);
      g.addColorStop(0, 'rgba(125,215,255,0.9)');
      g.addColorStop(1, 'rgba(125,215,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(-16, 0, 26 * flicker, 0, TAU);
      ctx.fill();
    }
    ctx.rotate(ship.angle);
    const blink = ship.invulnerable > 0 && Math.floor(time * 12) % 2 === 0;
    ctx.globalAlpha = blink ? 0.35 : 1;
    // Hull: a swept survey skiff.
    ctx.fillStyle = PALETTE.ship;
    ctx.beginPath();
    ctx.moveTo(20, 0);
    ctx.lineTo(-10, -11);
    ctx.lineTo(-16, -4);
    ctx.lineTo(-16, 4);
    ctx.lineTo(-10, 11);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#1b2a4a';
    ctx.beginPath();
    ctx.arc(6, 0, 4.5, 0, TAU);
    ctx.fill();
    ctx.fillStyle = PALETTE.shipGlow;
    ctx.fillRect(-16, -2.5, 4, 5);
    ctx.restore();
  }

  function drawScanRing(state) {
    const scan = state.scan;
    if (!scan.planet || scan.progress <= 0) return;
    const sx = scan.planet.x - camera.x;
    const sy = scan.planet.y - camera.y;
    ctx.save();
    ctx.strokeStyle = PALETTE.scanRing;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(sx, sy, scan.planet.radius + 16, -Math.PI / 2, -Math.PI / 2 + TAU * scan.progress);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(125,215,255,0.25)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(sx, sy, scan.planet.radius + 16, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = PALETTE.scanRing;
    ctx.font = `700 12px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(`SCANNING ${Math.floor(scan.progress * 100)}%`, sx, sy - scan.planet.radius - 22);
    ctx.restore();
  }

  function drawNavTarget(navTarget, state) {
    if (!navTarget) return;
    const sx = navTarget.x - camera.x;
    const sy = navTarget.y - camera.y;
    const ship = state.ship;
    ctx.save();
    ctx.strokeStyle = 'rgba(125,215,255,0.8)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(ship.x - camera.x, ship.y - camera.y);
    ctx.lineTo(sx, sy);
    ctx.stroke();
    ctx.setLineDash([]);
    if (sx > 0 && sx < FIELD.width && sy > 0 && sy < FIELD.height) {
      ctx.beginPath();
      ctx.arc(sx, sy, 12, 0, TAU);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(sx - 18, sy);
      ctx.lineTo(sx - 6, sy);
      ctx.moveTo(sx + 6, sy);
      ctx.lineTo(sx + 18, sy);
      ctx.moveTo(sx, sy - 18);
      ctx.lineTo(sx, sy - 6);
      ctx.moveTo(sx, sy + 6);
      ctx.lineTo(sx, sy + 18);
      ctx.stroke();
      const d = Math.hypot(navTarget.x - ship.x, navTarget.y - ship.y);
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `11px ${FONT_MONO}`;
      ctx.textAlign = 'center';
      ctx.fillText(`${Math.round(d)}u`, sx, sy + 26);
    } else {
      // Off-screen: an edge arrow toward it.
      const cx = Math.max(24, Math.min(FIELD.width - 24, sx));
      const cy = Math.max(24, Math.min(FIELD.height - 24, sy));
      const a = Math.atan2(sy - cy, sx - cx);
      ctx.translate(cx, cy);
      ctx.rotate(a);
      ctx.fillStyle = 'rgba(125,215,255,0.9)';
      ctx.beginPath();
      ctx.moveTo(12, 0);
      ctx.lineTo(-8, -8);
      ctx.lineTo(-8, 8);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  function drawHud(state, extras) {
    const ship = state.ship;
    ctx.save();
    // Top-left: ship status.
    ctx.fillStyle = PALETTE.panel;
    ctx.fillRect(14, 12, 308, 96);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.strokeRect(14.5, 12.5, 308, 96);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `700 13px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(`${SHIP_NAME}  ·  ${CHARTER}`, 24, 20);
    bar(24, 42, 288, 15, state.fuel / FUEL.max, state.fuel < FUEL.lowWarning ? PALETTE.logWarn : PALETTE.fuel, 'FUEL', `${Math.round(state.fuel)}`);
    bar(24, 61, 288, 15, state.hull / HULL.max, state.hull < HULL.lowWarning ? PALETTE.hull : '#e8ecf7', 'HULL', `${Math.round(state.hull)}`);
    ctx.fillStyle = PALETTE.data;
    ctx.font = `600 12px ${FONT_MONO}`;
    ctx.fillText(`DATA ${Math.round(state.data)}`, 24, 82);
    // Beacon pips, right-aligned with their label.
    ctx.fillStyle = PALETTE.text;
    ctx.font = `600 12px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText('BEACONS', 312 - BEACONS * 16 - 8, 82);
    for (let i = 0; i < BEACONS; i += 1) {
      ctx.fillStyle = i < state.beacons ? PALETTE.beacon : '#2a3556';
      ctx.beginPath();
      ctx.arc(312 - (BEACONS - 1 - i) * 16, 88, 5, 0, TAU);
      ctx.fill();
    }
    ctx.textAlign = 'left';
    // Top-right: clock and Shroud.
    ctx.fillStyle = PALETTE.panel;
    ctx.fillRect(FIELD.width - 322, 12, 308, 64);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.strokeRect(FIELD.width - 321.5, 12.5, 308, 64);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `700 15px ${FONT_MONO}`;
    ctx.textAlign = 'right';
    ctx.fillText(formatTime(state.time), FIELD.width - 24, 22);
    const shroudEta = state.shroudX >= MAP.width
      ? 'SHROUD HAS CROSSED THE REACH'
      : `SHROUD ${Math.max(0, Math.round((ship.x - state.shroudX) / 9))}s WEST`;
    ctx.fillStyle = state.inShroud ? PALETTE.logBad : PALETTE.logWarn;
    ctx.font = `600 12px ${FONT}`;
    ctx.fillText(shroudEta, FIELD.width - 24, 46);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `11px ${FONT}`;
    ctx.fillText(extras.muted ? 'SOUND OFF  [M]' : 'SOUND ON  [M]', FIELD.width - 24, 62);
    ctx.textAlign = 'left';

    // Right: the ship's log.
    const logX = FIELD.width - 322;
    const logY = 88;
    const logW = 308;
    const logH = 246;
    ctx.fillStyle = PALETTE.panel;
    ctx.fillRect(logX, logY, logW, logH);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.strokeRect(logX + 0.5, logY + 0.5, logW, logH);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `700 12px ${FONT}`;
    ctx.textBaseline = 'top';
    ctx.fillText("SHIP'S LOG", logX + 12, logY + 10);
    ctx.font = `12px ${FONT}`;
    let ly = logY + 32;
    // Only as many of the newest entries as fit the panel: an entry that
    // would spill past the border is left out rather than half-drawn.
    const fitted = [];
    let fittedHeight = 0;
    const room = logH - 32 - 8;
    for (let i = state.log.length - 1; i >= 0; i -= 1) {
      const entry = state.log[i];
      const lines = wrapText(entry.text, logW - 24, `12px ${FONT}`);
      const height = 13 + lines.length * 14 + 6;
      if (fittedHeight + height > room) break;
      fitted.unshift({ entry, lines });
      fittedHeight += height;
    }
    fitted.forEach(({ entry, lines }) => {
      const colour = entry.kind === 'good' ? PALETTE.logGood : entry.kind === 'warn' ? PALETTE.logWarn : entry.kind === 'bad' ? PALETTE.logBad : PALETTE.text;
      ctx.fillStyle = PALETTE.dim;
      ctx.fillText(entry.t, logX + 12, ly);
      lines.forEach((line, i) => {
        ctx.fillStyle = i === 0 ? colour : PALETTE.muted;
        ctx.fillText(line, logX + 12, ly + 13 + i * 14);
      });
      ly += 13 + lines.length * 14 + 6;
    });
    if (fitted.length === 0) {
      ctx.fillStyle = PALETTE.muted;
      ctx.fillText('Nothing logged yet.', logX + 12, ly);
    }

    // Bottom-left: controls.
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `12px ${FONT}`;
    ctx.textBaseline = 'bottom';
    ctx.fillText('WASD / arrows fly  ·  hold SPACE to scan  ·  click a world to mark it  ·  P pause', 16, FIELD.height - 14);
    // Context line.
    let hint = '';
    if (state.docked) hint = 'Docked at Meridian Station — refuelling and repairs.';
    else if (state.scooping) hint = 'Scooping hydrogen from the giant — tanks filling.';
    else if (state.inShroud) hint = 'Inside the Shroud — hull failing. Get east, pilot.';
    else if (state.fuel < FUEL.lowWarning) hint = 'Fuel low — make for a station or a gas giant.';
    else if (state.scan.planet) hint = `Scanning ${state.scan.planet.name} — hold the scan.`;
    if (hint !== '') {
      ctx.fillStyle = state.inShroud ? PALETTE.logBad : PALETTE.beacon;
      ctx.font = `600 13px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(hint, FIELD.width / 2, FIELD.height - 14);
      ctx.textAlign = 'left';
    }
    ctx.restore();
  }

  function drawTitle(state, best) {
    ctx.save();
    ctx.fillStyle = 'rgba(4, 6, 14, 0.78)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.title;
    ctx.font = `800 84px ${FONT}`;
    ctx.textBaseline = 'top';
    ctx.fillText('FARLIGHT', FIELD.width / 2, 128);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `300 22px ${FONT}`;
    ctx.fillText(`a survey run in the ${REACH}`, FIELD.width / 2, 224);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `15px ${FONT}`;
    ctx.fillText(`for the ${CHARTER}  ·  survey skiff ${SHIP_NAME}`, FIELD.width / 2, 258);
    const lines = [
      'Chart the Reach: fly to its worlds and hold SPACE to scan them.',
      'Secure all 5 Charter Beacons, then dock at Meridian Station to come home.',
      'Fuel is life — scoop gas giants, refuel at the station, and mind the Shroud',
      'creeping in from the west. Asteroids and solar flares will test your hull.',
    ];
    ctx.font = `15px ${FONT}`;
    ctx.fillStyle = PALETTE.text;
    lines.forEach((line, i) => ctx.fillText(line, FIELD.width / 2, 316 + i * 24));
    ctx.fillStyle = PALETTE.beacon;
    ctx.font = `700 18px ${FONT}`;
    ctx.fillText('Press ENTER or click to launch', FIELD.width / 2, 452);
    if (best !== null && best !== undefined) {
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `13px ${FONT}`;
      ctx.fillText(`Best charter: ${best}`, FIELD.width / 2, 490);
    }
    ctx.fillStyle = PALETTE.dim;
    ctx.font = `12px ${FONT}`;
    ctx.fillText('WASD / arrows fly · SPACE scan · click to mark · P pause · M sound', FIELD.width / 2, 540);
    ctx.restore();
  }

  function drawPaused() {
    ctx.save();
    ctx.fillStyle = 'rgba(4, 6, 14, 0.66)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `800 52px ${FONT}`;
    ctx.textBaseline = 'top';
    ctx.fillText('PAUSED', FIELD.width / 2, 280);
    ctx.font = `16px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('Press P or ESC to fly on', FIELD.width / 2, 360);
    ctx.restore();
  }

  function drawEnd(state, won, best) {
    ctx.save();
    ctx.fillStyle = 'rgba(4, 6, 14, 0.7)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    if (won) {
      ctx.fillStyle = PALETTE.beacon;
      ctx.font = `800 64px ${FONT}`;
      ctx.textBaseline = 'top';
      ctx.fillText('CHARTER COMPLETE', FIELD.width / 2, 150);
      ctx.fillStyle = PALETTE.text;
      ctx.font = `20px ${FONT}`;
      ctx.fillText('The Reach is mapped. Welcome home, pilot.', FIELD.width / 2, 238);
    } else {
      ctx.fillStyle = PALETTE.hull;
      ctx.font = `800 64px ${FONT}`;
      ctx.textBaseline = 'top';
      ctx.fillText(state.over === 'adrift' ? 'ADRIFT' : 'HULL FAILURE', FIELD.width / 2, 150);
      ctx.fillStyle = PALETTE.text;
      ctx.font = `20px ${FONT}`;
      ctx.fillText(
        state.over === 'adrift'
          ? 'Tanks dry, and the Reach does not forgive a dead drift.'
          : 'The Kestrel broke apart under the pounding.',
        FIELD.width / 2,
        238,
      );
    }
    const stats = [
      `Time  ${formatTime(state.time)}`,
      `Data  ${Math.round(state.data)}`,
      `Worlds charted  ${state.stats.scanned} of 12`,
      `Beacons  ${state.beacons} of ${BEACONS}`,
      `Distance flown  ${Math.round(state.stats.distance / 100) / 10}k`,
    ];
    ctx.font = `16px ${FONT_MONO}`;
    ctx.fillStyle = PALETTE.text;
    stats.forEach((line, i) => ctx.fillText(line, FIELD.width / 2, 300 + i * 28));
    if (best !== null && best !== undefined) {
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `13px ${FONT}`;
      ctx.fillText(`Best charter: ${best}`, FIELD.width / 2, 452);
    }
    ctx.fillStyle = PALETTE.beacon;
    ctx.font = `700 18px ${FONT}`;
    ctx.fillText('Press ENTER or click to fly again', FIELD.width / 2, 492);
    ctx.restore();
  }

  function draw(state, screen, extras) {
    resize();
    const ship = state.ship;
    const time = state.time;
    // Camera follows the ship, clamped to the Reach.
    camera.x = Math.max(0, Math.min(MAP.width - FIELD.width, ship.x - FIELD.width / 2));
    camera.y = Math.max(0, Math.min(MAP.height - FIELD.height, ship.y - FIELD.height / 2));

    drawStarfield(time);
    drawNebulae();
    state.systems.forEach((system) => drawSystem(system, state, time));
    drawShroud(state);
    // Fuel caches.
    state.caches.forEach((cache) => {
      if (cache.taken) return;
      const cx = cache.x - camera.x;
      const cy = cache.y - camera.y;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = PALETTE.fuel;
      ctx.fillRect(-8, -8, 16, 16);
      ctx.strokeStyle = '#0b1024';
      ctx.lineWidth = 2;
      ctx.strokeRect(-8, -8, 16, 16);
      ctx.restore();
      ctx.fillStyle = PALETTE.fuel;
      ctx.font = `600 11px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('FUEL CACHE', cx, cy + 24);
    });
    // Particles.
    state.particles.forEach((p) => {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.colour;
      ctx.beginPath();
      ctx.arc(p.x - camera.x, p.y - camera.y, p.size, 0, TAU);
      ctx.fill();
    });
    ctx.globalAlpha = 1;
    drawShip(state, time);
    drawScanRing(state);
    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) {
      drawNavTarget(extras.navTarget ?? null, state);
    }
    drawHud(state, extras);
    if (screen === SCREEN_TITLE) drawTitle(state, extras.best);
    else if (screen === SCREEN_PAUSED) drawPaused();
    else if (screen === SCREEN_OVER) drawEnd(state, false, extras.best);
    else if (screen === SCREEN_WON) drawEnd(state, true, extras.best);
  }

  return { draw, worldFromScreen, resize };
}
