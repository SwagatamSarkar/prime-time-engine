import test from 'node:test';
import assert from 'node:assert/strict';
import { shuffled, drawPots, roundRobin } from '../src/modes/competition.js';
import { createSeries } from '../src/modes/series.js';
import { encodeSaveCode, decodeSaveCode, checksum } from '../src/modes/savecode.js';
import { dailySeed, makeShareHash, readShareParams, shareNote, dateKey } from '../src/modes/share.js';
import { forkRng } from '../src/core/rng.js';

test('round robin: every pair meets once, nobody plays twice in a round', () => {
  const ids = ['a', 'b', 'c', 'd', 'e', 'f'], rounds = roundRobin(ids), seen = new Set();
  assert.equal(rounds.length, 5);
  for (const r of rounds) { const inRound = r.flat(); assert.equal(new Set(inRound).size, 6); for (const [h, a] of r) seen.add([h, a].sort().join('')); }
  assert.equal(seen.size, 15);
});

test('the draw: one side per pot in each group, the same every time for one seed', () => {
  const field = Array.from({ length: 16 }, (_, i) => 'T' + i), rank = (id) => 100 - Number(id.slice(1));
  const a = drawPots(field, forkRng(5, 'draw'), { rank }), b = drawPots(field, forkRng(5, 'draw'), { rank });
  assert.deepEqual(a, b);
  assert.deepEqual(Object.keys(a), ['A', 'B', 'C', 'D']);
  for (const g of Object.values(a)) g.forEach((id, pot) => assert.ok(Number(id.slice(1)) >= pot * 4 && Number(id.slice(1)) < pot * 4 + 4));
  assert.deepEqual([...shuffled([1, 2, 3, 4, 5], forkRng(1, 'x'))].sort(), [1, 2, 3, 4, 5]);
});

test('a series ends when the side behind cannot draw level, and only finished matches count', () => {
  const S = createSeries({ key: 'k', lengths: [3, 5], sides: (u, o) => (u && o && u !== o ? { user: u, opp: o } : null), cleanMatch: (m) => (m && ['won', 'lost', 'tied'].includes(m.outcome) ? { outcome: m.outcome } : null) });
  assert.equal(S.newSeries({ user: 'a', opp: 'a' }), null);
  let s = S.newSeries({ user: 'a', opp: 'b', length: 9, id: 1 });
  assert.equal(s.length, 3);
  s = S.addMatch(s, { outcome: 'won' }); s = S.addMatch(s, { outcome: 'bogus' });
  assert.equal(s.matches.length, 1);
  s = S.addMatch(s, { outcome: 'won' });
  assert.deepEqual([S.seriesState(s).over, S.seriesState(s).winner], [true, 'user']);
  assert.equal(S.addMatch(s, { outcome: 'lost' }), s);
  assert.equal(S.scoreLine(s, { user: 'A', opp: 'B' }), 'A win the series 2-0');
  const mem = {}, st = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = v; }, removeItem: (k) => { delete mem[k]; } };
  assert.ok(S.saveSeries(st, s)); assert.deepEqual(S.loadSeries(st), s);
  S.saveSeries(st, null); assert.equal(S.loadSeries(st), null);
});

test('save code: round trip, wrapped lines, and any damage is caught', () => {
  const code = encodeSaveCode('ZZ1', { a: 1, text: 'café ✓' });
  assert.deepEqual(decodeSaveCode('ZZ1', code).raw, { a: 1, text: 'café ✓' });
  assert.ok(decodeSaveCode('ZZ1', code.replace(/(.{10})/g, '$1\n ')).ok);
  assert.equal(decodeSaveCode('ZZ1', code.slice(0, -1)).ok, false);
  assert.equal(decodeSaveCode('ZZ1', code.split('.').slice(0, 2).join('.')).ok, false);
  assert.match(decodeSaveCode('QQ1', code).error, /not a save code/);
  assert.equal(checksum('abc'), checksum('abc'));
});

test('share links: seed and build survive, bad links read as null', () => {
  const h = makeShareHash('share', { u: 'A', o: 'B' }, 77, '1.2.3');
  const r = readShareParams('https://x.io/#' + h.slice(1), 'share');
  assert.equal(r.seed, 77); assert.equal(r.build, '1.2.3'); assert.equal(r.params.get('u'), 'A');
  assert.equal(readShareParams(h.replace(/s=\d+/, 's=x'), 'share'), null);
  assert.equal(readShareParams('', 'share'), null);
  assert.equal(dailySeed('2026-01-01', 'b'), dailySeed('2026-01-01', 'b')); assert.notEqual(dailySeed('2026-01-01', 'b'), dailySeed('2026-01-02', 'b'));
  assert.equal(dateKey(new Date(2026, 0, 5)), '2026-01-05');
  assert.match(shareNote({ kind: 'daily', date: 'd', seed: 1, build: 'a' }, 'b'), /made on a, you have b/);
});
