// A small seeded random number generator (mulberry32) plus the few helpers the world
// builds on: the same seed gives the same mountain, the same quest and the same encounters,
// which is what makes a run repeatable and the screenshot scenes deterministic.

export function createRandom(seed) {
  let a = seed | 0;
  function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  return random;
}

/** An integer from 0 to n - 1. */
export function int(random, n) {
  return Math.floor(random() * n);
}

/** One element of an array, picked uniformly. */
export function pick(random, list) {
  return list[int(random, list.length)];
}

/** Fisher-Yates shuffle, in place, driven by the seeded random. */
export function shuffle(random, list) {
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = int(random, i + 1);
    const tmp = list[i];
    list[i] = list[j];
    list[j] = tmp;
  }
  return list;
}

/** A short, readable seed string from a number, for the HUD. */
export function seedName(seed) {
  return `#${(seed >>> 0).toString(16).padStart(8, '0')}`;
}
