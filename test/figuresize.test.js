import { test } from 'node:test';
import assert from 'node:assert/strict';
import { figureHeightPx, vfovFromHfov, CRICKET_BROADCAST_PX, SHAPES } from '../src/camera/figuresize.js';
import { projectedHeightPx } from '../src/camera/lens.js';

test('matches projectedHeightPx for the same distance and lens', () => {
  const shot = { pos: [0, 0, 0], target: [0, 0, 20], hfov: 40 };
  const r = figureHeightPx(shot);
  assert.equal(r.distM, 20);
  assert.equal(r.wide, Math.round(projectedHeightPx(1.8, 20, vfovFromHfov(40, 16 / 9), 1080)));
  assert.equal(r.portrait, Math.round(projectedHeightPx(1.8, 20, vfovFromHfov(40, 9 / 16), 1920)));
});

test('distance is straight-line, in 3D, to the subject when given', () => {
  assert.equal(figureHeightPx({ pos: [0, 0, 0], target: [3, 4, 0], hfov: 30 }).distM, 5);
  assert.equal(figureHeightPx({ pos: [0, 0, 0], target: [0, 0, 99], hfov: 30 }, { subject: [0, 12, 5] }).distM, 13);
  assert.equal(figureHeightPx({ pos: [0, 0, 0], look: [0, 0, 7], hfov: 30 }).distM, 7);
});

test('closer, or a tighter lens, shows a taller player; portrait with the same horizontal lens shows a smaller player (taller view)', () => {
  const base = { pos: [0, 2, 0], target: [0, 1, 30], hfov: 40 };
  assert.ok(figureHeightPx({ ...base, pos: [0, 2, 10] }).wide > figureHeightPx(base).wide);
  assert.ok(figureHeightPx({ ...base, hfov: 20 }).wide > figureHeightPx(base).wide);
  assert.ok(figureHeightPx(base).portrait < figureHeightPx(base).wide);
});

test('a fixed vertical field of view is used for both shapes', () => {
  const r = figureHeightPx({ pos: [0, 0, 0], target: [0, 0, 20], vfov: 30 });
  assert.equal(r.wide, Math.round(projectedHeightPx(1.8, 20, 30, 1080)));
  assert.equal(r.portrait, Math.round(projectedHeightPx(1.8, 20, 30, 1920)));
});

test('the cap lists every shape over it; no cap lists none; a bad number is never passed', () => {
  const shot = { pos: [0, 0, 0], target: [0, 0, 20], hfov: 40 };
  const r = figureHeightPx(shot);
  assert.deepEqual(figureHeightPx(shot).over, []);
  assert.deepEqual(figureHeightPx(shot, { cap: r.wide - 1 }).over.includes('wide'), true);
  assert.deepEqual(figureHeightPx(shot, { cap: Math.max(r.wide, r.portrait) }).over, []);
  assert.deepEqual(figureHeightPx({ ...shot, hfov: NaN }, { cap: 500 }).over, ['wide', 'portrait']);
});

test('the yardstick and the shapes are what the plan says', () => {
  assert.deepEqual(CRICKET_BROADCAST_PX, { min: 110, max: 130 });
  assert.equal(SHAPES.wide.viewportH, 1080);
});
