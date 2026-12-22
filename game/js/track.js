// Track definitions and the segment road builder for Coral Coast Kart Cup.
// A track is a loop of fixed-length segments; each segment knows its curve,
// its height, its roadside scenery and any pickups sitting on it.

export const SEG_LEN = 200;          // world units per segment
export const RUMBLE = 3;             // segments per rumble-strip colour band
export const ROAD_WIDTH = 2100;      // half-width of the tarmac, world units
export const LANES = 3;

const LENGTH = { short: 26, medium: 48, long: 72 };
const CURVE = { none: 0, easy: 2, medium: 4, hard: 6, hairpin: 8.5 };
const HILL = { none: 0, low: 18, medium: 42, high: 74 };

// Each theme paints sky, sea/sand, grass, road and scenery for one circuit.
export const THEMES = {
  coast: {
    skyTop: '#3d9fd6', skyMid: '#79c7e3', skyLow: '#cdeef7',
    sun: '#fff3b0', far: '#2e7d9b', near: '#1f5f7a',
    groundA: '#37b06f', groundB: '#2f9e60',
    roadA: '#5b6068', roadB: '#54585f',
    rumbleA: '#f4f1ea', rumbleB: '#e4572e',
    lane: '#f7f3e8', fog: '#bfe6f2',
    scenery: ['palm', 'palm', 'umbrella', 'rock', 'sign', 'palm', 'coral'],
  },
  dunes: {
    skyTop: '#e8845c', skyMid: '#f2a65a', skyLow: '#f7d08a',
    sun: '#ffe9a8', far: '#b65c38', near: '#8f4426',
    groundA: '#e0aa5e', groundB: '#d49c4c',
    roadA: '#6b5a4e', roadB: '#635346',
    rumbleA: '#f7ead2', rumbleB: '#b23a2e',
    lane: '#f7ead2', fog: '#f2c184',
    scenery: ['cactus', 'rock', 'cactus', 'bones', 'sign', 'mesa', 'cactus'],
  },
  harbor: {
    skyTop: '#141c3f', skyMid: '#27356e', skyLow: '#4a5aa8',
    sun: '#f4f6ff', far: '#1d2a52', near: '#131d3d',
    groundA: '#274b5e', groundB: '#214254',
    roadA: '#3c4257', roadB: '#363c4f',
    rumbleA: '#e8ecff', rumbleB: '#2ec4b6',
    lane: '#cfe3ff', fog: '#33477e',
    scenery: ['lamp', 'crate', 'lamp', 'buoy', 'sign', 'lamp', 'crane'],
  },
};

function lastY(segments) {
  return segments.length === 0 ? 0 : segments[segments.length - 1].p2.world.y;
}

function addSegment(segments, curve, y) {
  const n = segments.length;
  segments.push({
    index: n,
    curve,
    p1: { world: { y: lastY(segments), z: n * SEG_LEN }, camera: {}, screen: {} },
    p2: { world: { y, z: (n + 1) * SEG_LEN }, camera: {}, screen: {} },
    sprites: [],
    itemBoxes: [],
    boostPads: [],
    slicks: [],
    color: Math.floor(n / RUMBLE) % 2 === 0 ? 'A' : 'B',
    looped: false,
    fog: 0,
    clip: 0,
  });
}

function easeIn(a, b, t) { return a + (b - a) * t * t; }
function easeInOut(a, b, t) { return a + (b - a) * (-Math.cos(t * Math.PI) / 2 + 0.5); }

function addRoad(segments, enter, hold, leave, curve, y) {
  const startY = lastY(segments);
  const endY = startY + y * SEG_LEN;
  const total = enter + hold + leave;
  for (let n = 0; n < enter; n++) {
    addSegment(segments, easeIn(0, curve, n / enter), easeInOut(startY, endY, n / total));
  }
  for (let n = 0; n < hold; n++) {
    addSegment(segments, curve, easeInOut(startY, endY, (enter + n) / total));
  }
  for (let n = 0; n < leave; n++) {
    addSegment(segments, easeInOut(curve, 0, n / leave), easeInOut(startY, endY, (enter + hold + n) / total));
  }
}

function addStraight(segments, len) { addRoad(segments, len, len, len, CURVE.none, HILL.none); }
function addHill(segments, len, height) { addRoad(segments, len, len, len, CURVE.none, height); }
function addCurve(segments, len, curve, height) { addRoad(segments, len, len, len, curve, height); }
function addSCurves(segments) {
  addRoad(segments, LENGTH.medium, LENGTH.medium, LENGTH.medium, -CURVE.easy, HILL.none);
  addRoad(segments, LENGTH.medium, LENGTH.medium, LENGTH.medium, CURVE.medium, HILL.medium);
  addRoad(segments, LENGTH.medium, LENGTH.medium, LENGTH.medium, CURVE.easy, -HILL.low);
  addRoad(segments, LENGTH.medium, LENGTH.medium, LENGTH.medium, -CURVE.easy, HILL.medium);
  addRoad(segments, LENGTH.medium, LENGTH.medium, LENGTH.medium, -CURVE.medium, -HILL.medium);
}

// Deterministic scenery scatter so every lap looks the same.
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

function decorate(segments, theme, seed) {
  const rand = mulberry(seed);
  for (let n = 10; n < segments.length; n += 2) {
    const seg = segments[n];
    const kind = theme.scenery[Math.floor(rand() * theme.scenery.length)];
    const side = rand() < 0.5 ? -1 : 1;
    seg.sprites.push({ kind, offset: side * (1.95 + rand() * 2.6), scale: 0.8 + rand() * 0.7 });
    if (rand() < 0.42) {
      const kind2 = theme.scenery[Math.floor(rand() * theme.scenery.length)];
      seg.sprites.push({ kind: kind2, offset: -side * (2.0 + rand() * 3.2), scale: 0.7 + rand() * 0.8 });
    }
  }
  // Start gantry banners and distance boards.
  for (const at of [0, Math.floor(segments.length / 3), Math.floor((2 * segments.length) / 3)]) {
    segments[at].sprites.push({ kind: 'banner', offset: 0, scale: 1 });
  }
}

// Item rows and boost pads sit at fixed fractions of the lap so racers
// learn where the comeback chances live.
function placePickups(segments) {
  const total = segments.length;
  const itemRows = [0.10, 0.30, 0.52, 0.74, 0.92];
  for (const frac of itemRows) {
    const seg = segments[Math.floor(total * frac)];
    for (const lane of [-0.62, 0, 0.62]) seg.itemBoxes.push({ offset: lane, taken: 0 });
  }
  const pads = [0.20, 0.44, 0.64, 0.84];
  for (const frac of pads) {
    const seg = segments[Math.floor(total * frac)];
    seg.boostPads.push({ offset: frac % 0.2 < 0.1 ? -0.45 : 0.45 });
  }
}

function buildCoast() {
  const s = [];
  addStraight(s, LENGTH.short);
  addCurve(s, LENGTH.medium, CURVE.easy, HILL.low);
  addSCurves(s);
  addCurve(s, LENGTH.long, CURVE.medium, HILL.medium);
  addHill(s, LENGTH.medium, -HILL.medium);
  addCurve(s, LENGTH.medium, -CURVE.hard, HILL.low);
  addStraight(s, LENGTH.medium);
  addCurve(s, LENGTH.long, -CURVE.medium, -HILL.low);
  addHill(s, LENGTH.short, HILL.high);
  addCurve(s, LENGTH.medium, CURVE.hairpin, -HILL.medium);
  addStraight(s, LENGTH.short);
  return s;
}

function buildDunes() {
  const s = [];
  addStraight(s, LENGTH.medium);
  addCurve(s, LENGTH.long, -CURVE.medium, HILL.low);
  addHill(s, LENGTH.long, HILL.high);
  addCurve(s, LENGTH.medium, CURVE.hard, -HILL.medium);
  addSCurves(s);
  addCurve(s, LENGTH.long, CURVE.easy, HILL.medium);
  addStraight(s, LENGTH.short);
  addCurve(s, LENGTH.medium, -CURVE.hairpin, HILL.low);
  addHill(s, LENGTH.medium, -HILL.high);
  addCurve(s, LENGTH.long, CURVE.medium, HILL.none);
  return s;
}

function buildHarbor() {
  const s = [];
  addStraight(s, LENGTH.short);
  addCurve(s, LENGTH.medium, CURVE.hard, HILL.none);
  addStraight(s, LENGTH.medium);
  addCurve(s, LENGTH.long, -CURVE.easy, HILL.low);
  addSCurves(s);
  addCurve(s, LENGTH.medium, -CURVE.hard, HILL.medium);
  addHill(s, LENGTH.short, -HILL.low);
  addCurve(s, LENGTH.long, CURVE.medium, HILL.none);
  addCurve(s, LENGTH.medium, CURVE.hairpin, HILL.low);
  addStraight(s, LENGTH.medium);
  return s;
}

export const TRACKS = [
  {
    id: 'coast', name: 'Coral Coast', theme: THEMES.coast, seed: 1207,
    blurb: 'Palms, sea air and a hairpin over the reef.',
    build: buildCoast,
  },
  {
    id: 'dunes', name: 'Sunset Dunes', theme: THEMES.dunes, seed: 3407,
    blurb: 'Big climbs and dusty switchbacks at golden hour.',
    build: buildDunes,
  },
  {
    id: 'harbor', name: 'Neon Harbor', theme: THEMES.harbor, seed: 5609,
    blurb: 'Floodlit docks, tight corners, glowing boost pads.',
    build: buildHarbor,
  },
];

export function buildTrack(def) {
  const segments = def.build();
  decorate(segments, def.theme, def.seed);
  placePickups(segments);
  return {
    def,
    segments,
    length: segments.length * SEG_LEN,
    startSegment: 4,
  };
}

export function findSegment(track, z) {
  const n = track.segments.length;
  const idx = Math.floor(z / SEG_LEN) % n;
  return track.segments[(idx + n) % n];
}

export function wrapZ(track, z) {
  const len = track.length;
  return ((z % len) + len) % len;
}

// Signed distance from a to b along the lap, in world units.
export function lapDelta(track, from, to) {
  let d = wrapZ(track, to) - wrapZ(track, from);
  if (d > track.length / 2) d -= track.length;
  if (d < -track.length / 2) d += track.length;
  return d;
}
