// Karts: the player's physics (steer, drift, boost, offroad) and the
// rival drivers who race the line, dodge slicks and use their items.

import { SEG_LEN, findSegment, lapDelta } from './track.js';
import { rollItem, launchComet, dropSlick } from './items.js';

export const MAX_SPEED = 12000;              // world units per second
export const BOOST_SPEED = 15600;
const ACCEL = MAX_SPEED / 4.2;
const BRAKE = -MAX_SPEED / 1.1;
const DECEL = -MAX_SPEED / 6;
const OFFROAD_LIMIT = MAX_SPEED / 3.4;
const CENTRIFUGAL = 0.31;

export const ROSTER = [
  { name: 'You', body: '#e4572e', trim: '#ffd166', helmet: '#f4f1ea', skill: 1 },
  { name: 'Pippa', body: '#2ec4b6', trim: '#ffffff', helmet: '#ffd166', skill: 0.998 },
  { name: 'Bram', body: '#4361ee', trim: '#ffd166', helmet: '#ffffff', skill: 0.992 },
  { name: 'Noor', body: '#9d4edd', trim: '#4cc9f0', helmet: '#ffe5ec', skill: 0.986 },
  { name: 'Kito', body: '#f4b942', trim: '#3a0ca3', helmet: '#e4572e', skill: 0.980 },
  { name: 'Sable', body: '#22223b', trim: '#e4572e', helmet: '#9d4edd', skill: 0.974 },
  { name: 'Mina', body: '#ef476f', trim: '#ffffff', helmet: '#06d6a0', skill: 0.968 },
  { name: 'Otto', body: '#06d6a0', trim: '#073b4c', helmet: '#ffd166', skill: 0.960 },
];

export function makeRacer(def, gridSlot, track, isPlayer) {
  const row = Math.floor(gridSlot / 2);
  const col = gridSlot % 2 === 0 ? -0.42 : 0.42;
  const z = (track.startSegment - row * 2) * SEG_LEN;
  return {
    def, isPlayer,
    name: def.name,
    z, offset: col, speed: 0,
    lap: 1, progress: z, place: gridSlot + 1,
    finished: false, finishTime: 0,
    item: null, itemCooldown: 0,
    boost: 0, shield: 0, spin: 0, magnet: 0,
    drift: 0, driftCharge: 0, driftDir: 0,
    steerVisual: 0, wheelSpin: 0,
    aiLane: col, aiTimer: Math.random() * 2, aiItemTimer: 3 + Math.random() * 5,
    lastLapTime: 0, bestLapTime: 0, lapClock: 0,
    crossedHalf: false,
  };
}

export function placeGrid(racers, track) {
  racers.forEach((r, i) => {
    const fresh = makeRacer(r.def, i, track, r.isPlayer);
    Object.assign(r, fresh);
  });
}

function applyHit(racer, events, source) {
  if (racer.shield > 0) {
    racer.shield = 0;
    events.push({ type: 'shieldPop', racer, source });
    return;
  }
  if (racer.spin > 0) return;
  racer.spin = 1.15;               // exactly one spin
  racer.speed *= 0.25;
  racer.boost = 0;
  racer.drift = 0;
  racer.driftCharge = 0;
  events.push({ type: 'spin', racer, source });
}

export function hitRacer(racer, events, source) { applyHit(racer, events, source); }

function useItem(racer, race, events) {
  const item = racer.item;
  if (!item || racer.spin > 0) return;
  racer.item = null;
  racer.itemCooldown = 0.6;
  if (item === 'pepper') {
    racer.boost = Math.max(racer.boost, 1.6);
    events.push({ type: 'boost', racer, item });
  } else if (item === 'bubble') {
    racer.shield = 12;
    events.push({ type: 'shield', racer, item });
  } else if (item === 'slick') {
    dropSlick(racer, race.track, findSegment);
    events.push({ type: 'slick', racer, item });
  } else if (item === 'comet') {
    race.comets.push(launchComet(racer, race.racers));
    events.push({ type: 'comet', racer, item });
  } else if (item === 'magnet') {
    racer.magnet = 3.2;
    racer.boost = Math.max(racer.boost, 3.2);
    events.push({ type: 'magnet', racer, item });
  }
}

function collectPickups(racer, race, events) {
  const seg = findSegment(race.track, racer.z);
  if (!racer.item && racer.itemCooldown <= 0) {
    for (const box of seg.itemBoxes) {
      if (box.taken <= 0 && Math.abs(box.offset - racer.offset) < 0.34) {
        box.taken = 6;
        racer.item = rollItem(racer.place, race.racers.length, race.rand);
        events.push({ type: 'itemBox', racer, item: racer.item });
        break;
      }
    }
  }
  for (const pad of seg.boostPads) {
    if (Math.abs(pad.offset - racer.offset) < 0.4 && racer.boost < 0.9) {
      racer.boost = 0.9;
      events.push({ type: 'pad', racer });
    }
  }
  for (let i = seg.slicks.length - 1; i >= 0; i--) {
    const slick = seg.slicks[i];
    if (slick.owner !== racer && slick.age > 0.4 && Math.abs(slick.offset - racer.offset) < 0.36) {
      seg.slicks.splice(i, 1);
      applyHit(racer, events, 'slick');
    }
  }
}

function updateProgress(racer, race, events) {
  const track = race.track;
  const startZ = track.startSegment * SEG_LEN;
  const rel = ((racer.z - startZ) % track.length + track.length) % track.length;
  if (rel > track.length * 0.45 && rel < track.length * 0.55) racer.crossedHalf = true;
  const prevLap = racer.lap;
  if (racer.crossedHalf && rel < SEG_LEN * 2 && racer.speed > 0) {
    racer.crossedHalf = false;
    racer.lap += 1;
    racer.lastLapTime = racer.lapClock;
    if (!racer.bestLapTime || racer.lapClock < racer.bestLapTime) racer.bestLapTime = racer.lapClock;
    racer.lapClock = 0;
    if (racer.lap > race.laps && !racer.finished) {
      racer.finished = true;
      racer.finishTime = race.clock;
      events.push({ type: 'finish', racer });
    } else if (racer.lap <= race.laps) {
      events.push({ type: 'lap', racer, lap: racer.lap });
    }
  }
  racer.progress = (Math.min(racer.lap, race.laps + 1) - 1) * track.length + rel;
  if (racer.finished) racer.progress = race.laps * track.length + (race.laps * 1000 - racer.finishTime);
  return prevLap !== racer.lap;
}

export function updatePlayer(player, input, race, dt, events) {
  const seg = findSegment(race.track, player.z);
  const speedPct = player.speed / MAX_SPEED;
  const dx = dt * 2.1 * speedPct;

  if (player.spin > 0) {
    player.spin -= dt;
    player.speed = Math.max(0, player.speed + DECEL * 2.2 * dt);
  } else {
    const steer = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    player.steerVisual += (steer - player.steerVisual) * Math.min(1, dt * 10);

    // Drift: hold drift while steering at speed to charge a mini-turbo.
    if (input.drift && steer !== 0 && player.speed > MAX_SPEED * 0.45) {
      if (player.drift <= 0) { player.driftDir = steer; player.driftCharge = 0; }
      player.drift = 0.25;
      player.driftCharge = Math.min(2.2, player.driftCharge + dt);
      player.offset += steer * dx * 1.35;
    } else {
      if (player.drift > 0 && player.driftCharge > 0.55) {
        player.boost = Math.max(player.boost, 0.55 + player.driftCharge * 0.55);
        events.push({ type: 'driftBoost', racer: player, charge: player.driftCharge });
      }
      player.drift = Math.max(0, player.drift - dt);
      if (player.drift === 0) player.driftCharge = 0;
      player.offset += steer * dx;
    }

    // Centrifugal push throws the kart wide; drifting resists it.
    const grip = player.drift > 0 ? 0.45 : 1;
    player.offset -= dx * speedPct * seg.curve * CENTRIFUGAL * grip;

    if (input.up) player.speed += ACCEL * dt;
    else if (input.down) player.speed += BRAKE * dt;
    else player.speed += DECEL * dt;
    if (input.useItem) useItem(player, race, events);
  }

  const offroad = Math.abs(player.offset) > 1;
  if (offroad && player.speed > OFFROAD_LIMIT && player.boost <= 0) {
    player.speed += (OFFROAD_LIMIT - player.speed) * Math.min(1, dt * 2.4);
    if (Math.random() < dt * 8) events.push({ type: 'dust', racer: player });
  }
  player.offset = Math.max(-2.6, Math.min(2.6, player.offset));

  const cap = player.boost > 0 || player.magnet > 0 ? BOOST_SPEED : MAX_SPEED;
  player.speed = Math.max(0, Math.min(cap, player.speed));
  player.boost = Math.max(0, player.boost - dt);
  player.magnet = Math.max(0, player.magnet - dt);
  player.shield = Math.max(0, player.shield - dt);
  player.itemCooldown = Math.max(0, player.itemCooldown - dt);
  player.z += player.speed * dt;
  player.wheelSpin += player.speed * dt * 0.02;
  player.lapClock += dt;
  collectPickups(player, race, events);
  updateProgress(player, race, events);
}

export function updateRival(r, race, dt, events) {
  const track = race.track;
  const seg = findSegment(track, r.z);
  const ahead = findSegment(track, r.z + SEG_LEN * 6);

  if (r.spin > 0) {
    r.spin -= dt;
    r.speed = Math.max(0, r.speed + DECEL * 2.2 * dt);
  } else {
    // Racing line: lean into the curve, wander a little, dodge slicks.
    r.aiTimer -= dt;
    if (r.aiTimer <= 0) {
      r.aiTimer = 1.4 + Math.random() * 2.2;
      r.aiLane = (Math.random() * 1.3 - 0.65);
    }
    let want = r.aiLane - Math.sign(ahead.curve) * Math.min(0.55, Math.abs(ahead.curve) * 0.07);
    for (const slick of ahead.slicks) {
      if (Math.abs(slick.offset - r.offset) < 0.5) want = slick.offset > 0 ? -0.7 : 0.7;
    }
    // Slipstream the kart ahead, then pull out to pass.
    for (const other of race.racers) {
      if (other === r) continue;
      const gap = other.progress - r.progress;
      if (gap > 0 && gap < 1500 && Math.abs(other.offset - r.offset) < 0.4) {
        want = other.offset + (r.offset >= other.offset ? 0.62 : -0.62);
        r.boost = Math.max(r.boost, 0.12);
      }
    }
    const steerRate = 1.15 * dt * (0.4 + r.speed / MAX_SPEED);
    r.offset += Math.max(-steerRate, Math.min(steerRate, want - r.offset));
    r.steerVisual = Math.max(-1, Math.min(1, (want - r.offset) * 2));
    r.offset -= dt * 2.1 * (r.speed / MAX_SPEED) ** 2 * seg.curve * CENTRIFUGAL * 0.8;
    r.offset = Math.max(-1.35, Math.min(1.35, r.offset));

    // Rubber-banding keeps the pack honest but beatable: rivals far
    // behind the player find a little pace, leaders ease off a touch.
    const player = race.racers[0];
    const gapToPlayer = (player.progress - r.progress) / track.length;
    const rubber = Math.max(-0.02, Math.min(0.07, gapToPlayer * 0.22));
    const curveBrake = 1 - Math.min(0.16, Math.abs(ahead.curve) * 0.015);
    const target = MAX_SPEED * r.def.skill * (1 + rubber) * curveBrake;
    const cap = r.boost > 0 || r.magnet > 0 ? BOOST_SPEED : MAX_SPEED;
    if (r.speed < target) r.speed = Math.min(cap, r.speed + ACCEL * 0.92 * dt);
    else r.speed = Math.max(target, r.speed + DECEL * 1.6 * dt);

    r.aiItemTimer -= dt;
    if (r.item && r.aiItemTimer <= 0) {
      useItem(r, race, events);
      r.aiItemTimer = 3.5 + Math.random() * 5;
    }
  }

  r.boost = Math.max(0, r.boost - dt);
  r.magnet = Math.max(0, r.magnet - dt);
  r.shield = Math.max(0, r.shield - dt);
  r.itemCooldown = Math.max(0, r.itemCooldown - dt);
  r.z += r.speed * dt;
  r.wheelSpin += r.speed * dt * 0.02;
  r.lapClock += dt;
  collectPickups(r, race, events);
  updateProgress(r, race, events);
}

// Kart-to-kart bumps: the faster kart shoves, both scrub a little speed.
export function bumpKarts(race, events) {
  const rs = race.racers;
  for (let i = 0; i < rs.length; i++) {
    for (let j = i + 1; j < rs.length; j++) {
      const a = rs[i], b = rs[j];
      const dz = lapDelta(race.track, a.z, b.z);
      if (Math.abs(dz) < 340 && Math.abs(a.offset - b.offset) < 0.42) {
        const push = (a.offset <= b.offset ? -1 : 1) * 0.012;
        a.offset += push; b.offset -= push;
        const faster = a.speed > b.speed ? a : b;
        const slower = faster === a ? b : a;
        if (faster.speed - slower.speed > 2600 && slower.shield <= 0 && faster.boost > 0) {
          applyHit(slower, events, 'bump');
        } else {
          faster.speed *= 0.985;
        }
      }
    }
  }
}

export function rankRacers(race) {
  const sorted = [...race.racers].sort((a, b) => b.progress - a.progress);
  sorted.forEach((r, i) => { r.place = i + 1; });
  return sorted;
}
