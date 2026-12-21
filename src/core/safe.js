// Pure numeric guards for the character rigs. The rigs smooth their pose toward a target every frame, so a
// single NaN or Infinity (a bad ball position, a zero or huge time step) would otherwise stay in the smoothed
// state for good and make a body part vanish. These helpers keep that state finite.

export const finite = (v, fallback = 0) => (Number.isFinite(v) ? v : fallback);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Head angles to look at `local` (a point in the torso's local frame; headY = height of the head pivot).
// Returns null when the point is not usable.
export function headLookAngles(local, headY) {
  if (!local || !Number.isFinite(local.x) || !Number.isFinite(local.y) || !Number.isFinite(local.z)) return null;
  const yaw = clamp(Math.atan2(local.x, local.z), -1.25, 1.25);
  const pitch = clamp(Math.atan2(headY - local.y, Math.hypot(local.x, local.z)), -0.5, 0.7);
  return { yaw, pitch };
}

// One smoothing step for the head. state = { yaw, pitch }; look = result of headLookAngles or null (no target:
// relax to centre). Always returns finite numbers, even if state or dt is bad.
export function stepHead(state, look, dt) {
  let yaw = finite(state.yaw), pitch = finite(state.pitch);
  const d = Number.isFinite(dt) && dt > 0 ? dt : 0;
  if (look) {
    const k = d ? 1 - Math.exp(-d * 20) : 1;
    yaw += (look.yaw - yaw) * k;
    pitch += (look.pitch - pitch) * k;
  } else {
    const k = d ? 1 - Math.exp(-d * 12) : 1;
    yaw -= yaw * k;
    pitch -= pitch * k;
  }
  return { yaw, pitch };
}

// Move `cur` toward `target` by fraction k. A non-finite `cur` snaps to the target; a non-finite target or k is ignored.
export function approach(cur, target, k) {
  if (!Number.isFinite(target)) return finite(cur);
  if (!Number.isFinite(cur)) return target;
  const kk = Number.isFinite(k) ? clamp(k, 0, 1) : 1;
  return cur + (target - cur) * kk;
}
