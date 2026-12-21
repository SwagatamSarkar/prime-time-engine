// v7.6 skyline planner, pure (no three.js): turns a venue's `skyline` entry (src/stadium/venues.js) into a list of towers and
// landmarks placed on a ring behind the stands. The 3D side is src/scenery/backdrop.js. Visual only, so it uses its own seeded
// random stream and never touches the simulation's.

export const LANDMARK_IDS = [
  'bridge-arch', 'domed-hall', 'clock-tower', 'river-bridge', 'dome', 'spire', 'arts-centre', 'sail-opera', 'harbour-bridge',
  'flat-mountain', 'lighthouse', 'spired-cathedral', 'snow-peaks', 'palms', 'harbour-masts', 'sea-link', 'gateway-arch',
  'chimneys', 'town-hall-tower', 'lotus-tower', 'harbour-cranes',
  // v7.6 signature backdrops
  'snow-range', 'pine-hills', 'castle', 'norman-cathedral', 'fort-wall', 'sea-strip', 'volcano-cone', 'rolling-hills', 'broad-mountain',
  // v7.7 signature backdrops
  'desert-ridge', 'tea-terraces', 'patchwork-fields', 'church-spire', 'jagged-alps', 'lake-strip', 'colonial-pavilion', 'tree-line',
  'twin-pitons', 'soufriere', 'tall-needle', 'desert-dunes', 'sail-hotel',
  // v8.11 Kolkata pilot
  'cantilever-bridge', 'marble-memorial',
  // v8.14 Belfast
  'gantry-cranes',
  // v8.28 skyline landmarks
  'gopuram', 'windmill', 'minarets', 'cable-car-mast', 'stupa',
  // v8.30: a signature landmark for every ground (src/scenery/landmarks.js, src/scenery/terrain.js)
  'station-dome', 'chalice', 'gothic-town-hall', 'triple-spire', 'round-tower-castle', 'city-hall-clock', 'oxblood-city-hall', 'needle-tower', 'telecom-tower', 'granite-cube', 'sky-arch', 'red-mosque', 'marble-mausoleum', 'river-footbridge', 'granite-assembly', 'bell-spire', 'steel-story-bridge', 'columned-town-hall', 'round-tower-clock', 'domed-council', 'flag-hill', 'tiered-parliament', 'town-gate', 'gorge-bridge', 'blue-tile-tomb', 'pyramid-lighthouse', 'concrete-mast', 'three-towers-deck', 'prism-tower', 'sky-needle', 'parliament-plates', 'white-horse-hill', 'tent-mosque', 'war-arch', 'four-minarets', 'sound-shell', 'gingerbread-station', 'castle-clock-tower', 'crag-castle', 'bank-tower', 'titan-crane', 'open-hand', 'wind-palace', 'great-gate', 'iron-market', 'hill-court', 'college-clock', 'georgian-mansion', 'circus-clock', 'language-spires', 'beehive', 'arch-river-bridge', 'iron-truss-bridge', 'hammerhead', 'paarl-rock', 'twin-mills',
];

// Wide scenery sits far away and is drawn at both ends of the ground (so Classic and Broadcast each see it).
export const WIDE = new Set(['snow-peaks', 'snow-range', 'flat-mountain', 'broad-mountain', 'volcano-cone', 'pine-hills', 'rolling-hills', 'sea-strip', 'fort-wall',
  'desert-ridge', 'tea-terraces', 'patchwork-fields', 'jagged-alps', 'lake-strip', 'tree-line', 'twin-pitons', 'soufriere', 'desert-dunes', 'paarl-rock']);
// v8.11: landmarks drawn at both ends, at a fixed offset (radians) from the centre line: 0 = dead centre (the big screen is lower, so it only hides the base).
export const PAIRED = { 'marble-memorial': 0, 'cantilever-bridge': 0.4 };
// Distance from the pitch centre, metres. The stands end near 85 m and the sky sphere is 340 m.
const LANDMARK_R = {
  'snow-peaks': 290, 'snow-range': 295, 'flat-mountain': 290, 'broad-mountain': 285, 'volcano-cone': 270,
  'pine-hills': 245, 'rolling-hills': 250, 'sea-strip': 215, 'fort-wall': 190,
  'gantry-cranes': 162, // in front of the hills, whose near side would swallow their legs
  'desert-ridge': 285, 'tea-terraces': 255, 'patchwork-fields': 250, 'jagged-alps': 292, 'lake-strip': 215, 'tree-line': 245,
  'twin-pitons': 280, 'soufriere': 275, 'desert-dunes': 260, hammerhead: 270, 'paarl-rock': 265,
};
const DEFAULT_LANDMARK_R = 195;
// The ring is only ~200 m out and the stands hide the first ~14 degrees of sky, so landmarks are drawn larger than life.
export const LANDMARK_SCALE = {
  'snow-peaks': 1, 'snow-range': 1, 'flat-mountain': 1, 'broad-mountain': 1, 'volcano-cone': 1, 'pine-hills': 1, 'rolling-hills': 1,
  'sea-strip': 1, 'fort-wall': 1.1, 'harbour-masts': 0.7, castle: 0.85, 'norman-cathedral': 0.9, 'spired-cathedral': 1, lighthouse: 1.3, 'sail-opera': 1.2,
  'desert-ridge': 1.5, 'tea-terraces': 2.2, 'patchwork-fields': 1.8, 'jagged-alps': 1, 'lake-strip': 1, 'tree-line': 1, 'twin-pitons': 1, soufriere: 1, 'desert-dunes': 1,
  'tall-needle': 0.85, 'sail-hotel': 0.8, 'church-spire': 1.8, 'colonial-pavilion': 2.3,
  'cantilever-bridge': 1.3, 'marble-memorial': 2.1,
  gopuram: 1.3, windmill: 0.9, minarets: 1.2, 'cable-car-mast': 1.2, stupa: 1.1,
};
export const DEFAULT_LANDMARK_SCALE = 1.2;

export const PALETTES = {
  'warm-haze':      { towers: [0x9d8a7c, 0xb39a85, 0x8c7f78, 0xa8957f], accent: 0xd8b48a },
  'cool-grey':      { towers: [0x8b939c, 0x9aa2ab, 0x7d858e, 0xa7aeb6], accent: 0xb8c2cc },
  'clear-blue':     { towers: [0x7f93aa, 0x93a6bb, 0x6f859d, 0xa3b4c6], accent: 0xaec4dc },
  'sunny-blue':     { towers: [0x8aa0b4, 0xa3b6c6, 0x7a92a8, 0xb4c4d2], accent: 0xc2d4e4 },
  'sea-blue':       { towers: [0x8a9aa4, 0x9fb0b8, 0x7a8c96, 0xb0bfc6], accent: 0xb6c8d2 },
  'crisp-green':    { towers: [0x8f9a88, 0xa4ae9a, 0x808c7a, 0xb2bba8], accent: 0xbcc8b0 },
  'tropical':       { towers: [0xa89a7c, 0xb9ab8c, 0x988c70, 0xc4b89c], accent: 0xd8cca8 },
  'alpine':         { towers: [0x9a9486, 0xaaa496, 0x8a8478, 0xb6b0a2], accent: 0xc8c2b4 },
  'stone-grey':     { towers: [0x8f8c84, 0xa09c92, 0x807d76, 0xaeaaa0], accent: 0xbab6aa },
  'fort-sand':      { towers: [0xb09c7c, 0xc0ac8a, 0xa08c70, 0xcbb898], accent: 0xdccaa4 },
  'volcanic-green': { towers: [0x8a9a86, 0x9aaa94, 0x7b8b78, 0xa8b8a2], accent: 0xb4c4ac },
  'warm-gold':      { towers: [0xa8957a, 0xb8a58a, 0x988870, 0xc4b498], accent: 0xd8c49a },
  'desert-sand':    { towers: [0xb89a74, 0xc6aa84, 0xa88b68, 0xd0b890], accent: 0xdcc49a, ground: 0xc4a874 },
  'tea-green':      { towers: [0x8a9a7c, 0x9aaa8c, 0x7b8b6e, 0xa8b89c], accent: 0xb6c8a8 },
  'emerald-grey':   { towers: [0x8a9288, 0x9aa298, 0x7c847a, 0xa8b0a6], accent: 0xb4bcb0 },
  'glacial-blue':   { towers: [0x8a9aa8, 0x9aaab8, 0x7c8c9a, 0xaabac6], accent: 0xb8c8d6 },
  'savanna':        { towers: [0xb0a07c, 0xc0b08a, 0xa09070, 0xccbc9a], accent: 0xdccaa4, ground: 0x9a9468 },
  'desert-glass':   { towers: [0x9aa8b6, 0xaab8c6, 0x8a98a6, 0xbac6d2], accent: 0xc8d6e2, ground: 0xcdb384 },
  'forest-mist':    { towers: [0x87978c, 0x97a79a, 0x788a7e, 0xa5b5a8], accent: 0xb2c2b4 },
};
export const paletteFor = (id) => PALETTES[id] || PALETTES['cool-grey'];

// Building footprint width range (metres) per tower kind.
export const TOWER_KINDS = {
  lowrise: [10, 20], midrise: [14, 26], highrise: [16, 30], 'glass-towers': [14, 24], 'brick-mills': [18, 34],
};
// The data's heights are real-world metres; the ring is only ~200 m away, so they are scaled down to keep it readable.
export const HEIGHT_SCALE = 0.32;
export const TOWER_R = [170, 215];

function mulberry(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function hashSeed(str) { let h = 2166136261; for (const c of String(str)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }

const FRONT = -Math.PI / 2, BACK = Math.PI / 2; // behind the bowler's end (Classic view) and behind the batter's end (Broadcast view)
// Slots for non-hero landmarks, kept off the centre line so the big screen and sight screens do not hide them.
const SLOTS = [FRONT - 0.62, BACK + 0.62, FRONT + 1.05, BACK - 1.1, FRONT - 1.4, BACK + 1.4];

/** @returns {{towers: {a,r,w,d,h,tone}[], landmarks: {id,a,r,scale}[], palette}} */
export function planSkyline(skyline, seed = 1) {
  const sk = skyline || {};
  const rnd = mulberry(seed >>> 0);
  const landmarks = [];
  const lm = (sk.landmarks || []).filter((id) => LANDMARK_IDS.includes(id));
  lm.forEach((id, i) => {
    const r = (LANDMARK_R[id] || DEFAULT_LANDMARK_R) + (WIDE.has(id) ? 0 : rnd() * 12);
    const sc = LANDMARK_SCALE[id] ?? DEFAULT_LANDMARK_SCALE;
    if (PAIRED[id] !== undefined) {
      landmarks.push({ id, a: FRONT + PAIRED[id], r, scale: sc }, { id, a: BACK - PAIRED[id], r, scale: sc });
    } else if (i === 0) {
      // the hero landmark is drawn at both ends of the ground, a little off the centre line
      landmarks.push({ id, a: FRONT + 0.32, r, scale: sc }, { id, a: BACK - 0.32, r, scale: sc });
    } else if (WIDE.has(id)) {
      landmarks.push({ id, a: FRONT, r, scale: sc }, { id, a: BACK, r, scale: sc });
    } else {
      landmarks.push({ id, a: SLOTS[(i - 1) % SLOTS.length], r, scale: sc });
    }
  });
  const t = sk.towers;
  const towers = [];
  if (t && t.count > 0) {
    const [w0, w1] = TOWER_KINDS[t.kind] || TOWER_KINDS.midrise;
    for (let n = 0; n < t.count; n++) {
      let a = 0;
      for (let tries = 0; tries < 14; tries++) {
        const centre = n % 2 === 0 ? FRONT : BACK;
        a = centre + (rnd() * 2 - 1) * 1.15;
        if (!landmarks.some((l) => !WIDE.has(l.id) && Math.abs(Math.atan2(Math.sin(a - l.a), Math.cos(a - l.a))) < 0.2)) break;
      }
      const w = w0 + rnd() * (w1 - w0);
      towers.push({
        a, r: TOWER_R[0] + rnd() * (TOWER_R[1] - TOWER_R[0]),
        w, d: w * (0.7 + rnd() * 0.3),
        h: (t.h[0] + rnd() * (t.h[1] - t.h[0])) * HEIGHT_SCALE,
        tone: Math.floor(rnd() * 4),
      });
    }
  }
  return { towers, landmarks, ...(sk.style ? { style: sk.style } : {}), palette: sk.palette || 'cool-grey', kind: (t && t.kind) || 'midrise', trees: sk.trees || 'broadleaf' };
}
