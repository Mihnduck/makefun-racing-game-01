// Ember Coast: the track itself. A closed loop drawn once from twelve control
// points through a Catmull-Rom spline, sampled into a dense centreline. The
// race, the AI and the renderer all ask this module the same questions: where
// is the road, which way does it point, how sharp is the corner ahead, and is
// a car on the asphalt or in the grass?
//
// The loop is a coastal circuit you can recognise from one screenshot: a long
// start straight along the bottom, a fast right-hand sweeper, a dipping top
// straight, an S through the middle, and a tight hairpin on the left.

import { BOOST, RACE } from './config.js';

// Control points of the loop, in world pixels on the 1280x800 map. The cars
// run them in this order; the start/finish line sits at point 0.
const CONTROL = [
  [200, 620], [620, 660], [1000, 640], [1140, 500],
  [1100, 300], [940, 170], [680, 140], [520, 220],
  [400, 350], [260, 260], [140, 380], [160, 520],
];

const SUBDIVISIONS = 20;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function buildSamples() {
  const points = [];
  const n = CONTROL.length;
  for (let i = 0; i < n; i += 1) {
    const p0 = CONTROL[(i - 1 + n) % n];
    const p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n];
    const p3 = CONTROL[(i + 2) % n];
    for (let s = 0; s < SUBDIVISIONS; s += 1) {
      const [x, y] = catmullRom(p0, p1, p2, p3, s / SUBDIVISIONS);
      points.push({ x, y });
    }
  }
  // Tangent angle and curvature at every sample, from its neighbours.
  const count = points.length;
  const samples = points.map((p, i) => {
    const prev = points[(i - 1 + count) % count];
    const next = points[(i + 1) % count];
    const angle = Math.atan2(next.y - prev.y, next.x - prev.x);
    const prevAngle = Math.atan2(p.y - points[(i - 2 + count) % count].y, p.x - points[(i - 2 + count) % count].x);
    let turn = angle - prevAngle;
    while (turn > Math.PI) turn -= 2 * Math.PI;
    while (turn < -Math.PI) turn += 2 * Math.PI;
    return { x: p.x, y: p.y, angle, curvature: Math.abs(turn) };
  });
  return samples;
}

export function createTrack() {
  const samples = buildSamples();
  const count = samples.length;
  const halfWidth = RACE.trackHalfWidth;

  // Two boost pads on the straights: one on the start straight, one on the
  // top straight, where the road runs straight enough to use the surge.
  const pads = [0.3, 0.72].map((fraction) => {
    const index = Math.floor(count * fraction);
    const s = samples[index];
    return { x: s.x, y: s.y, angle: s.angle, index };
  });

  function distanceSquared(a, b) {
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    return dx * dx + dy * dy;
  }

  /** Closest centreline sample to (x, y); `hint` is the last known index. */
  function nearest(x, y, hint) {
    let best = hint >= 0 ? hint : 0;
    let bestD = distanceSquared({ x, y }, samples[best]);
    // A window around the hint is enough while a car stays on the road...
    const window = 48;
    for (let d = -window; d <= window; d += 1) {
      const i = (hint + d + count * 2) % count;
      const dd = distanceSquared({ x, y }, samples[i]);
      if (dd < bestD) { bestD = dd; best = i; }
    }
    // ...but a car spun into the grass may have jumped the window: rescan all.
    if (bestD > halfWidth * halfWidth * 4) {
      for (let i = 0; i < count; i += 1) {
        const dd = distanceSquared({ x, y }, samples[i]);
        if (dd < bestD) { bestD = dd; best = i; }
      }
    }
    const s = samples[best];
    const dx = x - s.x;
    const dy = y - s.y;
    const lateral = -Math.sin(s.angle) * dx + Math.cos(s.angle) * dy;
    return { index: best, dist: Math.sqrt(bestD), lateral, onRoad: Math.abs(lateral) < halfWidth };
  }

  /** A point `ahead` samples past `index`, shifted `lateral` px off centre. */
  function pointAhead(index, ahead, lateral) {
    const s = samples[(index + ahead + count) % count];
    return {
      x: s.x - Math.sin(s.angle) * lateral,
      y: s.y + Math.cos(s.angle) * lateral,
      angle: s.angle,
    };
  }

  /** The sharpest corner in the next `ahead` samples (0 = straight). */
  function maxCurvatureAhead(index, ahead) {
    let max = 0;
    for (let k = 0; k < ahead; k += 1) {
      const c = samples[(index + k) % count].curvature;
      if (c > max) max = c;
    }
    return max;
  }

  /** Grid slot `slot` (0..3) just behind the start line, staggered. */
  function gridPose(slot) {
    const back = 34 + Math.floor(slot / 2) * 44;
    const side = slot % 2 === 0 ? -20 : 20;
    const s = samples[(count - back + count) % count];
    return {
      x: s.x - Math.sin(s.angle) * side,
      y: s.y + Math.cos(s.angle) * side,
      angle: s.angle,
    };
  }

  /** Is (x, y) inside boost pad `pad`? */
  function onBoostPad(pad, x, y) {
    const dx = x - pad.x;
    const dy = y - pad.y;
    const along = Math.cos(pad.angle) * dx + Math.sin(pad.angle) * dy;
    const across = -Math.sin(pad.angle) * dx + Math.cos(pad.angle) * dy;
    return Math.abs(along) < BOOST.length / 2 && Math.abs(across) < BOOST.width;
  }

  return { samples, count, halfWidth, pads, nearest, pointAhead, maxCurvatureAhead, gridPose, onBoostPad };
}
