// v8.10, pure: the "profile" of an upgraded ground: how its bowl is split (tiers, stands, gaps), its signature structure and the extras around
// the field. A game writes its own pilot profiles by hand (cricket: London and Kolkata); v8.15 derives a profile, with no signature structure, for every
// other large or huge roofed ground. The rest keep the single seating ring. No three.js here, so the layout is unit-tested; src/stadium/stadium.js builds
// the meshes.
import { shapeFor } from './stadiumshape.js';
import { roofTint } from '../render/depth.js';

const DEG = Math.PI / 180;

export const STAND_BAND = { medium: [6, 8], large: [8, 10], huge: [11, 12] };
export const MIN_ROWS = 7;
export const DERIVED_RANGES = {
  gapDeg: [3.2, 4.6], lowerShare: [0.43, 0.52], overhang: [2.2, 3.0], concourseH: [2.2, 2.7], standOffset: [-2, 2], roofRibs: [36, 56],
};
function hash01(id, salt) { // FNV-1a over the id and a salt, as a number in [0, 1)
  let h = 2166136261;
  for (const c of `${salt}:${id}`) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  h ^= h >>> 15; h = Math.imul(h, 2246822519); h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}
const pick = (id, salt, [lo, hi]) => lo + (hi - lo) * hash01(id, salt);
const rnd2 = (v) => Math.round(v * 100) / 100;
/** Blend two 0xRRGGBB colours: t = 0 gives a, 1 gives b. */
export function mixHex(a, b, t) {
  const ch = (sh) => Math.round(((a >> sh) & 255) * (1 - t) + ((b >> sh) & 255) * t);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}
const darken = (c, t) => mixHex(c, 0x000000, t);

/**
 * v8.15, varied in v8.27: the profile a roofed medium, large or huge ground gets from its own stadium entry, or null. The roof keeps the
 * venue's kind and arc; the numbers come from a hash of its id; the structure colours are the stock greys tinted toward the venue's own
 * bowl, roof (with the same per-ground tint the single ring uses) and accent colours; a few grounds get a signature building (a pavilion
 * where the stadium or its brick says so, a clock tower where the skyline has one).
 */
export function derivedProfile(venue) {
  const band = venue && STAND_BAND[venue.stadium.capacity];
  if (!band) return null;
  const shape = shapeFor(venue.stadium);
  if (shape.roof === 'none' || shape.rows < MIN_ROWS) return null;
  const id = venue.id, R = DERIVED_RANGES;
  const stands = band[0] + Math.floor(hash01(id, 'stands') * (band[1] - band[0] + 1));
  const roofColor = roofTint(id, shape.roofColor);
  const wantsPavilion = shape.extra === 'pavilion' || venue.stadium.feature === 'red-brick';
  const wantsClock = ((venue.skyline && venue.skyline.landmarks) || []).includes('clock-tower');
  const sig = wantsPavilion ? 'pavilion' : wantsClock ? 'clock-tower' : null;
  return {
    sig, ...(sig ? { sigAngle: hash01(id, 'sig') < 0.5 ? -130 : -55, sigHalf: 17, sigColor: sig === 'pavilion' ? mixHex(0x9c4a3a, shape.bowlColor, 0.35) : null } : {}),
    stands, gapDeg: rnd2(pick(id, 'gap', R.gapDeg)), standOffset: rnd2(pick(id, 'off', R.standOffset)),
    lowerShare: rnd2(pick(id, 'lower', R.lowerShare)), overhang: rnd2(pick(id, 'over', R.overhang)), concourseH: rnd2(pick(id, 'conc', R.concourseH)),
    roofStyle: shape.roof === 'sails' || shape.roof === 'ring' ? shape.roof : 'truss', roofRibs: Math.round(pick(id, 'ribs', R.roofRibs)), roofArc: shape.arc,
    backShade: true,                             // the top rows under the roof sit in shade, as on the single ring (v8.14)
    trim: mixHex(0xc4bfb2, roofColor, 0.4), wall: mixHex(0x45423d, darken(shape.bowlColor, 0.55), 0.35),
    step: mixHex(0xa9a49a, shape.bowlColor, 0.3), ...(sig ? { backWall: mixHex(0x7a6a5a, shape.bowlColor, 0.4) } : {}),
    dugouts: true, cameraTowers: 2, cushions: shape.accent,
    sightFrame: mixHex(0x2e343c, shape.accent, 0.3),
  };
}
/** A lookup for a game's grounds: its hand-written `profiles` (by venue id) first, else one derived from the venue's shape. */
export const createProfileFor = (profiles, venues) => (id) => profiles[id] || derivedProfile(venues.find((v) => v.id === id));

/** The parts of the stands that lie under a roof covering `arc` radians centred behind the batter (+z). No arc means all the way round. */
export function roofedSpans(spans, arc = Math.PI * 2) {
  if (arc >= Math.PI * 2) return spans.map((s) => ({ ...s }));
  const lo = Math.PI / 2 - arc / 2, hi = Math.PI / 2 + arc / 2, out = [];
  for (const s of spans) for (const turn of [-Math.PI * 2, 0, Math.PI * 2]) {
    const a0 = Math.max(s.a0, lo + turn), a1 = Math.min(s.a1, hi + turn);
    if (a1 - a0 > 0.03) out.push({ a0, a1, mid: (a0 + a1) / 2, cut0: a0 > s.a0, cut1: a1 < s.a1 });
  }
  return out;
}

/**
 * The bowl of an upgraded ground. `base` is the venue's shape numbers ({ rows, dr, dh, h0 }), `R0` the radius of the first row.
 * Returns the rows (every seating row with its radius, height, tier and a shade 0..1 for rows under an overhang), the profile of the
 * structure for one stand (points with a shade each, for the lathe), the outer radius and top height, and the stand angles.
 */
export function bowlLayout(base, profile, R0) {
  const rows = [], pts = [];
  const total = base.rows, lowerN = Math.max(3, Math.round(total * profile.lowerShare)), upperN = Math.max(3, total - lowerN);
  const { dr, dh, h0 } = base;
  const push = (r, h, shade) => pts.push({ r, h, shade });
  push(R0 - dr / 2, 0, 0.7);
  // lower tier: the same terraces as the plain bowl; the last three rows sit under the overhang
  for (let k = 0; k < lowerN; k++) {
    const r = R0 + k * dr, h = h0 + k * dh, under = k >= lowerN - 3 ? 0.62 + 0.12 * (lowerN - 1 - k) / 2 : 1;
    rows.push({ tier: 0, r, h, shade: under });
    push(r - dr / 2, h, under); push(r + dr / 2, h, under);
  }
  const rLast = R0 + (lowerN - 1) * dr + dr / 2, hLast = h0 + (lowerN - 1) * dh;
  // the concourse: a dark wall behind the lower tier (exits are drawn on it), then the underside of the upper deck reaching forward as the overhang
  const hWall = hLast + profile.concourseH, rLip = rLast - profile.overhang, hLip = hWall + 0.9;
  push(rLast, hLast + 0.05, 0.3); push(rLast, hWall, 0.3);
  push(rLip, hLip, 0.28);                         // underside of the upper deck
  push(rLip, hLip + 1.0, 1);                      // the lip, a pale fascia
  // upper tier: steeper
  const dhU = dh * 1.22, drU = dr * 0.92, rU0 = rLip + 1.5, hU0 = hLip + 1.5;
  for (let j = 0; j < upperN; j++) {
    const r = rU0 + j * drU, h = hU0 + j * dhU;
    rows.push({ tier: 1, r, h, shade: 1 });
    if (j === 0) push(r - drU / 2, h, 1);
    push(r - drU / 2, h, 1); push(r + drU / 2, h, 1);
  }
  const last = rows[rows.length - 1], outerR = last.r + drU / 2 + 0.5, topH = last.h;
  push(outerR - 0.5, topH + 2.6, 0.85); push(outerR, topH + 2.6, 0.85); push(outerR, 0, 0.8);
  return { rows, pts, lowerN, upperN, outerR, topH, rLast, hLast, hWall, rLip, hLip, R0 };
}

/**
 * Angular spans (radians, world angle a with x = cos a, z = sin a) of the stands, the centres of the gaps between them, and `cut`: the
 * stretch where the signature building stands in place of seating (the stand nearest `sigAngle` is split around it). `R0` is the first row's radius.
 */
export function standSpans(profile, R0 = 70) {
  const n = profile.stands, gap = profile.gapDeg * DEG, step = (Math.PI * 2) / n, off = (profile.standOffset || 0) * DEG;
  // gap centres sit between stands; the middle of a stand faces the main camera (a = -90 degrees)
  let spans = [], gaps = [], cut = null;
  for (let k = 0; k < n; k++) {
    const mid = -Math.PI / 2 + off + k * step;
    spans.push({ a0: mid - step / 2 + gap / 2, a1: mid + step / 2 - gap / 2, mid });
    gaps.push({ a: mid + step / 2, w: gap });
  }
  if (profile.sig && Number.isFinite(profile.sigAngle)) {
    const want = profile.sigAngle * DEG;
    let best = 0, bd = 9;
    spans.forEach((s, i) => { const d = Math.abs(Math.atan2(Math.sin(s.mid - want), Math.cos(s.mid - want))); if (d < bd) { bd = d; best = i; } });
    const s = spans[best], hw = (profile.sigHalf || 17) / (R0 + 4);
    cut = { a: s.mid, w: hw * 2, half: profile.sigHalf || 17 };
    const parts = [];
    if (s.mid - hw - s.a0 > 0.02) parts.push({ a0: s.a0, a1: s.mid - hw, mid: (s.a0 + s.mid - hw) / 2 });
    if (s.a1 - (s.mid + hw) > 0.02) parts.push({ a0: s.mid + hw, a1: s.a1, mid: (s.mid + hw + s.a1) / 2 });
    spans = [...spans.slice(0, best), ...parts, ...spans.slice(best + 1)];
  }
  return { spans, gaps, cut };
}

/** Is the world angle a inside any gap (so no seats go there)? `pad` widens the gap a little. */
export function inGap(gaps, a, pad = 0) {
  for (const g of gaps) {
    const d = Math.atan2(Math.sin(a - g.a), Math.cos(a - g.a));
    if (Math.abs(d) < g.w / 2 + pad) return true;
  }
  return false;
}
