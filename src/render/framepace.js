// v8.1.3: vsync snapping for the fixed-step loop. The sim runs on a fixed 1/60 s step and the frame loop adds the wall time
// each frame; a display at about 60 Hz beats against that step, so some frames ran 0 steps and the next 2. A slow object hides it,
// but a ball hit for four or six moves about 0.5 m per step, which reads as a stutter even though the frame rate is a clean 60.
// A frame within `tol` ms of one step counts as exactly one step. Other rates (30 or 120 Hz, a real slow frame) are untouched.
export function paceWall(wallMs, stepMs, tol = 2.5) {
  return Math.abs(wallMs - stepMs) <= tol ? stepMs : wallMs;
}
