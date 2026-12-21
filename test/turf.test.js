import test from 'node:test';
import assert from 'node:assert/strict';
import { heightToNormal, lcg } from '../src/stadium/turf.js';

test('a flat height field gives straight-up normals', () => {
  const n = heightToNormal(new Float32Array(16), 4);
  for (let i = 0; i < 16; i++) { assert.equal(n[i * 4], 128); assert.equal(n[i * 4 + 1], 128); assert.equal(n[i * 4 + 2], 255); assert.equal(n[i * 4 + 3], 255); }
});
test('a slope tilts the normal against the slope, and the field wraps', () => {
  const h = new Float32Array(16); for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) h[y * 4 + x] = x === 2 ? 1 : 0;
  const n = heightToNormal(h, 4);
  assert.ok(n[(1 * 4 + 1) * 4] < 128, 'rising to the right leans the normal left');
  assert.ok(n[(1 * 4 + 3) * 4] > 128, 'falling after the ridge leans it right');
});
test('the generator is seeded', () => {
  const a = lcg(9), b = lcg(9); assert.equal(a(), b()); assert.notEqual(lcg(1)(), lcg(2)());
});
