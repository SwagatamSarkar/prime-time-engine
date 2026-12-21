// v7.0: seeded randomness. Pure, no game imports (so a later sport can reuse it).
//
// `rand` is the ONE shared source for everything that decides a match: deliveries, shots, edges, catches, runs,
// the toss. Until a seed is set it simply wraps Math.random, so unit tests and old call sites behave as before.
// Once `seedRandom(seed)` has been called the same seed gives the same sequence on every run, which is what makes
// a match replayable from its event log. Audio and particle randomness deliberately stay on Math.random: they never
// feed back into the simulation, and drawing from the shared stream for them would shift every later result.

/** mulberry32: small, fast, good enough for a game. Returns a function giving floats in [0, 1). */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Turn a number or any string into an unsigned 32-bit seed (FNV-1a for strings). */
export function toSeed(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return value >>> 0;
  const s = String(value);
  if (/^-?\d+$/.test(s)) return Number(s) >>> 0;
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return h >>> 0;
}

/** A fresh seed for matches that were not given one. */
export function randomSeed() {
  return (Math.floor(Math.random() * 4294967296)) >>> 0;
}

/** A separate stream derived from a seed and a name, for things that must not disturb the main one (test bots). */
export function forkRng(seed, salt = '') {
  return mulberry32(toSeed(seed) ^ toSeed(`fork:${salt}`));
}

let source = Math.random;
let currentSeed = null;
let drawn = 0;

/** The shared source. Always call it as `rand()`; it is safe to use as a default parameter (`rnd = rand`). */
export function rand() {
  drawn++;
  return source();
}

/** Start the shared stream from `seed`. Returns the normalised seed. */
export function seedRandom(seed) {
  currentSeed = toSeed(seed);
  source = mulberry32(currentSeed);
  drawn = 0;
  return currentSeed;
}

/** Go back to unseeded Math.random. */
export function unseedRandom() {
  currentSeed = null;
  source = Math.random;
  drawn = 0;
}

export const getSeed = () => currentSeed;
/** How many numbers have been drawn since seeding; a cheap fingerprint for "did the run diverge?". */
export const drawCount = () => drawn;
