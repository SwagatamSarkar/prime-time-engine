// v7.2: turns a venue's `stadium` entry (src/stadium/venues.js) into the numbers the stadium generator builds from.
// Pure: no three.js, so it is unit-tested. Every venue gets its own seating bowl, roof, tower count and colours.

const BOWLS = {
  steep:   { rows: 10, dr: 1.0,  dh: 1.15, h0: 1.0 },
  classic: { rows: 8,  dr: 1.15, dh: 0.9,  h0: 1.0 },
  bowl:    { rows: 9,  dr: 1.25, dh: 0.8,  h0: 0.9 },
  low:     { rows: 5,  dr: 1.4,  dh: 0.6,  h0: 0.6 },
};
const CAPACITY = { small: { fill: 0.7, rowAdd: 0, tower: 32 }, medium: { fill: 0.8, rowAdd: 0, tower: 36 }, large: { fill: 0.88, rowAdd: 0, tower: 40 }, huge: { fill: 0.95, rowAdd: 1, tower: 44 } };
// feature -> look. bowl = seating colour, roof = roof colour, accent = rim and pillar colour, extra = a landmark the generator adds.
const FEATURES = {
  'tiered-concrete':   { bowl: 0x80838a, roof: 0xd8d4cc, accent: 0x5a4a3a },
  'pavilion':          { bowl: 0x6d7782, roof: 0xdfe4ea, accent: 0x2b3440, extra: 'pavilion' },
  'big-ring':          { bowl: 0x6a7480, roof: 0xe8edf2, accent: 0x1d4f91 },
  'sail-roof':         { bowl: 0x7b8591, roof: 0xf6f1e6, accent: 0x2b5a7a },
  'mountain-backdrop': { bowl: 0x7a8086, roof: 0xdfe4ea, accent: 0x2f4a3a },
  'grass-banks':       { bowl: 0x4f7f45, roof: 0xdfe4ea, accent: 0x3a2f24 },
  'palm-edge':         { bowl: 0x9a8f78, roof: 0xf0e4c8, accent: 0x1f6f6a, extra: 'palms' },
  'seafront-curve':    { bowl: 0x8a8d92, roof: 0xe6e0d6, accent: 0x246f9a },
  'red-brick':         { bowl: 0x9a5240, roof: 0xcfc7bd, accent: 0x40302a },
  'alpine-backdrop':   { bowl: 0x6f7a6a, roof: 0xdfe4ea, accent: 0x2f4a3a },
  'castle-hill':       { bowl: 0x8a8578, roof: 0xd6d2c8, accent: 0x3a3630 },
  'fort-rampart':      { bowl: 0xa89a7c, roof: 0xe8e0cf, accent: 0x7a5a3a, extra: 'palms' },
  'volcano-beach':     { bowl: 0x8a9a78, roof: 0xdfe4ea, accent: 0x2a6a5a, extra: 'palms' },
  'cathedral-oval':    { bowl: 0x8a8a84, roof: 0xe6e2d8, accent: 0x6a5a3a },
  'wellington-slopes': { bowl: 0x5f7a55, roof: 0xdfe4ea, accent: 0x2f3f33 },
  // v7.7
  'desert-ridge':      { bowl: 0xb09a78, roof: 0xe8dcc4, accent: 0x7a5a3a },
  'tea-hills':         { bowl: 0x6f8a5a, roof: 0xdfe4ea, accent: 0x2f4a30, extra: 'palms' },
  'village-green':     { bowl: 0x5f7f55, roof: 0xdfe4ea, accent: 0x3a2f24, extra: 'pavilion' },
  'lake-alps':         { bowl: 0x6f7c86, roof: 0xdfe4ea, accent: 0x2a4a5a },
  'tree-lined':        { bowl: 0x8a8a70, roof: 0xe6e0cf, accent: 0x5a3a2a, extra: 'pavilion' },
  'pitons-bay':        { bowl: 0x7a8f70, roof: 0xf0e4c8, accent: 0x1f6f6a, extra: 'palms' },
  'volcano-hillside':  { bowl: 0x6a8560, roof: 0xdfe4ea, accent: 0x2a4a3a, extra: 'palms' },
  'desert-ring':       { bowl: 0xa89a82, roof: 0xf2ece0, accent: 0x8a6a3a },
  'open-sea-side':     { bowl: 0x8d8b82, roof: 0xe8e0cf, accent: 0x1f7a7a, extra: 'palms' },
  // v8.4
  'highveld-bowl':     { bowl: 0x8c8678, roof: 0xe8e2d4, accent: 0x2f5a3a },
  'bushveld-banks':    { bowl: 0x6f8a55, roof: 0xe6e0cf, accent: 0x5a3a2a, extra: 'pavilion' },
  'arch-stadium':      { bowl: 0x8a9096, roof: 0xf2f4f6, accent: 0xc8302a },
  'mughal-arches':     { bowl: 0xb08a68, roof: 0xece0c8, accent: 0x7a3a2a },
  'floodlit-bowl':     { bowl: 0x8e8f8a, roof: 0xe8eaec, accent: 0x1f6a8a },
  'mega-bowl':         { bowl: 0xc4b8a4, roof: 0xf4f0e8, accent: 0xd0702a },
  'coromandel-stands': { bowl: 0xa8745a, roof: 0xe6dccb, accent: 0x2a6a5a, extra: 'palms' },
  'garden-stands':     { bowl: 0x7a9a68, roof: 0xe8ecef, accent: 0x2a4a8a },
  'swan-river':        { bowl: 0x7a8a96, roof: 0xf4f2ec, accent: 0x1a2a4a },
  'river-bend':        { bowl: 0x8a8070, roof: 0xe6e2d6, accent: 0x2a6a4a, extra: 'palms' },
  'terraced-stands':   { bowl: 0x8a6a5a, roof: 0xd0ccc4, accent: 0x3a3a46 },
  'hospitality-ring':  { bowl: 0x7a808a, roof: 0xe4e8ec, accent: 0x6a1a2a },
  'riverside-pavilion':{ bowl: 0x7a8a72, roof: 0xe4e2d8, accent: 0x3a2a24, extra: 'pavilion' },
  'delta-stands':      { bowl: 0x9a8a6a, roof: 0xe8e4d6, accent: 0x1f6a4a, extra: 'palms' },
  'harbour-stands':    { bowl: 0x6a7a86, roof: 0xe6edf2, accent: 0x1a3a5a },
};
const FALLBACK = FEATURES.pavilion;

/** @returns {{rows,dr,dh,h0,fill,roof,towers,towerH,towerAngles,bowlColor,roofColor,accent,extra,arc}} */
export function shapeFor(stadium) {
  const s = stadium || {};
  const b = BOWLS[s.bowl] || BOWLS.classic;
  const cap = CAPACITY[s.capacity] || CAPACITY.large;
  const f = FEATURES[s.feature] || FALLBACK;
  const towers = s.towers === 6 ? 6 : 4;
  const roof = ['none', 'canopy', 'partial', 'ring', 'sails'].includes(s.roof) ? s.roof : 'canopy';
  return {
    rows: b.rows + cap.rowAdd, dr: b.dr, dh: b.dh, h0: b.h0, fill: cap.fill,
    roof, arc: roof === 'partial' ? Math.PI * 1.15 : Math.PI * 2, // partial roof covers a bit over half the bowl
    towers, towerH: cap.tower,
    towerAngles: (towers === 6 ? [15, 75, 135, 195, 255, 315] : [45, 135, 225, 315]),
    bowlColor: f.bowl, roofColor: f.roof, accent: f.accent, extra: f.extra || null, rural: !!s.rural,
  };
}
export const FEATURE_IDS = Object.keys(FEATURES);
