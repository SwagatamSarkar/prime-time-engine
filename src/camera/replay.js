// v7.7, pure: the replay recorder (any game: the cricket game replays the last ball). VISUAL ONLY: it never reads or writes simulation state and never uses the
// sim's random stream, so recording and playing back cannot change a match (or its event log).
//
// Every other tick the game snapshots the final pose of everything on the pitch (position, rotation, scale and
// visibility of each scene node of everything that moves) into a pooled ring
// buffer. Playback interpolates between snapshots, so IK, retargeted skeletons and pose blending are reproduced exactly as
// they were drawn, with no need to re-run the animation code.

export const FLOATS = 11;          // per node: px py pz | qx qy qz qw | sx sy sz | visible

/** A fixed-capacity ring of equal-sized frames. Oldest frames are dropped when full. */
export class FrameRing {
  constructor(capacity = 450, size = 0) {
    this.capacity = Math.max(2, capacity | 0);
    this.size = size | 0;
    this.data = new Float32Array(this.capacity * this.size);
    this.times = new Float32Array(this.capacity);
    this.flags = new Uint8Array(this.capacity);
    this.head = 0;   // index of the oldest frame
    this.length = 0;
  }
  clear() { this.head = 0; this.length = 0; }
  /** Claim the next slot; returns the Float32Array view to fill. */
  push(t, flags = 0) {
    let idx;
    if (this.length < this.capacity) idx = (this.head + this.length++) % this.capacity;
    else { idx = this.head; this.head = (this.head + 1) % this.capacity; }
    this.times[idx] = t; this.flags[idx] = flags;
    return this.data.subarray(idx * this.size, (idx + 1) * this.size);
  }
  slot(i) { return (this.head + i) % this.capacity; }
  time(i) { return this.times[this.slot(i)]; }
  flag(i) { return this.flags[this.slot(i)]; }
  frame(i) { const s = this.slot(i); return this.data.subarray(s * this.size, (s + 1) * this.size); }
  get duration() { return this.length ? this.time(this.length - 1) - this.time(0) : 0; }
}

/** Time of the first frame with `flag` set, or null. */
export function firstFlagTime(ring, flag) {
  for (let i = 0; i < ring.length; i++) if (ring.flag(i) & flag) return ring.time(i);
  return null;
}

/**
 * Playback timing for a game's replays. The recording marks frames with flags: `startFlag` when the action begins (cricket: the
 * ball is bowled), `impactFlag` at the moment that matters (the bat meets the ball). Playback starts `leadIn` seconds before
 * the start, runs at `slowRate` up to `slowAfterImpact` seconds after the impact, and at `normalRate` afterwards.
 */
export function createReplayTiming({ startFlag = 1, impactFlag = 2, leadIn = 0.7, slowRate = 0.5, normalRate = 1, slowAfterImpact = 0.5 } = {}) {
  /** Where playback begins: a little before the start, or the start of the recording. */
  function replayStart(ring) {
    if (!ring.length) return 0;
    const rel = firstFlagTime(ring, startFlag);
    return Math.max(ring.time(0), rel === null ? ring.time(0) : rel - leadIn);
  }
  /** Playback rate at recording time `t`: slow motion up to just after the impact, normal speed afterwards. */
  function rateAt(ring, t) {
    const hit = firstFlagTime(ring, impactFlag);
    if (hit === null) return t < (firstFlagTime(ring, startFlag) ?? 0) ? normalRate : slowRate;
    return t <= hit + slowAfterImpact ? slowRate : normalRate;
  }
  /** Advance a playback clock by `dt` real seconds. Returns the new recording time (clamped to the end). */
  function advance(ring, t, dt) {
    const end = ring.length ? ring.time(ring.length - 1) : 0;
    return Math.min(end, t + dt * rateAt(ring, t));
  }
  return { replayStart, rateAt, advance };
}

/** The two frames around time `t` and the blend between them: { a, b, u }. */
export function bracket(ring, t) {
  const n = ring.length;
  if (n === 0) return null;
  if (n === 1 || t <= ring.time(0)) return { a: 0, b: 0, u: 0 };
  if (t >= ring.time(n - 1)) return { a: n - 1, b: n - 1, u: 0 };
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (ring.time(mid) <= t) lo = mid; else hi = mid; }
  const span = ring.time(hi) - ring.time(lo);
  return { a: lo, b: hi, u: span > 1e-6 ? (t - ring.time(lo)) / span : 0 };
}

/** out = blend of frames A and B at u: positions and scales lerp, rotations slerp (shortest way round), visibility snaps at 0.5. */
export function blend(out, A, B, u) {
  for (let o = 0; o + FLOATS <= out.length; o += FLOATS) {
    for (let k = 0; k < 3; k++) out[o + k] = A[o + k] + (B[o + k] - A[o + k]) * u;
    for (let k = 7; k < 10; k++) out[o + k] = A[o + k] + (B[o + k] - A[o + k]) * u;
    let dot = A[o + 3] * B[o + 3] + A[o + 4] * B[o + 4] + A[o + 5] * B[o + 5] + A[o + 6] * B[o + 6];
    const sgn = dot < 0 ? -1 : 1; dot *= sgn;
    let wa = 1 - u, wb = u * sgn;
    if (dot < 0.9995) { const th = Math.acos(Math.min(1, dot)), s = Math.sin(th); wa = Math.sin((1 - u) * th) / s; wb = Math.sin(u * th) / s * sgn; }
    let n = 0;
    for (let k = 3; k < 7; k++) { out[o + k] = A[o + k] * wa + B[o + k] * wb; n += out[o + k] * out[o + k]; }
    n = Math.sqrt(n) || 1;
    for (let k = 3; k < 7; k++) out[o + k] /= n;
    out[o + 10] = u < 0.5 ? A[o + 10] : B[o + 10];
  }
  return out;
}

/** Recording lifecycle: two rings, the ball in progress and the last completed ball, swapped when a new ball starts. */
export class BallRecorder {
  constructor(makeRing) { this.make = makeRing; this.cur = null; this.last = null; this.recording = false; this.t = 0; this.tail = 0; }
  /** A new delivery starts: the finished one becomes `last`. `size` is the frame size (floats). */
  begin(size) {
    if (this.cur && this.cur.length > 1 && !this.recording) { const spare = this.last; this.last = this.cur; this.cur = spare && spare.size === size ? spare : null; }
    else if (this.cur && this.cur.size !== size) this.cur = null;
    if (!this.cur) this.cur = this.make(size);
    this.cur.clear(); this.recording = true; this.t = 0; this.tail = 0;
    return this.cur;
  }
  /** Stop recording (the ball is dead). */
  end() { this.recording = false; }
  /** Add a frame `dt` seconds after the previous one; returns the slot to fill, or null when not recording. */
  frame(dt, flags = 0) {
    if (!this.recording || !this.cur) return null;
    this.t += Math.max(0, dt);
    return this.cur.push(this.t, flags);
  }
  get hasLast() { return !!this.last && this.last.length > 1; }
  /** Discard everything (a new match, a loaded replay of the event log). */
  reset() { this.cur = null; this.last = null; this.recording = false; this.t = 0; }
}
