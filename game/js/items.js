// Item boxes and the comeback tools they hand out. Worse positions roll
// stronger items, so a race is never decided on the first corner.

export const ITEMS = {
  pepper: {
    name: 'Turbo Pepper', icon: 'pepper', color: '#e4572e',
    blurb: 'A fiery burst of speed.',
  },
  bubble: {
    name: 'Bubble Shield', icon: 'bubble', color: '#4cc9f0',
    blurb: 'Blocks one hit, then pops.',
  },
  slick: {
    name: 'Ink Slick', icon: 'slick', color: '#3a0ca3',
    blurb: 'Drop it behind you. One spin, exactly once.',
  },
  comet: {
    name: 'Comet Shell', icon: 'comet', color: '#ffd166',
    blurb: 'Homes on the kart ahead of you.',
  },
  magnet: {
    name: 'Golden Magnet', icon: 'magnet', color: '#f4b942',
    blurb: 'Pulls you toward the pack at boost speed.',
  },
};

// Roll an item for a racer in `place` of `field`. Leaders mostly get
// defence; the back of the field gets the big comeback tools.
export function rollItem(place, field, rand = Math.random) {
  const backness = field <= 1 ? 0 : (place - 1) / (field - 1); // 0 leader, 1 last
  const table = [
    ['slick', 0.30 - 0.18 * backness],
    ['bubble', 0.30 - 0.10 * backness],
    ['pepper', 0.24 + 0.06 * backness],
    ['comet', 0.12 + 0.10 * backness],
    ['magnet', 0.04 + 0.12 * backness],
  ];
  let total = 0;
  for (const [, w] of table) total += Math.max(w, 0.01);
  let roll = rand() * total;
  for (const [id, w] of table) {
    roll -= Math.max(w, 0.01);
    if (roll <= 0) return id;
  }
  return 'pepper';
}

// A comet shell in flight: it runs the racing line toward its target.
export function launchComet(owner, racers) {
  let target = null;
  let bestGap = Infinity;
  for (const r of racers) {
    if (r === owner || r.finished) continue;
    const gap = r.progress - owner.progress;
    if (gap > 0 && gap < bestGap) { bestGap = gap; target = r; }
  }
  return {
    kind: 'comet',
    owner,
    target,
    z: owner.z + 400,
    offset: owner.offset,
    speed: owner.speed + 9000,
    life: 6,
  };
}

export function updateComets(comets, track, dt, onHit) {
  for (let i = comets.length - 1; i >= 0; i--) {
    const c = comets[i];
    c.life -= dt;
    if (c.target && !c.target.finished) {
      const want = c.target.offset;
      c.offset += Math.max(-2.4 * dt, Math.min(2.4 * dt, want - c.offset));
      c.speed = Math.max(c.speed, c.target.speed + 5200);
    }
    c.z += c.speed * dt;
    let dead = c.life <= 0;
    if (c.target && !dead) {
      const gap = c.target.progress - (c.owner.progress + (c.z - c.owner.z));
      if (gap <= 260 && Math.abs(c.offset - c.target.offset) < 0.55) {
        onHit(c.target, c.owner);
        dead = true;
      }
    }
    if (dead) comets.splice(i, 1);
  }
}

// Ink slicks wait on the road until somebody crosses them.
export function dropSlick(owner, track, findSegment) {
  const seg = findSegment(track, owner.z - 500);
  seg.slicks.push({ offset: owner.offset, owner, age: 0 });
  return seg;
}

export function ageSlicks(track, dt) {
  for (const seg of track.segments) {
    for (let i = seg.slicks.length - 1; i >= 0; i--) {
      seg.slicks[i].age += dt;
      if (seg.slicks[i].age > 24) seg.slicks.splice(i, 1);
    }
    for (const box of seg.itemBoxes) {
      if (box.taken > 0) box.taken = Math.max(0, box.taken - dt);
    }
  }
}
