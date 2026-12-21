// v8.30, pure maths plus BufferGeometry: natural scenery as noisy heightfields with per-face colour (rock, snow, forest, sand by
// height and slope), replacing the smooth cones and stacked discs. No downloaded art, deterministic (no Math.random).
import * as THREE from 'three';

const hash = (i, j) => { const x = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return x - Math.floor(x); };
export function noise(x, z) {
  const i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j, u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, z, oct = 4) { let s = 0, a = 0.5, f = 1; for (let o = 0; o < oct; o++) { s += a * noise(x * f, z * f); a *= 0.5; f *= 2.03; } return s; }
const ridged = (x, z) => 1 - Math.abs(fbm(x, z) * 2.1 - 1);
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

const col = (h) => new THREE.Color(h);
const C = {
  forest: col(0x2f5a32), grass: col(0x5d8a42), meadow: col(0x8a9a54), rock: col(0x86827e), dark: col(0x66636a), scree: col(0xa59c90),
  snow: col(0xf4f7fc), shade: col(0xc8d6ea), sand: col(0xd9b87a), sandDark: col(0xb8925a), ochre: col(0xa87848), red: col(0x8a5a3c),
  granite: col(0x9a938c), sandstone: col(0x9c8a78), tea: col(0x4f9a38), teaDark: col(0x2f6a2a), water: col(0x2f7f96), deep: col(0x1f5f7a), foam: col(0xeef6f8),
};

/** A heightfield w x d metres. `height(x, z)` >= 0, `paint(x, y, z, up, out)` sets the face colour (`up` = 1 on flat ground). */
export function field({ w, d, nx, nz, height, paint }) {
  const P = [];
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const x = (i / nx - 0.5) * w, z = (j / nz - 0.5) * d;
    const edge = i === 0 || i === nx || j === 0 || j === nz;
    P.push(new THREE.Vector3(x, edge ? -1 : height(x, z), z));
  }
  const pos = [], rgb = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Color();
  const tri = (p, q, r) => {
    if (p.y <= 0.05 && q.y <= 0.05 && r.y <= 0.05) return; // nothing where there is no land
    a.subVectors(q, p); b.subVectors(r, p); a.cross(b).normalize();
    paint((p.x + q.x + r.x) / 3, (p.y + q.y + r.y) / 3, (p.z + q.z + r.z) / 3, Math.abs(a.y), c);
    for (const v of [p, q, r]) { pos.push(v.x, v.y, v.z); rgb.push(c.r, c.g, c.b); }
  };
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const k = j * (nx + 1) + i, p = P[k], q = P[k + 1], r = P[k + nx + 1], s = P[k + nx + 2];
    tri(p, r, q); tri(q, r, s);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(rgb, 3));
  g.computeVertexNormals(); // non-indexed, so this gives crisp facets
  return g;
}

// A mountain mass from a list of summits [x, height, radius, z?, sharpness?]; spurs and gullies come from ridged noise.
function massif(peaks, rough = 0.42, seed = 0) {
  return (x, z) => {
    let h = 0;
    const wx = x + (fbm(x / 38 + seed, z / 38) - 0.5) * 34, wz = z + (fbm(x / 33, z / 33 + seed) - 0.5) * 34;
    for (const [px, ph, r, pz = 0, k = 1.35] of peaks) {
      const t = 1 - Math.hypot((wx - px) / r, (wz - pz) / (r * 0.62));
      if (t > 0) h = Math.max(h, ph * Math.pow(t, k));
    }
    if (h <= 0) return 0;
    return Math.max(0, h * (1 - rough * 0.6 + rough * ridged(x / 26 + seed, z / 26)) + (fbm(x / 9, z / 9) - 0.5) * Math.min(7, h * 0.18));
  };
}
const alpine = (snowline, tree) => (x, y, z, up, c) => {
  const n = fbm(x / 14, z / 14) - 0.5, patch = fbm(x / 5 + 7, z / 5);
  if (y + n * 30 > snowline && up > 0.3 + patch * 0.22) c.copy(C.snow).lerp(C.shade, clamp((0.75 - up) * 1.6));
  else if (y + n * 26 < tree && up > 0.42) c.copy(C.forest).lerp(C.grass, patch * 0.8);
  else c.copy(C.rock).lerp(patch > 0.5 ? C.scree : C.dark, Math.abs(patch - 0.5) * 1.8);
};
const wooded = (bare = C.meadow) => (x, y, z, up, c) => {
  const n = fbm(x / 16, z / 16), m = fbm(x / 4, z / 4);
  c.copy(C.forest).lerp(n > 0.52 ? bare : C.grass, smooth(0.42, 0.66, n)).offsetHSL(0, 0, (m - 0.5) * 0.09);
  if (up < 0.26) c.lerp(C.rock, 0.5);
};

const random = (k) => hash(k, k * 7 + 3);
const row = (n, spread, hMax, r, seed) => Array.from({ length: n }, (_, i) => [
  (i / (n - 1) - 0.5) * spread + (random(i + seed) - 0.5) * 30, hMax * (0.55 + 0.45 * random(i + seed + 11)), r * (0.8 + 0.5 * random(i + seed + 23)), (random(i + seed + 31) - 0.5) * 22,
]);

// name -> { geo, haze } ; `haze` is how far the colour fades into the sky (aerial perspective).
const MAKE = {
  'snow-peaks': () => ({ haze: 0.3, geo: field({ w: 330, d: 120, nx: 150, nz: 54, height: massif(row(6, 250, 104, 62, 1), 0.5, 1), paint: alpine(40, 24) }) }),
  'snow-range': () => ({ haze: 0.3, geo: field({ w: 400, d: 130, nx: 180, nz: 58, height: massif(row(9, 320, 118, 58, 4), 0.55, 2), paint: alpine(48, 28) }) }),
  'jagged-alps': () => ({ haze: 0.28, geo: field({ w: 400, d: 120, nx: 200, nz: 56, height: massif(row(11, 330, 165, 44, 9).map((p) => [...p, 1.05]), 0.7, 5), paint: alpine(66, 28) }) }),
  'pine-hills': () => ({ haze: 0.26, trees: true, geo: field({ w: 340, d: 100, nx: 120, nz: 40, height: massif(row(6, 270, 42, 76, 3), 0.3, 3), paint: wooded(C.grass) }) }),
  'rolling-hills': () => ({ haze: 0.3, geo: field({ w: 380, d: 100, nx: 120, nz: 34, height: massif(row(7, 300, 30, 80, 6).map((p) => [...p, 1.1]), 0.2, 4), paint: wooded(C.meadow) }) }),
  'flat-mountain': () => {
    const n = (x, z) => (fbm(x / 13, z / 13) - 0.5);
    const side = massif([[-126, 74, 42, 4, 1], [122, 56, 46, 8, 1.5]], 0.4, 8); // the pointed peak and the rounded head either side
    const height = (x, z) => {
      const t = Math.max(Math.abs(x + n(z, x) * 24) / 118, Math.abs(z) / 52 + n(x, z) * 0.3);
      const table = t > 1 ? 0 : t > 0.74 ? 52 * Math.pow((1 - t) / 0.26, 1.4) : 52 + 46 * smooth(0, 0.14, 0.74 - t); // scree skirt, then the cliff
      return Math.max(table + (table > 90 ? fbm(x / 11, z / 11) * 6 : n(x * 3, z * 3) * Math.min(9, table * 0.3)), side(x, z), 0);
    };
    return { haze: 0.22, geo: field({ w: 340, d: 116, nx: 230, nz: 70, height, paint: (x, y, z, up, c) => {
      if (y < 40) c.copy(C.forest).lerp(C.meadow, fbm(x / 9, y / 9) - 0.15);
      else { c.copy(C.sandstone).lerp(C.dark, clamp(fbm(x / 4, y / 40) * 1.8 - 0.55)); if ((y % 13) < 2.2) c.lerp(C.dark, 0.35); if (up > 0.82) c.lerp(C.grass, 0.45); }
    } }) };
  },
  'broad-mountain': () => ({ haze: 0.26, geo: field({ w: 340, d: 120, nx: 170, nz: 54, height: massif([[0, 86, 150, 0, 0.55], [-90, 48, 90], [100, 40, 80]], 0.3, 12), paint: (x, y, z, up, c) => {
    if (y > 64 && up < 0.8) c.copy(C.dark).lerp(C.scree, noise(x / 2.2, 0)); else wooded(C.scree)(x, y, z, up, c); // columns of rock under the crown
  } }) }),
  'volcano-cone': () => ({ haze: 0.22, geo: field({ w: 260, d: 130, nx: 130, nz: 64, height: (x, z) => {
    const d = Math.hypot(x / 100, z / 62), ang = Math.atan2(z, x);
    const cone = d < 1 ? 108 * Math.pow(1 - d, 1.25) * (0.9 + 0.2 * noise(ang * 9, d * 3)) + (d < 0.12 ? -6 + fbm(x / 5, z / 5) * 8 : 0) : 0;
    return Math.max(cone, massif([[-105, 26, 60]], 0.2)(x, z));
  }, paint: wooded(C.meadow) }) }),
  soufriere: () => ({ haze: 0.24, geo: field({ w: 330, d: 130, nx: 160, nz: 64, height: (x, z) => {
    const d = Math.hypot(x / 125, z / 64), ang = Math.atan2(z, x);
    let h = d < 1 ? 118 * Math.pow(1 - d, 1.1) : 0;
    if (h > 78) h = 78 - (h - 78) * 0.55; // the broken crater
    return Math.max(h * (0.84 + 0.32 * noise(ang * 14, d * 4)), massif([[-118, 40, 70], [122, 26, 60]], 0.4, 3)(x, z));
  }, paint: (x, y, z, up, c) => { wooded(C.grass)(x, y, z, up, c); if (y > 58) c.lerp(C.scree, smooth(58, 72, y)); } }) }),
  'twin-pitons': () => ({ haze: 0.2, geo: field({ w: 300, d: 120, nx: 180, nz: 66, height: massif([[-42, 138, 58, 0, 1.5], [46, 118, 50, -4, 1.45], [0, 34, 96, 6, 1], [-112, 30, 56], [118, 26, 52]], 0.32, 15), paint: (x, y, z, up, c) => { wooded(C.grass)(x, y, z, up, c); if (up < 0.3 && y > 50) c.copy(C.granite).lerp(C.forest, fbm(x / 6, y / 6)); } }) }),
  'desert-ridge': () => ({ haze: 0.24, geo: desert(86, 0.9, 21) }),
  // Koh-e-Batil: a sheer, fluted limestone wall over a short scree slope, flat on top
  hammerhead: () => ({ haze: 0.14, geo: field({ w: 400, d: 100, nx: 260, nz: 90, height: (x, z) => {
    const flute = (noise(x / 4.5, 3) - 0.5) * 0.11 + (noise(x / 13, 9) - 0.5) * 0.2;
    const end = x < 0 ? Math.abs(x) / 180 : x / 150, t = Math.max(end, Math.abs(z) / 36 + flute);
    if (t >= 1.12) return 0;
    const scree = 24 * clamp((1.12 - t) / 0.32), wall = 78 * smooth(0.86, 0.8, t); // 78 m of the height in a very short run
    const crown = wall > 70 ? fbm(x / 26, z / 26) * 16 - (noise(x / 9, 1) > 0.72 ? 9 : 0) : 0; // notched skyline
    return scree + wall + crown;
  }, paint: (x, y, z, up, c) => {
    const band = Math.floor((y + fbm(x / 34, z / 34) * 8) / 8) % 3;
    c.copy(band === 0 ? C.ochre : band === 1 ? C.sandDark : C.red);
    if (up > 0.75) c.lerp(C.sand, 0.5); else c.lerp(C.dark, noise(x / 3.2, y / 40) * 0.45); // dark vertical gullies
    if (y < 26) c.lerp(C.sand, 0.45);
  } }) }),
  'desert-dunes': () => ({ haze: 0.26, geo: field({ w: 400, d: 130, nx: 160, nz: 50, height: (x, z) => {
    const env = smooth(65, 20, Math.abs(z)) * smooth(200, 150, Math.abs(x));
    const s = ((x + z * 1.7 + fbm(x / 70, z / 70) * 90) / 62) % 1, t = s < 0 ? s + 1 : s;
    return env * (12 + 30 * fbm(x / 90, z / 60) + 16 * (t < 0.72 ? t / 0.72 : (1 - t) / 0.28));
  }, paint: (x, y, z, up, c) => { c.copy(C.sand).lerp(C.sandDark, clamp((0.95 - up) * 3 + fbm(x / 6, z / 6) * 0.3 - 0.1)); } }) }),
  'tea-terraces': () => {
    const base = massif(row(5, 250, 62, 92, 17).map((p) => [...p, 1.05]), 0.16, 6);
    return { haze: 0.2, geo: field({ w: 370, d: 130, nx: 260, nz: 90, height: (x, z) => { const h = base(x, z) / 4.2, f = Math.floor(h); return (f + smooth(0.62, 1, h - f)) * 4.2; }, paint: (x, y, z, up, c) => {
      const rows = noise(x / 1.7, z / 1.7);
      if (up > 0.86) c.copy(C.tea).offsetHSL(0, 0, (rows - 0.5) * 0.12); else c.copy(C.teaDark);
      if (fbm(x / 22, z / 22) > 0.66) c.copy(C.forest);
    } }) };
  },
  'patchwork-fields': () => ({ haze: 0.24, geo: field({ w: 390, d: 140, nx: 200, nz: 72, height: massif(row(6, 300, 30, 110, 40).map((p) => [...p, 0.9]), 0.1, 9), paint: (x, y, z, up, c) => {
    const u = (x + z * 0.35 + noise(x / 40, z / 40) * 14) / 24, v = (z - x * 0.18 + noise(x / 30, z / 30) * 10) / 17;
    const tones = [0x6a9a48, 0x8aaa4e, 0xc2b45a, 0x548a40, 0x7aa04a, 0xa8865a];
    c.setHex(tones[Math.floor(hash(Math.floor(u), Math.floor(v)) * tones.length)]);
    if (u - Math.floor(u) < 0.09 || v - Math.floor(v) < 0.12) c.copy(C.forest);
  } }) }),
  'paarl-rock': () => ({ haze: 0.2, geo: field({ w: 300, d: 110, nx: 170, nz: 60, height: massif([[-34, 78, 70, 4, 0.55], [30, 92, 62, -4, 0.55], [78, 60, 52, 2, 0.6], [-100, 34, 70], [130, 28, 56]], 0.14, 22), paint: (x, y, z, up, c) => {
    if (y > 46) c.copy(C.granite).lerp(C.shade, clamp(fbm(x / 9, y / 9) - 0.3)).lerp(C.dark, noise(x / 3, y / 18) > 0.72 ? 0.45 : 0); else wooded(C.meadow)(x, y, z, up, c);
  } }) }),
  'tree-line': () => ({ haze: 0.3, trees: true, geo: field({ w: 380, d: 80, nx: 130, nz: 30, height: massif(row(9, 320, 20, 56, 50).map((p) => [...p, 0.8]), 0.15, 7), paint: wooded(C.grass) }) }),
  'sea-strip': () => sea(C.water, true),
  'lake-strip': () => sea(C.deep, false),
};
function desert(hMax, rough, seed, cliffs = false) {
  const m = massif(cliffs ? [[-40, hMax, 120, 0, 0.45], [70, hMax * 0.86, 90, 0, 0.45], [-150, hMax * 0.3, 70]] : row(7, 310, hMax, 62, seed), rough * 0.45, seed);
  return field({ w: 390, d: 120, nx: 200, nz: 60, height: (x, z) => {
    let h = m(x, z); if (h <= 0) return 0;
    if (cliffs && h > hMax * 0.62) h = hMax * 0.62 + (h - hMax * 0.62) * 0.18; // flat-topped headland
    const step = h / 11, f = Math.floor(step);
    return Math.max(0, (f + smooth(0.25, 0.75, step - f)) * 11 + (noise(x / 3.4, 0) - 0.5) * Math.min(10, h * 0.2));
  }, paint: (x, y, z, up, c) => {
    const band = Math.floor((y + fbm(x / 30, z / 30) * 9) / 7) % 3;
    c.copy(band === 0 ? C.ochre : band === 1 ? C.sandDark : C.red).lerp(C.sand, up > 0.8 ? 0.55 : noise(x / 4, y / 14) * 0.25);
  } });
}
function sea(water, surf) {
  return { haze: 0.2, sea: true, geo: field({ w: 400, d: 126, nx: 160, nz: 50, height: (x, z) => 0.6 + noise(x / 2.5, z / 2.5) * 0.25, paint: (x, y, z, up, c) => {
    c.copy(water).lerp(C.deep, smooth(-30, 40, -z)).lerp(C.foam, noise(x / 9, z / 1.6) > 0.8 ? 0.28 : 0);
    if (surf && z > 50 - fbm(x / 18, 0) * 9) c.copy(C.foam);
  } }) };
}

export const TERRAIN_IDS = Object.keys(MAKE);
// the tallest ones are lowered so their summits stay in the picture
const SQUASH = { 'jagged-alps': 0.68, 'twin-pitons': 0.76, 'flat-mountain': 0.78, soufriere: 0.85, 'volcano-cone': 0.85 };
export function makeTerrain(id) {
  if (!MAKE[id]) return null;
  const t = MAKE[id]();
  if (SQUASH[id]) { t.geo.scale(1, SQUASH[id], 1); t.geo.computeVertexNormals(); }
  return t;
}

/** A grassy rise for a building to stand on, so that low ones clear the stands. */
export function mound(w, d, h) {
  return field({ w: w * 2.3, d: d * 3, nx: 60, nz: 34, height: (x, z) => h * Math.min(1, Math.max(0, 2.4 * (1 - Math.hypot(x / (w * 1.15), z / (d * 1.5))))) + (fbm(x / 8, z / 8) - 0.5) * 2, paint: (x, y, z, up, c) => { c.copy(C.forest).lerp(C.grass, fbm(x / 9, z / 9)).offsetHSL(0, 0, (noise(x / 3, z / 3) - 0.5) * 0.1); } });
}

/** Deterministic points on a field's faces, for planting trees. */
export function surfacePoints(geo, count) {
  const p = geo.attributes.position, out = [];
  for (let k = 0; k < count; k++) {
    const i = Math.floor(random(k + 101) * (p.count / 3)) * 3;
    if (p.getY(i) > 3) out.push([p.getX(i), p.getY(i), p.getZ(i)]);
  }
  return out;
}
