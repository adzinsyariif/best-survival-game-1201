// A tiny seeded random generator (mulberry32) so a world, a screenshot and a replay
// with the same seed always agree with each other.

/** Make a generator function from a numeric seed. */
export function makeRandom(seed) {
  let state = (seed >>> 0) || 1;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A float in [min, max). */
export function range(random, min, max) {
  return min + random() * (max - min);
}

/** An integer in [min, max], both ends included. */
export function intIn(random, min, max) {
  return min + Math.floor(random() * (max - min + 1));
}

/** One item from a non-empty list. */
export function pick(random, list) {
  return list[Math.floor(random() * list.length)];
}

/** Clamp a number into [min, max]. */
export function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

/** Distance between two points. */
export function distance(ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  return Math.sqrt(dx * dx + dy * dy);
}

/** Linear interpolation, t in [0, 1]. */
export function lerp(a, b, t) {
  return a + (b - a) * t;
}
