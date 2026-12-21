import test from 'node:test';
import assert from 'node:assert/strict';
import { paceWall } from '../src/render/framepace.js';

const STEP = 1000 / 60;
// how many sim steps each frame gets from an accumulator, with and without snapping
function steps(walls, snap) {
  let acc = 0, out = [];
  for (const w of walls) { acc += (snap ? paceWall(w, STEP) : w) / 1000; let n = 0; while (acc >= 1 / 60 - 1e-12) { acc -= 1 / 60; n++; } out.push(n); }
  return out;
}
test('a 60 Hz display with a slightly fast or slow refresh gets one step per frame once snapped', () => {
  const walls = Array.from({ length: 600 }, (_, i) => 16.64 + (i % 7) * 0.012 - (i % 3) * 0.02);
  assert.ok(steps(walls, false).some((n) => n !== 1), 'unsnapped, the beat produces 0 or 2 step frames');
  assert.ok(steps(walls, true).every((n) => n === 1));
});
test('other rates and real slow frames are not snapped', () => {
  assert.equal(paceWall(8.33, STEP), 8.33);
  assert.equal(paceWall(33.3, STEP), 33.3);
  assert.equal(paceWall(25, STEP), 25);
});
