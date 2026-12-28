// Planted feet, carried momentum, cross-fade, eased turn, the baseball props and the pose's elbow and knee directions.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { makeGait, stepGait } from '../src/figure/gait.js';
import { makeCarry, makeBlender, makeTurnEase } from '../src/figure/motion.js';
import { buildBat, buildHelmet, buildGlove, buildMitt, wearOnHand, BAT_LENGTH } from '../src/figure/props.js';

const ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => { t[k] = v; return true; } });
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };
const { createFigure } = await import('../src/figure/rig.js');

test('a planted foot does not slide while the body runs over it', () => {
  const g = makeGait(), dt = 1 / 60, v = 4;
  let z = 0, prev = null, slid = 0, planted = 0;
  for (let i = 0; i < 240; i++) {
    z += v * dt;
    const feet = stepGait(g, { dt, body: [0, z], vel: [0, v], want: [{ x: -0.13, z }, { x: 0.13, z }] });
    if (prev) feet.forEach((f, k) => { if (!f.air && !prev[k].air) { planted++; if (Math.hypot(f.x - prev[k].x, f.z - prev[k].z) > 0.005) slid++; } });
    prev = feet.map((f) => ({ ...f }));
  }
  assert.ok(planted > 30);
  assert.ok(slid / planted < 0.02, `${slid} of ${planted} planted frames slid`);
});

test('carried momentum starts where the pose was and settles on the new one', () => {
  const c = makeCarry(), dt = 1 / 60;
  c.step([0], dt); c.step([0], dt);
  const first = c.step([1], dt, { cut: true, rate: 14 })[0];
  assert.ok(first < 0.1, 'no jump on the cut');
  let v = first; for (let i = 0; i < 90; i++) v = c.step([1], dt)[0];
  assert.ok(Math.abs(v - 1) < 1e-2);
});

test('the blender fades numbers and vectors and leaves the given pose alone', () => {
  const b = makeBlender(0.2);
  b.blend({ y: 0, at: new THREE.Vector3() }, 0.1);
  b.cut();
  const to = { y: 2, at: new THREE.Vector3(2, 0, 0) }, mid = b.blend(to, 0.1);
  assert.ok(Math.abs(mid.y - 1) < 1e-9 && Math.abs(mid.at.x - 1) < 1e-9);
  assert.equal(to.at.x, 2);
});

test('a big turn is eased, a placed figure is not', () => {
  const root = new THREE.Group(), e = makeTurnEase(root, { rate: 3 });
  e.step(1 / 60);
  root.rotation.y = 2; e.step(0.1);
  assert.ok(Math.abs(root.rotation.y - 0.3) < 1e-9);
  root.position.x = 5; root.rotation.y = -1; e.step(0.1);
  assert.equal(root.rotation.y, -1);
});

const pose = () => ({ hipsY: 0.86, handR: new THREE.Vector3(-0.35, 1.3, 0.2), handL: new THREE.Vector3(0.35, 1.3, 0.2), footR: new THREE.Vector3(-0.2, 0, 0), footL: new THREE.Vector3(0.2, 0, 0), dt: 1 / 60 });

test('a pose may say where an elbow and a knee point, and the hand stays on its target', () => {
  const f = createFigure(new THREE.Scene()), p = pose();
  f.update(p); const down = f.joints.armR.b.y, ahead = f.joints.legR.b.z;
  f.update({ ...p, elbowR: new THREE.Vector3(-1, 1, 0), kneeR: new THREE.Vector3(0, 0, -1) });
  assert.ok(f.joints.armR.b.y > down + 0.1);
  assert.ok(f.joints.legR.b.z < ahead - 0.05);
  assert.ok(f.joints.armR.c.distanceTo(p.handR) < 0.02);
  f.update({ ...p, elbowR: new THREE.Vector3(NaN, 0, 0), kneeR: new THREE.Vector3() });
  assert.ok(Math.abs(f.joints.armR.b.y - down) < 0.05 && Number.isFinite(f.joints.legR.b.z));
});

test('props are built, shared and seated on a hand', () => {
  for (const g of [buildBat(), buildHelmet(), buildHelmet({ flap: -1 }), buildGlove(), buildMitt()]) {
    g.traverse((o) => { if (o.isMesh) { o.geometry.computeBoundingSphere(); assert.ok(Number.isFinite(o.geometry.boundingSphere.radius)); } });
  }
  assert.equal(buildBat().children[1].geometry, buildBat().children[1].geometry);
  const box = new THREE.Box3().setFromObject(buildBat());
  assert.ok(Math.abs(box.max.y - box.min.y - BAT_LENGTH) < 0.01);
  const f = createFigure(new THREE.Scene()); f.update(pose());
  const glove = buildGlove(); wearOnHand(glove, f.joints.armL, new THREE.Vector3(0, 0, 1));
  assert.ok(glove.position.distanceTo(f.joints.armL.c) < 1e-9 && Number.isFinite(glove.quaternion.w));
});

test('a cap may have its own colour, and keeps it through a change of face', () => {
  const scene = new THREE.Scene(), f = createFigure(scene, { shirt: 0xffffff });
  const capped = () => { let n = 0; f.head.traverse((o) => { if (o.isMesh && o.material.color?.getHex() === 0x123456) n++; }); return n; };
  f.setKit({ capColor: 0x123456 }); assert.ok(capped() > 0);
  f.setKit({ build: 'smooth', face: 'sculpted' }); assert.ok(capped() > 0);
});
