// v7.0: frame-time and input-latency maths for the L overlay. Pure, no game imports.

/** Rolling frame-time statistics over the last `size` frames (milliseconds). */
export class FrameStats {
  constructor(size = 240) { this.size = size; this.buf = []; this.total = 0; }
  push(ms) {
    if (!Number.isFinite(ms) || ms < 0) return;
    this.buf.push(ms);
    if (this.buf.length > this.size) this.buf.shift();
    this.total++;
  }
  get count() { return this.buf.length; }
  get avg() { return this.buf.length ? this.buf.reduce((a, b) => a + b, 0) / this.buf.length : 0; }
  get worst() { return this.buf.length ? Math.max(...this.buf) : 0; }
  /** The p-th percentile (0..100), e.g. 99 for "1% low" territory. */
  percentile(p) {
    if (!this.buf.length) return 0;
    const a = [...this.buf].sort((x, y) => x - y);
    const i = Math.min(a.length - 1, Math.max(0, Math.ceil((p / 100) * a.length) - 1));
    return a[i];
  }
  get fps() { return this.avg > 0 ? 1000 / this.avg : 0; }
  reset() { this.buf = []; }
}

/** Keypress-to-effect latency: mark when an input arrives, then when its effect shows (next rendered frame). */
export class LatencyTracker {
  constructor(keep = 20) { this.keep = keep; this.pending = new Map(); this.done = { swing: [], release: [] }; }
  mark(kind, t) { if (!this.pending.has(kind)) this.pending.set(kind, t); }
  resolve(kind, t) {
    if (!this.pending.has(kind)) return null;
    const ms = Math.max(0, t - this.pending.get(kind));
    this.pending.delete(kind);
    if (!this.done[kind]) this.done[kind] = [];
    this.done[kind].push(ms);
    if (this.done[kind].length > this.keep) this.done[kind].shift();
    return ms;
  }
  last(kind) { const a = this.done[kind]; return a && a.length ? a[a.length - 1] : null; }
  avg(kind) { const a = this.done[kind]; return a && a.length ? a.reduce((x, y) => x + y, 0) / a.length : null; }
  worst(kind) { const a = this.done[kind]; return a && a.length ? Math.max(...a) : null; }
}

const f1 = (x) => (x == null ? '--' : x.toFixed(1));

/** The overlay text. `info` = { tier, setting, pixelRatio, dprRaw, seed, tick }. */
export function overlayLines(stats, lat, info = {}) {
  const lines = [
    `${f1(stats.fps)} fps   avg ${f1(stats.avg)} ms   p99 ${f1(stats.percentile(99))} ms   worst ${f1(stats.worst)} ms`,
    `tier ${info.tier || '?'}${info.setting && info.setting !== info.tier ? ` (setting ${info.setting})` : ''}   pixel ratio ${f1(info.pixelRatio)}${info.dprRaw ? ` of ${f1(info.dprRaw)}` : ''}`,
    `swing latency ${f1(lat.last('swing'))} ms (avg ${f1(lat.avg('swing'))}, worst ${f1(lat.worst('swing'))})`,
    `release latency ${f1(lat.last('release'))} ms (avg ${f1(lat.avg('release'))}, worst ${f1(lat.worst('release'))})`,
  ];
  if (info.seed != null) lines.push(`seed ${info.seed}   tick ${info.tick ?? 0}`);
  return lines;
}

/** Does this frame-time series hold the 60 fps budget? Used in the notes you record from the M2. */
export function holds60(stats, { avgMs = 17.2, p99Ms = 25 } = {}) {
  return stats.count > 0 && stats.avg <= avgMs && stats.percentile(99) <= p99Ms;
}
