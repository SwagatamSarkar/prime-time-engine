// Things a figure wears or holds (v0.23): a bat, a batting helmet, a fielding glove and a catcher's mitt. Each call returns its own group;
// geometry and materials are shared between calls of the same colour. Metres. A game places them: a helmet on `figure.head`; a glove, mitt
// or bat in `figure.body` (which sits at the scene's origin) using the joints the rig solved.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const geos = new Map(), mats = new Map();
const geo = (key, make) => { if (!geos.has(key)) geos.set(key, make()); return geos.get(key); };
const mat = (color, extra = {}) => { const key = `${color}:${extra.side ?? 0}`; if (!mats.has(key)) mats.set(key, new THREE.MeshLambertMaterial({ color, ...extra })); return mats.get(key); };
const mesh = (g, m) => { const o = new THREE.Mesh(g, m); o.castShadow = true; return o; };
const merged = (list) => mergeGeometries(list.map((g) => (g.index ? g.toNonIndexed() : g)));

export const BAT_LENGTH = 0.86;
/** A wooden bat. Origin at the knob, +y to the end of the barrel. */
export function buildBat({ color = 0xd2a868, grip = 0x22242a } = {}) {
  const lathe = (pts) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 14);
  const g = new THREE.Group();
  g.add(mesh(geo('batGrip', () => lathe([[0, 0], [0.028, 0.002], [0.029, 0.018], [0.017, 0.03], [0.017, 0.27], [0, 0.27]])), mat(grip)));
  g.add(mesh(geo('batWood', () => lathe([[0.016, 0.27], [0.017, 0.36], [0.026, 0.5], [0.037, 0.64], [0.038, 0.83], [0.03, 0.858], [0, BAT_LENGTH]])), mat(color)));
  return g;
}

/**
 * A batting helmet for the rig's head, with a peak and one ear flap. `flap` is +1 to cover the figure's left ear (a right-handed batter's,
 * the one toward the pitcher) or -1 for the right; a mirrored figure flips it by itself.
 */
export function buildHelmet({ color = 0x16356f, flap = 1 } = {}) {
  const shell = geo('helmetShell', () => new THREE.SphereGeometry(0.146, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.5).scale(1, 1.02, 1.08).translate(0, 0.038, -0.004));
  const peak = geo('helmetPeak', () => new THREE.CylinderGeometry(0.118, 0.118, 0.012, 16, 1, false, -Math.PI / 2, Math.PI).scale(1, 1, 0.85).rotateX(0.16).translate(0, 0.052, 0.115));
  const back = geo('helmetBack', () => new THREE.SphereGeometry(0.147, 16, 6, Math.PI * 1.15, Math.PI * 0.7, Math.PI * 0.45, Math.PI * 0.18).scale(1, 1.02, 1.08).translate(0, 0.038, -0.004));
  const ear = geo(`helmetEar${flap}`, () => new THREE.SphereGeometry(0.147, 12, 8, flap > 0 ? Math.PI * 0.82 : -Math.PI * 0.18, Math.PI * 0.36, Math.PI * 0.45, Math.PI * 0.24).scale(1, 1.02, 1.08).translate(0, 0.038, -0.004));
  const g = new THREE.Group(), m = mat(color, { side: THREE.DoubleSide });
  for (const part of [shell, peak, back, ear]) g.add(mesh(part, m));
  return g;
}

/** A fielder's glove. Origin at the palm, +y toward the fingertips, the pocket faces +z, the thumb is on +x (scale.x -1 for the other hand). */
export function buildGlove({ color = 0x8a5228, lace = 0x4a2c14 } = {}) {
  const sph = (r) => new THREE.SphereGeometry(r, 10, 8);
  const g = new THREE.Group();
  g.add(mesh(geo('glovePalm', () => merged([
    sph(0.072).scale(1, 1.05, 0.55).translate(0, 0.035, 0),
    ...[0, 1, 2, 3].map((i) => new THREE.CapsuleGeometry(0.019, 0.07, 3, 8).rotateZ((i - 1.5) * -0.12).translate(-0.05 + i * 0.033, 0.11 - Math.abs(i - 1.5) * 0.008, 0.004)),
    new THREE.CapsuleGeometry(0.024, 0.065, 3, 8).rotateZ(-0.75).translate(0.072, 0.052, 0.006),
  ])), mat(color)));
  g.add(mesh(geo('gloveWeb', () => new THREE.BoxGeometry(0.045, 0.06, 0.014).rotateZ(-0.4).translate(0.05, 0.11, 0)), mat(lace)));
  return g;
}

/** A catcher's mitt: a round, padded pocket. Same frame as `buildGlove`. */
export function buildMitt({ color = 0x6e3c1c, lace = 0xc9a06a } = {}) {
  const g = new THREE.Group();
  g.add(mesh(geo('mittPad', () => merged([new THREE.SphereGeometry(0.12, 16, 12).scale(1, 1.05, 0.45).translate(0, 0.05, 0), new THREE.TorusGeometry(0.096, 0.028, 8, 20).translate(0, 0.052, 0.018)])), mat(color)));
  g.add(mesh(geo('mittLace', () => new THREE.TorusGeometry(0.066, 0.006, 6, 20).translate(0, 0.05, 0.052)), mat(lace)));
  return g;
}

const _y = new THREE.Vector3(), _z = new THREE.Vector3(), _x = new THREE.Vector3(), _m = new THREE.Matrix4();
/**
 * Seat a glove or mitt in `figure.body` on a solved arm (`figure.joints.armL` or `armR`). `face` is the way the pocket looks, in world space.
 */
export function wearOnHand(prop, arm, face) {
  _y.subVectors(arm.c, arm.b).normalize();
  _z.copy(face).addScaledVector(_y, -_y.dot(face));
  if (_z.lengthSq() < 1e-6) _z.set(0, 0, 1).addScaledVector(_y, -_y.z);
  _z.normalize(); _x.crossVectors(_y, _z);
  prop.quaternion.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
  prop.position.copy(arm.c);
}
