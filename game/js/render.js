// Rendering: the pseudo-3D road, vector scenery, karts and pickups.
// Everything is drawn with canvas paths — no images, no network.

import { SEG_LEN, ROAD_WIDTH, findSegment } from './track.js';

export const VIEW_W = 1280;
export const VIEW_H = 720;
const CAMERA_HEIGHT = 1150;
const CAMERA_DEPTH = 0.84;
const DRAW_DISTANCE = 110;
const PLAYER_Z = CAMERA_HEIGHT * CAMERA_DEPTH;

function project(p, cameraX, cameraY, cameraZ, width, height) {
  const dz = p.world.z - cameraZ;
  p.camera.x = (p.world.x || 0) - cameraX;
  p.camera.y = p.world.y - cameraY;
  p.camera.z = dz;
  const scale = CAMERA_DEPTH / Math.max(dz, 1);
  p.screen.scale = scale;
  p.screen.x = Math.round(width / 2 + scale * p.camera.x * width / 2);
  p.screen.y = Math.round(height / 2 - scale * p.camera.y * height / 2);
  p.screen.w = Math.round(scale * ROAD_WIDTH * width / 2);
}

function polygon(ctx, x1, y1, x2, y2, x3, y3, x4, y4, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.lineTo(x4, y4);
  ctx.closePath(); ctx.fill();
}

function drawSky(ctx, theme, skyOffset, hillOffset, width, height) {
  const grad = ctx.createLinearGradient(0, 0, 0, height * 0.62);
  grad.addColorStop(0, theme.skyTop);
  grad.addColorStop(0.55, theme.skyMid);
  grad.addColorStop(1, theme.skyLow);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Sun / moon with a soft halo.
  const sunX = width * 0.78 - skyOffset * 0.4;
  const sunY = height * 0.16;
  const halo = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 150);
  halo.addColorStop(0, theme.sun);
  halo.addColorStop(0.25, theme.sun + '88');
  halo.addColorStop(1, theme.sun + '00');
  ctx.fillStyle = halo;
  ctx.fillRect(sunX - 160, sunY - 160, 320, 320);
  ctx.fillStyle = theme.sun;
  ctx.beginPath(); ctx.arc(sunX, sunY, 34, 0, Math.PI * 2); ctx.fill();

  // Clouds drift with the sky layer.
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  for (let i = 0; i < 7; i++) {
    const cx = ((i * 263 - skyOffset * 1.6) % (width + 320) + width + 320) % (width + 320) - 160;
    const cy = 52 + (i % 3) * 44;
    cloud(ctx, cx, cy, 46 + (i % 4) * 14);
  }

  // Far hills, then nearer ridge.
  ridge(ctx, theme.far, hillOffset * 0.5, height * 0.46, 54, width);
  ridge(ctx, theme.near, hillOffset, height * 0.52, 40, width);
}

function cloud(ctx, x, y, r) {
  ctx.beginPath();
  ctx.ellipse(x, y, r * 1.5, r * 0.52, 0, 0, Math.PI * 2);
  ctx.ellipse(x - r * 0.8, y + r * 0.14, r * 0.9, r * 0.4, 0, 0, Math.PI * 2);
  ctx.ellipse(x + r * 0.85, y + r * 0.12, r * 1.0, r * 0.42, 0, 0, Math.PI * 2);
  ctx.fill();
}

function ridge(ctx, color, offset, baseY, amp, width) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, baseY + amp);
  for (let x = 0; x <= width; x += 32) {
    const y = baseY + Math.sin((x + offset) * 0.006) * amp * 0.6
      + Math.sin((x + offset) * 0.017 + 2) * amp * 0.4;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(width, baseY + amp + 90);
  ctx.lineTo(0, baseY + amp + 90);
  ctx.closePath();
  ctx.fill();
}

function drawSegment(ctx, theme, width, lanes, x1, y1, w1, x2, y2, w2, colorKey, isStart) {
  const r1 = w1 / 7, r2 = w2 / 7;
  const l1 = w1 / 28, l2 = w2 / 28;
  ctx.fillStyle = colorKey === 'A' ? theme.groundA : theme.groundB;
  ctx.fillRect(0, y2, width, y1 - y2);
  polygon(ctx, x1 - w1 - r1, y1, x1 - w1, y1, x2 - w2, y2, x2 - w2 - r2, y2,
    colorKey === 'A' ? theme.rumbleA : theme.rumbleB);
  polygon(ctx, x1 + w1 + r1, y1, x1 + w1, y1, x2 + w2, y2, x2 + w2 + r2, y2,
    colorKey === 'A' ? theme.rumbleA : theme.rumbleB);
  polygon(ctx, x1 - w1, y1, x1 + w1, y1, x2 + w2, y2, x2 - w2, y2,
    isStart ? '#f4f1ea' : (colorKey === 'A' ? theme.roadA : theme.roadB));
  if (isStart) {
    // Chequered start line.
    const cols = 8;
    for (let c = 0; c < cols; c++) {
      if (c % 2 === 0) continue;
      const fx1 = x1 - w1 + (2 * w1 * c) / cols, fx2 = x1 - w1 + (2 * w1 * (c + 1)) / cols;
      const gx1 = x2 - w2 + (2 * w2 * c) / cols, gx2 = x2 - w2 + (2 * w2 * (c + 1)) / cols;
      polygon(ctx, fx1, y1, fx2, y1, gx2, y2, gx1, y2, '#22223b');
    }
  }
  if (colorKey === 'A' && !isStart) {
    const laneW1 = (w1 * 2) / lanes, laneW2 = (w2 * 2) / lanes;
    let lx1 = x1 - w1 + laneW1, lx2 = x2 - w2 + laneW2;
    for (let lane = 1; lane < lanes; lane++) {
      polygon(ctx, lx1 - l1 / 2, y1, lx1 + l1 / 2, y1, lx2 + l2 / 2, y2, lx2 - l2 / 2, y2, theme.lane);
      lx1 += laneW1; lx2 += laneW2;
    }
  }
}

// ---- vector scenery -------------------------------------------------

function drawPalm(ctx, x, y, s) {
  ctx.strokeStyle = '#7a4a21';
  ctx.lineWidth = Math.max(2, s * 0.09);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x + s * 0.18, y - s * 0.7, x + s * 0.34, y - s * 1.15);
  ctx.stroke();
  ctx.strokeStyle = '#1e8a4c';
  ctx.lineWidth = Math.max(2, s * 0.07);
  for (let i = 0; i < 6; i++) {
    const a = Math.PI * (0.08 + i * 0.17);
    ctx.beginPath();
    ctx.moveTo(x + s * 0.34, y - s * 1.15);
    ctx.quadraticCurveTo(
      x + s * 0.34 + Math.cos(a) * s * 0.55, y - s * 1.15 - Math.sin(a) * s * 0.4,
      x + s * 0.34 + Math.cos(a) * s * 0.85, y - s * 1.15 - Math.sin(a) * s * 0.25 + s * 0.28);
    ctx.stroke();
  }
  ctx.fillStyle = '#5b3a1a';
  ctx.beginPath(); ctx.arc(x + s * 0.3, y - s * 1.08, s * 0.09, 0, Math.PI * 2); ctx.fill();
}

function drawCactus(ctx, x, y, s) {
  ctx.fillStyle = '#2e7d4f';
  const w = s * 0.22;
  roundRect(ctx, x - w / 2, y - s * 1.2, w, s * 1.2, w / 2); ctx.fill();
  roundRect(ctx, x - w * 1.5, y - s * 0.85, w * 0.7, s * 0.45, w * 0.35); ctx.fill();
  roundRect(ctx, x + w * 0.8, y - s * 1.0, w * 0.7, s * 0.55, w * 0.35); ctx.fill();
  ctx.fillStyle = '#ef476f';
  ctx.beginPath(); ctx.arc(x, y - s * 1.24, s * 0.07, 0, Math.PI * 2); ctx.fill();
}

function drawRock(ctx, x, y, s) {
  ctx.fillStyle = '#8d99ae';
  ctx.beginPath();
  ctx.moveTo(x - s * 0.55, y);
  ctx.lineTo(x - s * 0.3, y - s * 0.55);
  ctx.lineTo(x + s * 0.12, y - s * 0.8);
  ctx.lineTo(x + s * 0.55, y - s * 0.3);
  ctx.lineTo(x + s * 0.5, y);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.beginPath();
  ctx.moveTo(x - s * 0.3, y - s * 0.55);
  ctx.lineTo(x + s * 0.12, y - s * 0.8);
  ctx.lineTo(x + s * 0.1, y - s * 0.3);
  ctx.lineTo(x - s * 0.18, y - s * 0.25);
  ctx.closePath(); ctx.fill();
}

function drawSign(ctx, x, y, s) {
  ctx.fillStyle = '#6b4f2a';
  ctx.fillRect(x - s * 0.04, y - s * 0.85, s * 0.08, s * 0.85);
  ctx.fillStyle = '#ffd166';
  roundRect(ctx, x - s * 0.42, y - s * 1.15, s * 0.84, s * 0.36, s * 0.06); ctx.fill();
  ctx.fillStyle = '#22223b';
  ctx.font = `bold ${Math.max(6, s * 0.24)}px Trebuchet MS, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('KART', x, y - s * 0.96);
}

function drawUmbrella(ctx, x, y, s) {
  ctx.strokeStyle = '#f4f1ea';
  ctx.lineWidth = Math.max(2, s * 0.05);
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + s * 0.12, y - s * 0.95); ctx.stroke();
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = i % 2 ? '#f4f1ea' : '#e4572e';
    ctx.beginPath();
    ctx.moveTo(x + s * 0.12, y - s * 0.98);
    const a1 = Math.PI + (i / 5) * Math.PI, a2 = Math.PI + ((i + 1) / 5) * Math.PI;
    ctx.arc(x + s * 0.12, y - s * 0.95, s * 0.72, a1, a2);
    ctx.closePath(); ctx.fill();
  }
}

function drawCoral(ctx, x, y, s) {
  ctx.strokeStyle = '#ff8fa3';
  ctx.lineWidth = Math.max(2, s * 0.09);
  ctx.lineCap = 'round';
  const branch = (bx, by, len, ang, depth) => {
    if (depth === 0 || len < s * 0.08) return;
    const ex = bx + Math.cos(ang) * len, ey = by + Math.sin(ang) * len;
    ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(ex, ey); ctx.stroke();
    branch(ex, ey, len * 0.72, ang - 0.5, depth - 1);
    branch(ex, ey, len * 0.72, ang + 0.45, depth - 1);
  };
  branch(x, y, s * 0.55, -Math.PI / 2, 4);
  ctx.lineCap = 'butt';
}

function drawBones(ctx, x, y, s) {
  ctx.strokeStyle = '#f7ead2';
  ctx.lineWidth = Math.max(2, s * 0.07);
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.arc(x, y, s * (0.3 + i * 0.16), Math.PI * 1.05, Math.PI * 1.95);
    ctx.stroke();
  }
}

function drawMesa(ctx, x, y, s) {
  ctx.fillStyle = '#a44a2a';
  ctx.beginPath();
  ctx.moveTo(x - s * 1.1, y);
  ctx.lineTo(x - s * 0.72, y - s * 0.95);
  ctx.lineTo(x + s * 0.72, y - s * 0.95);
  ctx.lineTo(x + s * 1.1, y);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#c05f36';
  ctx.fillRect(x - s * 0.72, y - s * 0.95, s * 1.44, s * 0.16);
}

function drawLamp(ctx, x, y, s) {
  ctx.strokeStyle = '#2b3350';
  ctx.lineWidth = Math.max(2, s * 0.06);
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - s * 1.5); ctx.stroke();
  const glow = ctx.createRadialGradient(x, y - s * 1.55, 2, x, y - s * 1.55, s * 0.65);
  glow.addColorStop(0, 'rgba(255,224,138,0.95)');
  glow.addColorStop(1, 'rgba(255,224,138,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x - s * 0.65, y - s * 2.2, s * 1.3, s * 1.3);
  ctx.fillStyle = '#ffe08a';
  ctx.beginPath(); ctx.arc(x, y - s * 1.55, s * 0.11, 0, Math.PI * 2); ctx.fill();
}

function drawCrate(ctx, x, y, s) {
  ctx.fillStyle = '#8a5a33';
  ctx.fillRect(x - s * 0.42, y - s * 0.84, s * 0.84, s * 0.84);
  ctx.strokeStyle = '#6b4423';
  ctx.lineWidth = Math.max(1.5, s * 0.05);
  ctx.strokeRect(x - s * 0.42, y - s * 0.84, s * 0.84, s * 0.84);
  ctx.beginPath();
  ctx.moveTo(x - s * 0.42, y - s * 0.84); ctx.lineTo(x + s * 0.42, y);
  ctx.moveTo(x + s * 0.42, y - s * 0.84); ctx.lineTo(x - s * 0.42, y);
  ctx.stroke();
}

function drawBuoy(ctx, x, y, s) {
  ctx.fillStyle = '#e4572e';
  ctx.beginPath();
  ctx.moveTo(x - s * 0.34, y);
  ctx.lineTo(x - s * 0.16, y - s * 0.7);
  ctx.lineTo(x + s * 0.16, y - s * 0.7);
  ctx.lineTo(x + s * 0.34, y);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f4f1ea';
  ctx.fillRect(x - s * 0.26, y - s * 0.42, s * 0.52, s * 0.16);
  ctx.fillStyle = '#ffd166';
  ctx.beginPath(); ctx.arc(x, y - s * 0.8, s * 0.09, 0, Math.PI * 2); ctx.fill();
}

function drawCrane(ctx, x, y, s) {
  ctx.strokeStyle = '#39406b';
  ctx.lineWidth = Math.max(2, s * 0.08);
  ctx.beginPath();
  ctx.moveTo(x, y); ctx.lineTo(x, y - s * 1.9);
  ctx.lineTo(x + s * 1.15, y - s * 1.9);
  ctx.moveTo(x, y - s * 1.9); ctx.lineTo(x - s * 0.4, y - s * 1.55);
  ctx.moveTo(x + s * 0.95, y - s * 1.9); ctx.lineTo(x + s * 0.95, y - s * 1.25);
  ctx.stroke();
  ctx.fillStyle = '#2ec4b6';
  ctx.fillRect(x + s * 0.72, y - s * 1.25, s * 0.46, s * 0.34);
}

const SCENERY = {
  palm: drawPalm, cactus: drawCactus, rock: drawRock, sign: drawSign,
  umbrella: drawUmbrella, coral: drawCoral, bones: drawBones, mesa: drawMesa,
  lamp: drawLamp, crate: drawCrate, buoy: drawBuoy, crane: drawCrane,
};

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// ---- karts and pickups ----------------------------------------------

export function drawKart(ctx, racer, x, y, size, time) {
  const { body, trim, helmet } = racer.def;
  const w = size, h = size * 0.72;
  const bounce = racer.speed > 200 ? Math.sin(time * 22 + racer.wheelSpin) * size * 0.012 : 0;
  const lean = racer.steerVisual * size * 0.05;
  const spinAngle = racer.spin > 0 ? (1.15 - racer.spin) * Math.PI * 2 : 0;

  ctx.save();
  ctx.translate(x, y + bounce);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath(); ctx.ellipse(0, size * 0.03, w * 0.52, h * 0.16, 0, 0, Math.PI * 2); ctx.fill();
  if (spinAngle) ctx.rotate(Math.sin(spinAngle) * 0.5);
  ctx.translate(lean, 0);

  // Boost flames.
  if (racer.boost > 0 || racer.magnet > 0) {
    const flick = 0.75 + Math.random() * 0.5;
    for (const fx of [-w * 0.24, w * 0.24]) {
      const grad = ctx.createLinearGradient(fx, 0, fx, h * 0.75 * flick);
      grad.addColorStop(0, '#ffe08a');
      grad.addColorStop(0.4, '#ff8c42');
      grad.addColorStop(1, 'rgba(228,87,46,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(fx - w * 0.09, -h * 0.05);
      ctx.lineTo(fx + w * 0.09, -h * 0.05);
      ctx.lineTo(fx, h * 0.75 * flick);
      ctx.closePath(); ctx.fill();
    }
  }

  // Wheels.
  ctx.fillStyle = '#1c1c28';
  for (const [wx, wy, ww, wh] of [
    [-w * 0.5, -h * 0.34, w * 0.2, h * 0.4],
    [w * 0.3, -h * 0.34, w * 0.2, h * 0.4],
    [-w * 0.42, -h * 0.72, w * 0.15, h * 0.3],
    [w * 0.27, -h * 0.72, w * 0.15, h * 0.3],
  ]) {
    roundRect(ctx, wx, wy, ww, wh, ww * 0.4); ctx.fill();
    ctx.fillStyle = '#cfd8dc';
    ctx.beginPath(); ctx.arc(wx + ww / 2, wy + wh / 2, ww * 0.24, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#1c1c28';
  }

  // Body shell.
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-w * 0.42, -h * 0.08);
  ctx.quadraticCurveTo(-w * 0.46, -h * 0.52, -w * 0.2, -h * 0.6);
  ctx.lineTo(w * 0.2, -h * 0.6);
  ctx.quadraticCurveTo(w * 0.46, -h * 0.52, w * 0.42, -h * 0.08);
  ctx.quadraticCurveTo(0, h * 0.06, -w * 0.42, -h * 0.08);
  ctx.closePath(); ctx.fill();
  // Nose stripe and spoiler.
  ctx.fillStyle = trim;
  ctx.beginPath();
  ctx.moveTo(-w * 0.1, -h * 0.6); ctx.lineTo(w * 0.1, -h * 0.6);
  ctx.lineTo(w * 0.16, -h * 0.1); ctx.lineTo(-w * 0.16, -h * 0.1);
  ctx.closePath(); ctx.fill();
  ctx.fillRect(-w * 0.44, -h * 0.78, w * 0.88, h * 0.1);
  ctx.fillRect(-w * 0.3, -h * 0.7, w * 0.08, h * 0.16);
  ctx.fillRect(w * 0.22, -h * 0.7, w * 0.08, h * 0.16);
  // Exhausts.
  ctx.fillStyle = '#9aa5b1';
  ctx.beginPath(); ctx.arc(-w * 0.24, -h * 0.06, w * 0.055, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(w * 0.24, -h * 0.06, w * 0.055, 0, Math.PI * 2); ctx.fill();

  // Driver: suit, arms on the wheel, helmet with visor.
  ctx.fillStyle = trim;
  ctx.beginPath(); ctx.ellipse(0, -h * 0.62, w * 0.2, h * 0.24, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = trim;
  ctx.lineWidth = Math.max(2, w * 0.07);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-w * 0.16, -h * 0.68); ctx.lineTo(-w * 0.3, -h * 0.5);
  ctx.moveTo(w * 0.16, -h * 0.68); ctx.lineTo(w * 0.3, -h * 0.5);
  ctx.stroke();
  ctx.lineCap = 'butt';
  ctx.fillStyle = helmet;
  ctx.beginPath(); ctx.arc(0, -h * 0.94, w * 0.21, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.arc(0, -h * 0.94, w * 0.21, Math.PI * 1.08, Math.PI * 1.92); ctx.fill();
  ctx.fillStyle = '#22304a';
  roundRect(ctx, -w * 0.17, -h * 1.0, w * 0.34, h * 0.13, w * 0.06); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  roundRect(ctx, -w * 0.14, -h * 0.99, w * 0.13, h * 0.05, w * 0.025); ctx.fill();

  // Bubble shield.
  if (racer.shield > 0) {
    ctx.strokeStyle = 'rgba(76,201,240,0.9)';
    ctx.lineWidth = Math.max(2, w * 0.03);
    ctx.fillStyle = 'rgba(76,201,240,0.16)';
    ctx.beginPath(); ctx.ellipse(0, -h * 0.55, w * 0.62, h * 0.72, 0, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.beginPath(); ctx.ellipse(-w * 0.3, -h * 0.95, w * 0.12, h * 0.07, -0.6, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function drawItemBox(ctx, x, y, size, time) {
  const bob = Math.sin(time * 3.2 + x * 0.01) * size * 0.12;
  const s = size;
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.rotate(Math.sin(time * 2.1 + x * 0.02) * 0.16);
  const grad = ctx.createLinearGradient(-s / 2, -s / 2, s / 2, s / 2);
  grad.addColorStop(0, '#7bf1d3');
  grad.addColorStop(0.5, '#2ec4b6');
  grad.addColorStop(1, '#118ab2');
  ctx.fillStyle = grad;
  roundRect(ctx, -s / 2, -s / 2, s, s, s * 0.18); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = Math.max(1.5, s * 0.05);
  roundRect(ctx, -s / 2, -s / 2, s, s, s * 0.18); ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold ${s * 0.62}px Trebuchet MS, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('?', 0, s * 0.04);
  ctx.restore();
}

function drawBoostPad(ctx, x, y, w, h) {
  ctx.fillStyle = '#ffd166';
  polygon(ctx, x - w, y, x + w, y, x + w * 0.7, y - h, x - w * 0.7, y - h, '#ffd166');
  ctx.fillStyle = '#e4572e';
  for (let i = 0; i < 3; i++) {
    const t = i / 3;
    const yy = y - h * t;
    const ww = w * (1 - t * 0.3) * 0.62;
    ctx.beginPath();
    ctx.moveTo(x - ww, yy);
    ctx.lineTo(x, yy - h * 0.22);
    ctx.lineTo(x + ww, yy);
    ctx.lineTo(x + ww, yy - h * 0.1);
    ctx.lineTo(x, yy - h * 0.32);
    ctx.lineTo(x - ww, yy - h * 0.1);
    ctx.closePath(); ctx.fill();
  }
}

function drawSlick(ctx, x, y, w) {
  ctx.fillStyle = 'rgba(28,16,64,0.88)';
  ctx.beginPath(); ctx.ellipse(x, y, w, w * 0.3, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(157,78,221,0.55)';
  ctx.beginPath(); ctx.ellipse(x - w * 0.3, y - w * 0.06, w * 0.42, w * 0.13, -0.2, 0, Math.PI * 2); ctx.fill();
}

function drawBanner(ctx, x, y, roadW, theme) {
  const postH = roadW * 0.62;
  ctx.fillStyle = '#39406b';
  ctx.fillRect(x - roadW * 1.12, y - postH, roadW * 0.07, postH);
  ctx.fillRect(x + roadW * 1.05, y - postH, roadW * 0.07, postH);
  ctx.fillStyle = theme.rumbleB;
  roundRect(ctx, x - roadW * 1.12, y - postH, roadW * 2.24, roadW * 0.3, roadW * 0.05); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold ${Math.max(8, roadW * 0.19)}px Trebuchet MS, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('CORAL COAST KART CUP', x, y - postH + roadW * 0.16);
}

// ---- the race view ---------------------------------------------------

export function renderRace(ctx, race, time) {
  const { track, racers } = race;
  const theme = track.def.theme;
  const player = racers[0];
  const width = VIEW_W, height = VIEW_H;
  const baseSegment = findSegment(track, player.z);
  const basePct = (player.z % SEG_LEN) / SEG_LEN;
  const playerSegment = findSegment(track, player.z + PLAYER_Z);
  const playerPct = ((player.z + PLAYER_Z) % SEG_LEN) / SEG_LEN;
  const playerY = playerSegment.p1.world.y
    + (playerSegment.p2.world.y - playerSegment.p1.world.y) * playerPct;
  const maxY = height;

  drawSky(ctx, theme, race.skyOffset, race.hillOffset, width, height);

  let x = 0;
  let dx = -(baseSegment.curve * basePct);
  const visible = [];

  for (let n = 0; n < DRAW_DISTANCE; n++) {
    const seg = track.segments[(baseSegment.index + n) % track.segments.length];
    seg.looped = seg.index < baseSegment.index;
    seg.fog = Math.pow(n / DRAW_DISTANCE, 2.1);
    seg.clip = maxY;
    const camZ = player.z - (seg.looped ? track.length : 0);
    project(seg.p1, player.offset * ROAD_WIDTH - x, playerY + CAMERA_HEIGHT, camZ, width, height);
    project(seg.p2, player.offset * ROAD_WIDTH - x - dx, playerY + CAMERA_HEIGHT, camZ, width, height);
    x += dx;
    dx += seg.curve;
    seg.p1.world.x = 0; seg.p2.world.x = 0;
    if (seg.p1.camera.z <= CAMERA_DEPTH || seg.p2.screen.y >= seg.p1.screen.y || seg.p2.screen.y >= maxY) {
      continue;
    }
    const isStart = seg.index >= track.startSegment && seg.index < track.startSegment + 2;
    drawSegment(ctx, theme, width, 3,
      seg.p1.screen.x, seg.p1.screen.y, seg.p1.screen.w,
      seg.p2.screen.x, seg.p2.screen.y, seg.p2.screen.w,
      seg.color, isStart);
    visible.push(seg);
  }

  // Sprites, pickups and rival karts, far to near.
  for (let n = visible.length - 1; n >= 0; n--) {
    const seg = visible[n];
    const scale = seg.p1.screen.scale;
    const roadW = seg.p1.screen.w;
    for (const pad of seg.boostPads) {
      const px = seg.p1.screen.x + scale * pad.offset * ROAD_WIDTH * width / 2;
      drawBoostPad(ctx, px, seg.p1.screen.y, roadW * 0.34, Math.max(2, roadW * 0.16));
    }
    for (const slick of seg.slicks) {
      const px = seg.p1.screen.x + scale * slick.offset * ROAD_WIDTH * width / 2;
      drawSlick(ctx, px, seg.p1.screen.y, roadW * 0.3);
    }
    for (const box of seg.itemBoxes) {
      if (box.taken > 0) continue;
      const px = seg.p1.screen.x + scale * box.offset * ROAD_WIDTH * width / 2;
      const size = Math.max(4, scale * 520 * width / 2);
      drawItemBox(ctx, px, seg.p1.screen.y - size * 0.55, size, time);
    }
    for (const sprite of seg.sprites) {
      if (sprite.kind === 'banner') {
        drawBanner(ctx, seg.p1.screen.x, seg.p1.screen.y, roadW, theme);
        continue;
      }
      const px = seg.p1.screen.x + scale * sprite.offset * ROAD_WIDTH * width / 2;
      const size = scale * 1250 * sprite.scale * width / 2;
      if (size < 3) continue;
      SCENERY[sprite.kind](ctx, px, seg.p1.screen.y, size);
    }
    for (const comet of race.comets) {
      if (findSegment(track, comet.z) === seg) {
        const px = seg.p1.screen.x + scale * comet.offset * ROAD_WIDTH * width / 2;
        const s = Math.max(4, scale * 520 * width / 2);
        ctx.fillStyle = '#ffd166';
        ctx.beginPath(); ctx.arc(px, seg.p1.screen.y - s * 0.5, s * 0.4, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,140,66,0.7)';
        ctx.beginPath(); ctx.arc(px, seg.p1.screen.y - s * 0.5, s * 0.62, 0, Math.PI * 2); ctx.fill();
      }
    }
    for (const r of racers) {
      if (r.isPlayer) continue;
      if (findSegment(track, r.z) === seg) {
        const px = seg.p1.screen.x + scale * r.offset * ROAD_WIDTH * width / 2;
        const size = scale * 780 * width / 2;
        if (size > 4) drawKart(ctx, r, px, seg.p1.screen.y, size, time);
      }
    }
    if (seg.fog > 0.02) {
      ctx.fillStyle = hexWithAlpha(theme.fog, seg.fog * 0.82);
      ctx.fillRect(0, seg.p2.screen.y, width, seg.p1.screen.y - seg.p2.screen.y);
    }
  }

  // The player's kart, big at the bottom centre.
  const bounce = Math.sin(time * 26) * (player.speed / 12000) * 3;
  const playerScale = CAMERA_DEPTH / PLAYER_Z;
  const kartSize = playerScale * 780 * width / 2;
  drawKart(ctx, player, width / 2, height - 30 + bounce, kartSize, time);

  // Speed streaks while boosting.
  if (player.boost > 0 && player.speed > 9000) {
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 14; i++) {
      const sx = Math.random() * width;
      const sy = Math.random() * height;
      const len = 40 + Math.random() * 90;
      const dir = sx < width / 2 ? -1 : 1;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + dir * len, sy + len * 0.24);
      ctx.stroke();
    }
  }
}

function hexWithAlpha(hex, alpha) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, alpha))})`;
}
