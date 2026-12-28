// Planted feet (v0.23, from Prime Time Tennis's gait.js). A planted foot stays at one spot until it is picked up again, so the body moves over it
// instead of dragging it. Pure (no three.js, no clock, no random): a game turns a pose's stance into world points, asks here where the feet
// really are, and hands the answer back to the rig (`footR`/`footL` and `shoeR`/`shoeL`). View only.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (u) => { const k = clamp(u, 0, 1); return k * k * (3 - 2 * k); };
const frac = (v) => v - Math.floor(v);

export const MOVING = 0.45;      // m/s: above this the feet cycle, below it they stay put and only correct themselves
const STEP_T = 0.16;             // s: one correcting step when standing
const STEP_FAR = 0.14;           // m: how far a standing foot may be from its place before it steps
const REACH = 0.62;              // m: a planted foot is never left further than this from its place (the leg would not reach)

export function makeGait() {
  return { feet: [0, 1].map(() => ({ x: 0, z: 0, lift: 0, air: false, pitch: 0, yaw: 0, fx: 0, fz: 0, u: 0, u0: 0 })), phase: 0, moving: false, at: null };
}

/** Steps per second and the share of each cycle a foot is down. `side` is 0 running forward, 1 moving sideways (shorter, quicker steps). */
export function cadence(v, side = 0) {
  const duty = clamp(0.62 - (v - 1) * 0.06, 0.38, 0.62), stride = 0.7 - 0.25 * side;   // `stride`: ground covered while one foot is down
  return { f: Math.max(1.2 + 0.18 * v, (v * duty) / stride), duty };
}

function snap(g, want) { g.feet.forEach((s, i) => { s.x = want[i].x; s.z = want[i].z; s.lift = 0; s.air = false; s.pitch = 0; }); g.moving = false; }
function liftOff(s, u0) { s.air = true; s.fx = s.x; s.fz = s.z; s.u0 = u0; s.u = u0; }

/**
 * Advance by `dt`. `body` is [x, z], `vel` [vx, vz], `want` two world points {x, z} where the pose would put the right and left foot,
 * `side` 0..1 how sideways the run is, `yaw` the way the body faces. Returns the two feet: {x, z, lift, air, pitch, yaw}: `pitch` rolls the shoe (heel up as it
 * pushes off, toe up as it lands) and `yaw` is the way a foot points, which holds while it is down and turns with the body in the air.
 */
export function stepGait(g, { dt, body, vel, want, side = 0, yaw = 0 }) {
  const turnTo = (s, k) => { s.yaw += Math.atan2(Math.sin(yaw - s.yaw), Math.cos(yaw - s.yaw)) * k; };
  const jumped = !g.at || Math.hypot(body[0] - g.at[0], body[1] - g.at[1]) > 1;
  g.at = [body[0], body[1]];
  if (jumped) { snap(g, want); g.feet.forEach((s) => { s.yaw = yaw; }); return g.feet; }
  if (!(dt > 0)) return g.feet;
  const v = Math.hypot(vel[0], vel[1]);
  if (v > MOVING) {
    const { f, duty } = cadence(v, side);
    if (!g.moving) {
      // set off with the foot that is furthest behind
      const behind = g.feet.map((s, i) => ((s.x - want[i].x) * vel[0] + (s.z - want[i].z) * vel[1]));
      const lead = behind[0] <= behind[1] ? 0 : 1;
      g.phase = frac(duty - lead * 0.5); g.moving = true;
      g.feet.forEach((s) => { s.air = false; });
    } else g.phase = frac(g.phase + f * dt);
    g.feet.forEach((s, i) => {
      const q = frac(g.phase + i * 0.5);
      if (q < duty) {
        if (s.air) { s.air = false; s.lift = 0; }
        const d = q / duty, fwd = (1 - side) * Math.min(1, v / 3);       // down: the toe drops, the foot is flat, then the heel peels up
        s.pitch = fwd * (d < 0.2 ? -0.3 * (1 - d / 0.2) : d > 0.55 ? 0.75 * smooth((d - 0.55) / 0.45) : 0);
        turnTo(s, Math.abs(Math.atan2(Math.sin(yaw - s.yaw), Math.cos(yaw - s.yaw))) > 0.9 ? 1 - Math.exp(-dt * 12) : 0); return;
      }
      const u = (q - duty) / (1 - duty);
      if (!s.air || u < s.u) liftOff(s, u);
      s.u = u;
      const k = smooth((u - s.u0) / Math.max(1e-3, 1 - s.u0));
      // land ahead of the body by half a stance, where the body will be when the foot gets there
      const ahead = ((1 - u) * (1 - duty)) / f + duty / (2 * f);
      s.x = s.fx + (want[i].x + vel[0] * ahead - s.fx) * k; s.z = s.fz + (want[i].z + vel[1] * ahead - s.fz) * k;
      s.lift = Math.sin(Math.PI * k) * (0.05 + 0.035 * Math.min(v, 6));
      { const fwd = (1 - side) * Math.min(1, v / 3); s.pitch = fwd * (0.75 + (-0.3 - 0.75) * smooth(u)); } turnTo(s, smooth(u) * 0.5);
    });
  } else {
    if (g.moving) { g.moving = false; g.feet.forEach((s) => { if (s.air) liftOff(s, 0); }); }
    g.feet.forEach((s, i) => {
      s.pitch *= Math.exp(-dt * 16);
      const off = Math.abs(Math.atan2(Math.sin(yaw - s.yaw), Math.cos(yaw - s.yaw)));
      if (!s.air && !g.feet[1 - i].air && (Math.hypot(s.x - want[i].x, s.z - want[i].z) > STEP_FAR || off > 0.6)) liftOff(s, 0);
      if (!s.air) return;
      s.u = Math.min(1, s.u + dt / STEP_T);
      const k = smooth(s.u);
      s.x = s.fx + (want[i].x - s.fx) * k; s.z = s.fz + (want[i].z - s.fz) * k; s.lift = Math.sin(Math.PI * k) * 0.07; turnTo(s, k);
      if (s.u >= 1) { s.air = false; s.lift = 0; }
    });
  }
  g.feet.forEach((s, i) => {
    const dx = s.x - want[i].x, dz = s.z - want[i].z, d = Math.hypot(dx, dz);
    if (d > REACH) { s.x = want[i].x + (dx / d) * REACH; s.z = want[i].z + (dz / d) * REACH; }
  });
  return g.feet;
}
