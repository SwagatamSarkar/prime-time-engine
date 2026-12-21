// The effect clock and the effect scaling any game can use: hit-stop, slow-mo, shake, punch and flash, run on real time so the
// render loop keeps moving while the simulation stays in step with its own clock. A game defines its own effect profiles
// (cricket: render/connect.js) as plain numbers { hitStop, slowScale, slowDur, shake, shakeDur, punch, punchDur, flash, particles, dust }.
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// ---------------------------------------------------------------- reduce motion and slow frames
// Reduced motion switches hit-stop, slow motion, shake and punch off (the flash is only halved); slow frames halve shake, punch and flash and trim particles.
export function scaleProfile(p, { reduceMotion = false, slowFrames = false } = {}) {
  const k = (reduceMotion ? 0.5 : 1) * (slowFrames ? 0.5 : 1);
  if (k === 1) return p;
  const q = { ...p, shake: p.shake * k, punch: p.punch * k, flash: p.flash * k, particles: Math.round(p.particles * (slowFrames ? 0.5 : 1)), dust: Math.round(p.dust * (slowFrames ? 0.5 : 1)) };
  if (reduceMotion) { q.hitStop = 0; q.slowScale = 1; q.slowDur = 0; q.shake = 0; q.punch = 0; }
  return q;
}

// Frame-time average -> are frames slow? (used to halve effects). ms: smoothed frame time.
export const framesSlow = (ms) => Number.isFinite(ms) && ms > 22;

// ---------------------------------------------------------------- the effect clock
// Game time runs through here: hit-stop freezes it, slow-mo scales it, both measured in real time, so the
// render loop and the camera keep moving while the simulation (input buffer, fixed-step physics) stays in
// step with its own clock. Camera shake, punch and flash decay in real time too.
// v8.1.2: seconds the slow-mo takes to reach its full depth (the contact hit-stop and a sudden slow-down read as a stutter)
export const SLOW_RAMP = 0.05;

export class FxClock {
  constructor() { this.reset(); }
  reset() {
    this.hold = 0;
    this.slow = { t: 0, dur: 0, scale: 1 };
    this.shake = { t: 0, dur: 0, amp: 0 };
    this.punch = { t: 0, dur: 0, amt: 0 };
    this.flash = { t: 0, dur: 0, amt: 0 };
    this.clock = 0;
  }
  get active() { return this.hold > 0 || this.slow.t < this.slow.dur || this.shake.t < this.shake.dur || this.punch.t < this.punch.dur || this.flash.t < this.flash.dur; }

  // A new effect replaces a running one only when it is stronger, so a small event never cuts off a big one.
  trigger(p) {
    if (!p) return;
    if (p.hitStop > this.hold) this.hold = p.hitStop;
    const left = (e) => Math.max(0, e.dur - e.t);
    if (p.slowDur > 0 && p.slowScale < 1 && (1 - p.slowScale) * p.slowDur >= (1 - this.slow.scale) * left(this.slow)) {
      this.slow = { t: 0, dur: p.slowDur, scale: p.slowScale };
    }
    if (p.shake > 0 && p.shake >= this.shake.amp * (1 - this.shake.t / (this.shake.dur || 1)) ** 2) this.shake = { t: 0, dur: p.shakeDur, amp: p.shake };
    if (p.punch > 0 && p.punch >= this.punch.amt * (1 - this.punch.t / (this.punch.dur || 1)) ** 2) this.punch = { t: 0, dur: p.punchDur ?? 0.2, amt: p.punch };
    if (p.flash > 0 && p.flash >= this.flash.amt * (1 - this.flash.t / (this.flash.dur || 1)) ** 2) this.flash = { t: 0, dur: 0.18, amt: p.flash };
  }

  // Advance by `rawDt` real seconds. Returns { dt, shake: [x, y], zoom, flash }: dt is the game-time step.
  step(rawDt) {
    const r = clamp(Number.isFinite(rawDt) ? rawDt : 0, 0, 0.1);
    this.clock += r;
    let rest = r;
    if (this.hold > 0) { const u = Math.min(this.hold, rest); this.hold -= u; rest -= u; }
    let dt = rest;
    const s = this.slow;
    if (rest > 0 && s.t < s.dur) {
      const u = clamp(s.t / s.dur, 0, 1);
      // v8.1.2: eases IN over the first RAMP seconds as well as back out, so time never lurches from full speed to the slow scale in one frame
      const k = clamp(s.t / SLOW_RAMP, 0, 1), kin = k * k * (3 - 2 * k);
      dt = rest * (1 - (1 - s.scale) * (1 - u * u) * kin);
      s.t += rest;
    }
    const env = (e, key) => (e.t < e.dur ? e[key] * (1 - e.t / e.dur) ** 2 : 0);
    const amp = env(this.shake, 'amp');
    const c = this.clock;
    const shake = [
      amp * 0.5 * (Math.sin(c * 61) + 0.6 * Math.sin(c * 97 + 1)) || 0, // `|| 0` turns -0 into 0
      amp * 0.5 * (Math.sin(c * 73 + 2) + 0.5 * Math.sin(c * 113)) || 0,
    ];
    const zoom = env(this.punch, 'amt');
    const flash = env(this.flash, 'amt');
    this.shake.t += r; this.punch.t += r; this.flash.t += r;
    return { dt, shake, zoom, flash };
  }
}
