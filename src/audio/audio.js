// Synthesized sound effects and crowd ambience (Web Audio). No audio files needed.
// The AudioContext can only start after a user gesture, so call init() from an input handler.

// The volume slider is a percentage of the game's normal loudness; 100 is what it always was.
export const FULL_GAIN = 0.8;
export const normalizeVolume = (v) => (v !== null && v !== '' && Number.isFinite(Number(v)) ? Math.round(Math.max(0, Math.min(100, Number(v)))) : 100);

export class SoundFX {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.analyser = null;
    this.crowdGain = null;
    this.noise = null;
    this.muted = false;
    this.volume = FULL_GAIN;
  }

  get ready() { return !!this.ctx; }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = (this.ctx = new AC());
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : this.volume;
    const comp = ctx.createDynamicsCompressor();
    this.master.connect(comp);
    comp.connect(ctx.destination);
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 1024;
    this.master.connect(this.analyser);

    const len = ctx.sampleRate * 2;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this._startCrowd();
  }

  /** v8.20: silence while a sim runs, without touching your mute setting. */
  hush(on) {
    if (this.master) this.master.gain.setTargetAtTime(on || this.muted ? 0 : this.volume, this.ctx.currentTime, 0.03);
  }

  setVolume(percent) {
    this.volume = FULL_GAIN * normalizeVolume(percent) / 100;
    if (this.master) this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.05);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.05);
    return this.muted;
  }

  // Peak level of what is currently being output (0..1); handy for tests.
  level() {
    if (!this.analyser) return 0;
    const buf = new Float32Array(this.analyser.fftSize);
    this.analyser.getFloatTimeDomainData(buf);
    let m = 0;
    for (const v of buf) m = Math.max(m, Math.abs(v));
    return m;
  }

  // ------------------------------------------------------------ building blocks
  _noise(t0, dur, { type = 'bandpass', f = 1000, f2 = null, q = 1, gain = 0.3, attack = 0.003 } = {}) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const flt = ctx.createBiquadFilter();
    flt.type = type;
    flt.Q.value = q;
    flt.frequency.setValueAtTime(f, t0);
    if (f2) flt.frequency.exponentialRampToValueAtTime(f2, t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + Math.min(attack, dur * 0.9));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(flt).connect(g).connect(this.master);
    src.start(t0, Math.random() * 1.5);
    src.stop(t0 + dur + 0.05);
  }

  _tone(t0, dur, { f = 200, f2 = null, type = 'sine', gain = 0.3, attack = 0.003 } = {}) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f, t0);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + Math.min(attack, dur * 0.9));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(this.master);
    o.start(t0);
    o.stop(t0 + dur + 0.05);
  }

  // A long, smooth (pink-ish) noise bed with a crossfaded loop point, so the crowd has no
  // hiss and no audible 2-second repeat (the old white-noise bed was the "static").
  _crowdBuffer() {
    const ctx = this.ctx;
    const sr = ctx.sampleRate, len = Math.floor(sr * 8), fade = Math.floor(sr * 0.5);
    const raw = new Float32Array(len + fade);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < raw.length; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.969 * b2 + w * 0.153852; b3 = 0.8665 * b3 + w * 0.3104856;
      b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
      raw[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926;
    }
    const buf = ctx.createBuffer(1, len, sr);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = raw[i];
    for (let i = 0; i < fade; i++) { // blend the tail into the head
      const k = i / fade;
      d[i] = raw[i] * k + raw[len + i] * (1 - k);
    }
    return buf;
  }

  _startCrowd() {
    const ctx = this.ctx;
    const buf = this._crowdBuffer();
    const mk = (flts, gain) => {
      const src = ctx.createBufferSource();
      src.buffer = buf; src.loop = true;
      let node = src;
      for (const [type, f, q] of flts) {
        const flt = ctx.createBiquadFilter();
        flt.type = type; flt.frequency.value = f; flt.Q.value = q;
        node.connect(flt); node = flt;
      }
      const g = ctx.createGain(); g.gain.value = gain;
      node.connect(g);
      src.start(0, Math.random() * 6);
      return g;
    };
    this.ambience = this.ambience ?? 1;
    this.crowdGain = ctx.createGain();
    this.crowdGain.gain.value = 0.022 * this.ambience; // v9.2: quieter floor (was 0.03)
    // v9.2: darker and smoother (Sego: the bed sounded like static). Nothing above about 650 Hz, a soft low rumble carries it.
    const murmur = mk([['highpass', 70, 0.5], ['lowpass', 650, 0.5], ['lowpass', 650, 0.5]], 0.6);
    const hush = mk([['lowpass', 260, 0.5]], 1.0);
    murmur.connect(this.crowdGain);
    hush.connect(this.crowdGain);
    this.crowdGain.connect(this.master);
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07; // a slow swell
    const lg = ctx.createGain();
    lg.gain.value = 0.008 * this.ambience;
    lfo.connect(lg).connect(this.crowdGain.gain);
    lfo.start();
  }

  // 0 = off, 1 = normal; scales the crowd bed (cheers still use setExcite).
  setAmbience(a) {
    this.ambience = Math.max(0, Math.min(1.5, a));
    this._excite = this._excite ?? 0.1;
    this.setExcite(this._excite);
  }

  // v7.5: the crowd-noise floor follows match pressure (a tight chase is louder than a dead rubber). Bursts still win while they last.
  setPressure(base) {
    this._base = Math.max(0, Math.min(0.6, base));
    if (!this._hotUntil || Date.now() > this._hotUntil) this.setExcite(this._base);
  }

  setExcite(x) {
    this._excite = x;
    if (!this.ctx) return;
    const e = Math.min(1, Math.max(0, x));
    const amb = this.ambience ?? 1;
    this.crowdGain.gain.setTargetAtTime((0.022 + 0.12 * e) * (0.2 + 0.8 * amb), this.ctx.currentTime, 0.25);
  }

  _t(delay = 0) { return this.ctx.currentTime + delay; }

  // ------------------------------------------------------------ effects
  ui(high = false) {
    if (!this.ctx) return;
    this._tone(this._t(), 0.07, { f: high ? 880 : 620, type: 'triangle', gain: 0.12 });
  }

  step() {
    if (!this.ctx) return;
    this._noise(this._t(), 0.07, { type: 'lowpass', f: 260, q: 0.7, gain: 0.1 });
  }

  whoosh() {
    if (!this.ctx) return;
    this._noise(this._t(), 0.2, { type: 'bandpass', f: 350, f2: 1700, q: 1.2, gain: 0.13, attack: 0.08 });
  }

  clap(n = 8, span = 0.9) {
    if (!this.ctx) return;
    const t = this._t();
    for (let i = 0; i < n; i++) {
      this._noise(t + Math.random() * span, 0.05, { type: 'bandpass', f: 1500 + Math.random() * 1200, q: 2, gain: 0.07 + Math.random() * 0.05 });
    }
  }

  // v8.7: the Crowd setting (Off / Low / Normal) scales every burst; Off is silent
  _amb() { return Math.max(0, Math.min(1, this.ambience ?? 1)); }

  // v8.7: a sharp intake of breath: a short rising band of noise
  gasp() {
    if (!this.ctx || this._amb() <= 0) return;
    const t = this._t(), a = this._amb();
    this._noise(t, 0.45, { type: 'bandpass', f: 900, f2: 2200, q: 1.2, gain: 0.16 * a, attack: 0.2 });
  }

  // v8.7: an 'ooh' for a near miss, an edge or a review (level 0..1)
  ooh(level = 0.5) {
    if (!this.ctx || this._amb() <= 0) return;
    const t = this._t(), a = this._amb();
    this._noise(t, 0.9 + level * 0.5, { type: 'bandpass', f: 500, f2: 800, q: 0.9, gain: (0.08 + 0.14 * level) * a, attack: 0.25 });
    this._tone(t, 0.8, { f: 260, f2: 340, type: 'sawtooth', gain: 0.012 * a, attack: 0.25 });
  }

  // v8.7: the crowd dips, then builds as the action builds (a tense moment); the next burst or the pressure floor takes over after `sec`
  suspense(sec = 2) {
    if (!this.ctx || this._amb() <= 0) return;
    const now = this.ctx.currentTime, amb = this._amb(), g = this.crowdGain.gain, base = (0.03 + 0.12 * Math.min(1, this._base ?? 0.1)) * (0.2 + 0.8 * amb);
    g.cancelScheduledValues(now); g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(base * 0.35, now + 0.4);
    g.linearRampToValueAtTime(base * 1.6, now + sec);
    this._hotUntil = Date.now() + sec * 1000 + 400;
    setTimeout(() => this.setExcite(this._base ?? 0.1), sec * 1000 + 400);
  }

  // level 0..1 — a swelling roar plus applause
  cheer(level = 0.5) {
    if (!this.ctx) return;
    level *= this._amb();
    if (level <= 0) return;
    const t = this._t();
    const dur = 1.2 + level * 1.8;
    this._noise(t, dur, { type: 'bandpass', f: 700, f2: 1500, q: 0.6, gain: 0.12 + 0.28 * level, attack: 0.3 });
    this._noise(t + 0.05, dur * 0.8, { type: 'bandpass', f: 1800, f2: 2600, q: 0.9, gain: 0.05 + 0.12 * level, attack: 0.35 });
    this._tone(t, dur * 0.7, { f: 300, f2: 420, type: 'sawtooth', gain: 0.012 + 0.02 * level, attack: 0.3 });
    this.clap(Math.round(6 + level * 16), dur);
    this.setExcite(0.4 + 0.6 * level);
    this._hotUntil = Date.now() + dur * 1000 + 600;
    setTimeout(() => this.setExcite(this._base ?? 0.1), dur * 1000 + 600);
  }

  groan() {
    if (!this.ctx || this._amb() <= 0) return;
    const t = this._t();
    this._noise(t, 1.1, { type: 'lowpass', f: 600, f2: 280, q: 0.8, gain: 0.22 * (0.4 + 0.6 * this._amb()), attack: 0.15 });
    this._tone(t, 0.9, { f: 330, f2: 170, type: 'sawtooth', gain: 0.03, attack: 0.15 });
    this.setExcite(0.35);
    this._hotUntil = Date.now() + 1500;
    setTimeout(() => this.setExcite(this._base ?? 0.1), 1500);
  }
}
