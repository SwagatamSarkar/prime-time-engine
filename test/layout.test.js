import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isPortrait, rotateNeeded, touchOnly, TOUCH_SOON } from '../src/core/layout.js';

test('portrait means taller than wide; square and bad numbers are not portrait', () => {
  assert.equal(isPortrait(390, 844), true);
  assert.equal(isPortrait(844, 390), false);
  assert.equal(isPortrait(500, 500), false);
  assert.equal(isPortrait(NaN, 500), false);
});

test('the rotate card blocks play on an upright touch device, not the menu, not a desktop window', () => {
  assert.equal(rotateNeeded({ w: 390, h: 844, touch: true, inMenu: false }), true);
  assert.equal(rotateNeeded({ w: 390, h: 844, touch: true, inMenu: true }), false);
  assert.equal(rotateNeeded({ w: 844, h: 390, touch: true, inMenu: false }), false);
  assert.equal(rotateNeeded({ w: 600, h: 900, touch: false, inMenu: false }), false);
});

test('touch-only needs a coarse pointer and no fine one', () => {
  assert.equal(touchOnly({ coarse: true, anyFine: false, maxTouchPoints: 5 }), true);
  assert.equal(touchOnly({ coarse: true, anyFine: true, maxTouchPoints: 5 }), false);
  assert.equal(touchOnly({ coarse: false, anyFine: true, maxTouchPoints: 0 }), false);
  assert.equal(touchOnly({}), false);
  assert.match(TOUCH_SOON, /Casual/);
});
