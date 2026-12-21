// A registry of grounds for any game: lookup, random pick, continent grouping and the checks that apply to every
// sport (shape, skyline, position). A game keeps its own venue data (names, stadium numbers, skylines) and anything
// sport-specific on each entry (cricket keeps pitch `conditions` there), builds a registry with `createVenueRegistry`,
// and adds its own checks on top of `validateVenueBase`.
import { TREE_KINDS } from '../render/depth.js';

export const BOWL_KINDS = ['steep', 'classic', 'bowl', 'low'];
export const CAPACITIES = ['small', 'medium', 'large', 'huge'];
export const ROOF_KINDS = ['none', 'canopy', 'partial', 'ring', 'sails'];

/**
 * @param {object} o
 * @param {object[]} o.venues            the grounds, in display order
 * @param {string}   o.defaultId         the ground used when an id is unknown
 * @param {string[]} o.continentOrder    continents, in the order the picker lists them
 * @param {object}   o.countryContinent  country name -> continent
 * @param {object}   [o.continentNote]   continent -> a longer heading
 * @param {string}   [o.fallbackContinent] used for a country the table does not know
 */
export function createVenueRegistry({ venues, defaultId, continentOrder, countryContinent, continentNote = {}, fallbackContinent = 'Asia' }) {
  const VENUE_IDS = venues.map((v) => v.id);
  const venueById = (id) => venues.find((v) => v.id === id) || null;
  const continentOf = (v) => (v && countryContinent[v.country]) || fallbackContinent;
  const normalizeVenue = (id) => (id === 'random' || VENUE_IDS.includes(id) ? id : defaultId);
  /** Resolve 'random' (or anything unknown) to a concrete venue id using the supplied random source. */
  const resolveVenue = (id, rnd = Math.random) => (VENUE_IDS.includes(id) ? id : venues[Math.min(venues.length - 1, Math.floor(rnd() * venues.length))].id);
  /** Venues grouped continent > country > city, each level sorted (continents in `continentOrder`, then A to Z). */
  function groupVenues(list = venues) {
    const out = [];
    for (const continent of continentOrder) {
      const inC = list.filter((v) => continentOf(v) === continent);
      if (!inC.length) continue;
      const countries = [...new Set(inC.map((v) => v.country))].sort((a, b) => a.localeCompare(b))
        .map((country) => ({ country, venues: inC.filter((v) => v.country === country).sort((a, b) => a.city.localeCompare(b.city)) }));
      out.push({ continent, label: continentNote[continent] || continent, countries });
    }
    return out;
  }
  return { VENUES: venues, VENUE_IDS, DEFAULT_VENUE: defaultId, CONTINENT_ORDER: continentOrder, CONTINENT_NOTE: continentNote, COUNTRY_CONTINENT: countryContinent, venueById, continentOf, normalizeVenue, resolveVenue, groupVenues };
}

/** Problems with the sport-independent parts of one entry (empty list = valid). `countryContinent` is the registry's table. */
export function validateVenueBase(v, countryContinent) {
  const bad = [];
  const need = (cond, msg) => { if (!cond) bad.push(msg); };
  need(v && typeof v.id === 'string' && /^[a-z]+$/.test(v.id), 'id must be lowercase letters');
  if (!v) return bad;
  for (const f of ['city', 'country', 'name']) need(typeof v[f] === 'string' && v[f].length > 1, `${f} missing`);
  need(v.stadium && BOWL_KINDS.includes(v.stadium.bowl), 'stadium.bowl invalid');
  need(v.stadium && CAPACITIES.includes(v.stadium.capacity), 'stadium.capacity invalid');
  need(v.stadium && ROOF_KINDS.includes(v.stadium.roof), 'stadium.roof invalid');
  need(v.stadium && [4, 6].includes(v.stadium.towers), 'stadium.towers must be 4 or 6');
  need(v.stadium && typeof v.stadium.feature === 'string', 'stadium.feature missing');
  const t = v.skyline && v.skyline.towers;
  need(t && typeof t.kind === 'string' && t.count > 0 && Array.isArray(t.h) && t.h.length === 2 && t.h[0] > 0 && t.h[1] >= t.h[0], 'skyline.towers invalid');
  need(v.skyline && Array.isArray(v.skyline.landmarks) && v.skyline.landmarks.length > 0, 'skyline.landmarks missing');
  need(v.skyline && typeof v.skyline.palette === 'string', 'skyline.palette missing');
  need(v.skyline && TREE_KINDS.includes(v.skyline.trees), 'skyline.trees invalid');
  need(Array.isArray(v.geo) && v.geo.length === 2 && Math.abs(v.geo[0]) <= 90 && Math.abs(v.geo[1]) <= 180, 'geo must be [lat, lon]');
  need(typeof countryContinent[v.country] === 'string', 'country has no continent');
  return bad;
}
