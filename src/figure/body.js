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
export function meshField(f, lo, hi, h) {
  const n = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / h) + 1);
  const [nx, ny, nz] = n, v = new Float32Array(nx * ny * nz);
  const at = (i, j, k) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) v[at(i, j, k)] = f(lo[0] + i * h, lo[1] + j * h, lo[2] + k * h);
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
    const x = lo[0] + (sx / c) * h, y = lo[1] + (sy / c) * h, z = lo[2] + (sz / c) * h;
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
const along = (o, d, t) => [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t];

/** `skirt`: no shorts and narrower hips, so nothing stands out past a skirt the game puts on. */
function bodyFields(skirt = false) {
  const core = blend(0.045,
    ell([0, 0.01, -0.006], [skirt ? 0.124 : 0.14, 0.105, 0.102]),                       // pelvis
    flat(cone([0, 0.04, 0], [0, 0.25, 0], 0.155, 0.155), 0.7),           // waist
    flat(cone([0, 0.3, 0], [0, 0.46, 0], 0.147, 0.166), 0.69),           // ribs and chest
    cone([-0.158, 0.555, -0.008], [0.158, 0.555, -0.008], 0.072, 0.072), // shoulder girdle
    cone([0, 0.655, -0.014], [-0.12, 0.585, -0.014], 0.042, 0.04), cone([0, 0.655, -0.014], [0.12, 0.585, -0.014], 0.042, 0.04),
  );
  const neck = cone([0, 0.58, -0.008], [0, 0.755, 0.004], 0.064, 0.054);
  const trunk = blend(0.025, core, neck);
  const arm = (s) => {
    const d = BIND.armDir(s), S = [s * BIND.shoulder, BIND.shoulderY, 0], E = along(S, d, BIND.upperArm), H = along(E, d, BIND.foreArm);
    const flesh = blend(0.028,
      cone(S, E, 0.066, 0.043), ell(along(S, d, 0.045), [0.068, 0.072, 0.068]), cone(along(S, d, 0.12), along(S, d, 0.24), 0.053, 0.045),
      cone(E, H, 0.047, 0.031), cone(along(E, d, 0.05), along(E, d, 0.15), 0.054, 0.043));
    const tube = cone(along(S, d, -0.01), along(S, d, SLEEVE), 0.076, 0.061);
    const sleeve = (x, y, z) => Math.max(tube(x, y, z), (x - S[0]) * d[0] + (y - S[1]) * d[1] - SLEEVE);
    return { f: (x, y, z) => Math.min(flesh(x, y, z), sleeve(x, y, z)), s: (x, y, z) => (x - S[0]) * d[0] + (y - S[1]) * d[1] };
  };
  const leg = (s) => {
    const x0 = s * BIND.hip;
    const flesh = blend(0.03,
      cone([x0, -0.01, -0.004], [x0, -0.46, 0], 0.083, 0.052), cone([x0, -0.09, 0.012], [x0, -0.32, 0.012], 0.068, 0.048),
      ell([s * 0.072, -0.012, -0.038], [0.072, 0.092, 0.068]),
      cone([x0, -0.46, 0], [x0, -0.92, 0], 0.054, 0.035), ell([x0, -0.585, -0.016], [0.056, 0.115, 0.058]));
    const tube = cone([x0 * 0.86, 0.02, -0.004], [x0 * 1.04, -HEM, 0], 0.087, 0.078);
    const shorts = (x, y, z) => Math.max(tube(x, y, z), -HEM - y);
    return skirt ? flesh : (x, y, z) => Math.min(flesh(x, y, z), shorts(x, y, z));
  };
  return { trunk, armR: arm(-1), armL: arm(1), legR: leg(-1), legL: leg(1) };
}

// the bones, in the order the rig poses them
export const BONES = ['pelvis', 'chest', 'upperArmR', 'foreArmR', 'upperArmL', 'foreArmL', 'thighR', 'shinR', 'thighL', 'shinL'];
const B = Object.fromEntries(BONES.map((b, i) => [b, i]));

function makeBody(h, skirt) {
  const F = bodyFields(skirt);
  // left and right never blend into each other, only into the trunk
  const whole = (x, y, z) => {
    const c = F.trunk(x, y, z);
    const legs = Math.min(smin(c, F.legR(x, y, z), 0.03), smin(c, F.legL(x, y, z), 0.03));
    return Math.min(legs, smin(c, F.armR.f(x, y, z), 0.03), smin(c, F.armL.f(x, y, z), 0.03));
  };
  const g = meshField(whole, [-0.76, -0.985, -0.17], [0.76, 0.84, 0.17], h);
  const P = g.attributes.position, N = g.attributes.normal, count = P.count;
  const skinI = new Uint16Array(count * 4), skinW = new Float32Array(count * 4), paint = new Float32Array(count * 4), ao = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i), side = x < 0 ? 'R' : 'L';
    const dc = F.trunk(x, y, z), arm = F['arm' + side], da = arm.f(x, y, z), dl = F['leg' + side](x, y, z);
    const w = new Float32Array(BONES.length);
    const s = arm.s(x, y, z);
    const isArm = da < dc && da < dl;
    const wa = ramp(-0.035, 0.075, s) * (isArm ? 1 : clamp01(1 - (da - dc) / 0.03));
    const wf = ramp(BIND.upperArm - 0.05, BIND.upperArm + 0.05, s);
    w[B['upperArm' + side]] = wa * (1 - wf); w[B['foreArm' + side]] = wa * wf;
    const low = -y;
    const wl = (1 - wa) * ramp(-0.05, 0.1, low) * ramp(0.004, 0.06, Math.abs(x));
    const ws = ramp(BIND.thigh - 0.05, BIND.thigh + 0.05, low);
    w[B['thigh' + side]] = wl * (1 - ws); w[B['shin' + side]] = wl * ws;
    const rest = Math.max(0, 1 - wa - wl), wc = ramp(0.01, 0.24, y);
    w[B.chest] = rest * wc; w[B.pelvis] = rest * (1 - wc);
    const best = [...w.keys()].sort((a, b) => w[b] - w[a]).slice(0, 4), sum = best.reduce((t, b) => t + w[b], 0) || 1;
    best.forEach((b, k) => { skinI[i * 4 + k] = b; skinW[i * 4 + k] = w[b] / sum; });
    // what the kit is painted from: along the arm, the trunk's shirt field (below zero is shirt), height for shorts and socks, arm or not
    const neckline = Math.min(y - 0.628 + z * 0.22, 0.084 - Math.hypot(x, z + 0.006));
    paint.set([isArm ? s : -0.2, isArm ? -0.1 : Math.max(WAIST - y, neckline), isArm ? 1 : y, isArm ? 1 : 0], i * 4);
    // baked shade where the body closes on itself (armpits, under the chin, between the legs)
    let occ = 0;
    for (const [r, k] of [[0.025, 0.6], [0.06, 0.4]]) occ += k * clamp01(1 - whole(x + N.getX(i) * r, y + N.getY(i) * r, z + N.getZ(i) * r) / r);
    ao[i] = 1 - 0.55 * occ;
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

const cache = new Map();
const cached = (key, make) => { if (!cache.has(key)) cache.set(key, make()); return cache.get(key).clone(); };
/** Geometry for one part. `lite` is the coarser mesh a lite or minimal figure draws. */
export const smoothGeometry = (part, lite = false) => cached(`${part}${lite ? '-lite' : ''}`, () => ({
  body: () => makeBody(lite ? 0.033 : 0.019, false),
  skirtBody: () => makeBody(lite ? 0.033 : 0.019, true),
  head: () => meshField(headField(), [-0.14, -0.14, -0.15], [0.14, 0.15, 0.15], lite ? 0.019 : 0.013),
  hair: () => meshField(hairField(), [-0.15, -0.11, -0.16], [0.15, 0.17, 0.15], lite ? 0.019 : 0.013),
  hand: () => meshField(handField(), [-0.07, -0.06, -0.045], [0.075, 0.13, 0.085], lite ? 0.013 : 0.009),
  shoe: () => meshField(shoeField(), [-0.08, -0.065, -0.15], [0.08, 0.11, 0.17], lite ? 0.018 : 0.012),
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
        uniform vec3 uShirt, uPants, uSkin, uTrim; uniform float uSleeve, uHem, uBand, uSkirt, uHasBack, uHasMark; uniform sampler2D uBack, uMark;`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        {
          float shirtF = vPaint.w > 0.5 ? vPaint.x - uSleeve : vPaint.y;
          float legY = vPaint.z;
          float shortsF = max(legY - ${WAIST.toFixed(3)}, -uHem - legY);
          vec3 c = uSkin;
          if (uBand > 0.5 && vPaint.w > 0.5 && vPaint.x > 0.67 && vPaint.x < 0.715) c = uTrim;   // wristbands
          if (legY < -0.775) c = vec3(0.86);
          if (shortsF < 0.0) {
            c = uPants;
            if (legY > 0.052) c = uPants * 0.78;                                             // waistband
            else if (abs(vBind.z) < 0.014 && abs(vBind.x) > 0.15) c = uTrim;                 // side stripe
          }
          if (uSkirt > 0.5 && vPaint.w < 0.5 && legY > -0.03 && legY < ${(WAIST + 0.02).toFixed(3)}) c = uShirt;   // the top reaches the skirt
          if (shirtF < 0.0) {
            c = uShirt;
            if (vPaint.w > 0.5 ? shirtF > -0.022 : (shirtF > -0.013 && vBind.y > 0.5)) c = uTrim;   // cuff and collar
            else if (vPaint.w < 0.5 && abs(vBind.z + 0.004) < 0.017 && abs(vBind.x) > 0.1 && vBind.y < 0.42) c = uTrim; // side panel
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
  };
  mat.customProgramCacheKey = () => 'smooth-body';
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
