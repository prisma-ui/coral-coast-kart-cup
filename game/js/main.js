// Coral Coast Kart Cup — boot, input, race flow and the cup championship.
// Screens: title (demo race behind) -> countdown -> race -> results,
// across three circuits, points deciding the cup winner.

import { TRACKS, buildTrack, findSegment } from './track.js';
import { ROSTER, makeRacer, placeGrid, updatePlayer, updateRival, bumpKarts, rankRacers, hitRacer } from './racer.js';
import { updateComets, ageSlicks } from './items.js';
import { renderRace, VIEW_W, VIEW_H } from './render.js';
import { drawHud, drawTitle, drawResults, drawBanner } from './hud.js';
import { KartAudio } from './audio.js';

const POINTS = [15, 12, 10, 8, 6, 4, 2, 1];
const LAPS = 3;

const canvas = document.getElementById('screen');
const ctx = canvas.getContext('2d');
const audio = new KartAudio();

const params = new URLSearchParams(location.search);
const shotMode = params.get('shot');
const seedParam = Number(params.get('seed') || 1);

function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const game = {
  screen: 'title',           // title | countdown | race | results
  trackIndex: 0,
  selected: 0,
  cupOrder: [0, 1, 2],
  points: new Map(),
  cupWinner: null,
  race: null,
  countdown: 0,
  banner: null,
  time: 0,
  demo: true,
};

function newRace(trackDef, demo) {
  const track = buildTrack(trackDef);
  const racers = ROSTER.map((def, i) => makeRacer(def, i, track, i === 0));
  return {
    track, tracks: TRACKS, racers,
    standings: [...racers],
    comets: [],
    laps: LAPS,
    clock: 0,
    skyOffset: 0,
    hillOffset: 0,
    points: game.points,
    rand: mulberry(seedParam * 7919 + trackDef.seed),
    demo,
    finishedCount: 0,
  };
}

function startCup(fromTrack) {
  game.points = new Map();
  game.cupWinner = null;
  game.cupOrder = [fromTrack, (fromTrack + 1) % 3, (fromTrack + 2) % 3];
  game.trackIndex = 0;
  startRace();
}

function startRace() {
  const def = TRACKS[game.cupOrder[game.trackIndex]];
  game.race = newRace(def, false);
  game.screen = 'countdown';
  game.countdown = 3.999;
  game.banner = null;
  audio.ensure();
}

function finishRace() {
  const race = game.race;
  race.standings.forEach((r, i) => {
    game.points.set(r, (game.points.get(r) || 0) + (POINTS[i] || 0));
  });
  const isFinal = game.trackIndex >= game.cupOrder.length - 1;
  if (isFinal) {
    game.cupWinner = [...race.racers].sort(
      (a, b) => (game.points.get(b) || 0) - (game.points.get(a) || 0))[0];
  }
  game.screen = 'results';
  audio.finish();
}

// ---- input ----------------------------------------------------------

const keys = new Set();
const input = { left: false, right: false, up: false, down: false, drift: false, useItem: false };
let itemQueued = false;

addEventListener('keydown', (e) => {
  audio.ensure();
  const k = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  if (keys.has(k)) return;
  keys.add(k);
  if (k === 'x' || k === 'c' || k === 'enter' && game.screen === 'race') itemQueued = true;
  if (k === 'm') audio.toggleMute();
  if (game.screen === 'title') {
    if (k === '1' || k === '2' || k === '3') game.selected = Number(k) - 1;
    if (k === 'arrowleft' || k === 'a') game.selected = (game.selected + 2) % 3;
    if (k === 'arrowright' || k === 'd') game.selected = (game.selected + 1) % 3;
    if (k === 'enter') startCup(game.selected);
  } else if (game.screen === 'results' && k === 'enter') {
    if (game.trackIndex >= game.cupOrder.length - 1) {
      game.screen = 'title';
      game.race = newRace(TRACKS[game.selected], true);
      placeGrid(game.race.racers, game.race.track);
      launchDemo(game.race);
    } else {
      game.trackIndex += 1;
      startRace();
    }
  }
});
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
addEventListener('pointerdown', () => audio.ensure());

function readInput() {
  input.left = keys.has('arrowleft') || keys.has('a');
  input.right = keys.has('arrowright') || keys.has('d');
  input.up = keys.has('arrowup') || keys.has('w');
  input.down = keys.has('arrowdown') || keys.has('s');
  input.drift = keys.has(' ') || keys.has('shift');
  input.useItem = itemQueued;
  itemQueued = false;
}

// Autopilot drives the player kart for the title demo and screenshots:
// steer to the racing line, drift the hard corners, use items sensibly.
function autopilot(race, dt) {
  const player = race.racers[0];
  const ahead = findSegment(race.track, player.z + 1200);
  const want = -Math.sign(ahead.curve) * Math.min(0.5, Math.abs(ahead.curve) * 0.06);
  input.left = player.offset > want + 0.08;
  input.right = player.offset < want - 0.08;
  input.up = true;
  input.down = Math.abs(ahead.curve) > 7.5 && player.speed > 9500;
  input.drift = Math.abs(ahead.curve) > 4.6 && player.speed > 7000 && (input.left || input.right);
  input.useItem = !!player.item && Math.random() < dt * 0.5;
}

function launchDemo(race) {
  for (const r of race.racers) r.speed = 8200 + Math.random() * 1800;
}

// ---- simulation -----------------------------------------------------

function stepRace(dt) {
  const race = game.race;
  const events = [];
  race.clock += dt;

  if (race.demo) autopilot(race, dt);
  else readInput();

  updatePlayer(race.racers[0], input, race, dt, events);
  for (let i = 1; i < race.racers.length; i++) updateRival(race.racers[i], race, dt, events);
  bumpKarts(race, events);
  updateComets(race.comets, race.track, dt, (target, owner) => {
    hitRacer(target, events, 'comet');
    events.push({ type: 'cometHit', racer: target, owner });
  });
  ageSlicks(race.track, dt);
  race.standings = rankRacers(race);

  const playerSeg = findSegment(race.track, race.racers[0].z);
  const speedPct = race.racers[0].speed / 12000;
  race.skyOffset += playerSeg.curve * speedPct * dt * 14;
  race.hillOffset += playerSeg.curve * speedPct * dt * 30;

  for (const ev of events) handleEvent(ev);
  audio.engine(speedPct, race.racers[0].boost > 0);
  audio.music(dt, game.screen === 'race');

  if (!race.demo && game.screen === 'race') {
    const player = race.racers[0];
    if (player.finished) {
      race.finishedCount += dt;
      if (race.finishedCount > 2.2) finishRace();
    }
  }
}

function handleEvent(ev) {
  const race = game.race;
  const isPlayer = ev.racer && ev.racer.isPlayer;
  switch (ev.type) {
    case 'itemBox': if (isPlayer) audio.itemBox(); break;
    case 'boost': case 'magnet': if (isPlayer) audio.boost(); break;
    case 'pad': if (isPlayer) audio.pad(); break;
    case 'driftBoost': if (isPlayer) audio.drift(); break;
    case 'shield': if (isPlayer) audio.shield(); break;
    case 'shieldPop': if (isPlayer) audio.pop(); break;
    case 'spin': if (isPlayer) { audio.spin(); showBanner('SPUN OUT!', ''); } break;
    case 'comet': if (isPlayer) audio.comet(); break;
    case 'lap':
      if (isPlayer) {
        audio.lap();
        showBanner(ev.lap === race.laps ? 'FINAL LAP!' : `LAP ${ev.lap}`, '');
      }
      break;
    case 'finish':
      if (isPlayer) showBanner('FINISH!', `${ev.racer.place}${['st', 'nd', 'rd'][ev.racer.place - 1] || 'th'} place`);
      break;
  }
}

function showBanner(str, sub) {
  game.banner = { str, sub, until: game.time + 1.8 };
}

// ---- shot staging (real renders for screenshots/) -------------------

function stageShot(kind) {
  game.points = new Map();
  if (kind === 'title') {
    game.screen = 'title';
    game.selected = 0;
    game.race = newRace(TRACKS[0], true);
    launchDemo(game.race);
    for (let i = 0; i < 60 * 14; i++) stepRace(1 / 60);
  } else if (kind === 'grid') {
    game.race = newRace(TRACKS[0], false);
    game.screen = 'countdown';
    game.countdown = 2.4;
    // Player starts at the back so the whole grid is in frame.
    const player = game.race.racers[0];
    player.z -= 7 * 200;
    player.offset = 0.42;
    game.race.racers.forEach((r, i) => { if (i > 0) r.progress = r.z; });
    player.progress = player.z;
    game.race.standings = rankRacers(game.race);
  } else if (kind === 'race') {
    game.race = newRace(TRACKS[0], true);
    game.screen = 'race';
    launchDemo(game.race);
    for (let i = 0; i < 60 * 26; i++) stepRace(1 / 60);
    // Pack the leaders just ahead so the chase reads in the shot.
    const player = game.race.racers[0];
    game.race.racers.slice(1, 5).forEach((r, i) => {
      r.z = player.z + 900 + i * 750;
      r.offset = [-0.45, 0.3, -0.1, 0.55][i];
      r.speed = player.speed;
    });
    player.item = 'comet';
    player.boost = 0.8;
  } else if (kind === 'night') {
    game.race = newRace(TRACKS[2], true);
    game.screen = 'race';
    launchDemo(game.race);
    for (let i = 0; i < 60 * 30; i++) stepRace(1 / 60);
    const player = game.race.racers[0];
    game.race.racers.slice(1, 4).forEach((r, i) => {
      r.z = player.z + 1100 + i * 900;
      r.offset = [0.4, -0.35, 0.05][i];
      r.speed = player.speed;
    });
    player.item = 'pepper';
    player.shield = 8;
  } else if (kind === 'podium') {
    game.race = newRace(TRACKS[1], true);
    game.screen = 'results';
    game.trackIndex = 2;
    launchDemo(game.race);
    for (let i = 0; i < 60 * 40; i++) stepRace(1 / 60);
    game.race.standings = rankRacers(game.race);
    game.race.standings.forEach((r, i) => {
      r.finished = true;
      r.finishTime = 96 + i * 4.7;
      game.points.set(r, [15, 12, 10, 8, 6, 4, 2, 1][i] * 3 - i);
    });
    // Player on the top step for the cover-worthy shot.
    const player = game.race.racers[0];
    game.race.standings = [player, ...game.race.standings.filter((r) => r !== player)];
    game.race.standings.forEach((r, i) => { r.place = i + 1; });
    game.cupWinner = player;
  }
  game.banner = null;
}

// ---- main loop ------------------------------------------------------

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  game.time += dt;

  if (game.screen === 'title') {
    stepRace(dt);
    renderRace(ctx, game.race, game.time);
    drawTitle(ctx, game.race, game.time, game.selected);
  } else if (game.screen === 'countdown') {
    const before = Math.ceil(game.countdown);
    game.countdown -= dt;
    const after = Math.ceil(game.countdown);
    if (after !== before && after >= 0) audio.count(after === 0);
    if (game.countdown <= 0) {
      game.screen = 'race';
      showBanner('GO!', '');
    }
    renderRace(ctx, game.race, game.time);
    drawHud(ctx, game.race, game.time);
    if (game.screen === 'countdown') {
      drawBanner(ctx, String(Math.max(1, Math.ceil(game.countdown))), game.race.track.def.name, game.time);
    }
  } else if (game.screen === 'race') {
    stepRace(dt);
    if (shotMode === 'race') game.race.racers[0].item = 'comet';
    if (shotMode === 'night') { game.race.racers[0].item = 'pepper'; game.race.racers[0].shield = 8; }
    renderRace(ctx, game.race, game.time);
    drawHud(ctx, game.race, game.time);
  } else if (game.screen === 'results') {
    renderRace(ctx, game.race, game.time);
    drawResults(ctx, game.race, game.time, game.trackIndex >= game.cupOrder.length - 1);
  }

  if (game.banner && game.time < game.banner.until && game.screen === 'race') {
    drawBanner(ctx, game.banner.str, game.banner.sub, game.time);
  }

  requestAnimationFrame(frame);
}

if (shotMode) {
  stageShot(shotMode);
  // One still frame is enough for the screenshot; keep animating anyway
  // so a human opening the same URL sees the staged scene live.
  requestAnimationFrame(frame);
} else {
  game.race = newRace(TRACKS[0], true);
  launchDemo(game.race);
  requestAnimationFrame(frame);
}

export { game, VIEW_W, VIEW_H };
