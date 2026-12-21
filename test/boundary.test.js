// The rule that keeps the engine an engine: nothing under packages/engine/src may import a game, and every import it
// makes must be another engine file (a relative path that stays inside src/) or the `three` library. A game may import
// the engine, never the other way round. If this fails, the file you just edited belongs in the game, or the thing it
// imports belongs in the engine.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const SRC = new URL('../src/', import.meta.url).pathname;
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const files = walk(SRC).filter((f) => f.endsWith('.js'));
const SPEC = /(?:\bfrom|\bimport)\s*\(?\s*['"]([^'"]+)['"]/g;

test('the engine has files to check', () => assert.ok(files.length >= 20));

test('every engine import stays inside the engine (or is three)', () => {
  const bad = [];
  for (const f of files) {
    const text = fs.readFileSync(f, 'utf8');
    for (const m of text.matchAll(SPEC)) {
      const s = m[1];
      if (s === 'three' || s.startsWith('three/')) continue;
      if (s.startsWith('.')) {
        const target = path.resolve(path.dirname(f), s);
        if (!target.startsWith(SRC) || !fs.existsSync(target)) bad.push(`${path.relative(SRC, f)} -> ${s}`);
      } else bad.push(`${path.relative(SRC, f)} -> ${s}`);
    }
  }
  assert.deepEqual(bad, []);
});

test('no engine file mentions a game folder', () => {
  const bad = files.filter((f) => /games\/(cricket|_template)|prime-time-cricket/.test(fs.readFileSync(f, 'utf8'))).map((f) => path.relative(SRC, f));
  assert.deepEqual(bad, []);
});
