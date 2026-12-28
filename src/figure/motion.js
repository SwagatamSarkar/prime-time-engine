// How a figure gets from one pose to the next (v0.23): carried momentum (from Prime Time Tennis), a timed cross-fade and an eased turn
// (both from Prime Time Cricket). No three.js import and no clock of their own: a game owns the pose and passes `dt`. View only.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (u) => { const k = clamp(u, 0, 1); return k * k * (3 - 2 * k); };
const wrapPi = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * Carried momentum (inertial blending) over a pose held as an array of numbers. When the pose changes abruptly, pass `cut: true`: the difference
 * between where each number was and where the new pose wants it, and how fast it was going, die away on their own. `rate` (1/s) is how fast.
 * `step` edits `values` in place and returns it.
 */
export function makeCarry({ maxSpeed = 9 } = {}) {
  let off = null, vel = null, last = null, lastV = null, w = 14;
  return {
    reset() { off = vel = last = lastV = null; },
    step(values, dt, { cut = false, rate = 14 } = {}) {
      const n = values.length;
      if (cut && last) {
        off = last.map((x, i) => x - values[i]);
        vel = lastV ? lastV.map((x) => clamp(x, -maxSpeed, maxSpeed)) : new Array(n).fill(0);
        w = rate;
      }
      if (off && dt > 0) {
        let left = 0; const e = Math.exp(-w * dt);
        for (let i = 0; i < n; i++) { const x = off[i], j = (vel[i] + w * x) * dt; off[i] = (x + j) * e; vel[i] = (vel[i] - w * j) * e; left = Math.max(left, Math.abs(off[i])); }
        if (left < 1e-3) off = null;
      }
      if (off) for (let i = 0; i < n; i++) values[i] += off[i];
      if (dt > 0 && last) lastV = values.map((x, i) => (x - last[i]) / dt);
      last = Array.from(values);
      return values;
    },
  };
}

/**
 * A timed cross-fade between whole poses: a plain object of numbers and vectors (anything with `copy` and `lerp`). `cut()` remembers the
 * last pose drawn; the next `blend(pose, dt)` calls fade away from it over `duration` seconds and return the pose to draw.
 */
export function makeBlender(duration = 0.18) {
  let from = null, last = null, t = 1;
  const keep = (pose) => Object.fromEntries(Object.entries(pose).map(([k, v]) => [k, v && typeof v.clone === 'function' ? v.clone() : v]));
  return {
    cut() { if (last) { from = keep(last); t = 0; } },
    blend(pose, dt) {
      const out = keep(pose);
      if (t < 1 && from) {
        t = Math.min(1, t + dt / duration);
        const k = smooth(t);
        for (const key of Object.keys(out)) {
          const a = from[key], b = out[key];
          if (typeof b === 'number' && typeof a === 'number') out[key] = a + (b - a) * k;
          else if (b && a && typeof b.lerp === 'function') out[key] = b.copy(a.clone().lerp(pose[key], k));
        }
      }
      last = out;
      return out;
    },
  };
}

/**
 * Eased turning. A game may set `root.rotation.y` to any heading at once; `step(dt)` then turns toward it at `rate` rad/s when the change is
 * larger than `snapBelow`. A figure that moved more than `jump` metres since the last step was placed by the game and is not eased.
 */
export function makeTurnEase(root, { rate = 9, snapBelow = 0.3, jump = 0.3 } = {}) {
  let written = null, target = 0, active = false, lx = NaN, lz = NaN;
  return {
    /** The next step takes the heading as written. */
    snap() { written = null; },
    step(dt, enabled = true) {
      const ext = root.rotation.y, p = root.position;
      const moved = lx === lx ? Math.hypot(p.x - lx, p.z - lz) : Infinity;
      lx = p.x; lz = p.z;
      if (written === null || ext !== written) target = ext;
      if (!enabled || moved > jump || written === null) { active = false; written = target; root.rotation.y = target; return; }
      const d = wrapPi(target - written);
      if (!active && Math.abs(d) > snapBelow) active = true;
      if (active) {
        const s = rate * dt;
        if (Math.abs(d) <= s + 0.02) { active = false; written = target; } else written = wrapPi(written + Math.sign(d) * s);
      } else written = target;
      root.rotation.y = written;
    },
  };
}
