import test from 'node:test';
import assert from 'node:assert/strict';
import { createVenueRegistry, validateVenueBase } from '../src/stadium/venueregistry.js';

const mk = (id, city, country) => ({ id, name: city + ' Park', city, country });
test('the registry resolves, falls back and groups by continent', () => {
  const venues = [mk('rome', 'Rome', 'Italy'), mk('lima', 'Lima', 'Peru'), mk('oslo', 'Oslo', 'Norway')];
  const r = createVenueRegistry({ venues, defaultId: 'rome', continentOrder: ['Europe', 'South America'], countryContinent: { Italy: 'Europe', Norway: 'Europe', Peru: 'South America' } });
  assert.deepEqual(r.VENUE_IDS, ['rome', 'lima', 'oslo']);
  assert.equal(r.venueById('nope'), null);
  assert.equal(r.normalizeVenue('nope'), 'rome');
  assert.equal(r.normalizeVenue('random'), 'random');
  assert.equal(r.resolveVenue('lima'), 'lima');
  assert.equal(r.resolveVenue('random', () => 0), 'rome');
  assert.equal(r.continentOf(venues[1]), 'South America');
  const g = r.groupVenues();
  assert.deepEqual(g.map((x) => x.continent), ['Europe', 'South America']);
  assert.deepEqual(g[0].countries.map((c) => c.country), ['Italy', 'Norway']);
});

test('base validation lists what is wrong, and passes nothing for null quietly', () => {
  assert.ok(validateVenueBase({ id: 'x' }, {}).length > 5);
  assert.deepEqual(validateVenueBase(null, {}), ['id must be lowercase letters']);
});
