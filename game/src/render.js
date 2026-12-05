// Canvas rendering for FARLIGHT. One draw(ctx, world, view) call paints a
// whole frame: starfield, the Shroud, the systems and their worlds, the
// station, asteroids, the ship, the scan ring, the nav line, then the HUD,
// the log and the overlays. Pure drawing — no game state changes here.
import { CONFIG, COLORS } from './config.js';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// A fixed starfield, seeded once so it never shimmers between frames.
const STARS = [];
{
  let s = 1234567;
  const rnd = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  for (let i = 0; i < 420; i += 1) {
    STARS.push({
      x: rnd() * 20000 - 1200,
      y: rnd() * 3400 - 1700,
      r: rnd() * 1.4 + 0.4,
      a: rnd() * 0.55 + 0.25,
    });
  }
}

function drawBackground(ctx, view) {
  const g = ctx.createLinearGradient(0, 0, 0, CONFIG.viewH);
  g.addColorStop(0, COLORS.space);
  g.addColorStop(1, COLORS.spaceEdge);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, CONFIG.viewW, CONFIG.viewH);
  ctx.fillStyle = '#ffffff';
  STARS.forEach((st) => {
    const sx = st.x - view.camX * 0.25 + CONFIG.viewW / 2;
    const sy = st.y - view.camY * 0.25 + CONFIG.viewH / 2;
    if (sx < -4 || sx > CONFIG.viewW + 4 || sy < -4 || sy > CONFIG.viewH + 4) return;
    ctx.globalAlpha = st.a;
    ctx.beginPath();
    ctx.arc(sx, sy, st.r, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.globalAlpha = 1;
}

function worldToScreen(view, x, y) {
  return { x: x - view.camX + CONFIG.viewW / 2, y: y - view.camY + CONFIG.viewH / 2 };
}

function drawShroud(ctx, world, view) {
  const s = world.state;
  const left = worldToScreen(view, s.shroudX, 0).x;
  // The wall only paints when its edge is near the viewport; far west it is
  // out of sight entirely (never a wash across the whole frame).
  if (left < -420 || left > CONFIG.viewW) return;
  const x0 = Math.max(0, left);
  const w = 420;
  const g = ctx.createLinearGradient(x0, 0, x0 + w, 0);
  g.addColorStop(0, 'rgba(160, 61, 143, 0.55)');
  g.addColorStop(1, 'rgba(160, 61, 143, 0.02)');
  ctx.fillStyle = g;
  ctx.fillRect(x0, 0, w, CONFIG.viewH);
  ctx.strokeStyle = 'rgba(255, 92, 92, 0.8)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x0, 0);
  ctx.lineTo(x0, CONFIG.viewH);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255, 140, 140, 0.9)';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('THE SHROUD', x0 + 10, 26);
}

function drawWorld(ctx, world, view, w) {
  const p = worldToScreen(view, w.x, w.y);
  if (p.x < -160 || p.x > CONFIG.viewW + 160 || p.y < -160 || p.y > CONFIG.viewH + 160) return;
  const glow = ctx.createRadialGradient(p.x, p.y, w.r * 0.4, p.x, p.y, w.r * 2.6);
  glow.addColorStop(0, w.color + '55');
  glow.addColorStop(1, w.color + '00');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(p.x, p.y, w.r * 2.6, 0, Math.PI * 2);
  ctx.fill();
  const body = ctx.createRadialGradient(p.x - w.r * 0.35, p.y - w.r * 0.4, w.r * 0.1, p.x, p.y, w.r);
  body.addColorStop(0, '#ffffff');
  body.addColorStop(0.25, w.color);
  body.addColorStop(1, '#0a0d18');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(p.x, p.y, w.r, 0, Math.PI * 2);
  ctx.fill();
  if (w.scoop) {
    ctx.strokeStyle = w.color + '88';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, w.r * 1.35, w.r * 0.32, -0.35, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (w.scanned) {
    ctx.strokeStyle = 'rgba(92, 214, 127, 0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, w.r + 7, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = w.scanned ? COLORS.green : COLORS.white;
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(w.name.toUpperCase(), p.x, p.y + w.r + 20);
  ctx.fillStyle = COLORS.dim;
  ctx.font = '11px system-ui, sans-serif';
  ctx.fillText(w.sub, p.x, p.y + w.r + 36);
}

function drawSystems(ctx, world, view) {
  world.systems.forEach((sys) => {
    const p = worldToScreen(view, sys.x, sys.y);
    if (p.x < -260 || p.x > CONFIG.viewW + 260 || p.y < -260 || p.y > CONFIG.viewH + 260) return;
    const glow = ctx.createRadialGradient(p.x, p.y, sys.starR * 0.3, p.x, p.y, sys.starR * 3.2);
    glow.addColorStop(0, sys.star + '66');
    glow.addColorStop(1, sys.star + '00');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(p.x, p.y, sys.starR * 3.2, 0, Math.PI * 2);
    ctx.fill();
    const body = ctx.createRadialGradient(p.x - sys.starR * 0.3, p.y - sys.starR * 0.35, 4, p.x, p.y, sys.starR);
    body.addColorStop(0, '#fff7e0');
    body.addColorStop(0.4, sys.star);
    body.addColorStop(1, '#7a3d00');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(p.x, p.y, sys.starR, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = COLORS.white;
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(sys.name, p.x, p.y + sys.starR + 22);
    ctx.fillStyle = COLORS.dim;
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText(sys.sub, p.x, p.y + sys.starR + 39);
  });
  world.worlds.forEach((w) => drawWorld(ctx, world, view, w));
}

function drawStation(ctx, world, view) {
  const p = worldToScreen(view, world.station.x, world.station.y);
  if (p.x < -120 || p.x > CONFIG.viewW + 120 || p.y < -120 || p.y > CONFIG.viewH + 120) return;
  ctx.strokeStyle = '#8fd8ff';
  ctx.lineWidth = 2;
  ctx.strokeRect(p.x - 26, p.y - 9, 52, 18);
  ctx.beginPath();
  ctx.moveTo(p.x - 26, p.y);
  ctx.lineTo(p.x - 38, p.y);
  ctx.moveTo(p.x + 26, p.y);
  ctx.lineTo(p.x + 38, p.y);
  ctx.stroke();
  ctx.fillStyle = '#8fd8ff';
  ctx.beginPath();
  ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#cfeaff';
  ctx.fillText('MERIDIAN STATION', p.x, p.y + 28);
}

function drawAsteroids(ctx, world, view) {
  ctx.fillStyle = '#8a7f72';
  world.asteroids.forEach((a) => {
    const p = worldToScreen(view, a.x, a.y);
    if (p.x < -30 || p.x > CONFIG.viewW + 30 || p.y < -30 || p.y > CONFIG.viewH + 30) return;
    ctx.beginPath();
    ctx.arc(p.x, p.y, a.r * 0.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#6b6156';
    ctx.beginPath();
    ctx.arc(p.x - 3, p.y - 3, a.r * 0.28, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#8a7f72';
  });
}

function drawShip(ctx, world, view, input) {
  const s = world.state;
  const ship = s.ship;
  const p = worldToScreen(view, ship.x, ship.y);
  if (input && input.navTarget) {
    const t = worldToScreen(view, input.navTarget.x, input.navTarget.y);
    ctx.strokeStyle = COLORS.navLine;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([7, 7]);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(t.x, t.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(t.x, t.y, 9, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(t.x - 13, t.y);
    ctx.lineTo(t.x + 13, t.y);
    ctx.moveTo(t.x, t.y - 13);
    ctx.lineTo(t.x, t.y + 13);
    ctx.stroke();
  }
  if (s.scanning) {
    const w = s.scanning.world;
    const wp = worldToScreen(view, w.x, w.y);
    ctx.strokeStyle = COLORS.gold;
    ctx.lineWidth = 2.5;
    ctx.setLineDash([9, 7]);
    ctx.beginPath();
    ctx.arc(wp.x, wp.y, w.r + 16, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * s.scanning.progress);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(ship.angle);
  if (s.thrusting) {
    const flick = 18 + Math.sin(s.time * 42) * 5;
    ctx.fillStyle = '#ffcf5c';
    ctx.beginPath();
    ctx.moveTo(-10, -5);
    ctx.lineTo(-10 - flick, 0);
    ctx.lineTo(-10, 5);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = COLORS.gold;
  ctx.beginPath();
  ctx.moveTo(14, 0);
  ctx.lineTo(-10, -8);
  ctx.lineTo(-5, 0);
  ctx.lineTo(-10, 8);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#0a0d18';
  ctx.beginPath();
  ctx.arc(2, 0, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawHud(ctx, world, audioOn) {
  const s = world.state;
  ctx.fillStyle = COLORS.panel;
  ctx.strokeStyle = COLORS.panelEdge;
  ctx.lineWidth = 1;
  roundRect(ctx, 14, 12, 300, 96, 6);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = COLORS.white;
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('Kestrel · Meridian Charter', 26, 32);
  // Fuel bar
  ctx.fillStyle = COLORS.faint;
  ctx.font = 'bold 10px system-ui, sans-serif';
  ctx.fillText('FUEL', 26, 52);
  ctx.fillStyle = '#123324';
  ctx.fillRect(64, 43, 220, 11);
  ctx.fillStyle = s.fuel <= CONFIG.fuelWarn ? COLORS.red : COLORS.green;
  ctx.fillRect(64, 43, 220 * (s.fuel / CONFIG.fuelMax), 11);
  ctx.fillStyle = COLORS.white;
  ctx.font = 'bold 10px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(String(Math.round(s.fuel)), 290, 52);
  // Hull bar
  ctx.textAlign = 'left';
  ctx.fillStyle = COLORS.faint;
  ctx.fillText('HULL', 26, 70);
  ctx.fillStyle = '#232a3d';
  ctx.fillRect(64, 61, 220, 11);
  ctx.fillStyle = s.hull <= CONFIG.hullWarn ? COLORS.red : COLORS.hull;
  ctx.fillRect(64, 61, 220 * (s.hull / CONFIG.hullMax), 11);
  ctx.fillStyle = COLORS.white;
  ctx.textAlign = 'left';
  ctx.fillText(String(Math.round(s.hull)), 290, 70);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#7fd4ff';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText(`DATA  ${Math.round(s.data)}`, 26, 96);
  ctx.fillStyle = COLORS.gold;
  ctx.fillText('BEACONS', 140, 96);
  for (let i = 0; i < CONFIG.beaconCount; i += 1) {
    ctx.beginPath();
    ctx.arc(208 + i * 18, 91, 6, 0, Math.PI * 2);
    ctx.fillStyle = i < s.beacons ? COLORS.gold : '#2c3550';
    ctx.fill();
  }
  // Clock and shroud, top right.
  ctx.fillStyle = COLORS.panel;
  roundRect(ctx, CONFIG.viewW - 314, 12, 300, 58, 6);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = COLORS.white;
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(world.fmtClock(s.time), CONFIG.viewW - 26, 36);
  ctx.fillStyle = s.shroudSeconds < 30 ? COLORS.red : COLORS.amber;
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText(`SHROUD ${Math.round(s.shroudSeconds)}s WEST`, CONFIG.viewW - 26, 56);
  ctx.fillStyle = COLORS.dim;
  ctx.font = '11px system-ui, sans-serif';
  ctx.fillText(`SOUND ${audioOn ? 'ON' : 'OFF'} [M]`, CONFIG.viewW - 26, 70 - 2);
}

function drawLog(ctx, world) {
  const s = world.state;
  const x = CONFIG.viewW - 314;
  const y = 82;
  const h = 218;
  ctx.fillStyle = COLORS.panel;
  ctx.strokeStyle = COLORS.panelEdge;
  roundRect(ctx, x, y, 300, h, 6);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = COLORS.white;
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText("SHIP'S LOG", x + 12, y + 22);
  const entries = s.log.slice(-5);
  let ly = y + 46;
  ctx.font = '11px system-ui, sans-serif';
  entries.forEach((e) => {
    if (ly > y + h - 24) return;
    ctx.fillStyle = e.kind === 'good' ? COLORS.green : e.kind === 'warn' ? COLORS.amber : e.kind === 'bad' ? COLORS.red : COLORS.dim;
    ctx.fillText(world.fmtClock(e.t), x + 12, ly);
    ctx.fillStyle = e.kind === 'good' ? '#bfe9c9' : e.kind === 'warn' ? '#f2d5a0' : e.kind === 'bad' ? '#f2b0b0' : '#c7cddb';
    const lines = wrapLines(ctx, e.text, 276);
    lines.forEach((line, i) => ctx.fillText(line, x + 12, ly + 13 + i * 13));
    ly += 13 + lines.length * 13 + 8;
  });
}

// Split a log line to the panel width; returns the wrapped lines.
function wrapLines(ctx, text, maxW) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  words.forEach((word) => {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxW && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  });
  if (line) lines.push(line);
  return lines;
}

function drawBanner(ctx, world) {
  const s = world.state;
  if (!s.banner) return;
  ctx.fillStyle = COLORS.gold;
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(s.banner, CONFIG.viewW / 2, 130);
}

function drawHints(ctx, world) {
  const s = world.state;
  ctx.fillStyle = COLORS.dim;
  ctx.font = '12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('WASD / arrows fly · hold SPACE to scan · click a world to mark it · P pause', 14, CONFIG.viewH - 14);
  if (s.status) {
    ctx.fillStyle = s.status.includes('Fuel low') || s.status.includes('Shroud is close') ? COLORS.amber : COLORS.green;
    ctx.textAlign = 'center';
    ctx.fillText(s.status, CONFIG.viewW / 2, CONFIG.viewH - 14);
  }
}

function drawTitle(ctx) {
  ctx.fillStyle = 'rgba(4, 7, 15, 0.55)';
  ctx.fillRect(0, 0, CONFIG.viewW, CONFIG.viewH);
  ctx.fillStyle = COLORS.gold;
  ctx.font = 'bold 84px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('FARLIGHT', CONFIG.viewW / 2, 250);
  ctx.fillStyle = COLORS.white;
  ctx.font = '28px system-ui, sans-serif';
  ctx.fillText('a survey run in the Veridia Reach', CONFIG.viewW / 2, 300);
  ctx.fillStyle = COLORS.dim;
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText('for the Meridian Charter · survey skiff Kestrel', CONFIG.viewW / 2, 332);
  ctx.fillStyle = COLORS.white;
  ctx.font = '16px system-ui, sans-serif';
  const lines = [
    'Chart the Reach: fly to its worlds and hold SPACE to scan them.',
    'Secure all 5 Charter Beacons, then dock at Meridian Station to come home.',
    'Fuel is life — scoop gas giants, refuel at the station, and mind the Shroud',
    'creeping in from the west. Asteroids and solar flares will test your hull.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, CONFIG.viewW / 2, 392 + i * 24));
  ctx.fillStyle = COLORS.gold;
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('Press ENTER or click to launch', CONFIG.viewW / 2, 522);
}

function drawEnd(ctx, world) {
  const s = world.state;
  ctx.fillStyle = 'rgba(4, 7, 15, 0.6)';
  ctx.fillRect(0, 0, CONFIG.viewW, CONFIG.viewH);
  ctx.fillStyle = s.won ? COLORS.gold : COLORS.red;
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(s.won ? 'CHARTER COMPLETE' : 'RUN LOST', CONFIG.viewW / 2, 250);
  ctx.fillStyle = COLORS.white;
  ctx.font = '22px system-ui, sans-serif';
  ctx.fillText(s.endLine, CONFIG.viewW / 2, 296);
  const rows = [
    ['Time', world.fmtClock(s.time)],
    ['Data', String(Math.round(s.data))],
    ['Worlds charted', `${s.stats.scanned} of ${CONFIG.worldCount}`],
    ['Beacons', `${s.beacons} of ${CONFIG.beaconCount}`],
    ['Distance flown', `${(s.distance / 1000).toFixed(1)}k`],
  ];
  ctx.font = '16px system-ui, monospace';
  rows.forEach(([label, value], i) => {
    ctx.fillStyle = COLORS.dim;
    ctx.textAlign = 'right';
    ctx.fillText(label, CONFIG.viewW / 2 - 12, 352 + i * 28);
    ctx.fillStyle = COLORS.white;
    ctx.textAlign = 'left';
    ctx.fillText(value, CONFIG.viewW / 2 + 12, 352 + i * 28);
  });
  ctx.fillStyle = COLORS.gold;
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Press ENTER or click to fly again', CONFIG.viewW / 2, 530);
}

function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(4, 7, 15, 0.55)';
  ctx.fillRect(0, 0, CONFIG.viewW, CONFIG.viewH);
  ctx.fillStyle = COLORS.white;
  ctx.font = 'bold 44px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PAUSED', CONFIG.viewW / 2, 350);
  ctx.fillStyle = COLORS.dim;
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillText('press P to resume', CONFIG.viewW / 2, 388);
}

export function draw(ctx, world, view, input, audioOn) {
  const s = world.state;
  drawBackground(ctx, view);
  drawShroud(ctx, world, view);
  drawSystems(ctx, world, view);
  drawStation(ctx, world, view);
  drawAsteroids(ctx, world, view);
  drawShip(ctx, world, view, input);
  drawHud(ctx, world, audioOn);
  drawLog(ctx, world);
  drawBanner(ctx, world);
  drawHints(ctx, world);
  if (s.screen === 'title') drawTitle(ctx);
  else if (s.screen === 'paused') drawPaused(ctx);
  else if (s.screen === 'won' || s.screen === 'lost') drawEnd(ctx, world);
}
