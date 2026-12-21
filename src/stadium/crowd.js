// v7.5 crowd behaviour, as a pure model (any sport: the game supplies the reactions and the sides' names) (no three.js, no sim randomness, so it can never disturb a replay).
// The stadium shader only reads the numbers this file produces: who supports whom, how the sides react, how tense it is.

// ---- crowd detail (a visual setting, separate from the graphics tier)
export const CROWD_DETAILS = ['low', 'normal', 'full'];
export const CROWD_DETAIL_LABEL = { low: 'Low', normal: 'Normal', full: 'Full' };
export const DETAIL = {
  //        density: fraction of spectators drawn on top of the tier; flags: share of flag-wavers shown; idle: chatter hops;
  //        wave: automatic Mexican wave; amp: how strongly the sides react
  low:    { density: 0.6, flags: 0,   idle: 0, wave: false, amp: 0.8 },
  normal: { density: 1,   flags: 0.5, idle: 1, wave: true,  amp: 1 },
  full:   { density: 1,   flags: 1,   idle: 1, wave: true,  amp: 1.2 },
};
export function normalizeDetail(v) { return CROWD_DETAILS.includes(v) ? v : 'normal'; }

// Share of seats for side A's fans (a), side B's fans (b), rest neutral. A home side gets the bigger share.
export function splitFor({ homeId = null, aId, bId }) {
  if (homeId && homeId === aId) return { a: 0.6, b: 0.08, neutral: 0.32 };
  if (homeId && homeId === bId) return { a: 0.08, b: 0.6, neutral: 0.32 };
  return { a: 0.42, b: 0.22, neutral: 0.36 };
}

// 0 = neutral, 1 = side A's fans, 2 = side B's fans, from one random draw per seat.
export function sideOf(r, split) { return r < split.a ? 1 : r < split.a + split.b ? 2 : 0; }

const clamp01 = (x) => Math.max(0, Math.min(1, x));
export function idleAmount(pressure) { return 0.25 + 0.75 * clamp01(pressure); }
// Crowd-noise floor for the audio: calm 0.1 up to 0.4 when it is tight.
export function noiseBase(pressure) { return 0.1 + 0.3 * clamp01(pressure); }

/**
 * How the crowd feels over time. `reactions` maps an event kind to { <side>: -1..1, hold: seconds } for each side name in
 * `sides` (default a, b, neutral); the first two sides are the rival fans, the last the neutrals.
 */
export class CrowdMood {
  constructor(rnd = Math.random, { reactions = {}, sides = ['a', 'b', 'neutral'] } = {}) {
    this.rnd = rnd; this.reactions = reactions; this.sides = sides;
    this.v = Object.fromEntries(sides.map((s) => [s, 0]));
    this.t = Object.fromEntries(sides.map((s) => [s, 0]));
    this.hold = 0;
    this.waveIn = 35 + rnd() * 30;     // seconds of calm before the next automatic wave
    this.calm = 0;
  }
  hit(kind) {
    const k = this.reactions[kind];
    if (!k) return;
    for (const s of this.sides) {
      if (this.hold <= 0 || Math.abs(k[s]) >= Math.abs(this.t[s])) this.t[s] = k[s];
    }
    this.hold = Math.max(this.hold, k.hold);
    this.calm = 0;
  }
  // Advances the envelopes; returns the seconds of Mexican wave to start (0 for none).
  step(dt, { allowWave = true, pressure = 0 } = {}) {
    if (this.hold > 0) this.hold -= dt;
    else for (const s of this.sides) this.t[s] = Math.sign(this.t[s]) * Math.max(0, Math.abs(this.t[s]) - dt * 0.6);
    const up = 1 - Math.exp(-dt * 6), down = 1 - Math.exp(-dt * 1.6);
    for (const s of this.sides) {
      const to = this.t[s], from = this.v[s];
      this.v[s] += (to - from) * (Math.abs(to) > Math.abs(from) ? up : down);
    }
    const quiet = Math.abs(this.v[this.sides[0]]) < 0.08 && Math.abs(this.v[this.sides[1]]) < 0.08 && this.hold <= 0;
    this.calm = quiet ? this.calm + dt : 0;
    if (allowWave && quiet && pressure < 0.6 && this.calm >= this.waveIn) {
      this.calm = 0;
      this.waveIn = 35 + this.rnd() * 30;
      return 6;
    }
    return 0;
  }
}
