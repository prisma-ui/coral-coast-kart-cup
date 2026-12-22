// Heads-up display and full-screen panels: title, countdown, lap and
// position readouts, item slot, minimap, results and the cup podium.

import { VIEW_W, VIEW_H, drawKart } from './render.js';
import { ITEMS } from './items.js';

const FONT = '"Trebuchet MS", "Segoe UI", sans-serif';

export function formatTime(seconds) {
  if (!seconds || seconds < 0) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

function panel(ctx, x, y, w, h, fill = 'rgba(10,32,48,0.62)') {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 2;
  ctx.stroke();
}

function text(ctx, str, x, y, size, color = '#ffffff', align = 'left', weight = 'bold') {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillText(str, x + 2, y + 2);
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

export function drawHud(ctx, race, time) {
  const player = race.racers[0];
  const sorted = race.standings;

  // Position and lap, top left.
  panel(ctx, 22, 20, 252, 104);
  const suffix = ['st', 'nd', 'rd'][player.place - 1] || 'th';
  text(ctx, `${player.place}${suffix}`, 44, 58, 52, player.place === 1 ? '#ffd166' : '#ffffff');
  text(ctx, `of ${race.racers.length}`, 150, 66, 22, '#cdeef7');
  text(ctx, `LAP ${Math.min(player.lap, race.laps)}/${race.laps}`, 44, 102, 26, '#7bf1d3');
  if (player.lap === race.laps && !player.finished) {
    const blink = Math.sin(time * 6) > 0;
    if (blink) text(ctx, 'FINAL LAP!', 150, 102, 22, '#ffd166');
  }

  // Race clock and lap times, top centre.
  panel(ctx, VIEW_W / 2 - 150, 20, 300, 76);
  text(ctx, formatTime(race.clock), VIEW_W / 2, 48, 34, '#ffffff', 'center');
  text(ctx, `best ${formatTime(player.bestLapTime)}   last ${formatTime(player.lastLapTime)}`,
    VIEW_W / 2, 80, 17, '#cdeef7', 'center', 'normal');

  // Speedometer, bottom right.
  const kmh = Math.round(player.speed / 12000 * 148);
  panel(ctx, VIEW_W - 236, VIEW_H - 128, 214, 104);
  text(ctx, `${kmh}`, VIEW_W - 150, VIEW_H - 82, 54, player.boost > 0 ? '#ffd166' : '#ffffff', 'center');
  text(ctx, 'km/h', VIEW_W - 74, VIEW_H - 66, 20, '#cdeef7');
  // Drift charge bar.
  const charge = Math.min(1, player.driftCharge / 1.6);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.beginPath(); ctx.roundRect(VIEW_W - 216, VIEW_H - 44, 174, 12, 6); ctx.fill();
  if (charge > 0) {
    ctx.fillStyle = charge > 0.62 ? '#ffd166' : '#4cc9f0';
    ctx.beginPath(); ctx.roundRect(VIEW_W - 216, VIEW_H - 44, 174 * charge, 12, 6); ctx.fill();
  }
  text(ctx, 'DRIFT', VIEW_W - 216, VIEW_H - 56, 13, '#cdeef7');

  // Item slot, bottom left.
  panel(ctx, 22, VIEW_H - 150, 128, 128);
  if (player.item) {
    const item = ITEMS[player.item];
    drawItemIcon(ctx, item.icon, 86, VIEW_H - 96, 74, item.color, time);
    text(ctx, item.name, 86, VIEW_H - 38, 15, '#ffffff', 'center');
  } else {
    text(ctx, '?', 86, VIEW_H - 92, 58, 'rgba(255,255,255,0.35)', 'center');
    text(ctx, 'no item', 86, VIEW_H - 38, 15, '#cdeef7', 'center', 'normal');
  }
  if (player.shield > 0) text(ctx, 'SHIELD UP', 86, VIEW_H - 164, 16, '#4cc9f0', 'center');

  drawStandings(ctx, race, sorted);
  drawMinimap(ctx, race);
}

function drawStandings(ctx, race, sorted) {
  const x = VIEW_W - 252, y = 116;
  panel(ctx, x, y, 230, 34 + sorted.length * 30);
  text(ctx, race.track.def.name.toUpperCase(), x + 16, y + 20, 16, '#ffd166');
  sorted.forEach((r, i) => {
    const ry = y + 48 + i * 30;
    ctx.fillStyle = r.def.body;
    ctx.beginPath(); ctx.roundRect(x + 14, ry - 10, 20, 20, 5); ctx.fill();
    text(ctx, `${i + 1}. ${r.name}`, x + 44, ry, 18, r.isPlayer ? '#ffd166' : '#ffffff');
    if (r.finished) text(ctx, formatTime(r.finishTime), x + 216, ry, 15, '#7bf1d3', 'right');
  });
}

function drawMinimap(ctx, race) {
  const cx = 112, cy = 236, radius = 74;
  panel(ctx, 22, 140, 180, 196, 'rgba(10,32,48,0.45)');
  // Track outline from segment curves, integrated once per frame is fine.
  const segs = race.track.segments;
  let heading = -Math.PI / 2, px = 0, py = 0;
  const pts = [];
  for (let i = 0; i < segs.length; i += 4) {
    heading += segs[i].curve * 0.0035 * 4;
    px += Math.cos(heading) * 4;
    py += Math.sin(heading) * 4;
    pts.push([px, py]);
  }
  let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
  for (const [x, y] of pts) {
    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    minY = Math.min(minY, y); maxY = Math.max(maxY, y);
  }
  const scale = Math.min((radius * 2 - 16) / Math.max(1, maxX - minX), (radius * 2 - 16) / Math.max(1, maxY - minY));
  const ox = cx - ((minX + maxX) / 2) * scale;
  const oy = cy + 8 - ((minY + maxY) / 2) * scale;
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  pts.forEach(([x, y], i) => {
    const sx = ox + x * scale, sy = oy + y * scale;
    if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
  });
  ctx.closePath(); ctx.stroke();
  for (const r of race.racers) {
    const frac = ((r.progress % race.track.length) + race.track.length) % race.track.length / race.track.length;
    const idx = Math.min(pts.length - 1, Math.floor(frac * pts.length));
    const [x, y] = pts[idx];
    ctx.fillStyle = r.def.body;
    ctx.strokeStyle = r.isPlayer ? '#ffd166' : 'rgba(0,0,0,0.5)';
    ctx.lineWidth = r.isPlayer ? 3 : 1.5;
    ctx.beginPath();
    ctx.arc(ox + x * scale, oy + y * scale, r.isPlayer ? 7 : 5, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  }
}

export function drawItemIcon(ctx, icon, x, y, s, color, time) {
  ctx.save();
  ctx.translate(x, y + Math.sin(time * 3) * 3);
  if (icon === 'pepper') {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-s * 0.3, -s * 0.28);
    ctx.quadraticCurveTo(s * 0.42, -s * 0.1, s * 0.34, s * 0.42);
    ctx.quadraticCurveTo(s * 0.1, s * 0.05, -s * 0.34, s * 0.3);
    ctx.quadraticCurveTo(-s * 0.44, -s * 0.05, -s * 0.3, -s * 0.28);
    ctx.fill();
    ctx.fillStyle = '#2e7d4f';
    ctx.beginPath(); ctx.ellipse(-s * 0.3, -s * 0.34, s * 0.2, s * 0.11, -0.5, 0, Math.PI * 2); ctx.fill();
  } else if (icon === 'bubble') {
    ctx.strokeStyle = color; ctx.lineWidth = s * 0.07;
    ctx.fillStyle = 'rgba(76,201,240,0.22)';
    ctx.beginPath(); ctx.arc(0, 0, s * 0.42, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath(); ctx.ellipse(-s * 0.16, -s * 0.2, s * 0.13, s * 0.07, -0.6, 0, Math.PI * 2); ctx.fill();
  } else if (icon === 'slick') {
    ctx.fillStyle = '#1c1040';
    ctx.beginPath(); ctx.ellipse(0, s * 0.12, s * 0.46, s * 0.3, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#9d4edd';
    ctx.beginPath(); ctx.ellipse(-s * 0.14, s * 0.02, s * 0.2, s * 0.1, -0.3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(s * 0.18, -s * 0.3, s * 0.1, 0, Math.PI * 2); ctx.fill();
  } else if (icon === 'comet') {
    const grad = ctx.createLinearGradient(-s * 0.45, s * 0.3, s * 0.3, -s * 0.3);
    grad.addColorStop(0, 'rgba(255,140,66,0)');
    grad.addColorStop(1, '#ff8c42');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-s * 0.48, s * 0.42); ctx.lineTo(s * 0.18, -s * 0.34); ctx.lineTo(s * 0.36, -s * 0.08);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(s * 0.24, -s * 0.22, s * 0.24, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff3b0';
    ctx.beginPath(); ctx.arc(s * 0.17, -s * 0.3, s * 0.09, 0, Math.PI * 2); ctx.fill();
  } else if (icon === 'magnet') {
    ctx.strokeStyle = color; ctx.lineWidth = s * 0.24; ctx.lineCap = 'butt';
    ctx.beginPath(); ctx.arc(0, -s * 0.05, s * 0.3, Math.PI, 0); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-s * 0.3, -s * 0.05); ctx.lineTo(-s * 0.3, s * 0.34);
    ctx.moveTo(s * 0.3, -s * 0.05); ctx.lineTo(s * 0.3, s * 0.34);
    ctx.stroke();
    ctx.fillStyle = '#f4f1ea';
    ctx.fillRect(-s * 0.42, s * 0.22, s * 0.24, s * 0.16);
    ctx.fillRect(s * 0.18, s * 0.22, s * 0.24, s * 0.16);
  }
  ctx.restore();
}

export function drawBanner(ctx, str, sub, time) {
  const scale = 1 + Math.sin(time * 5) * 0.02;
  ctx.save();
  ctx.translate(VIEW_W / 2, VIEW_H * 0.34);
  ctx.scale(scale, scale);
  text(ctx, str, 0, 0, 84, '#ffd166', 'center');
  if (sub) text(ctx, sub, 0, 64, 30, '#ffffff', 'center');
  ctx.restore();
}

export function drawTitle(ctx, race, time, selected) {
  // Dim the demo race behind the title.
  ctx.fillStyle = 'rgba(6,24,38,0.42)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  text(ctx, 'CORAL COAST', VIEW_W / 2, 108, 88, '#ffd166', 'center');
  text(ctx, 'KART CUP', VIEW_W / 2, 182, 88, '#ffffff', 'center');
  text(ctx, 'Three circuits. Eight racers. One very shiny trophy.',
    VIEW_W / 2, 238, 26, '#cdeef7', 'center', 'normal');

  // Track cards.
  race.tracks.forEach((def, i) => {
    const x = VIEW_W / 2 - 470 + i * 330;
    const y = 286, w = 300, h = 196;
    const active = i === selected;
    panel(ctx, x, y, w, h, active ? 'rgba(14,58,84,0.88)' : 'rgba(10,32,48,0.66)');
    if (active) {
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.roundRect(x, y, w, h, 14); ctx.stroke();
    }
    const theme = def.theme;
    const grad = ctx.createLinearGradient(x, y, x, y + 92);
    grad.addColorStop(0, theme.skyTop);
    grad.addColorStop(1, theme.skyLow);
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.roundRect(x + 12, y + 12, w - 24, 84, 10); ctx.fill();
    ctx.fillStyle = theme.groundA;
    ctx.beginPath(); ctx.roundRect(x + 12, y + 66, w - 24, 30, 8); ctx.fill();
    ctx.fillStyle = theme.roadA;
    ctx.beginPath();
    ctx.moveTo(x + w / 2 - 16, y + 96);
    ctx.lineTo(x + w / 2 + 16, y + 96);
    ctx.lineTo(x + w / 2 + 52, y + 62);
    ctx.lineTo(x + w / 2 - 52, y + 62);
    ctx.closePath(); ctx.fill();
    text(ctx, `${i + 1}. ${def.name}`, x + w / 2, y + 124, 27, active ? '#ffd166' : '#ffffff', 'center');
    wrapText(ctx, def.blurb, x + w / 2, y + 156, w - 36, 19, '#cdeef7');
  });

  const blink = Math.sin(time * 4) > -0.2;
  if (blink) text(ctx, 'Press ENTER to race the cup', VIEW_W / 2, 540, 34, '#7bf1d3', 'center');
  text(ctx, 'Arrows / WASD drive · Space drift for mini-turbo · X use item · 1-3 pick circuit',
    VIEW_W / 2, 588, 21, '#ffffff', 'center', 'normal');
  text(ctx, 'Item boxes favour the back of the pack — comebacks are always on.',
    VIEW_W / 2, 622, 21, '#cdeef7', 'center', 'normal');
}

function wrapText(ctx, str, cx, y, maxW, size, color) {
  ctx.font = `${size}px ${FONT}`;
  const words = str.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxW && line) { lines.push(line); line = word; }
    else line = trial;
  }
  if (line) lines.push(line);
  lines.forEach((l, i) => text(ctx, l, cx, y + i * (size + 5), size, color, 'center', 'normal'));
}

export function drawResults(ctx, race, time, isCupFinal) {
  ctx.fillStyle = 'rgba(6,24,38,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const sorted = race.standings;
  const player = race.racers[0];

  text(ctx, isCupFinal ? 'CUP RESULTS' : `${race.track.def.name.toUpperCase()} — RESULTS`,
    VIEW_W / 2, 84, 54, '#ffd166', 'center');

  // Podium with the top three karts.
  const podium = [sorted[1], sorted[0], sorted[2]];
  const heights = [86, 128, 60];
  const labels = ['2', '1', '3'];
  podium.forEach((r, i) => {
    if (!r) return;
    const x = VIEW_W / 2 + (i - 1) * 230;
    const baseY = 392;
    ctx.fillStyle = i === 1 ? '#f4b942' : i === 0 ? '#cfd8dc' : '#cd7f32';
    ctx.beginPath(); ctx.roundRect(x - 92, baseY - heights[i], 184, heights[i], 8); ctx.fill();
    text(ctx, labels[i], x, baseY - heights[i] / 2, 52, 'rgba(20,28,48,0.75)', 'center');
    drawKart(ctx, r, x, baseY - heights[i] - 6, 128, time);
    text(ctx, r.name, x, baseY - heights[i] - 118, 26, r.isPlayer ? '#ffd166' : '#ffffff', 'center');
  });

  // Full table with cup points.
  const tx = VIEW_W / 2 - 330, ty = 428;
  panel(ctx, tx, ty, 660, 40 + sorted.length * 27);
  sorted.forEach((r, i) => {
    const ry = ty + 34 + i * 27;
    ctx.fillStyle = r.def.body;
    ctx.beginPath(); ctx.roundRect(tx + 22, ry - 9, 18, 18, 4); ctx.fill();
    text(ctx, `${i + 1}. ${r.name}`, tx + 52, ry, 20, r.isPlayer ? '#ffd166' : '#ffffff');
    text(ctx, r.finished ? formatTime(r.finishTime) : 'DNF', tx + 430, ry, 19, '#cdeef7', 'right');
    text(ctx, `${race.points.get(r) || 0} pts`, tx + 620, ry, 19, '#7bf1d3', 'right');
  });

  const msg = isCupFinal
    ? (race.cupWinner === player ? 'You take the Coral Coast Cup!' : `${race.cupWinner.name} takes the cup.`)
    : 'Press ENTER for the next circuit';
  text(ctx, msg, VIEW_W / 2, ty + 62 + sorted.length * 27, 28, '#ffffff', 'center');
  if (isCupFinal) text(ctx, 'Press ENTER to race again', VIEW_W / 2, ty + 98 + sorted.length * 27, 22, '#cdeef7', 'center', 'normal');
}
