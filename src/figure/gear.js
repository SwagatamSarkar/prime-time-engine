// Protective gear worn on the figure rig (v0.24): batting pads, batting and keeper gloves, and a helmet with a grille.
// The rig places it from its own solved joints (`setKit({ pads, gloves, headwear: 'helmet' })`), so it works on every build, including the
// smooth body where the limb meshes are hidden. Geometry belongs to the figure that asked for it, and the rig frees it in `dispose()`.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const merged = (list) => mergeGeometries(list.map((g) => (g.index ? g.toNonIndexed() : g)));
const box = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const mesh = (geo, mat, parent, casts = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = casts; parent.add(m); return m; };

/**
 * One leg's pad (the thigh guard is worn under the trousers, so it is not drawn). The shin group is one unit long (y +0.5 at the knee, -0.5 at the ankle) and +z is the front; the rig scales
 * y by the shin's length. Returns { shin, fine } where `fine` is what a lite figure leaves out.
 */
export function buildPad({ pad, strap, trim }) {
  const shin = new THREE.Group();
  // a shell that wraps the front of the leg and is open at the back
  const shell = new THREE.CylinderGeometry(0.118, 0.104, 0.98, 18, 1, true, -Math.PI * 0.68, Math.PI * 1.36);
  const sleeve = new THREE.CylinderGeometry(0.094, 0.086, 0.96, 14, 1, true);
  mesh(merged([shell, sleeve]), pad, shin);
  // the knee roll: three stacked bolsters standing proud of the shell
  mesh(merged([0.29, 0.37, 0.45].map((y) => new THREE.CapsuleGeometry(0.034, 0.15, 3, 8).rotateZ(Math.PI / 2).translate(0, y, 0.098))), pad, shin);
  const fine = [
    // vertical canes down the face, straps round the back and a band in the team colour
    mesh(merged([-0.052, 0, 0.052].map((x) => new THREE.CylinderGeometry(0.02, 0.019, 0.66, 8).translate(x, -0.11, 0.106 - Math.abs(x) * 0.16))), pad, shin, false),
    mesh(merged([-0.3, -0.06, 0.2].map((y) => new THREE.CylinderGeometry(0.119, 0.119, 0.04, 18, 1, true, Math.PI * 0.55, Math.PI * 0.9).translate(0, y, 0))), strap, shin, false),
    mesh(new THREE.CylinderGeometry(0.121, 0.119, 0.04, 18, 1, true, -Math.PI * 0.68, Math.PI * 1.36).translate(0, 0.215, 0), trim, shin, false),
  ];
  return { shin, fine };
}

/**
 * One glove, centred on the hand with +y running from the elbow to the hand, so it follows the forearm. `side` is +1 or -1 for the thumb.
 * Returns { group, fine }.
 */
export function buildCricketGlove({ kind = 'batting', glove, strap, side = 1 }) {
  const group = new THREE.Group(), keeper = kind === 'keeper', s = keeper ? 1.2 : 1;
  const palm = new THREE.SphereGeometry(0.075 * s, 12, 10).scale(1, 1.12, keeper ? 0.72 : 0.9).translate(0, 0.012, 0);
  const thumb = new THREE.CapsuleGeometry(0.028 * s, 0.055, 3, 8).rotateZ(side * -0.7).translate(side * 0.07 * s, 0, 0.012);
  const cuff = new THREE.CylinderGeometry(0.067, 0.06, 0.13, 14).translate(0, -0.095, 0);
  mesh(merged([palm, thumb, cuff]), glove, group);
  const fine = [mesh(new THREE.CylinderGeometry(0.069, 0.069, 0.026, 14).translate(0, -0.07, 0), strap, group, false)];
  if (!keeper) fine.push(mesh(merged([-0.036, -0.012, 0.012, 0.036].map((x) => new THREE.CapsuleGeometry(0.0135, 0.045, 2, 6).translate(x, 0.072, 0.022))), glove, group, false));
  else fine.push(mesh(box(0.05, 0.07, 0.02, side * 0.045, 0.062, 0), strap, group, false));
  return { group, fine };
}

/** A helmet with a peak and an open grille, placed for the rig's head (add it to `figure.head`; the rig does this for `headwear: 'helmet'`). */
export function buildGrilleHelmet({ shell, grille }) {
  const group = new THREE.Group();
  const dome = new THREE.SphereGeometry(0.142, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.53).scale(1, 1.02, 1.07).translate(0, 0.028, -0.004);
  const back = new THREE.SphereGeometry(0.142, 16, 8, Math.PI * 1.05, Math.PI * 0.9, Math.PI * 0.5, Math.PI * 0.2).scale(1, 1.02, 1.07).translate(0, 0.028, -0.004);
  const peak = new THREE.CylinderGeometry(0.122, 0.122, 0.012, 16, 1, false, -Math.PI / 2, Math.PI).scale(1, 1, 0.75).rotateX(0.2).translate(0, 0.05, 0.12);
  mesh(merged([dome, back, peak]), shell, group);
  const bar = (pts) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), 10, 0.0042, 5);
  const rails = [-0.028, -0.062, -0.096].map((y) => bar([[-0.122, y + 0.01, 0.045], [-0.075, y, 0.135], [0, y - 0.004, 0.158], [0.075, y, 0.135], [0.122, y + 0.01, 0.045]]));
  const posts = [-0.052, 0.052].map((x) => bar([[x, -0.028, 0.15], [x * 0.96, -0.096, 0.148]]));
  mesh(merged([...rails, ...posts]), grille, group, false);
  return group;
}
