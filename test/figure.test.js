// The figure rig builds and poses without a browser: a stub canvas stands in for the drawn textures.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

const ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => { t[k] = v; return true; } });
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };
const { createFigure } = await import('../src/figure/rig.js');

const pose = () => ({ hipsY: 0.86, pitch: 0.4, yaw: 0.2, handR: new THREE.Vector3(-0.05, 0.8, 0.45), handL: new THREE.Vector3(0.05, 0.8, 0.45), footR: new THREE.Vector3(-0.2, 0, 0), footL: new THREE.Vector3(0.2, 0, 0), dt: 1 / 60 });
const finiteScene = (s) => { s.updateMatrixWorld(true); s.traverse((o) => assert.ok(o.matrixWorld.elements.every(Number.isFinite))); };

test('a figure is two groups in the scene and poses to finite numbers, even with bad input', () => {
  const scene = new THREE.Scene(), f = createFigure(scene);
  assert.equal(scene.children.length, 2);
  f.update(pose()); finiteScene(scene);
  f.update({ ...pose(), pitch: NaN, hipsY: Infinity, dt: NaN }); finiteScene(scene);
});

test('hands reach a target inside arm length', () => {
  const f = createFigure(new THREE.Scene()), p = pose();
  f.update(p);
  assert.ok(f.joints.armR.c.distanceTo(p.handR) < 0.02);
});

test('setVisible hides the limbs too, and dispose empties the scene', () => {
  const scene = new THREE.Scene(), f = createFigure(scene);
  f.setVisible(false);
  assert.ok(scene.children.every((c) => !c.visible));
  f.dispose();
  assert.equal(scene.children.length, 0);
});

test('legwear and a bare head (v0.12)', () => {
  const scene = new THREE.Scene(), f = createFigure(scene, { pants: 0x123456, skin: 0xabcdef });
  const body = scene.children.find((c) => c.children.length > 10 && !c.children.some((k) => k.userData?.contact));
  const trousers = () => body.children.filter((m) => m.visible && m.material?.color?.getHex?.() === 0x123456).length;
  const long = trousers();
  f.setKit({ legwear: 'shorts' }); const shorts = trousers();
  f.setKit({ legwear: 'bare' }); const bare = trousers();
  f.setKit({ legwear: 'long' });
  assert.ok(long > shorts && shorts > bare, `${long} ${shorts} ${bare}`);
  assert.equal(trousers(), long);
  const cap = f.head.children.filter((c) => c.isGroup && c.visible && c.children.length > 1);
  f.setKit({ headwear: 'none' });
  assert.ok(f.head.children.filter((c) => c.isGroup && c.visible && c.children.length > 1).length < cap.length);
  const hairCap = () => f.head.children.find((c) => c.isMesh && c.geometry.type === 'SphereGeometry' && c.geometry.parameters.radius === 0.1305);
  assert.equal(hairCap().visible, true); // v0.12.1: a bare head shows its hair
  f.setKit({ headwear: 'cap' });
  assert.equal(hairCap().visible, false);
  assert.equal(f.head.children.filter((c) => c.isGroup && c.visible && c.children.length > 1).length, cap.length);
  f.update(pose()); finiteScene(scene);
});
