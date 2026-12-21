// v7.0: the event log. Pure and sport-agnostic (no game imports). A game names itself (`game`), picks its own storage key
// and describes its unit (cricket: balls); everything else, including the log format, is shared.
//
// One log is the single source for replays, stats and (from v8) highlights, wagon wheels and pitch maps.
// It holds everything needed to play a match again from nothing:
//   - the seed and the match config (`cfg`) it started from,
//   - every human input, stamped with the SIMULATION tick it arrived on (never wall-clock time),
//   - one record per ball (what was bowled, what was played, what happened) for stats and graphics.
// The game runs on a fixed 60 Hz simulation step in every match, so tick N means the same moment on every machine.
//
// Versioning: `v` is bumped whenever the meaning of a field changes. `parseLog` refuses logs it does not understand.

export const LOG_VERSION = 1;
export const LOG_KEY = 'lastlog'; // a game passes its own key (cricket: 'cricket-lastlog')
export const MAX_INPUTS = 30000;  // a long match has a few thousand; this stops a stuck key from filling storage (v8.36: raised from 20000, raw touch down and up add about two entries a ball)
export const MAX_BALLS = 2000;

export const INPUT_KINDS = ['kd', 'ku', 'pd', 'ck', 'cam', 'tch']; // key down, key up, canvas pointer down, click on a button, camera changed, v8.36 touch (value layout in src/core/touch.js) (v7.4: Broadcast mirrors A/D, so it is part of the simulation)

const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);

export class EventLog {
  constructor({ seed, cfg = {}, mode = 'match', build = '', env = {}, game = 'game' } = {}) {
    if (!Number.isFinite(seed)) throw new Error('EventLog needs a numeric seed');
    this.v = LOG_VERSION;
    this.game = game;
    this.build = build;
    this.seed = seed >>> 0;
    this.cfg = JSON.parse(JSON.stringify(cfg));
    this.mode = mode;
    this.env = JSON.parse(JSON.stringify(env)); // sim-affecting switches: { step, fx, intro, outroSkip, machine, force }
    this.inputs = [];  // [tick, kind, value]
    this.balls = [];   // free-form per-ball records (see main.js `ballRecord`)
    this.result = null;
    this.ticks = 0;
    this.truncated = false;
  }

  input(tick, kind, value) {
    if (!INPUT_KINDS.includes(kind)) return false;
    if (this.inputs.length >= MAX_INPUTS) { this.truncated = true; return false; }
    this.inputs.push([tick, kind, value]);
    return true;
  }

  ball(rec) {
    if (this.balls.length >= MAX_BALLS) { this.truncated = true; return false; }
    this.balls.push({ n: this.balls.length + 1, ...rec });
    return true;
  }

  finish(result, ticks) {
    this.result = result == null ? null : JSON.parse(JSON.stringify(result));
    this.ticks = ticks;
  }

  toJSON() {
    return {
      v: this.v, game: this.game, build: this.build, seed: this.seed, cfg: this.cfg, mode: this.mode, env: this.env,
      inputs: this.inputs, balls: this.balls, result: this.result, ticks: this.ticks, truncated: this.truncated,
    };
  }

  serialize() { return JSON.stringify(this.toJSON()); }
}

/** Parse and validate a stored log. Returns { ok: true, log } or { ok: false, error }. Never throws. */
export function parseLog(text) {
  let o;
  try { o = typeof text === 'string' ? JSON.parse(text) : text; } catch { return { ok: false, error: 'not valid JSON' }; }
  if (!isObj(o)) return { ok: false, error: 'not a log' };
  if (o.v !== LOG_VERSION) return { ok: false, error: `log version ${o.v} is not supported (this build reads ${LOG_VERSION})` };
  if (!Number.isFinite(o.seed)) return { ok: false, error: 'missing seed' };
  if (!isObj(o.cfg)) return { ok: false, error: 'missing config' };
  if (!isObj(o.env)) return { ok: false, error: 'missing env' };
  if (!Array.isArray(o.inputs) || !Array.isArray(o.balls)) return { ok: false, error: 'missing inputs or balls' };
  let prev = -1;
  for (const e of o.inputs) {
    if (!Array.isArray(e) || e.length < 3 || !Number.isInteger(e[0]) || e[0] < 0 || !INPUT_KINDS.includes(e[1])) return { ok: false, error: 'bad input entry' };
    if (e[0] < prev) return { ok: false, error: 'inputs out of order' };
    prev = e[0];
  }
  return { ok: true, log: o };
}

/** Hands inputs back at the tick they were recorded on. */
export class Replayer {
  constructor(log) { this.inputs = log.inputs; this.i = 0; }
  /** Every not-yet-delivered input stamped at or before `tick`. */
  due(tick) {
    const out = [];
    while (this.i < this.inputs.length && this.inputs[this.i][0] <= tick) out.push(this.inputs[this.i++]);
    return out;
  }
  get done() { return this.i >= this.inputs.length; }
  get remaining() { return this.inputs.length - this.i; }
}

/** A short fingerprint of what happened (per-ball records plus result). Two runs are "identical" when these match. */
export function fingerprint(log) {
  const s = JSON.stringify([log.balls, log.result]);
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return h.toString(16).padStart(8, '0');
}

/** Save the last log. `storage` is localStorage-like; returns false (and leaves the old log) when it will not fit. */
export function saveLog(storage, log, key = LOG_KEY) {
  try {
    storage.setItem(key, typeof log === 'string' ? log : log.serialize());
    return true;
  } catch { return false; }
}

export function loadLog(storage, key = LOG_KEY) {
  try {
    const t = storage.getItem(key);
    if (!t) return { ok: false, error: 'no saved match' };
    return parseLog(t);
  } catch { return { ok: false, error: 'storage unavailable' }; }
}

/** One line for a menu button: what is saved. */
export function describeLog(log, unit = 'ball') {
  const n = log.balls.length;
  const res = log.result && log.result.text ? ` · ${log.result.text}` : '';
  return `${n} ${unit}${n === 1 ? '' : 's'}${res} · seed ${log.seed}`;
}
