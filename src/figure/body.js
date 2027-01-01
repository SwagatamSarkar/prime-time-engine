// The smooth body (setKit({ build: 'smooth' })): one continuous surface for trunk and limbs, and shaped head, hair, hands and shoes.
// Each shape is a signed distance field built from rounded cones and ellipsoids, meshed once (surface nets) and shared by every figure.
// Three.js only; no assets. Coordinates of the body are the bind pose: the origin at the hips, +y up, +z the way the figure faces.
import * as THREE from 'three';

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const ramp = (a, b, x) => { const k = clamp01((x - a) / (b - a)); return k * k * (3 - 2 * k); };
const smin = (a, b, k) => { const h = clamp01(0.5 + (0.5 * (b - a)) / k); return b + (a - b) * h - k * h * (1 - h); };

/** Distance to a cone with rounded ends, from a (radius r1) to b (radius r2). */
function cone(a, b, r1, r2) {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], l2 = bx * bx + by * by + bz * bz;
  return (x, y, z) => {
    const px = x - a[0], py = y - a[1], pz = z - a[2], t = clamp01((px * bx + py * by + pz * bz) / l2);
    return Math.hypot(px - bx * t, py - by * t, pz - bz * t) - (r1 + (r2 - r1) * t);
  };
}
/** Distance (approximate, good near the surface) to an ellipsoid. */
function ell(c, r) {
  return (x, y, z) => {
    const px = x - c[0], py = y - c[1], pz = z - c[2];
    const k0 = Math.hypot(px / r[0], py / r[1], pz / r[2]), k1 = Math.hypot(px / (r[0] * r[0]), py / (r[1] * r[1]), pz / (r[2] * r[2]));
    return k1 < 1e-9 ? -Math.min(r[0], r[1], r[2]) : (k0 * (k0 - 1)) / k1;
  };
}
/** A field squashed front to back (a trunk is wider than it is deep). */
const flat = (f, s) => (x, y, z) => f(x, y, z / s) * s;
const blend = (k, ...fs) => (x, y, z) => { let d = fs[0](x, y, z); for (let i = 1; i < fs.length; i++) d = smin(d, fs[i](x, y, z), k); return d; };

/** Surface nets over the box [lo, hi] with cells of side `h`: one vertex per cell the surface crosses, smooth normals from the field. */
export function meshField(f, lo, hi, h, snap = false) {
  const n = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / h) + 1);
  const [nx, ny, nz] = n, v = new Float32Array(nx * ny * nz);
  const at = (i, j, k) => i + nx * (j + ny * k);
  // most of the box is far from the surface: a block of 4 x 4 x 4 samples whose middle is further off than its corners can matter takes the middle's value
  const S = 4, far = h * S * 0.87 * 1.6 + 0.03;
  for (let c = 0; c < nz; c += S) for (let b = 0; b < ny; b += S) for (let a = 0; a < nx; a += S) {
    const mid = f(lo[0] + (a + 1.5) * h, lo[1] + (b + 1.5) * h, lo[2] + (c + 1.5) * h), skip = Math.abs(mid) > far;
    for (let k = c; k < Math.min(nz, c + S); k++) for (let j = b; j < Math.min(ny, b + S); j++) for (let i = a; i < Math.min(nx, a + S); i++) v[at(i, j, k)] = skip ? mid : f(lo[0] + i * h, lo[1] + j * h, lo[2] + k * h);
  }
  const cell = new Int32Array(nx * ny * nz).fill(-1), pos = [], nor = [], idx = [];
  const e = h * 0.5;
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let sx = 0, sy = 0, sz = 0, c = 0;
    for (let a = 0; a < 3; a++) for (let u = 0; u < 2; u++) for (let w = 0; w < 2; w++) {
      const p = [i, j, k]; p[(a + 1) % 3] += u; p[(a + 2) % 3] += w;
      const d0 = v[at(p[0], p[1], p[2])], q = p.slice(); q[a] += 1; const d1 = v[at(q[0], q[1], q[2])];
      if ((d0 < 0) === (d1 < 0)) continue;
      const t = d0 / (d0 - d1); sx += p[0] + (a === 0 ? t : 0); sy += p[1] + (a === 1 ? t : 0); sz += p[2] + (a === 2 ? t : 0); c++;
    }
    if (!c) continue;
    let x = lo[0] + (sx / c) * h, y = lo[1] + (sy / c) * h, z = lo[2] + (sz / c) * h;
    if (snap) { // a coarse mesh: put the vertex back on the surface, or a thin limb shrinks and shows its facets
      const d = f(x, y, z), dx = f(x + e, y, z) - f(x - e, y, z), dy = f(x, y + e, z) - f(x, y - e, z), dz = f(x, y, z + e) - f(x, y, z - e), n2 = Math.hypot(dx, dy, dz) || 1;
      const step = Math.max(-0.5 * h, Math.min(0.5 * h, d));
      x -= (dx / n2) * step; y -= (dy / n2) * step; z -= (dz / n2) * step;
    }
    cell[at(i, j, k)] = pos.length / 3; pos.push(x, y, z);
    const gx = f(x + e, y, z) - f(x - e, y, z), gy = f(x, y + e, z) - f(x, y - e, z), gz = f(x, y, z + e) - f(x, y, z - e), l = Math.hypot(gx, gy, gz) || 1;
    nor.push(gx / l, gy / l, gz / l);
  }
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) for (let a = 0; a < 3; a++) {
    const p = [i, j, k], b = (a + 1) % 3, c = (a + 2) % 3;
    if (p[a] >= n[a] - 1 || p[b] < 1 || p[c] < 1 || p[b] >= n[b] - 1 || p[c] >= n[c] - 1) continue;
    const q = p.slice(); q[a] += 1;
    const in0 = v[at(p[0], p[1], p[2])] < 0;
    if (in0 === (v[at(q[0], q[1], q[2])] < 0)) continue;
    const quad = [[1, 1], [0, 1], [0, 0], [1, 0]].map(([u, w]) => { const s = p.slice(); s[b] -= u; s[c] -= w; return cell[at(s[0], s[1], s[2])]; });
    if (quad.some((x) => x < 0)) continue;
    if (!in0) quad.reverse();
    idx.push(quad[0], quad[1], quad[2], quad[0], quad[2], quad[3]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}

/** The bind pose's joints. `ARM` is the angle of the upper arm from straight down. */
const ARM = 0.7;
export const BIND = {
  shoulder: 0.213, shoulderY: 0.572, hip: 0.105, upperArm: 0.38, foreArm: 0.36, thigh: 0.46, shin: 0.46,
  armDir: (s) => [s * Math.sin(ARM), -Math.cos(ARM), 0],
};
const SLEEVE = 0.19, HEM = 0.27, WAIST = 0.085;
/** `fit: 'loose'` (v0.22): where the wider sleeve and the trouser leg end, along the arm and down from the hip. */
export const LOOSE = { sleeve: 0.232, hem: 0.9 };
const along = (o, d, t) => [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t];

/**
 * The three builds. `any` is the figure as it was in v0.20. `man`: broader shoulders and chest, a deeper rib cage, heavier arms and calves.
 * `woman`: narrower shoulders and rib cage, a defined waist, wider hips, slimmer arms and neck. The joints are the same, so every pose fits all three.
 */
const FIG = {
  any:   { pelvis: [0.14, 0.105, 0.102], skirtPelvis: 0.124, waist: [0.155, 0.155, 0.7], ribs: [0.147, 0.166, 0.69], girdle: [0.158, 0.072], trap: [0.042, 0.04], neck: [0.064, 0.054], arm: 1, delt: 1, thigh: 1, calf: 1, glute: 1, chest: null },
  man:   { pelvis: [0.143, 0.105, 0.104], skirtPelvis: 0.13, waist: [0.156, 0.158, 0.7], ribs: [0.158, 0.183, 0.7], girdle: [0.17, 0.079], trap: [0.05, 0.046], neck: [0.071, 0.061], arm: 1.13, delt: 1.12, thigh: 1.04, calf: 1.1, glute: 1, chest: { at: [0.072, 0.462, 0.072], r: [0.088, 0.062, 0.05] } },
  woman: { pelvis: [0.15, 0.11, 0.108], skirtPelvis: 0.134, waist: [0.142, 0.122, 0.72], ribs: [0.123, 0.142, 0.72], girdle: [0.142, 0.06], trap: [0.034, 0.032], neck: [0.053, 0.046], arm: 0.85, delt: 0.86, thigh: 1, calf: 0.93, glute: 1.08, chest: { at: [0.062, 0.415, 0.066], r: [0.066, 0.064, 0.056] } },
  // sporting frames (opt-in, `figure: 'athlete'` and `'athleteMan'`): smoother shoulders, closer sleeves (`sleeve`) and cleaner legs.
  // `athlete` is a woman's proportions with a fuller waist, arms and neck; `athleteMan` a man's with less padding on the shoulders.
  athlete: { pelvis: [0.146, 0.11, 0.106], skirtPelvis: 0.132, waist: [0.143, 0.134, 0.72], ribs: [0.136, 0.154, 0.71], girdle: [0.148, 0.062], trap: [0.04, 0.038], neck: [0.058, 0.05], arm: 0.95, delt: 0.72, sleeve: 0.86, thigh: 1.02, calf: 0.86, glute: 1.02, chest: { at: [0.056, 0.42, 0.05], r: [0.062, 0.054, 0.048] } },
  athleteMan: { pelvis: [0.14, 0.105, 0.1], skirtPelvis: 0.128, waist: [0.147, 0.152, 0.7], ribs: [0.151, 0.175, 0.69], girdle: [0.163, 0.068], trap: [0.048, 0.042], neck: [0.068, 0.058], arm: 1.04, delt: 0.8, sleeve: 0.86, thigh: 1, calf: 0.9, glute: 0.98, chest: { at: [0.07, 0.462, 0.066], r: [0.086, 0.058, 0.044] } },
};
/**
 * `skirt`: no shorts and narrower hips, so nothing stands out past a skirt the game puts on. `tank`: no sleeve standing off the arm.
 * `loose`: a shirt that hangs from the chest and full-length trousers, both standing off the body.
 */
function bodyFields(skirt = false, fig = 'any', tank = false, loose = false) {
  const D = FIG[fig];
  const parts = [
    ell([0, 0.01, -0.006], [skirt ? D.skirtPelvis : D.pelvis[0], D.pelvis[1], D.pelvis[2]]),                       // pelvis
    flat(cone([0, 0.04, 0], [0, 0.25, 0], D.waist[0], D.waist[1]), D.waist[2]),           // waist
    flat(cone([0, 0.3, 0], [0, 0.46, 0], D.ribs[0], D.ribs[1]), D.ribs[2]),           // ribs and chest
    cone([-D.girdle[0], D.sleeve ? 0.542 : 0.555, -0.008], [D.girdle[0], D.sleeve ? 0.542 : 0.555, -0.008], D.girdle[1], D.girdle[1]), // shoulder girdle (set lower on the sporting frames, for a sloping shoulder line)
    cone([0, 0.655, -0.014], [-0.12, 0.585, -0.014], ...D.trap), cone([0, 0.655, -0.014], [0.12, 0.585, -0.014], ...D.trap),
  ];
  if (D.chest) for (const s of [-1, 1]) parts.push(ell([s * D.chest.at[0], D.chest.at[1], D.chest.at[2]], D.chest.r));
  if (loose) { const top = D.ribs[1] + 0.004, deep = fig === 'woman' || fig === 'athlete' ? 0.8 : 0.75; parts.push(flat(cone([0, 0.1, 0.002], [0, 0.45, 0.002], Math.max(0.15, top - 0.026), top), deep)); }
  const core = blend(0.045, ...parts);
  const neck = cone([0, 0.58, -0.008], [0, 0.755, 0.004], ...D.neck);
  const trunk = blend(0.025, core, neck);
  const arm = (s) => {
    const d = BIND.armDir(s), S = [s * BIND.shoulder, BIND.shoulderY, 0], E = along(S, d, BIND.upperArm), H = along(E, d, BIND.foreArm), a = D.arm, q = D.delt;
    const flesh = blend(0.028,
      cone(S, E, 0.066 * a, 0.043 * a), ell(along(S, d, 0.045), [0.068 * q, 0.072 * q, 0.068 * q]), cone(along(S, d, 0.12), along(S, d, 0.24), 0.053 * a, 0.045 * a),
      cone(E, H, 0.047 * a, 0.031 * (0.5 + 0.5 * a)), cone(along(E, d, 0.05), along(E, d, 0.15), 0.054 * a, 0.043 * a));
    const end = loose ? LOOSE.sleeve : SLEEVE;
    const k = D.sleeve ?? 1, tube = cone(along(S, d, D.sleeve ? 0.028 : -0.01), along(S, d, end), 0.076 * (0.35 + 0.65 * a) * k * (D.sleeve ? 0.84 : 1), (loose ? 0.0615 : 0.061) * (0.2 + 0.8 * a) * (0.5 + 0.5 * k));
    const sleeve = (x, y, z) => Math.max(tube(x, y, z), (x - S[0]) * d[0] + (y - S[1]) * d[1] - end);
    return { f: tank ? flesh : (x, y, z) => Math.min(flesh(x, y, z), sleeve(x, y, z)), s: (x, y, z) => (x - S[0]) * d[0] + (y - S[1]) * d[1] };
  };
  const leg = (s) => {
    const x0 = s * BIND.hip, t = D.thigh, c = D.calf, g = D.glute;
    const flesh = blend(0.03,
      cone([x0, -0.01, -0.004], [x0, -0.46, 0], 0.083 * t, 0.052 * (0.5 + 0.5 * c)), cone([x0, -0.09, 0.012], [x0, -0.32, 0.012], 0.068 * t, 0.048 * t),
      ell([s * 0.072, -0.012, -0.038], [0.072 * g, 0.092 * g, 0.068 * g]),
      cone([x0, -0.46, 0], [x0, -0.92, 0], 0.054 * (0.5 + 0.5 * c), 0.035 * (0.5 + 0.5 * c)), ell([x0, -0.585, -0.016], [0.056 * c, 0.115, 0.058 * c]));
    const tube = cone([x0 * 0.86, 0.02, -0.004], [x0 * 1.04, -HEM, 0], 0.087, 0.078);
    if (loose) { // trousers: straight from the seat to the shoe, a little room at the knee and over the calf
      const cloth = blend(0.02, flesh, cone([x0 * 0.92, 0.0, -0.006], [x0, -0.46, 0], 0.09 * t, 0.074), cone([x0, -0.46, 0], [x0, -0.94, -0.006], 0.074, 0.06));
      return (x, y, z) => Math.min(flesh(x, y, z), Math.max(cloth(x, y, z), -LOOSE.hem - y));
    }
    const shorts = (x, y, z) => Math.max(tube(x, y, z), -HEM - y);
    return skirt ? flesh : (x, y, z) => Math.min(flesh(x, y, z), shorts(x, y, z));
  };
  return { trunk, armR: arm(-1), armL: arm(1), legR: leg(-1), legL: leg(1) };
}

// the bones, in the order the rig poses them. The two shoulder bones (v0.26) turn half as far as the upper arm does from the trunk, so the
// round of the shoulder keeps its volume when an arm is raised or crosses the chest. They come last: a game may read the others by index.
export const BONES = ['pelvis', 'chest', 'upperArmR', 'foreArmR', 'upperArmL', 'foreArmL', 'thighR', 'shinR', 'thighL', 'shinL', 'shoulderR', 'shoulderL'];
const B = Object.fromEntries(BONES.map((b, i) => [b, i]));

/**
 * Even the skin weights out across the shoulders (v0.27): each vertex there takes some of its neighbours' weights, a few times over, so a
 * raised arm bends the surface over a span of about 4 cm instead of tearing it into teeth between one vertex and the next.
 */
function smoothShoulders(g, weights, h) {
  const P = g.attributes.position, idx = g.index.array, n = BONES.length;
  const near = (i) => Math.hypot(Math.abs(P.getX(i)) - BIND.shoulder, P.getY(i) - BIND.shoulderY) < 0.17;
  const next = new Map();
  for (let t = 0; t < idx.length; t += 3) for (let k = 0; k < 3; k++) {
    const a = idx[t + k], b = idx[t + ((k + 1) % 3)];
    for (const [u, v] of [[a, b], [b, a]]) if (near(u)) { if (!next.has(u)) next.set(u, new Set()); next.get(u).add(v); }
  }
  const passes = Math.round((0.04 / h) ** 2 * 2), sum = new Float32Array(n);
  for (let pass = 0; pass < passes; pass++) {
    const was = weights.slice();
    for (const [i, around] of next) {
      sum.fill(0);
      for (const j of around) for (let b = 0; b < n; b++) sum[b] += was[j * n + b];
      for (let b = 0; b < n; b++) weights[i * n + b] = 0.5 * was[i * n + b] + (0.5 * sum[b]) / around.size;
    }
  }
}

function makeBody(h, skirt, fig = 'any', tank = false, loose = false, snap = false) {
  const F = bodyFields(skirt, fig, tank, loose);
  // left and right never blend into each other, only into the trunk
  const whole = (x, y, z) => {
    const c = F.trunk(x, y, z);
    const legs = Math.min(smin(c, F.legR(x, y, z), 0.03), smin(c, F.legL(x, y, z), 0.03));
    return Math.min(legs, smin(c, F.armR.f(x, y, z), 0.03), smin(c, F.armL.f(x, y, z), 0.03));
  };
  const g = meshField(whole, [-0.76, -0.985, -0.17], [0.76, 0.84, 0.17], h, snap);
  const P = g.attributes.position, N = g.attributes.normal, count = P.count;
  const skinI = new Uint16Array(count * 4), skinW = new Float32Array(count * 4), paint = new Float32Array(count * 4), ao = new Float32Array(count);
  const weights = new Float32Array(count * BONES.length);
  for (let i = 0; i < count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i), side = x < 0 ? 'R' : 'L';
    const dc = F.trunk(x, y, z), arm = F['arm' + side], da = arm.f(x, y, z), dl = F['leg' + side](x, y, z);
    const w = new Float32Array(BONES.length);
    const s = arm.s(x, y, z);
    const isArm = da < dc && da < dl;
    const wa = ramp(-0.05, 0.14, s) * (isArm ? 1 : clamp01(1 - (da - dc) / 0.03));
    const wf = ramp(BIND.upperArm - 0.05, BIND.upperArm + 0.05, s);
    // from trunk to arm by way of the half-turned shoulder bone: trunk and arm are never blended straight across
    const full = Math.max(0, 2 * wa - 1);
    w[B['upperArm' + side]] = full * (1 - wf); w[B['foreArm' + side]] = full * wf; w[B['shoulder' + side]] = 1 - Math.abs(2 * wa - 1);
    const low = -y;
    const wl = (1 - wa) * ramp(-0.05, 0.1, low) * ramp(0.004, 0.06, Math.abs(x));
    const ws = ramp(BIND.thigh - 0.05, BIND.thigh + 0.05, low);
    w[B['thigh' + side]] = wl * (1 - ws); w[B['shin' + side]] = wl * ws;
    const rest = Math.max(0, 1 - 2 * wa - wl), wc = ramp(0.01, 0.24, y);
    w[B.chest] = rest * wc; w[B.pelvis] = rest * (1 - wc);
    weights.set(w, i * BONES.length);
    // what the kit is painted from: along the arm, the trunk's shirt field (below zero is shirt), height for shorts and socks, arm or not
    let neckline = Math.min(y - 0.628 + z * 0.22, 0.084 - Math.hypot(x, z + 0.006));
    if (fig === 'woman') neckline = Math.max(y - 0.6, z > 0 ? y - (0.532 + 5.2 * x * x) : y - (0.592 + 1.5 * x * x));   // a scoop in front, higher at the back
    if (tank && y > 0.3) neckline = Math.max(neckline, Math.abs(x) - (z > -0.01 ? 0.112 : 0.088) - 0.62 * Math.max(0, 0.54 - y) - (z > -0.01 ? 0 : 1.1 * Math.max(0, 0.5 - y)));   // armholes, cut in at the shoulder blades
    // under a tank the round of the shoulder is bare, so the arm's paint starts before the trunk's ends
    paint.set([isArm ? (tank ? s + 1 : s) : -0.2, isArm ? -0.1 : Math.max(WAIST - y, neckline), isArm ? 1 : y, isArm ? 1 : 0], i * 4);
    // baked shade where the body closes on itself (armpits, under the chin, between the legs)
    let occ = 0;
    for (const [r, k] of [[0.025, 0.6], [0.06, 0.4]]) occ += k * clamp01(1 - whole(x + N.getX(i) * r, y + N.getY(i) * r, z + N.getZ(i) * r) / r);
    ao[i] = 1 - 0.55 * occ;
  }
  smoothShoulders(g, weights, h);
  for (let i = 0; i < count; i++) {
    const w = weights.subarray(i * BONES.length, (i + 1) * BONES.length);
    const best = [...w.keys()].sort((a, b) => w[b] - w[a]).slice(0, 4), sum = best.reduce((t, b) => t + w[b], 0) || 1;
    best.forEach((b, k) => { skinI[i * 4 + k] = b; skinW[i * 4 + k] = w[b] / sum; });
  }
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinI, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinW, 4));
  g.setAttribute('paint', new THREE.Float32BufferAttribute(paint, 4));
  g.setAttribute('shade', new THREE.Float32BufferAttribute(ao, 1));
  return g;
}

const headField = () => blend(0.028,
  ell([0, 0.012, -0.008], [0.112, 0.124, 0.122]),
  ell([0, -0.018, 0.022], [0.096, 0.11, 0.092]),
  cone([-0.052, -0.058, 0.028], [-0.008, -0.096, 0.074], 0.038, 0.027), cone([0.052, -0.058, 0.028], [0.008, -0.096, 0.074], 0.038, 0.027),
  cone([0, 0.01, 0.11], [0, -0.028, 0.126], 0.009, 0.015),
  ell([-0.11, -0.008, -0.006], [0.014, 0.03, 0.022]), ell([0.11, -0.008, -0.006], [0.014, 0.03, 0.022]));

/** v0.22 the sculpted head (`setKit({ face: 'sculpted' })`): brow ridge, sockets with eyeballs, cheekbones, a bridge and nostrils, lips, a chin and shaped ears. */
export const EYE = { x: 0.0405, y: 0.008 }, MOUTH_Y = -0.064;
// `j` scales the jaw and chin, `n` the nose, `ridge` is the brow ridge; the sporting frames push the two apart
const sculptField = (woman, j = woman ? 0.86 : 1, n = woman ? 0.86 : 1, ridge = woman ? 0.0105 : 0.0135) => {
  const two = (f) => [f(-1), f(1)];
  const skull = blend(0.03,
    ell([0, 0.02, -0.012], [0.109, 0.122, 0.121]), ell([0, -0.02, 0.018], [0.091, 0.106, 0.088]),
    ...two((s) => cone([s * 0.056 * j, -0.05, 0.02], [s * 0.017 * j, -0.098, 0.07], 0.034, 0.024 * j)), ell([0, -0.1, 0.076], [0.026 * j, 0.019, 0.02]));
  const detail = blend(0.014, skull,
    ...two((s) => ell([s * 0.05, -0.02, 0.071], [0.03, 0.024, 0.02])),                         // cheekbones
    ...two((s) => cone([s * 0.018, 0.031, 0.097], [s * 0.056, 0.031, 0.078], ridge, 0.011)), // brow ridge
    cone([0, 0.022, 0.099], [0, -0.024, 0.1235], 0.0085 * n, 0.0125 * n),                          // bridge to tip
    ell([0, MOUTH_Y, 0.093], [0.027, 0.013, 0.0145]));                                              // the lips' mound
  const wings = blend(0.007, detail, ...two((s) => ell([s * 0.0115 * n, -0.0315, 0.1125], [0.0082 * n, 0.0068, 0.0095])));
  const sockets = two((s) => ell([s * EYE.x, EYE.y, 0.116], [0.022, 0.0125, 0.016])), balls = two((s) => ell([s * EYE.x, EYE.y, 0.0775], [0.0215, 0.0215, 0.0215]));
  const ears = two((s) => blend(0.006, ell([s * 0.111, -0.006, -0.01], [0.0115, 0.031, 0.02]), ell([s * 0.106, -0.03, -0.002], [0.009, 0.012, 0.012])));
  const conch = two((s) => ell([s * 0.123, -0.003, -0.004], [0.0085, 0.017, 0.0105]));
  return (x, y, z) => {
    const i = x < 0 ? 0 : 1;
    let d = -smin(-wings(x, y, z), sockets[i](x, y, z), 0.012);     // cut the sockets, softly
    d = Math.min(d, balls[i](x, y, z));
    return smin(d, Math.max(ears[i](x, y, z), -conch[i](x, y, z)), 0.008);
  };
};

/** A cap that follows the head: a deep crown and a curved peak. The figure's own frame: the head group's origin. */
export function capParts() {
  const crown = new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.5);
  const P = crown.attributes.position;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i), front = Math.max(0, z);
    P.setXYZ(i, x * 0.1305, 0.05 + Math.pow(y, 0.86) * (0.112 + 0.012 * front) - 0.09 * 0.127 * z * (1 - y), z * 0.1455 - 0.006);
  }
  crown.computeVertexNormals();
  // the peak: a curved sheet with a top and an underside
  const NU = 16, NV = 6, pos = [], idx = [];
  for (const under of [0, 1]) for (let v = 0; v <= NV; v++) for (let u = 0; u <= NU; u++) {
    const a = (u / NU - 0.5) * 2, t = v / NV, ang = a * 0.98, out = 0.076 * Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(a), 2.4)));
    pos.push(Math.sin(ang) * (0.131 + out * t * 0.35), 0.0475 - 0.009 * a * a - t * (0.012 + 0.012 * a * a) - under * 0.005 * (1 - 0.6 * t), Math.cos(ang) * 0.139 - 0.005 + out * t);
  }
  const row = NU + 1, size = row * (NV + 1);
  for (const o of [0, size]) for (let v = 0; v < NV; v++) for (let u = 0; u < NU; u++) { const a = o + v * row + u, b = a + 1, c = a + row, d = c + 1; if (o) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d); }
  for (let u = 0; u < NU; u++) { const a = NV * row + u, b = a + 1, c = a + size, d = b + size; idx.push(a, c, b, b, c, d); }
  const peak = new THREE.BufferGeometry(); peak.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); peak.setIndex(idx); peak.computeVertexNormals();
  return { crown, peak };
}

function hairField() {
  const top = blend(0.03, ell([0, 0.026, -0.012], [0.121, 0.126, 0.13]), ell([0.012, 0.082, 0.028], [0.094, 0.056, 0.092]));
  // the hairline: high on the forehead, down to the nape at the back, around the ears
  return (x, y, z) => Math.max(top(x, y, z), (0.004 + 0.56 * z + 0.9 * Math.max(0, Math.abs(x) - 0.098) - y) * 0.85);
}

const handField = () => {
  const fingers = [0, 1, 2, 3].map((i) => {
    const x = -0.033 + i * 0.022, k = i === 1 || i === 2 ? 1.08 : 0.95;
    return blend(0.006, cone([x, 0.045, 0.008], [x, 0.092 * k, 0.038], 0.0135, 0.0125), cone([x, 0.092 * k, 0.038], [x, 0.082, 0.062 * k], 0.0125, 0.011));
  });
  return blend(0.012, ell([0, 0.026, 0], [0.047, 0.05, 0.03]), cone([0, -0.02, 0], [0, 0.02, 0], 0.027, 0.033),
    (x, y, z) => Math.min(...fingers.map((f) => f(x, y, z))), cone([0.036, 0.012, 0.014], [0.042, 0.062, 0.052], 0.018, 0.012));
};

const shoeField = () => {
  const upper = blend(0.03, cone([0, -0.012, -0.075], [0, -0.022, 0.095], 0.056, 0.048), cone([0, 0.0, -0.038], [0, 0.052, -0.032], 0.052, 0.044));
  const sole = flat(cone([0, -0.038, -0.072], [0, -0.038, 0.102], 0.063, 0.057), 1);
  const slab = (x, y, z) => Math.max(sole(x, y, z), y + 0.026, -0.052 - y);
  return (x, y, z) => Math.min(Math.max(upper(x, y, z), -0.045 - y), slab(x, y, z));
};

/** The name of a body: `fig` 'man', 'woman' or 'any', in a skirt (no shorts shape) or not, sleeveless or not; or in the loose fit, which has a shirt and trousers of its own. */
export const bodyPart = (fig, skirt, tank, loose = false) => (loose ? `${fig}Loose` : fig === 'any' ? (skirt ? 'skirtBody' : 'body') : `${fig}${skirt ? 'Skirt' : ''}${tank ? 'Tank' : ''}`);
const LITE = 0.027;   // the cell of a lite body (v0.27; 0.033 before, which left limbs about eight facets round)
const cache = new Map();
const cached = (key, make) => { if (!cache.has(key)) cache.set(key, make()); return cache.get(key).clone(); };
/** Geometry for one part. `lite` is the coarser mesh a lite or minimal figure draws. */
export const smoothGeometry = (part, lite = false) => cached(`${part}${lite ? '-lite' : ''}`, () => ({
  body: () => makeBody(lite ? LITE : 0.019, false, 'any', false, false, lite),
  skirtBody: () => makeBody(lite ? LITE : 0.019, true, 'any', false, false, lite),
  ...Object.fromEntries(['man', 'woman', 'athlete', 'athleteMan'].flatMap((fig) => [0, 1].flatMap((skirt) => [0, 1].map((tank) => [bodyPart(fig, skirt, tank), () => makeBody(lite ? LITE : 0.019, !!skirt, fig, !!tank, false, lite)])))),
  ...Object.fromEntries(['any', 'man', 'woman', 'athlete', 'athleteMan'].map((fig) => [bodyPart(fig, false, false, true), () => makeBody(lite ? LITE : 0.019, false, fig, false, true, lite)])),
  head: () => meshField(headField(), [-0.14, -0.14, -0.15], [0.14, 0.15, 0.15], lite ? 0.019 : 0.013, lite),
  face: () => meshField(sculptField(false), [-0.14, -0.14, -0.15], [0.14, 0.16, 0.15], lite ? 0.016 : 0.0088),
  faceWoman: () => meshField(sculptField(true), [-0.14, -0.14, -0.15], [0.14, 0.16, 0.15], lite ? 0.016 : 0.0088),
  faceAthlete: () => meshField(sculptField(true, 0.7, 0.72, 0.008), [-0.14, -0.14, -0.15], [0.14, 0.16, 0.15], lite ? 0.016 : 0.0088),
  faceAthleteMan: () => meshField(sculptField(false, 1.2, 1.12, 0.0165), [-0.14, -0.14, -0.15], [0.14, 0.16, 0.15], lite ? 0.016 : 0.0088),
  hair: () => meshField(hairField(), [-0.15, -0.11, -0.16], [0.15, 0.17, 0.15], lite ? 0.019 : 0.013),
  hand: () => meshField(handField(), [-0.07, -0.06, -0.045], [0.075, 0.13, 0.085], lite ? 0.012 : 0.009, lite),
  shoe: () => meshField(shoeField(), [-0.08, -0.065, -0.15], [0.08, 0.11, 0.17], lite ? 0.018 : 0.012, lite),
}[part]()));

/**
 * The kit, painted in the shader from the bind pose so hems stay sharp however coarse the mesh. `u` holds live colours, sleeve and leg
 * lengths and the two text textures; `light` adds the rig's soft light and rim.
 */
export function paintBody(mat, u, light) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 paint; attribute float shade; varying vec4 vPaint; varying float vShade; varying vec3 vBind; varying vec3 vBindN;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vPaint = paint; vShade = shade; vBind = position; vBindN = normal;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec4 vPaint; varying float vShade; varying vec3 vBind; varying vec3 vBindN;
        uniform vec3 uShirt, uPants, uSkin, uTrim; uniform float uSleeve, uHem, uBand, uSkirt, uHasBack, uHasMark, uDesign, uNeck, uSock, uSeams, uLoose; uniform sampler2D uBack, uMark;
        float rimKeep = 1.0;   // how much of the rig's rim light this pixel takes`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        {
          float armS = vPaint.x > 0.8 ? vPaint.x - 1.0 : vPaint.x;
          float shirtF = vPaint.w > 0.5 ? vPaint.x - uSleeve : vPaint.y;
          float legY = vPaint.z;
          float shortsF = max(legY - ${WAIST.toFixed(3)}, -uHem - legY);
          vec3 c = uSkin;
          if (uBand > 0.5 && vPaint.w > 0.5 && (armS > 0.655 && armS < 0.715)) c = abs(armS - 0.685) < 0.006 ? uTrim * 0.72 : uTrim;   // wristbands
          if (legY < uSock) c = uDesign > 0.5 && abs(legY - uSock + 0.026) < 0.0065 ? uTrim : vec3(0.86);
          if (shortsF < 0.0) {
            c = uPants;
            if (uLoose > 0.5) rimKeep = 0.3;                                                 // cloth over the whole leg: a full rim turns dark trousers grey below the knee
            if (legY > 0.052) c = uLoose > 0.5 ? (vBind.z > 0.0 && abs(vBind.x) < 0.021 ? vec3(0.62) : vec3(0.05, 0.045, 0.04)) : uPants * 0.78;   // waistband, or a belt and its buckle
            else if (uLoose > 0.5) { if (abs(vBind.x) < 0.0035 && vBind.z > 0.0 && legY > -0.05) c = uPants * 0.6; }   // the fly
            else if (abs(vBind.z) < 0.014 && abs(vBind.x) > 0.15) c = uTrim;                 // side stripe
            if (uDesign > 0.5 && legY < 0.05) {
              if (legY < -uHem + 0.012) c = mix(uPants, uTrim, 0.75);                         // piping at the hem
              else if (vBind.z > 0.0 && abs(abs(vBind.x) - 0.118 - (0.04 + legY) * 0.35) < 0.004 && legY > -0.12) c = uPants * 0.6;   // pocket
            }
          }
          if (uSkirt > 0.5 && vPaint.w < 0.5 && legY > -0.03 && legY < ${(WAIST + 0.02).toFixed(3)}) c = uShirt;   // the top reaches the skirt
          if (shirtF < 0.0) {
            c = uShirt;
            float bx = vBind.x, by = vBind.y, bf = step(0.0, vBind.z), body = step(vPaint.w, 0.5);
            // the shirt's design: 1 chest hoop, 2 yoke, 3 slash, 4 pinstripes, 5 fade to the trim, 6 colour block
            vec3 deep = mix(uShirt * 0.62, uTrim, 0.35);
            if (uDesign > 0.5 && body > 0.5) {
              if (uDesign < 1.5) { if (abs(by - 0.335) < 0.026) c = uTrim; else if (abs(by - 0.335) < 0.038) c = uShirt * 0.7; }
              else if (uDesign < 2.5) { if (by > 0.5 + 0.35 * abs(bx)) c = deep; }
              else if (uDesign < 3.5) { float d = by - 0.3 - bx * 0.95; if (abs(d) < 0.03) c = uTrim; else if (abs(d + 0.052) < 0.009) c = uTrim; }
              else if (uDesign < 4.5) { if (abs(fract(bx * 26.0) - 0.5) < 0.09) c = mix(uShirt, uTrim, 0.55); }
              else if (uDesign < 5.5) c = mix(uTrim, uShirt, smoothstep(0.1, 0.36, by));
              else if (by < 0.27 + 0.5 * abs(bx)) c = deep;
            }
            if (uDesign > 1.5 && uDesign < 2.5 && body < 0.5) c = deep;                         // the yoke runs on over the sleeves
            if (uSeams > 0.5 && body > 0.5 && by > 0.1) {                                       // shaped seams from armhole to waist, and one at the waist
              float line = 0.062 + 0.052 * smoothstep(0.24, 0.5, by) * smoothstep(0.6, 0.4, by);
              if (abs(abs(bx) - line) < 0.0032) c *= 0.74;
            }
            if (uNeck > 0.5 && body > 0.5 && bf > 0.5) {                                        // a polo's placket and its buttons
              if (abs(bx) < 0.017 && by > 0.505) c = mix(uShirt, uTrim, 0.8);
              if (length(vec2(bx, by - 0.53)) < 0.0055 || length(vec2(bx, by - 0.57)) < 0.0055) c = vec3(0.95);
            }
            if (vPaint.w > 0.5 ? shirtF > -0.022 : (shirtF > (uNeck > 0.5 ? -0.03 : -0.013) && vBind.y > 0.3)) c = uTrim;   // cuff, collar and armhole
            else if (vPaint.w < 0.5 && uSeams < 0.5 && uLoose < 0.5 && abs(vBind.z + 0.004) < 0.017 && abs(vBind.x) > 0.1 && vBind.y < 0.42) c = uTrim; // side panel
            if (uHasMark > 0.5 && vBindN.z > 0.3 && abs(vBind.x) < 0.11 && abs(vBind.y - 0.44) < 0.032) {
              vec4 t = texture2D(uMark, vec2(vBind.x / 0.22 + 0.5, (vBind.y - 0.408) / 0.064)); c = mix(c, t.rgb, t.a);
            }
            if (uHasBack > 0.5 && vBindN.z < -0.3 && abs(vBind.x) < 0.12 && abs(vBind.y - 0.4) < 0.12) {
              vec4 t = texture2D(uBack, vec2(0.5 - vBind.x / 0.24, (vBind.y - 0.28) / 0.24)); c = mix(c, t.rgb, t.a);
            }
          }
          diffuseColor.rgb = c * vShade;
        }`);
    light(sh);
    sh.fragmentShader = sh.fragmentShader.replace('* rimF *', '* rimF * rimKeep *');
  };
  mat.customProgramCacheKey = () => 'smooth-body-3';
  return mat;
}

/** A shoe in two colours: the sole below, the upper above, with a flash of trim. */
export function paintShoe(mat, u, light) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBind;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBind = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBind; uniform vec3 uTrim;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        if (vBind.y < -0.026) diffuseColor.rgb = vBind.y < -0.042 ? vec3(0.12) : vec3(0.82);
        else if (abs(vBind.y + 0.004 - vBind.z * 0.22) < 0.008 && vBind.z < 0.05 && abs(vBind.x) > 0.03) diffuseColor.rgb = uTrim;`);
    light(sh);
  };
  mat.customProgramCacheKey = () => 'smooth-shoe';
  return mat;
}

/**
 * The sculpted head's face, painted on the surface from the bind pose, so nothing floats off the head and every edge is sharp at any distance.
 * `u`: uBrow (tilt, lift), uLid (how open the eyes are, 0 to 1.2), uSmile (-1 to 1), uOpen (mouth, 0 to 1), uHairC, uBrowC, uIris, uStubble, uWoman.
 */
export function paintFace(mat, u, light) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBind;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBind = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vBind; uniform vec2 uBrow; uniform float uLid, uSmile, uOpen, uStubble, uWoman, uSport; uniform vec3 uHairC, uBrowC, uIris;
        float pixelW = 1e-3;   // the size of a pixel on the head, set once: a derivative of each shape would spike at its corners
        float cover(float d) { float w = pixelW; return 1.0 - smoothstep(-0.7 * w, 0.7 * w, d); }   // 1 inside (d < 0), one pixel of blur`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        {
          pixelW = clamp(0.5 * length(fwidth(vBind)), 1e-4, 0.02);
          vec3 skin = diffuseColor.rgb, c = skin;
          float ax = abs(vBind.x), y = vBind.y, z = vBind.z, front = smoothstep(0.03, 0.055, z);
          // warmth on the cheeks, nose and ears, and a beard shadow
          c = mix(c, skin * vec3(1.12, 0.86, 0.83), 0.3 * front * exp(-(pow(ax - 0.054, 2.0) + pow(y + 0.03, 2.0)) / 0.0005));
          c = mix(c, skin * vec3(1.05, 0.84, 0.8), 0.4 * max(front * exp(-(ax * ax + pow(y + 0.024, 2.0)) / 0.00022), smoothstep(0.108, 0.116, ax)));
          c = mix(c, mix(skin, uHairC, 0.42), uStubble * smoothstep(-0.028, -0.055, y + 0.35 * max(0.0, 0.03 - z)) * smoothstep(-0.02, 0.03, z));
          // hair at the temples, in front of the ear
          c = mix(c, uHairC, cover(max(max(abs(z - 0.017 + 0.1 * (y - 0.03)) - 0.0115, (uWoman > 0.5 ? 0.012 : -0.014) - y - 0.35 * (z - 0.017)), 0.07 - ax)));
          c = mix(c, uHairC, cover(0.001 + 0.56 * z + 0.9 * max(0.0, ax - 0.098) - y));   // the scalp under the hair, so its edge never shows skin through
          // the eye: an almond between two lids; closing brings the upper lid down
          vec2 e = vec2(ax - ${EYE.x.toFixed(4)}, y - ${EYE.y.toFixed(4)}); float side = sign(vBind.x);
          float k = clamp(e.x / 0.0205, -1.0, 1.0), slant = 0.0014 * k, arch = 1.0 - k * k;
          float her = uSport * step(0.5, uWoman), him = uSport - her;
          float top = 0.0118 * (1.0 + 0.22 * her - 0.14 * him) * uLid * pow(arch, 0.7) + slant - 0.004 * (1.0 - min(uLid, 1.0)) * arch, low = -0.0072 * pow(arch, 0.85) + slant;
          top = max(top, low);
          float eyeD = max(max(e.y - top, low - e.y), abs(e.x) - 0.0205);
          float lidZone = cover(max(max(e.y - top - 0.0068 * pow(arch, 0.6), low - e.y), abs(e.x) - 0.0215)) * front;
          c = mix(c, skin * vec3(0.8, 0.72, 0.7), 0.75 * lidZone);                                                 // the lid, a shade darker
          vec3 white = vec3(0.87, 0.86, 0.84) * (0.72 + 0.28 * smoothstep(0.0, 0.007, top - e.y));                      // the lid's shadow on the eyeball
          vec2 g = e - vec2(-0.001, 0.0016); float ir = length(g);
          vec3 iris = mix(uIris * 1.5, uIris * 0.55, smoothstep(0.004, 0.0092, ir));
          vec3 eye = mix(white, iris, cover(ir - 0.0094)); eye = mix(eye, vec3(0.012), cover(ir - 0.0046));
          eye = mix(eye, vec3(1.0), cover(length(vec2(g.x * side, g.y) - vec2(0.0032, 0.0038)) - 0.0021));
          c = mix(c, eye, cover(eyeD) * front);
          float lash = max(abs(e.y - top - 0.0006) - ((uWoman > 0.5 ? 0.0019 : 0.0013) + 0.0004 * her - 0.0006 * him) * (0.6 + 0.4 * k + 0.15 * her * max(k, 0.0)), abs(e.x) - (uWoman > 0.5 ? 0.0225 : 0.0208) - 0.0008 * her);
          c = mix(c, uBrowC * 0.45, cover(lash) * front);
          c = mix(c, skin * vec3(0.7, 0.55, 0.52), 0.6 * cover(max(abs(e.y - low + 0.0004) - 0.0006, abs(e.x) - 0.018)) * front);
          // brows: thick by the nose, thin at the temple
          float bx = (ax - 0.042) / 0.0245, by = y - 0.0355 - uBrow.y - (bx * 0.0245) * -uBrow.x - (0.0042 + 0.0032 * her - 0.0034 * him) * (1.0 - bx * bx) - 0.003 * her + 0.0022 * him;
          float thick = ((uWoman > 0.5 ? 0.0024 : 0.0037) - 0.0005 * her + 0.0014 * him) * (1.0 - 0.45 * bx) * smoothstep(1.02, 0.7, abs(bx));
          c = mix(c, uBrowC, 0.94 * cover(max(abs(by) - thick, abs(bx) - 1.0)) * front);
          // nostrils
          c = mix(c, skin * mix(vec3(0.3), vec3(0.55, 0.38, 0.34), uSport), mix(0.8, 0.6, uSport) * cover(length((vec2(ax, y) - vec2(0.0085, -0.0365)) / vec2(1.25, 0.75)) - 0.0028) * front);
          // the mouth: lips along a curve, parted by uOpen over teeth
          float half_ = 0.0245 + 0.0095 * max(uSmile, 0.0) + 0.002 * uOpen, m = clamp(vBind.x / half_, -1.0, 1.0), ma = 1.0 - m * m;
          float line = ${MOUTH_Y.toFixed(3)} + 0.0125 * uSmile * (m * m - 0.35), gapUp = 0.0045 * uOpen * pow(ma, 0.6), gapLow = 0.0155 * uOpen * pow(ma, 0.6), my = y - line;
          float bow = 0.0048 * (1.0 + 0.45 * her - 0.3 * him) * pow(ma, 0.75) * (1.0 - 0.28 * exp(-m * m * 60.0)) * (1.0 - 0.25 * max(uSmile, 0.0)), under_ = 0.0062 * (1.0 + 0.4 * her - 0.3 * him) * pow(ma, 0.8) * (1.0 - 0.25 * max(uSmile, 0.0));
          vec3 lip = mix(skin * vec3(0.86, 0.56, 0.53), vec3(0.62, 0.16, 0.18), uWoman > 0.5 ? 0.45 + 0.3 * her : 0.06 * (1.0 - him));
          c = mix(c, skin * vec3(1.14, 0.8, 0.8), 0.38 * her * front * exp(-(pow(ax - 0.056, 2.0) + pow(y + 0.028, 2.0)) / 0.00045));  // colour in her cheeks
          c = mix(c, mix(skin, uHairC, 0.3), 0.55 * him * smoothstep(-0.034, -0.062, y) * front);                                             // a shaved jaw
          float inside = max(max(my - gapUp, -my - gapLow), abs(vBind.x) - half_);
          c = mix(c, lip, 0.85 * cover(max(max(my - gapUp - bow, -my - gapLow - under_), abs(vBind.x) - half_)) * front);
          c = mix(c, skin * 0.8, 0.5 * cover(max(abs(my + gapLow + under_ + 0.0035) - 0.0012, abs(vBind.x) - half_ * 0.5)) * front);  // the shade under the lower lip
          if (uOpen > 0.03) { vec3 in_ = mix(vec3(0.12, 0.02, 0.025), vec3(0.86, 0.85, 0.82), cover(-my - gapUp * 0.2 - 0.0052 * min(1.0, uOpen * 2.0)) * smoothstep(1.0, 0.8, abs(m))); c = mix(c, in_, cover(inside) * front); }
          else c = mix(c, skin * vec3(0.32, 0.18, 0.17), cover(max(abs(my) - 0.0009, abs(vBind.x) - half_)) * front);
          diffuseColor.rgb = c;
        }`);
    light(sh);
  };
  mat.customProgramCacheKey = () => 'smooth-face-1';
  return mat;
}
