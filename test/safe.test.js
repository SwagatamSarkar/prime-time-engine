import test from 'node:test';
import assert from 'node:assert/strict';
import { finite, headLookAngles, stepHead, approach } from '../src/core/safe.js';

test('finite falls back for NaN and Infinity', () => {
  assert.equal(finite(3), 3);
  assert.equal(finite(NaN), 0);
  assert.equal(finite(Infinity, 5), 5);
  assert.equal(finite(undefined, 2), 2);
});

test('head look angles are clamped and reject bad points', () => {
  const a = headLookAngles({ x: 0, y: 0.8, z: 5 }, 0.8);
  assert.ok(Math.abs(a.yaw) < 1e-9 && Math.abs(a.pitch) < 1e-9);
  assert.equal(headLookAngles({ x: 5, y: 0.8, z: -1 }, 0.8).yaw, 1.25);
  assert.equal(headLookAngles({ x: 0, y: -9, z: 0.1 }, 0.8).pitch, 0.7);
  assert.equal(headLookAngles({ x: 0, y: 9, z: 0.1 }, 0.8).pitch, -0.5);
  assert.equal(headLookAngles({ x: NaN, y: 0, z: 1 }, 0.8), null);
  assert.equal(headLookAngles({ x: 0, y: Infinity, z: 1 }, 0.8), null);
  assert.equal(headLookAngles(null, 0.8), null);
});

test('head follows a target and relaxes without one', () => {
  let s = { yaw: 0, pitch: 0 };
  for (let i = 0; i < 60; i++) s = stepHead(s, { yaw: 0.8, pitch: 0.2 }, 1 / 60);
  assert.ok(Math.abs(s.yaw - 0.8) < 0.01 && Math.abs(s.pitch - 0.2) < 0.01);
  for (let i = 0; i < 120; i++) s = stepHead(s, null, 1 / 60);
  assert.ok(Math.abs(s.yaw) < 0.01);
  assert.deepEqual(stepHead({ yaw: 0, pitch: 0 }, { yaw: 0.5, pitch: 0.1 }, 0), { yaw: 0.5, pitch: 0.1 }); // no dt: snap
});

test('a bad time step or poisoned state never leaves the head non-finite', () => {
  for (const dt of [NaN, Infinity, -1, undefined]) {
    const s = stepHead({ yaw: 0.3, pitch: 0.1 }, { yaw: 0.5, pitch: 0.2 }, dt);
    assert.ok(Number.isFinite(s.yaw) && Number.isFinite(s.pitch));
  }
  const healed = stepHead({ yaw: NaN, pitch: Infinity }, { yaw: 0.5, pitch: 0.2 }, 1 / 60);
  assert.ok(Number.isFinite(healed.yaw) && Number.isFinite(healed.pitch));
  const relax = stepHead({ yaw: NaN, pitch: NaN }, null, 1 / 60);
  assert.deepEqual(relax, { yaw: 0, pitch: 0 });
});

test('approach recovers from NaN and ignores bad targets', () => {
  assert.equal(approach(0, 10, 0.5), 5);
  assert.equal(approach(NaN, 10, 0.5), 10);
  assert.equal(approach(4, NaN, 0.5), 4);
  assert.equal(approach(4, 8, NaN), 8);
  assert.equal(approach(4, 8, 5), 8);
  assert.equal(approach(NaN, NaN, 0.5), 0);
});
