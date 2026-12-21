// Figure-size check: how tall a player appears on screen for a camera shot, so a game can list every shot and flag the ones that
// show a person too large. Pure maths on top of `projectedHeightPx` (lens.js); no three.js.
import { projectedHeightPx } from './lens.js';

/** Cricket's Broadcast view shows a player about this tall (px) on a 1080 px screen: the yardstick for other games. */
export const CRICKET_BROADCAST_PX = { min: 110, max: 130 };

/** The two screen shapes the check uses. `viewportH` is the screen height in px (1080p: 1920x1080 wide, 1080x1920 portrait). */
export const SHAPES = { wide: { aspect: 16 / 9, viewportH: 1080 }, portrait: { aspect: 9 / 16, viewportH: 1920 } };

/** Vertical FOV (degrees) for a horizontal one at this aspect. Not clamped, so it matches a game that builds its camera the same way. */
export const vfovFromHfov = (hfovDeg, aspect) => 2 * Math.atan(Math.tan(hfovDeg * Math.PI / 360) / Math.max(0.3, aspect)) * 180 / Math.PI;

/**
 * How tall a player appears for one camera shot.
 * `shot` = { pos: [x,y,z], target: [x,y,z], hfov } where `target` is where the camera looks (use `look` if that is what your shots call it),
 * and `hfov` is the horizontal field of view in degrees (or give `vfov` for a fixed vertical one, used for both shapes).
 * `opts.subject` is where the player stands if that is not the look-at point; `opts.heightM` is the player's height (default 1.8 m);
 * `opts.cap` is the tallest allowed in px (default none); `opts.shapes` overrides the two screen shapes.
 * Distance is straight-line from camera to subject. Returns { wide, portrait, distM, cap, over } (px, rounded), where `over` lists the
 * shapes taller than the cap (empty with no cap). A bad number gives NaN and is reported as over a cap, never silently passed.
 */
export function figureHeightPx(shot, opts = {}) {
  const { heightM = 1.8, cap = Infinity, subject, shapes = SHAPES } = opts;
  const pos = shot.pos, tgt = subject ?? shot.target ?? shot.look;
  const distM = Math.hypot(tgt[0] - pos[0], tgt[1] - pos[1], tgt[2] - pos[2]);
  const out = { distM };
  const over = [];
  for (const k of Object.keys(shapes)) {
    const s = shapes[k];
    const vfov = shot.vfov ?? vfovFromHfov(shot.hfov, s.aspect);
    const px = Math.round(projectedHeightPx(heightM, distM, vfov, s.viewportH));
    out[k] = px;
    if (!(px <= cap)) over.push(k);
  }
  out.cap = cap; out.over = over;
  return out;
}
