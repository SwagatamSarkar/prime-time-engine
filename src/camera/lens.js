// Pure camera maths any game can use: field of view for a window shape, how tall something appears, where a ground point lands
// on screen, and the phone zoom setting.
const RAD = Math.PI / 180;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** Vertical FOV (degrees) that gives horizontal `hfov` at this aspect ratio, kept within [min, max]. */
export function fovForAspect(aspect, hfov, min = 36, max = 62) {
  const a = Number.isFinite(aspect) && aspect > 0.1 ? aspect : 16 / 9;
  const v = 2 * Math.atan(Math.tan((hfov * RAD) / 2) / a) / RAD;
  return clamp(v, min, max);
}

/** Vertical field of view for a horizontal one, with the long-lens limits a broadcast view needs (10 to 62 degrees). */
export function lensFov(aspect, hfov) {
  const a = Number.isFinite(aspect) && aspect > 0.1 ? aspect : 16 / 9;
  return Math.max(10, Math.min(62, (2 * Math.atan(Math.tan((hfov * Math.PI / 180) / 2) / a)) * 180 / Math.PI));
}

/** How tall (in pixels) a person of heightM metres appears at distM metres from the camera. */
export function projectedHeightPx(heightM, distM, vfovDeg, viewportH) {
  return (heightM / (2 * Math.max(0.01, distM) * Math.tan((vfovDeg * RAD) / 2))) * viewportH;
}

// Where a point on the ground appears on screen, as a fraction of the screen height from the top (0 top, 1 bottom),
// for a camera at `pos` looking at `look` with vertical FOV `vfovDeg`. Returns NaN if the point is behind the camera.
export function screenY(point, pos, look, vfovDeg) {
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const norm = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const f = norm(sub(look, pos));
  const r = norm(cross(f, [0, 1, 0]));
  const u = cross(r, f);
  const d = sub(point, pos);
  const depth = dot(d, f);
  if (!(depth > 0.01)) return NaN;
  return 0.5 - (dot(d, u) / depth / Math.tan((vfovDeg * RAD) / 2)) / 2;
}

/** A phone-zoom value from `?pzoom=0.7` in the address (clamped 0.5 to 1), or `base` when there is none. */
export function phoneZoomFrom(search = '', base = 1) {
  const m = /[?&]pzoom=([0-9.]+)/.exec(String(search));
  const v = m ? Number(m[1]) : NaN;
  return Number.isFinite(v) ? clamp(v, 0.5, 1) : base;
}
