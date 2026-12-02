// The circuit: a closed Catmull-Rom spline through TRACK_POINTS, sampled into evenly spaced
// points with a heading each. The world asks it two questions: where is the nearest point on
// the road to a car, and how far along the lap is that point.
import { TRACK, TRACK_POINTS } from './config.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x: 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    y: 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
  };
}

function buildSamples() {
  const count = TRACK_POINTS.length;
  const raw = [];
  const perSegment = 24;
  for (let index = 0; index < count; index += 1) {
    const p0 = TRACK_POINTS[(index - 1 + count) % count];
    const p1 = TRACK_POINTS[index];
    const p2 = TRACK_POINTS[(index + 1) % count];
    const p3 = TRACK_POINTS[(index + 2) % count];
    for (let step = 0; step < perSegment; step += 1) {
      raw.push(catmullRom(p0, p1, p2, p3, step / perSegment));
    }
  }
  // Re-sample by arc length so the points are evenly spaced along the road.
  const samples = [];
  let total = 0;
  const cumulative = [0];
  for (let index = 1; index <= raw.length; index += 1) {
    const a = raw[index - 1];
    const b = raw[index % raw.length];
    total += Math.hypot(b.x - a.x, b.y - a.y);
    cumulative.push(total);
  }
  const spacing = total / TRACK.samples;
  let cursor = 0;
  for (let index = 0; index < TRACK.samples; index += 1) {
    const target = index * spacing;
    while (cursor < cumulative.length - 2 && cumulative[cursor + 1] < target) cursor += 1;
    const a = raw[cursor % raw.length];
    const b = raw[(cursor + 1) % raw.length];
    const span = cumulative[cursor + 1] - cumulative[cursor] || 1;
    const t = (target - cumulative[cursor]) / span;
    samples.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, angle: 0, dist: target });
  }
  for (let index = 0; index < samples.length; index += 1) {
    const next = samples[(index + 1) % samples.length];
    samples[index].angle = Math.atan2(next.y - samples[index].y, next.x - samples[index].x);
  }
  return { samples, length: total };
}

export function createTrack() {
  const { samples, length } = buildSamples();
  const count = samples.length;

  /** Nearest centreline sample to (x, y), searching around `hint` first and the whole loop
   *  only when the hint is far off, so a lap costs a few dozen checks, not the whole track. */
  function nearest(x, y, hint) {
    let best = hint;
    let bestDist = Infinity;
    const window = 24;
    for (let offset = -window; offset <= window; offset += 1) {
      const index = (hint + offset + count) % count;
      const sample = samples[index];
      const dx = sample.x - x;
      const dy = sample.y - y;
      const dist = dx * dx + dy * dy;
      if (dist < bestDist) {
        bestDist = dist;
        best = index;
      }
    }
    // If the best point in the window is still far, the car may have jumped the track: scan all.
    if (bestDist > 240 * 240) {
      for (let index = 0; index < count; index += 1) {
        const sample = samples[index];
        const dx = sample.x - x;
        const dy = sample.y - y;
        const dist = dx * dx + dy * dy;
        if (dist < bestDist) {
          bestDist = dist;
          best = index;
        }
      }
    }
    return { index: best, dist: Math.sqrt(bestDist) };
  }

  /** Point `ahead` px along the centreline from sample `index`, plus a lateral offset. */
  function ahead(index, aheadPx, lateral) {
    const steps = Math.round(aheadPx / (length / count));
    const sample = samples[(index + steps + count) % count];
    const nx = Math.cos(sample.angle + Math.PI / 2);
    const ny = Math.sin(sample.angle + Math.PI / 2);
    return { x: sample.x + nx * lateral, y: sample.y + ny * lateral };
  }

  return { samples, length, count, nearest, ahead };
}
