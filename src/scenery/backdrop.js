// v7.6 backdrop builder: turns a skyline plan (src/scenery/skyline.js) into three.js meshes. Everything is generated from
// primitives, no downloaded art. Towers are one instanced mesh with a window texture that lights up at night.
// Landmarks use fog-free materials that are tinted by hand toward the fog colour (haze), so mountains 300 m away stay
// readable instead of dissolving into the sky.
import * as THREE from 'three';
import { paletteFor } from './skyline.js';
import { cityLayers, hazeBand, rimStrength } from '../render/depth.js';
import { makeTerrain, mound, surfacePoints, TERRAIN_IDS } from './terrain.js';
import { WIDE } from './skyline.js';
import { CITY_STYLES, cityLayout, drawFacade, buildCity } from './cities.js';
import { heroBuilders } from './landmarks.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const R = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }; // tiny deterministic noise
const TAU = Math.PI * 2;
const makeTerrainIds = new Set(TERRAIN_IDS);

export function createBackdrop(plan, { layered = false, paleFar = false } = {}) {
  const group = new THREE.Group();
  const mats = [];
  // v8.14: what the city's shaders share: the haze colour, how much fog sits at the foot of the towers, and the sun for their lit edges.
  const air = { uHaze: { value: new THREE.Color() }, uLowFog: { value: 0.55 }, uSunDir: { value: new THREE.Vector3(1, 0, 0) }, uRim: { value: new THREE.Color(0, 0, 0) } };
  // `aHaze` = (how far this part fades with distance, the height of the building it belongs to); `aEdge` points out past the side edge of a wall.
  const hazed = (mat, key) => {
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, air);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec2 aHaze;\nattribute vec3 aEdge;\nvarying vec2 vHaze;\nvarying vec3 vEdge;\nvarying float vY;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHaze = aHaze;\nvEdge = aEdge;\nvY = position.y;'); // these meshes sit at the origin
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec3 uHaze;\nuniform float uLowFog;\nuniform vec3 uSunDir;\nuniform vec3 uRim;\nvarying vec2 vHaze;\nvarying vec3 vEdge;\nvarying float vY;')
        .replace('#include <opaque_fragment>', `float low = vHaze.y > 0.5 ? 1.0 - smoothstep(0.0, vHaze.y * 0.34, vY) : 0.0;
outgoingLight += uRim * smoothstep(0.72, 0.98, dot(vEdge, uSunDir));
outgoingLight = mix(outgoingLight, uHaze, vHaze.x + (1.0 - vHaze.x) * low * uLowFog);
#include <opaque_fragment>`);
    };
    mat.customProgramCacheKey = () => key;
    return mat;
  };
  const reg = (m, hex, haze) => { mats.push({ m, base: new THREE.Color(hex), haze }); return m; };
  const M = (hex, haze = 0.4, o = {}) => reg(new THREE.MeshLambertMaterial({ color: hex, emissive: 0x000000, fog: false, ...o }), hex, haze);
  const mesh = (geo, mat, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); return o; };
  const box = (w, h, d, mat, x = 0, y = 0, z = 0) => mesh(new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0), mat, x, y, z);
  const cyl = (rt, rb, h, seg, mat, x = 0, y = 0, z = 0) => mesh(new THREE.CylinderGeometry(rt, rb, h, seg).translate(0, h / 2, 0), mat, x, y, z);
  const cone = (r, h, seg, mat, x = 0, y = 0, z = 0) => cyl(0, r, h, seg, mat, x, y, z);
  const dome = (r, mat, x = 0, y = 0, z = 0, sy = 1) => { const o = mesh(new THREE.SphereGeometry(r, 20, 10, 0, TAU, 0, Math.PI / 2), mat, x, y, z); o.scale.y = sy; return o; };
  const grp = (...kids) => { const g = new THREE.Group(); g.add(...kids); return g; };
  const crenels = (g, len, y, z, mat, step = 5, sz = 2) => { for (let x = -len / 2; x <= len / 2; x += step) g.add(box(sz, sz, sz, mat, x, y, z)); };

  // ---------------------------------------------------------------- scenery builders (base at y = 0, centre at x = 0, front faces +z)
  const rock = () => M(0x6a7482, 0.4), snow = () => M(0xf4f7fb, 0.35, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); // pulled toward the camera so a cap on a cone of the same slope never z-fights
  function peaks(n, h, spread) {
    const g = new THREE.Group(), rk = rock(), sn = snow();
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1) - 0.5) * spread + (R(i) - 0.5) * 18, ph = h * (0.62 + 0.38 * R(i + 9)), w = ph * 1.15;
      g.add(cone(w / 2, ph, 9, rk, x, 0, -R(i + 3) * 30));
      g.add(cone(w / 2 * 0.44 * 1.06, ph * 0.44 * 1.02, 9, sn, x, ph * 0.56 - 0.4, -R(i + 3) * 30)); // slightly proud of the rock, not coplanar
    }
    return g;
  }
  function hills(color, n, spread, hMax, pines) {
    const g = new THREE.Group(), mt = M(color, 0.3);
    const hs = [];
    for (let i = 0; i < n; i++) {
      const w = 50 + R(i) * 40, h = hMax * (0.55 + 0.45 * R(i + 5)), x = (i / (n - 1) - 0.5) * spread;
      const o = mesh(new THREE.SphereGeometry(1, 18, 9), mt, x, 0, R(i + 7) * 20);
      o.scale.set(w, h, w * 0.8); g.add(o); hs.push({ x, h, w, z: o.position.z });
    }
    if (pines) {
      const pm = M(0x2f5a3a, 0.3), geo = new THREE.ConeGeometry(1, 1, 5).translate(0, 0.5, 0);
      const inst = new THREE.InstancedMesh(geo, pm, 160), m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3();
      for (let k = 0; k < 160; k++) {
        const hh = hs[k % hs.length], u = (R(k * 3 + 1) * 2 - 1) * 0.85, y = hh.h * Math.sqrt(1 - u * u) * 0.95, s = 5 + R(k + 11) * 5;
        p.set(hh.x + u * hh.w, y - 1, hh.z + 4 + R(k + 2) * 10); sc.set(s * 0.55, s * 1.6, s * 0.55);
        inst.setMatrixAt(k, m.compose(p, q, sc));
      }
      g.add(inst);
    }
    return g;
  }
  function tableMountain(w, h, cap, rockHex = 0x66757f) {
    const g = new THREE.Group();
    g.add(cyl(w * 0.34, w * 0.62, h, 12, M(rockHex, 0.4)));
    g.add(cyl(w * 0.62, w * 0.78, h * 0.18, 12, M(0x4d6a52, 0.4)));
    if (cap) { const c = mesh(new THREE.SphereGeometry(1, 16, 8), M(0xffffff, 0.3, { transparent: true, opacity: 0.85 }), 0, h * 0.97, 0); c.scale.set(w * 0.42, h * 0.06, w * 0.3); g.add(c); }
    return g;
  }
  function broadMountain() {
    const g = tableMountain(150, 95, true, 0x5a7062);
    const pipe = M(0x8a949a, 0.5);
    for (let i = 0; i < 14; i++) g.add(box(3, 22 + R(i) * 12, 4, pipe, (i - 6.5) * 5, 58 + R(i + 2) * 5, 36));
    g.add(cyl(0.8, 1.2, 22, 5, M(0xcfd4d8, 0.4), 12, 95, 0), cone(1.6, 5, 5, M(0xd0453a, 0.2), 12, 115, 0));
    return g;
  }
  function volcano() {
    const g = new THREE.Group();
    g.add(cyl(8, 85, 112, 18, M(0x4d7a48, 0.35)));
    g.add(cyl(6.5, 8.5, 6, 18, M(0x3a5a38, 0.4), 0, 110, 0));
    const f = mesh(new THREE.SphereGeometry(1, 14, 8), M(0x5a8a52, 0.5), -90, 0, 20); f.scale.set(70, 26, 44); g.add(f);
    return g;
  }
  function lighthouse() {
    const w = M(0xf2f0ea, 0.3), red = M(0xc4372e, 0.3), dk = M(0x2c3640, 0.3);
    return grp(cyl(2.6, 3.6, 34, 12, w), cyl(3.45, 3.6, 5, 12, red, 0, 12, 0), cyl(4.4, 4.4, 1.2, 12, dk, 0, 34, 0), cyl(2, 2, 4, 10, M(0x9fd2e8, 0.3), 0, 35.2, 0), cone(3, 4, 10, red, 0, 39.2, 0));
  }
  function spiredCathedral() {
    const st = M(0xb7ad9a, 0.4), roof = M(0x6a7a82, 0.4);
    return grp(box(44, 20, 13, st, 8, 0, 0), box(8, 12, 26, st, 6, 8, 0), box(10, 40, 10, st, -20, 0, 0), cone(7.5, 24, 4, roof, -20, 40, 0), cone(3.5, 14, 4, roof, 12, 20, 0));
  }
  function norman() {
    const st = M(0xa89f8c, 0.4), roof = M(0x7a7266, 0.4), g = new THREE.Group();
    g.add(box(74, 24, 15, st, 0, 0, 0), box(14, 52, 14, st, 0, 0, 0), cone(9, 14, 4, roof, 0, 52, 0));
    for (const x of [-30, 30]) { g.add(box(10, 42, 10, st, x, 0, 4)); g.add(cone(7, 9, 4, roof, x, 42, 4)); }
    return g;
  }
  function castle() {
    const g = new THREE.Group(), st = M(0xa39b8a, 0.4), roof = M(0x6a655a, 0.4);
    const hill = mesh(new THREE.SphereGeometry(1, 20, 9), M(0x4a6b3c, 0.45), 0, 0, 0); hill.scale.set(70, 26, 44); g.add(hill);
    g.add(box(24, 34, 18, st, 0, 22, 0)); crenels(g, 24, 56, 8, st, 4, 2.4);
    for (const x of [-30, 30]) { g.add(cyl(3.4, 3.8, 32, 10, st, x, 20, 6)); g.add(cone(4.6, 10, 10, roof, x, 52, 6)); }
    g.add(box(62, 13, 4, st, 0, 20, 12)); crenels(g, 62, 33, 12, st, 5, 2.2);
    g.add(cyl(3, 3.4, 44, 10, st, 14, 22, -4), cone(4.2, 11, 10, roof, 14, 66, -4));
    return g;
  }
  function fortWall() {
    const g = new THREE.Group(), st = M(0xc9b48c, 0.35), dk = M(0xa8946e, 0.35);
    g.add(box(250, 15, 9, st, 0, 0, 0)); crenels(g, 250, 15, 3.4, dk, 7, 2.6);
    for (const x of [-95, -30, 55, 115]) { g.add(cyl(11, 12.5, 22, 12, st, x, 0, 4)); g.add(cyl(11.5, 11.5, 2, 12, dk, x, 22, 4)); }
    g.add(box(10, 18, 8, M(0xf0ece0, 0.3), 10, 15, 0), cone(6.5, 7, 4, M(0xb5483a, 0.3), 10, 33, 0)); // white church tower inside the walls
    return g;
  }
  function seaStrip(water = 0x3d8fa0, surf = true) {
    const g = new THREE.Group();
    g.add(box(380, 0.5, 120, M(water, 0.35), 0, 0.4, 30));
    if (surf) g.add(box(380, 0.6, 3.5, M(0xf4f8fa, 0.3), 0, 0.5, -32)); // surf line
    g.add(box(380, 12, 1, M(water, 0.3), 0, 0, -60)); // the horizon, so the sea still shows above low stands
    return g;
  }

  // ---------------------------------------------------------------- v7.7 scenery
  function desertRidge() {
    const g = new THREE.Group(), tones = [M(0xb08a5e, 0.35), M(0x93704a, 0.35), M(0xc29c6c, 0.35)];
    for (let i = 0; i < 16; i++) {
      const x = (i / 15 - 0.5) * 330 + (R(i) - 0.5) * 14, h = 34 + R(i + 6) * 46, w = h * (1.5 + R(i + 2) * 0.8);
      const o = cone(w / 2, h, 6, tones[i % 3], x, 0, -R(i + 3) * 34);
      o.rotation.y = R(i + 12) * 3; g.add(o);
      if (i % 4 === 1) g.add(cyl(w * 0.22, w * 0.34, h * 0.8, 7, tones[(i + 1) % 3], x + w * 0.5, 0, -R(i + 5) * 20)); // flat-topped mesa
    }
    g.add(box(120, 26, 40, tones[1], -128, 0, 8), box(70, 18, 30, tones[0], -190, 0, 4)); // the low headland
    return g;
  }
  function teaTerraces() {
    const g = new THREE.Group(), greens = [M(0x4e8c3c, 0.35), M(0x65a84e, 0.35)];
    const trees = M(0x2d5a32, 0.35);
    for (let i = 0; i < 7; i++) {
      const cx = (i / 6 - 0.5) * 300 + (R(i) - 0.5) * 20, w = 46 + R(i + 4) * 26, z = -R(i + 8) * 30;
      for (let k = 0; k < 5; k++) g.add(cyl(w * (1 - k * 0.17) * 0.9, w * (1 - k * 0.17), 6, 22, greens[(k + i) % 2], cx, k * 6, z));
      g.add(cone(3, 9, 6, trees, cx - 6, 30, z), cone(3.4, 10, 6, trees, cx + 5, 26, z + 4)); // shade trees on top
    }
    return g;
  }
  function patchworkFields() {
    const g = new THREE.Group(), ramp = new THREE.Group(), cols = [0x6a9a48, 0x8aaa4e, 0xb0b45a, 0x5a8a44, 0x7aa04a];
    ramp.add(box(380, 1, 120, M(0x2f5a30, 0.4), 0, 0, -40));
    for (let c = 0; c < 9; c++) for (let r = 0; r < 4; r++) ramp.add(box(40, 0.6, 27, M(cols[(c * 3 + r * 2) % cols.length], 0.4), (c - 4) * 41, 0.9, -r * 28 + 5));
    ramp.rotation.x = 0.2; g.add(ramp);
    g.add(hills(0x5a8a48, 6, 340, 18, false).translateZ(-70));
    return g;
  }
  function churchSpire() {
    const st = M(0xb9b2a2, 0.4), roof = M(0x4f5a5a, 0.4), tree = M(0x2d5a32, 0.4);
    return grp(box(30, 12, 10, st, 8, 0, 0), box(8, 26, 8, st, -10, 0, 0), cone(6.4, 24, 8, roof, -10, 26, 0), cone(5, 15, 7, tree, 24, 0, 6), cone(4, 12, 7, tree, -26, 0, 4));
  }
  function jaggedAlps() {
    const g = new THREE.Group(), rk = M(0x5a6472, 0.4), sn = M(0xf6f9fc, 0.35, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    for (let i = 0; i < 12; i++) {
      const x = (i / 11 - 0.5) * 360 + (R(i) - 0.5) * 16, h = 90 + R(i + 9) * 90, w = h * 0.62, z = -R(i + 3) * 40;
      g.add(cone(w / 2, h, 5, rk, x, 0, z), cone(w / 2 * 0.52 * 1.06, h * 0.52 * 1.02, 5, sn, x, h * 0.48 - 0.4, z));
    }
    return g;
  }
  function colonialPavilion() {
    const wall = M(0xf0e8d6, 0.35), roof = M(0xa04a38, 0.35), post = M(0xe4dccc, 0.35), g = new THREE.Group();
    g.add(box(60, 9, 14, wall), box(66, 1.4, 20, roof, 0, 9, 1.5), box(66, 2.5, 20, M(0x8a8478, 0.4), 0, 0, 1.5));
    for (let x = -30; x <= 30; x += 6) g.add(cyl(0.5, 0.5, 9, 5, post, x, 0, 11));
    g.add(box(14, 7, 16, wall, 0, 10, 0), cone(10.5, 5, 4, roof, 0, 17, 0).rotateY(Math.PI / 4), box(7, 15, 7, wall, -26, 9, 0), cone(6, 7, 4, roof, -26, 24, 0).rotateY(Math.PI / 4), cyl(0.2, 0.2, 14, 4, post, 22, 10, 0));
    return g;
  }
  function treeLine() {
    const g = new THREE.Group(), trunk = M(0x6a4a30, 0.35), crowns = [M(0x3a8a46, 0.35), M(0x8a62b4, 0.35), M(0x4a9a4a, 0.35)];
    const sph = new THREE.SphereGeometry(1, 10, 7);
    for (let i = 0; i < 26; i++) {
      const x = (i / 25 - 0.5) * 300 + (R(i) - 0.5) * 8, h = 38 + R(i + 4) * 22, z = (R(i + 8) - 0.5) * 16;
      g.add(cyl(1.1, 1.8, h, 6, trunk, x, 0, z));
      const c = new THREE.Mesh(sph, crowns[i % 3 === 1 && i % 2 ? 1 : (i + 1) % 3 === 0 ? 2 : 0]); c.position.set(x, h + 1, z); c.scale.set(12 + R(i + 2) * 5, 11, 12 + R(i + 6) * 5); g.add(c);
    }
    return g;
  }
  function twinPitons() {
    const g = new THREE.Group(), dk = M(0x2f5a3a, 0.35), lt = M(0x4a7a48, 0.35), rock = M(0x6a6a5c, 0.4);
    for (const [x, h, r] of [[-44, 112, 30], [38, 96, 27]]) {
      g.add(cyl(r * 0.9, r * 2.3, h * 0.35, 16, dk, x, 0, 0), cone(r * 1.05, h * 0.7, 14, lt, x, h * 0.3, 0), cone(r * 0.3, h * 0.2, 10, rock, x, h * 0.78, 0));
    }
    const saddle = mesh(new THREE.SphereGeometry(1, 14, 8), dk, 0, 0, 6); saddle.scale.set(80, 22, 30); g.add(saddle);
    return g;
  }
  function soufriere() {
    const g = new THREE.Group(), grn = M(0x3f7a44, 0.35), ash = M(0x7a7468, 0.4), steam = M(0xf4f4f0, 0.3, { transparent: true, opacity: 0.7 });
    g.add(cyl(30, 130, 74, 20, grn), cyl(20, 30, 20, 20, ash, 0, 72, 0), cyl(15, 20, 4, 20, M(0x4a463e, 0.4), 0, 91, 0));
    for (let i = 0; i < 4; i++) { const p = mesh(new THREE.SphereGeometry(1, 10, 7), steam, 4 + i * 5, 100 + i * 9, 2); p.scale.setScalar(5 + i * 2.5); g.add(p); }
    const ridge = mesh(new THREE.SphereGeometry(1, 16, 8), M(0x4a8a4c, 0.4), -120, 0, 10); ridge.scale.set(90, 34, 40); g.add(ridge);
    return g;
  }
  function tallNeedle() {
    const m = M(0xb8c8d8, 0.35), g = new THREE.Group();
    [[7, 9, 34], [5.2, 7, 34], [3.8, 5.2, 34], [2.6, 3.8, 30], [1.4, 2.6, 26]].reduce((y, [rt, rb, h]) => { g.add(cyl(rt, rb, h, 6, m, 0, y, 0)); return y + h * 0.92; }, 0);
    g.add(cyl(0.25, 0.4, 28, 4, M(0xdde4ea, 0.3), 0, 144, 0));
    return g;
  }
  function desertDunes() {
    const g = new THREE.Group(), sand = [M(0xdcbc7c, 0.35), M(0xc8a468, 0.35), M(0xe6cc92, 0.35)];
    for (let i = 0; i < 9; i++) {
      const o = mesh(new THREE.SphereGeometry(1, 18, 8, 0, TAU, 0, Math.PI / 2), sand[i % 3], (i / 8 - 0.5) * 340 + (R(i) - 0.5) * 20, 0, -R(i + 3) * 40);
      o.scale.set(70 + R(i + 5) * 40, 38 + R(i + 9) * 26, 36); o.rotation.y = (R(i + 2) - 0.5) * 0.5; g.add(o);
    }
    return g;
  }
  function sailHotel() {
    const w = M(0xf4f2ec, 0.3, { side: THREE.DoubleSide }), g = new THREE.Group();
    g.add(mesh(new THREE.CylinderGeometry(24, 24, 84, 22, 1, true, 0.2, Math.PI * 1.1).translate(0, 42, 0), w), box(44, 4, 30, M(0xcabfa8, 0.4), 0, 0, 0), cone(1.2, 26, 6, M(0xdde4ea, 0.3), 0, 84, 0));
    return g;
  }
  function arch(span, rise, steel, deck) {
    const g = new THREE.Group(), m = M(steel, 0.35), t = mesh(new THREE.TorusGeometry(span / 2, 2.2, 6, 28, Math.PI), m, 0, 8, 0);
    t.scale.y = rise / (span / 2); g.add(t);
    if (deck) g.add(box(span * 1.25, 1.8, 6, m, 0, 7, 0));
    return g;
  }
  function gateway() {
    const st = M(0xc2a878, 0.4), g = new THREE.Group();
    for (const x of [-9, 9]) g.add(box(10, 26, 14, st, x, 0, 0));
    g.add(box(30, 6, 14, st, 0, 20, 0));
    for (const [x, z] of [[-13, 5], [13, 5], [-13, -5], [13, -5]]) g.add(cyl(1.6, 1.8, 6, 8, st, x, 26, z), dome(2.2, M(0x9aa08a, 0.4), x, 32, z));
    g.add(dome(7, M(0x9aa08a, 0.4), 0, 26, 0, 1.1));
    return g;
  }
  function riverBridge() {
    const st = M(0x8d97a2, 0.4), roof = M(0x56677a, 0.4), g = new THREE.Group();
    for (const x of [-22, 22]) { g.add(box(8, 38, 8, st, x, 0, 0)); g.add(cone(6.2, 10, 4, roof, x, 38, 0)); }
    g.add(box(104, 3, 6, st, 0, 6, 0), box(36, 2, 4, M(0x4a73b0, 0.4), 0, 30, 0));
    return g;
  }
  function clockTower(w, h) {
    const st = M(0xb9ab8a, 0.4), roof = M(0x5f6d62, 0.4);
    return grp(box(w, h, w, st), cyl(w * 0.4, w * 0.4, 1, 20, M(0xf4efe0, 0.3), 0, h * 0.8, w / 2 + 0.2).rotateX(Math.PI / 2), cone(w * 0.75, h * 0.28, 4, roof, 0, h, 0));
  }
  function domed(big) {
    const gold = M(0xc9b27a, 0.35), st = M(0xcfc6b2, 0.4), g = new THREE.Group();
    g.add(box(big ? 40 : 66, 16, big ? 40 : 30, st), cyl(big ? 14 : 11, big ? 15 : 12, 12, 20, st, 0, 16, 0), dome(big ? 15 : 12, gold, 0, 28, 0, 1.1), cone(1, 8, 6, gold, 0, 28 + (big ? 16 : 13), 0));
    return g;
  }
  function spire(withBase) {
    const m = M(0xc9ced4, 0.35), g = new THREE.Group();
    if (withBase) g.add(cyl(20, 22, 10, 24, M(0x8a8f96, 0.4)));
    g.add(cone(2.6, 78, 8, m, 0, withBase ? 10 : 0, 0), cyl(0.3, 0.3, 12, 4, m, 0, withBase ? 86 : 76, 0));
    return g;
  }
  function sailOpera() {
    const w = M(0xf2eee6, 0.3, { side: THREE.DoubleSide }), g = new THREE.Group();
    g.add(box(80, 4, 36, M(0xcabfa8, 0.4)));
    [[-22, 30, 0.3], [0, 38, 0], [22, 26, -0.3], [-8, 18, 0.5], [14, 16, -0.5]].forEach(([x, h, ry], i) => {
      const o = mesh(new THREE.SphereGeometry(1, 16, 10, 0, Math.PI, 0, Math.PI / 2), w, x, 4, i < 3 ? 0 : 6);
      o.scale.set(h * 0.5, h, h * 0.55); o.rotation.y = ry + (i % 2 ? Math.PI : 0); g.add(o);
    });
    return g;
  }
  function palms(n, span) {
    const tr = M(0x7a5a3a, 0.3), lf = M(0x2f8a46, 0.35), g = new THREE.Group();
    for (let i = 0; i < n; i++) {
      const x = (R(i) - 0.5) * span, h = 14 + R(i + 4) * 8, z = (R(i + 8) - 0.5) * 30;
      g.add(cyl(0.6, 0.9, h, 5, tr, x, 0, z), cone(4.2, 2.6, 7, lf, x, h - 0.5, z));
    }
    return g;
  }
  function masts() {
    const g = new THREE.Group(), m = M(0xe8ecef, 0.35), hull = [M(0xe8ecef, 0.35), M(0x3a5a8a, 0.35), M(0xb5483a, 0.35)];
    for (let i = 0; i < 14; i++) {
      const x = (i / 13 - 0.5) * 170 + (R(i) - 0.5) * 6, h = 18 + R(i + 3) * 14;
      g.add(cyl(0.35, 0.45, h, 4, m, x, 1, 0), box(0.4, 0.4, 7, m, x, h * 0.6, 0), box(4, 2, 12, hull[i % 3], x, 0, 0));
    }
    return g;
  }
  function seaLink() {
    const g = new THREE.Group(), c = M(0xcfd5da, 0.35);
    for (const x of [-55, 55]) g.add(box(5, 58, 5, c, x, 0, 0));
    g.add(box(250, 2.4, 8, M(0x8a9098, 0.35), 0, 9, 0));
    const pts = [];
    for (const px of [-55, 55]) for (let k = 1; k <= 6; k++) for (const sgn of [-1, 1]) { pts.push(px, 56, 0, px + sgn * k * 10, 10, 0); }
    const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    g.add(new THREE.LineSegments(geo, reg(new THREE.LineBasicMaterial({ color: 0xd8dde2, fog: false }), 0xd8dde2, 0.35)));
    return g;
  }
  function chimneys() {
    const br = M(0x8a4f3f, 0.4), g = new THREE.Group();
    for (let i = 0; i < 5; i++) { const h = 55 + R(i) * 22; g.add(cyl(2.6, 3.6, h, 10, br, (i - 2) * 14, 0, R(i + 3) * 8), cyl(2.9, 2.9, 2.5, 10, M(0x2a2a2a, 0.4), (i - 2) * 14, h - 2.5, R(i + 3) * 8)); }
    return g;
  }
  function lotus() {
    const m = M(0xb7bcc4, 0.35), pk = M(0xd88aa4, 0.35);
    return grp(cyl(1.6, 2.8, 90, 10, m), mesh(new THREE.SphereGeometry(8, 14, 10), pk, 0, 84, 0), cone(1.2, 24, 6, m, 0, 90, 0));
  }
  function cranes() {
    const c = M(0xc06a3a, 0.35), g = new THREE.Group();
    for (let i = 0; i < 4; i++) { const x = (i - 1.5) * 42; g.add(box(1.4, 32, 1.4, c, x - 7, 0, 0), box(1.4, 32, 1.4, c, x + 7, 0, 0), box(34, 2, 2, c, x, 32, 0), box(1.2, 1.2, 28, c, x, 28, 14)); }
    return g;
  }

  // v8.14: two tall shipyard gantry cranes, a yellow girder across two splayed legs each, thick enough to read from 200 m
  function gantryCranes() {
    const y = M(0xf0c020, 0.12), dk = M(0x5a4a20, 0.2), g = new THREE.Group();
    for (const [x, z, k] of [[-24, 0, 1], [28, -20, 0.82]]) {
      const c = new THREE.Group(), h = 25, span = 40;
      for (const side of [-1, 1]) for (const dz of [-5, 5]) { const leg = box(3.2, h + 1, 3.2, y, side * (span / 2) + dz * 0.2, 0, dz); leg.rotation.x = -Math.atan2(dz, h); c.add(leg); }
      c.add(box(span + 14, 7, 4.5, y, 0, h, 0), box(7, 4, 5, dk, -8, h + 7, 0));
      c.position.set(x, 0, z); c.scale.setScalar(k); g.add(c);
    }
    return g;
  }

  // v8.11: a cantilever truss bridge (two tall towers, arms that rise to them, a low suspended middle; not an arch) and a white marble
  // memorial (wide hall, big central dome, four corner domes). Generic silhouettes, fictional and unnamed in the game.
  const strutGeo = (a, b, t) => {
    const v = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), len = v.length();
    const g = new THREE.BoxGeometry(t, len, t).translate(0, len / 2, 0);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize()));
    return g.translate(a[0], a[1], a[2]);
  };
  const glowMat = (hex, k) => { const m = new THREE.MeshLambertMaterial({ color: 0x2a2a2a, emissive: hex, emissiveIntensity: 0, fog: false }); mats.push({ m, base: new THREE.Color(0x2a2a2a), haze: 0.3, glow: k }); return m; };
  function cantileverBridge() {
    const steel = M(0xa9b0b7, 0.35), deckM = M(0x7d848b, 0.35), g = new THREE.Group(), parts = [];
    const XO = 56, XT = 26, XI = 12, HT = 56, Z = 2.6; // outer anchor, tower, end of the arm (start of the suspended span), tower height
    // truss profile along one side: [x, top y, bottom y], outer anchor -> tower -> inner end
    const prof = [];
    for (let i = 0; i <= 8; i++) { const t = i / 8; prof.push([XO - (XO - XT) * t, 12 + (HT - 12) * Math.pow(t, 1.7), 8 + 8 * Math.pow(t, 1.3)]); }
    for (let i = 1; i <= 6; i++) { const u = i / 6; prof.push([XT - (XT - XI) * u, HT - (HT - 22) * Math.pow(u, 0.75), 16 - 8 * Math.pow(u, 1.2)]); }
    for (const sx of [-1, 1]) for (const z of [-Z, Z]) {
      const P = prof.map(([x, t, b]) => [sx * x, t, b]);
      for (let i = 0; i < P.length; i++) {
        const [x, t, b] = P[i];
        parts.push(strutGeo([x, b, z], [x, t, z], 0.5));                                       // vertical
        if (i + 1 < P.length) {
          const [x2, t2, b2] = P[i + 1];
          parts.push(strutGeo([x, t, z], [x2, t2, z], 1.0), strutGeo([x, b, z], [x2, b2, z], 0.8)); // top and bottom chord
          parts.push(i % 2 ? strutGeo([x, b, z], [x2, t2, z], 0.4) : strutGeo([x, t, z], [x2, b2, z], 0.4)); // diagonal
        }
      }
    }
    // suspended middle span: a low flat truss between the two arms
    for (const z of [-Z, Z]) {
      parts.push(strutGeo([-XI, 22, z], [XI, 22, z], 1.0), strutGeo([-XI, 8, z], [XI, 8, z], 0.8));
      for (let i = 0; i <= 6; i++) { const x = -XI + (XI * 2 * i) / 6; parts.push(strutGeo([x, 8, z], [x, 22, z], 0.4)); if (i < 6) parts.push(strutGeo([x, i % 2 ? 22 : 8, z], [x + (XI * 2) / 6, i % 2 ? 8 : 22, z], 0.35)); }
    }
    // tower legs (one pair per tower, braced across the top and the middle)
    for (const sx of [-1, 1]) {
      for (const z of [-Z, Z]) parts.push(strutGeo([sx * XT, 0, z], [sx * XT, HT + 3, z], 1.6));
      parts.push(strutGeo([sx * XT, HT, -Z], [sx * XT, HT, Z], 1.4), strutGeo([sx * XT, HT * 0.55, -Z], [sx * XT, HT * 0.55, Z], 1.0));
      parts.push(strutGeo([sx * XT, 4, -Z], [sx * XT, HT * 0.55, Z], 0.5), strutGeo([sx * XT, 4, Z], [sx * XT, HT * 0.55, -Z], 0.5));
    }
    const lattice = new THREE.Mesh(mergeGeometries(parts), steel); g.add(lattice);
    g.add(box(XO * 2 + 14, 1.6, 6, deckM, 0, 6.6, 0));
    for (const sx of [-1, 1]) g.add(box(4, 7, 6, deckM, sx * XT, 0, 0), box(6, 7, 6, deckM, sx * (XO + 5), 0, 0));
    // a few lamps along both rails, warm at night
    const lamps = [], lm = glowMat(0xffd49a, 4);
    for (let x = -XO; x <= XO; x += 6) for (const z of [-3, 3]) lamps.push(new THREE.BoxGeometry(1.7, 1.7, 1.7).translate(x, 8.6, z));
    for (const sx of [-1, 1]) lamps.push(new THREE.BoxGeometry(3, 3, 3).translate(sx * XT, HT + 5, 0)); // a beacon on each tower top
    g.add(new THREE.Mesh(mergeGeometries(lamps), lm));
    return g;
  }
  function marbleMemorial() {
    const marble = M(0xf2eee4, 0.3), dome2 = M(0xe6e4da, 0.3), dark = M(0x5d636b, 0.35), gold = M(0xd1bd84, 0.3), g = new THREE.Group();
    mats.forEach((e) => { if (e.m === marble || e.m === dome2) e.warm = 0.55; });
    g.add(box(60, 3, 40, marble));                                     // plinth
    g.add(box(46, 15, 28, marble, 0, 3, 0));                           // main hall
    g.add(box(52, 1.2, 32, dome2, 0, 18, 0));                          // cornice
    g.add(box(15, 15, 8, marble, 0, 3, 17), mesh(new THREE.CylinderGeometry(7, 7, 8, 3).rotateX(Math.PI / 2).rotateZ(Math.PI), dome2, 0, 21.5, 17)); // portico with a pediment
    for (const sx of [-1, 1]) g.add(box(18, 9, 20, marble, sx * 32, 0, 0), dome(4.5, dome2, sx * 32, 9, 0, 1.1), cyl(4.6, 4.6, 1, 12, marble, sx * 32, 9, 0)); // low wings with small domes
    g.add(cyl(9, 9.4, 11, 24, marble, 0, 19, 0), dome(10.5, dome2, 0, 30, 0, 1.2), cyl(1.1, 1.1, 3, 8, marble, 0, 42, 0), cone(1.4, 5, 6, gold, 0, 44, 0));
    g.add(box(0.8, 3, 0.8, gold, 0, 49, 0), box(3.4, 0.6, 0.6, gold, 0, 51, 0)); // the small figure on top (a plain mark)
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(cyl(2.3, 2.5, 6, 10, marble, sx * 21, 18, sz * 12), dome(3.4, dome2, sx * 21, 24, sz * 12, 1.15), cone(0.4, 2.2, 5, gold, sx * 21, 27.5, sz * 12)); // four corner domes
    const win = [];
    for (let i = -9; i <= 9; i++) win.push(new THREE.BoxGeometry(1.5, 7, 0.4).translate(i * 2.4, 6, 14.1));
    for (const sx of [-1, 1]) for (let i = -3; i <= 3; i++) win.push(new THREE.BoxGeometry(1.3, 5, 0.4).translate(sx * 32 + i * 2.3, 1.5, 10.1));
    g.add(new THREE.Mesh(mergeGeometries(win), dark));
    return g;
  }

  // v8.28 skyline landmarks: small builders for the grounds that had nothing to point at (base at y = 0, front faces +z)
  function gopuram() { // a South Indian temple gateway: stacked, narrowing tiers under a barrel roof
    const st = M(0xd9c8a4, 0.4), band = [M(0xc2574a, 0.4), M(0x3f8f9a, 0.4), M(0xe0b04a, 0.4)], g = new THREE.Group();
    g.add(box(46, 9, 18, st));
    let y = 9;
    for (let i = 0; i < 7; i++) { const w = 38 - i * 4.4, d = 14 - i * 1.4; g.add(box(w, 4.6, d, st, 0, y, 0), box(w + 1.2, 0.9, d + 1.2, band[i % 3], 0, y + 4.6, 0)); y += 5.5; }
    g.add(mesh(new THREE.CylinderGeometry(4.5, 4.5, 11, 8, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).translate(0, y + 2.2, 0), band[0]), box(11, 2, 5, st, 0, y, 0));
    for (const x of [-3.5, 0, 3.5]) g.add(cone(0.7, 3, 5, M(0xe0b04a, 0.3), x, y + 5.8, 0));
    g.add(box(11, 8, 1, M(0x5a4636, 0.4), 0, 0, 9.1)); // the doorway
    return g;
  }
  function windmill() { // a stone sugar mill: tapering tower, white cap, four sails
    const stone = M(0xc9bda4, 0.4), cap = M(0xf1efe8, 0.3), sail = M(0xe8e2d2, 0.3), g = new THREE.Group();
    g.add(cyl(5.2, 8.5, 30, 14, stone), cone(6.4, 8, 14, cap, 0, 30, 0), box(3, 0.1, 3, stone, 0, 0, 0));
    const hub = new THREE.Group(); hub.position.set(0, 33, 6.4);
    hub.add(mesh(new THREE.SphereGeometry(1.1, 8, 6), cap));
    for (let k = 0; k < 4; k++) { const arm = new THREE.Group(); arm.rotation.z = k * Math.PI / 2 + 0.5; arm.add(box(0.7, 16, 0.5, stone, 0, 1, 0), box(4, 12, 0.2, sail, 1.6, 4, 0.2)); hub.add(arm); }
    g.add(hub);
    return g;
  }
  function minarets() { // a domed mosque with four slim minarets
    const w = M(0xe8e4d6, 0.35), cap = M(0x4f8f7a, 0.35), g = new THREE.Group();
    g.add(box(46, 14, 34, w), cyl(13, 14, 6, 20, w, 0, 14, 0), dome(14, cap, 0, 20, 0, 1.0));
    for (const sx of [-1, 1]) g.add(dome(6, cap, sx * 17, 14, 0, 1.0));
    for (const [x, z] of [[-30, 14], [30, 14], [-30, -14], [30, -14]]) g.add(cyl(1.5, 2.1, 46, 10, w, x, 0, z), cyl(2.6, 2.6, 1.2, 10, w, x, 32, z), cone(2.2, 8, 10, cap, x, 46, z), cone(0.3, 4, 4, w, x, 54, z));
    return g;
  }
  function cableCarMast() { // a lattice mast on a green knoll, with the cable and a small red car
    const steel = M(0x8a949c, 0.35), car = M(0xc23b32, 0.4), g = new THREE.Group();
    const knoll = mesh(new THREE.SphereGeometry(1, 16, 8, 0, TAU, 0, Math.PI / 2), M(0x5a8a4a, 0.4)); knoll.scale.set(70, 26, 40); g.add(knoll);
    for (const sx of [-1, 1]) { const leg = box(1.2, 52, 1.2, steel, sx * 4, 24, 0); leg.rotation.z = -sx * 0.05; g.add(leg); }
    for (let y = 30; y < 74; y += 11) g.add(box(9.5, 0.7, 0.7, steel, 0, y, 0));
    g.add(box(18, 1.2, 1.2, steel, 0, 74, 0), cone(0.5, 8, 4, steel, 0, 75, 0));
    const cable = box(70, 0.35, 0.35, steel, 0, 0, 0); cable.rotation.z = 0.37; cable.position.set(-30, 40, 0); g.add(cable);
    g.add(box(6, 4, 3.2, car, -24, 34, 0));
    return g;
  }
  function stupa() { // a white stupa: stepped base, bell dome, square harmika and a spire
    const w = M(0xf1eee4, 0.3), gold = M(0xd9b24a, 0.3), g = new THREE.Group();
    g.add(cyl(24, 26, 4, 24, w), cyl(20, 22, 4, 24, w, 0, 4, 0), cyl(16, 18, 4, 24, w, 0, 8, 0), dome(18, w, 0, 12, 0, 1.0), box(7, 5, 7, w, 0, 30, 0), cone(3.4, 22, 12, gold, 0, 35, 0), cyl(0.4, 0.4, 7, 5, gold, 0, 56, 0));
    return g;
  }

  const BUILD = {
    gopuram, windmill, minarets, 'cable-car-mast': cableCarMast, stupa,
    'cantilever-bridge': cantileverBridge, 'marble-memorial': marbleMemorial,
    'snow-peaks': () => peaks(5, 100, 260), 'snow-range': () => peaks(9, 118, 340),
    'pine-hills': () => hills(0x4a7a4a, 6, 280, 26, true), 'rolling-hills': () => hills(0x8a9a5a, 7, 320, 22, false),
    'flat-mountain': () => tableMountain(170, 120, true), 'broad-mountain': broadMountain, 'volcano-cone': volcano,
    lighthouse, 'spired-cathedral': spiredCathedral, 'norman-cathedral': norman, castle, 'fort-wall': fortWall, 'sea-strip': () => seaStrip(),
    'bridge-arch': () => arch(100, 40, 0x7d858c, true), 'harbour-bridge': () => arch(120, 55, 0x6d737a, true), 'gateway-arch': gateway,
    'river-bridge': riverBridge, 'clock-tower': () => clockTower(8, 40), 'town-hall-tower': () => clockTower(12, 36),
    dome: () => domed(true), 'domed-hall': () => domed(false), spire: () => spire(false), 'arts-centre': () => spire(true),
    'sail-opera': sailOpera, palms: () => palms(24, 150), 'harbour-masts': masts, 'sea-link': seaLink, chimneys, 'lotus-tower': lotus, 'harbour-cranes': cranes,
    'desert-ridge': desertRidge, 'tea-terraces': teaTerraces, 'patchwork-fields': patchworkFields, 'church-spire': churchSpire, 'jagged-alps': jaggedAlps,
    'lake-strip': () => seaStrip(0x2f7f93, false), 'colonial-pavilion': colonialPavilion, 'tree-line': treeLine, 'twin-pitons': twinPitons,
    soufriere, 'tall-needle': tallNeedle, 'desert-dunes': desertDunes, 'sail-hotel': sailHotel, 'gantry-cranes': gantryCranes,
  };

  // ---------------------------------------------------------------- v8.30: heightfield scenery and one signature landmark per ground
  const landMat = hazed(new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true, fog: false }), 'citysolid');
  reg(landMat, 0xffffff, -0.1);
  Object.assign(mats[mats.length - 1], { noEmissive: true, nightDim: 0.45 }); // no lift or tint-wash, so rock, snow and forest keep their contrast
  const land = (geo, haze) => { // tag for the haze shader: the foot of a slope sits in more haze than the summit
    const p = geo.attributes.position, n = p.count, hz = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) hz[i * 2] = haze * 0.45 + 0.1 * (1 - Math.min(1, Math.max(0, p.getY(i) / 50)));
    geo.setAttribute('aHaze', new THREE.BufferAttribute(hz, 2));
    geo.setAttribute('aEdge', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    return new THREE.Mesh(geo, landMat);
  };
  function terrain(id) {
    const t = makeTerrain(id), g = new THREE.Group();
    g.add(land(t.geo, t.haze));
    if (t.trees) {
      const pts = surfacePoints(t.geo, 420), inst = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 5).translate(0, 0.5, 0), M(0x234a30, 0), pts.length);
      const m = new THREE.Matrix4(), q = new THREE.Quaternion();
      pts.forEach(([x, y, z], i) => inst.setMatrixAt(i, m.compose(new THREE.Vector3(x, y - 1, z), q, new THREE.Vector3(1.8 + R(i), 5 + R(i + 3) * 4, 1.8 + R(i)))));
      g.add(inst);
    }
    if (id === 'soufriere') { const steam = M(0xf4f4f0, 0.3, { transparent: true, opacity: 0.6 }); for (let i = 0; i < 6; i++) { const p = mesh(new THREE.SphereGeometry(1, 10, 7), steam, 6 + i * 6, 76 + i * 9, 4); p.scale.setScalar(4 + i * 2.4); g.add(p); } }
    return g;
  }
  const strut = (a, b, t, mat) => mesh(strutGeo(a, b, t), mat);
  const FLOODLIT = { 'crag-castle': 0.42, 'three-towers-deck': 0.36, 'prism-tower': 0.3, 'telecom-tower': 0.24, 'concrete-mast': 0.24, 'needle-tower': 0.24, 'bank-tower': 0.24,
    'clock-tower': 0.3, 'sail-opera': 0.3, 'harbour-bridge': 0.2, 'river-bridge': 0.16, dome: 0.2, windmill: 0.2, spire: 0.2 }; // how strongly each is washed at night (0.14 for the heroes not listed)
  // v9.6: at night a signature landmark is floodlit and its windows are lit, as on a TV broadcast (they used to fall into the dark: the
  // Edinburgh castle, the Singapore sky deck and London's clock tower vanished). Dark glass lights up; everything else gets a warm wash.
  const lightUp = (m0, flood) => { for (let i = m0; i < mats.length; i++) { if (mats[i].base.getHex() === 0x3c4650) mats[i].glow = 0.9; else mats[i].warm = flood; } };
  const HEROES = heroBuilders({ M, box, cyl, cone, dome, mesh, strut, cantilever: () => cantileverBridge() });
  // every signature landmark is fitted to the same size on screen; a low, wide one is stood on a rise so it clears the stands
  function hero(id) {
    const m0 = mats.length, inner = HEROES[id](), size = new THREE.Box3().setFromObject(inner).getSize(new THREE.Vector3());
    for (let i = m0; i < mats.length; i++) mats[i].haze = Math.min(mats[i].haze, 0.16);
    lightUp(m0, FLOODLIT[id] ?? 0.14);
    const k = Math.min(82 / size.y, 108 / size.x), lift = Math.max(0, 68 - size.y * k), g = new THREE.Group();
    inner.scale.setScalar(k); inner.position.y = lift; g.add(inner);
    if (lift > 6) g.add(land(mound(size.x * k, Math.max(30, size.z * k), lift), 0.1));
    return g;
  }

  for (let l of plan.landmarks) {
    const isHero = !!HEROES[l.id], isLand = !isHero && !!makeTerrainIds.has(l.id);
    const build = isHero ? () => hero(l.id) : isLand ? () => terrain(l.id) : BUILD[l.id];
    if (!build) continue;
    const m0 = mats.length;
    const g = build(); if (!isHero && !isLand && FLOODLIT[l.id]) lightUp(m0, FLOODLIT[l.id]);
    const x = Math.cos(l.a) * l.r, z = Math.sin(l.a) * l.r;
    if (isHero || isLand) l = { ...l, scale: isHero ? 1 : 0.84 };
    if (paleFar && !isHero && !isLand) for (let i = m0; i < mats.length; i++) mats[i].haze = Math.max(mats[i].haze, 0.3 + 0.55 * Math.min(1, Math.max(0, (l.r - 150) / 150))); // v8.10: farther is paler
    g.position.set(x, 0, z); g.rotation.y = Math.atan2(-x, -z); g.scale.setScalar(l.scale);
    group.add(g);
  }

  // ground skirt: the grass continues to the horizon instead of ending at the field's edge. v8.14: faded much less where the city is not
  // dense enough to cover it (all but the pilots), or whatever stands on it looks as if it floats in the sky
  group.add((() => { const o = mesh(new THREE.RingGeometry(110, 340, 64).rotateX(-Math.PI / 2), M(paletteFor(plan.palette).ground || 0x4a7a48, paleFar ? 0.55 : 0.18), 0, -0.2, 0); return o; })());

  // v8.14: the trees just behind the stands, by the kind of ground: broadleaf (round, clumped crowns), palms, pines or none.
  function lumpy(r, seed) { // the same offset for every copy of a vertex, so the surface stays closed
    const g = new THREE.SphereGeometry(r, 7, 5), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const k = 0.74 + 0.52 * R(Math.round(p.getX(i) * 9) * 3 + Math.round(p.getY(i) * 9) * 7 + Math.round(p.getZ(i) * 9) * 13 + seed); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.9, p.getZ(i) * k); }
    g.computeVertexNormals();
    return g;
  }
  function plantTrees(kind, into, tint, hazeBlue) {
    if (kind === 'none') return;
    const low = plan.landmarks.some((l) => l.id === 'castle' || l.id === 'fort-wall' || l.id.endsWith('cathedral')) ? 0.72 : 1; // lower where a wall or castle should show over them
    const trunk = new THREE.Color(0x6a4a30);
    const greens = { broadleaf: [0x35692f, 0x2c5c30, 0x467a34, 0x647a30], palm: [0x3c9048, 0x4aa050, 0x2f8a46], pine: [0x2f5a3a, 0x3a6844, 0x28503a] }[kind].map((c) => new THREE.Color(c));
    const count = { broadleaf: 140, palm: 56, pine: 100 }[kind];
    for (let i = 0; i < count; i++) {
      const a = (i / count) * TAU + (R(i + 80) - 0.5) * 0.08, r = 98 + R(i + 81) * 22, h = (12 + R(i + 82) * 10) * low, cr = 3.6 + R(i + 83) * 2.4;
      const x = Math.cos(a) * r, z = Math.sin(a) * r, leaf = greens[i % greens.length].clone().lerp(hazeBlue, kind === 'broadleaf' ? 0.02 : 0.12);
      if (kind === 'palm') {
        into.push(tint(new THREE.CylinderGeometry(0.3, 0.5, h * 0.8, 5).translate(x, h * 0.4, z), trunk));
        for (let k = 0; k < 7; k++) { // drooping fronds
          const yaw = (k / 7) * TAU + R(i + k) * 0.5, len = cr * (0.95 + 0.3 * R(i * 7 + k));
          into.push(tint(new THREE.ConeGeometry(1, len, 4).rotateX(Math.PI / 2).scale(1, 0.22, 1).translate(0, 0, len / 2).rotateX(0.32).rotateY(yaw).translate(x, h * 0.8 + 0.6, z), leaf));
        }
      } else if (kind === 'pine') {
        into.push(tint(new THREE.CylinderGeometry(0.35, 0.55, h * 0.3, 5).translate(x, h * 0.15, z), trunk));
        into.push(tint(new THREE.ConeGeometry(cr * 0.75, h * 0.55, 7).translate(x, h * 0.47, z), leaf));
        into.push(tint(new THREE.ConeGeometry(cr * 0.52, h * 0.45, 7).translate(x, h * 0.75, z), leaf));
      } else {
        const t = h * 0.62; // a low, broad crown of several clumps: a tree line rather than balls on sticks
        into.push(tint(new THREE.CylinderGeometry(0.4, 0.7, t * 0.45, 5).translate(x, t * 0.22, z), trunk));
        const ax = -Math.sin(a), az = Math.cos(a); // spread along the ring
        [[0, 0.74, 0.8], [0.66, 0.5, 0.64], [-0.62, 0.54, 0.68], [0.24, 0.4, 0.6], [-0.2, 0.92, 0.5]].forEach(([d, dy, k], n) =>
          into.push(tint(lumpy(cr * k, i + n * 10).translate(x + ax * d * cr, t * dy + cr * 0.12, z + az * d * cr), leaf.clone().multiplyScalar(0.62 + dy * 0.48 + R(i + n * 9) * 0.1))));
      }
    }
  }

  // ---------------------------------------------------------------- towers: one instanced box mesh with lit windows at night
  let winTex = null, towerMat = null, litTex = null;
  if (plan.towers.length && !layered) {
    const cv = document.createElement('canvas'); cv.width = 32; cv.height = 64;
    const c2 = cv.getContext('2d'); c2.fillStyle = '#000'; c2.fillRect(0, 0, 32, 64);
    for (let y = 3; y < 62; y += 6) for (let x = 3; x < 30; x += 6) if (R(x * 7 + y) > 0.3) { c2.fillStyle = '#fff'; c2.fillRect(x, y, 3, 3); }
    winTex = new THREE.CanvasTexture(cv); winTex.colorSpace = THREE.SRGBColorSpace; winTex.wrapS = winTex.wrapT = THREE.RepeatWrapping; winTex.repeat.set(1, 1);
    towerMat = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0xffd9a0, emissiveMap: winTex, emissiveIntensity: 0 });
    const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), towerMat, plan.towers.length);
    const pal = paletteFor(plan.palette).towers.map((c) => new THREE.Color(c));
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color();
    plan.towers.forEach((t, i) => {
      const x = Math.cos(t.a) * t.r, z = Math.sin(t.a) * t.r;
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(-x, -z));
      p.set(x, 0, z); sc.set(t.w, t.h, t.d);
      inst.setMatrixAt(i, m.compose(p, q, sc));
      col.copy(pal[t.tone % pal.length]).offsetHSL(0, 0, (R(i) - 0.5) * 0.06);
      inst.setColorAt(i, col);
    });
    inst.frustumCulled = false;
    group.add(inst);
  }


  // ---------------------------------------------------------------- v8.10 layered city: near trees, a low town, the main towers with windows and roofs, and faint far shapes
  if (plan.towers.length && layered) {
    const pal = paletteFor(plan.palette).towers.map((c) => new THREE.Color(c));
    const hazeBlue = new THREE.Color(0xb4c8dc);
    // window tile: 4 bays x 6 floors. The day map is a pale wall with dark glass; the lit map has random windows on for the night.
    const BAY = 4.2, FLOOR = 3.6, TW = 4, TH = 6, PX = 32;
    const mk = (lit) => {
      const cv = document.createElement('canvas'); cv.width = TW * PX; cv.height = TH * PX; const g = cv.getContext('2d');
      g.fillStyle = lit ? '#000' : '#f4f1ea'; g.fillRect(0, 0, cv.width, cv.height);
      for (let f = 0; f < TH; f++) for (let b = 0; b < TW; b++) {
        const x = b * PX + 7, y = f * PX + 8, on = R(f * 13 + b * 7 + 3) > 0.32;
        if (lit) { if (on) { g.fillStyle = ['#ffd08a', '#ffc470', '#ffe0a8', '#ffe9c4', '#ffb866'][Math.floor(R(f * 5 + b) * 5)]; g.fillRect(x, y, PX - 14, PX - 17); } }
        else { g.fillStyle = on ? '#6f8199' : '#566678'; g.fillRect(x, y, PX - 14, PX - 17); g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(b * PX, f * PX + PX - 3, PX, 3); }
      }
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
    };
    const style = CITY_STYLES[plan.style] ? plan.style : null; // v8.30: the big grounds' own kind of city
    const styled = (lit) => { const t = mk(lit); if (style) { drawFacade(t.image.getContext('2d'), style, lit, PX); } return t; };
    winTex = styled(false); litTex = styled(true);
    towerMat = new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true, map: winTex, emissive: 0xffffff, emissiveMap: litTex, emissiveIntensity: 0, fog: false });
    hazed(towerMat, 'citytower');
    const solid = hazed(new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true, fog: false }), 'citysolid'); // roofs, tanks and trees: no windows
    const parts = [], roofs = [];
    // paints a part and tags it for the haze shader. `wall` = { x, z } of a box's centre, so its side edges can catch the sun.
    const tint = (geo, c, band = 0, top = 0, wall = null) => {
      const n = geo.attributes.position.count, pos = geo.attributes.position, nor = geo.attributes.normal;
      const a = new Float32Array(n * 3), hz = new Float32Array(n * 2), ed = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        // v9.6 baked ambient occlusion: a wall is up to 14% darker at its foot (the street, the stands and its neighbours shade it); roofs and tops are untouched
        const ao = Math.abs(nor.getY(i)) > 0.5 ? 1 : 0.86 + 0.14 * Math.min(1, Math.max(0, pos.getY(i)) / 10);
        a[i * 3] = c.r * ao; a[i * 3 + 1] = c.g * ao; a[i * 3 + 2] = c.b * ao; hz[i * 2] = band; hz[i * 2 + 1] = top;
        if (!wall || Math.abs(nor.getY(i)) > 0.5) continue;
        const tx = nor.getZ(i), tz = -nor.getX(i), side = Math.sign((pos.getX(i) - wall.x) * tx + (pos.getZ(i) - wall.z) * tz);
        ed[i * 3] = tx * side; ed[i * 3 + 2] = tz * side;
      }
      geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
      geo.setAttribute('aHaze', new THREE.BufferAttribute(hz, 2));
      geo.setAttribute('aEdge', new THREE.BufferAttribute(ed, 3));
      return geo;
    };
    const place = (geo, x, z, rotY, y = 0) => { geo.rotateY(rotY); geo.translate(x, y, z); return geo; };
    // a box whose window tile keeps its real size, whatever the building's size (u by width, v by height); top and bottom get the blank corner
    const wbox = (w, h, d, ou, ov) => {
      const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv;
      for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) {
        const i = f * 4 + k, u = uv.getX(i), v = uv.getY(i);
        if (f === 2 || f === 3) uv.setXY(i, 0.02, 0.98);
        else uv.setXY(i, ou + u * ((f < 2 ? d : w) / (BAY * TW)), ov + v * (h / (FLOOR * TH)));
      }
      return g.translate(0, h / 2, 0);
    };
    const addTower = (x, z, w, d, h, color, key, distFrac) => {
      const rotY = Math.atan2(-x, -z), ou = R(key * 3 + 1), ov = R(key * 3 + 2), col = color.clone().lerp(new THREE.Color(0xffffff), 0.22).lerp(hazeBlue, Math.min(0.9, 0.06 + 0.24 * distFrac));
      const band = hazeBand(Math.hypot(x, z)), wall = { x, z };
      const fogTop = plan.kind === 'lowrise' ? 0 : h; // a short building with a faded foot looks as if it floats
      if (band === 0) col.multiply(new THREE.Color(0.96, 0.9, 0.84)); // the near town is a shade darker and warmer than what is behind it
      const style = Math.floor(R(key * 7 + 5) * 5);
      if (style === 3) { // setback: a wide base and a narrower upper block
        parts.push(tint(place(wbox(w, h * 0.62, d, ou, ov), x, z, rotY), col, band, fogTop, wall));
        parts.push(tint(place(wbox(w * 0.68, h * 0.38, d * 0.68, ou, ov), x, z, rotY, h * 0.62), col.clone().multiplyScalar(0.96), band, fogTop, wall));
        return;
      }
      parts.push(tint(place(wbox(w, h, d, ou, ov), x, z, rotY), col, band, fogTop, wall));
      const rc = col.clone().multiplyScalar(0.78);
      if (style === 1) roofs.push(tint(place(new THREE.BoxGeometry(w * 0.7, h * 0.07 + 1.2, d * 0.7).translate(0, h + (h * 0.07 + 1.2) / 2, 0), x, z, rotY), rc, band, fogTop, wall)); // plant room
      else if (style === 2 && h < 60) roofs.push(tint(place(new THREE.ConeGeometry(Math.hypot(w, d) * 0.5, Math.min(14, w * 0.7), 4).rotateY(Math.PI / 4).translate(0, h + Math.min(14, w * 0.7) / 2, 0), x, z, rotY), new THREE.Color(0x7a6a62).lerp(hazeBlue, 0.25 * distFrac), band, fogTop)); // pitched roof
      else if (style === 4) { // tank and mast (the mast is thick and dark enough not to break up into pale streaks at 200 m)
        roofs.push(tint(place(new THREE.CylinderGeometry(w * 0.13, w * 0.13, 3.2, 8).translate(w * 0.2, h + 1.6, d * 0.15), x, z, rotY), rc, band, fogTop));
        roofs.push(tint(place(new THREE.CylinderGeometry(0.35, 0.55, 8, 5).translate(-w * 0.2, h + 4, -d * 0.1), x, z, rotY), col.clone().multiplyScalar(0.45), band, fogTop));
      }
    };
    // main layer: the planned towers
    if (style) buildCity({ style, buildings: cityLayout(style, plan.landmarks.filter((l) => !WIDE.has(l.id)).map((l) => l.a)), tint, place, wbox, parts, roofs });
    else plan.towers.forEach((t, i) => {
      // low-rise: small buildings among the trees; out on the horizon a lone one looked as if it floated on the sea or the mountain behind
      const low = plan.kind === 'lowrise', r = low ? t.r * 0.7 : t.r, k = low ? 0.65 : 1;
      const x = Math.cos(t.a) * r, z = Math.sin(t.a) * r, c = pal[t.tone % pal.length].clone().offsetHSL(0, 0, (R(i) - 0.5) * 0.07);
      addTower(x, z, t.w * k, t.d * k, t.h * k, c, i, low ? 0.2 : 0.45 + (t.r - 170) / 60);
    });
    // far layer: faint tall slabs on the horizon (very pale and blue, the oldest haze). v8.14: only behind cities with tall buildings
    const layers = style ? { ...cityLayers(plan.kind), far: style === 'glass' ? 16 : 0, town: 0 } : cityLayers(plan.kind);
    for (let i = 0; i < layers.far; i++) {
      const a = (i / layers.far) * TAU + R(i + 40) * 0.1, r = 285 + R(i + 41) * 25, h = 40 + R(i + 42) * 90, w = 16 + R(i + 43) * 22;
      addTower(Math.cos(a) * r, Math.sin(a) * r, w, w * (0.7 + R(i + 44) * 0.3), h, hazeBlue.clone().multiplyScalar(0.9), 200 + i, 3.2);
    }
    // near layer: a town just behind the stands, so the roofs have something in front of the towers
    for (let i = 0; i < layers.town; i++) {
      const a = (i / layers.town) * TAU + (R(i + 60) - 0.5) * 0.12, r = 118 + R(i + 61) * 34, h = (9 + R(i + 62) * 18) * layers.townScale, w = 10 + R(i + 63) * 10;
      addTower(Math.cos(a) * r, Math.sin(a) * r, w, w * (0.7 + R(i + 64) * 0.3), h, pal[(i + 1) % pal.length].clone().multiplyScalar(0.92), 300 + i, 0.05);
    }
    const city = new THREE.Mesh(mergeGeometries(parts), towerMat); city.frustumCulled = false; group.add(city);
    plantTrees(plan.trees, roofs, tint, hazeBlue);
    const tops = new THREE.Mesh(mergeGeometries(roofs), solid); tops.frustumCulled = false; group.add(tops);
    reg(solid, 0xffffff, 0.1); reg(towerMat, 0xffffff, 0.08); // v8.14: distance is faded in the shader, by layer
    mats.forEach((e) => { if (e.m === towerMat || e.m === solid) e.noEmissive = true; });
  }

  // day / dusk / night tint, called from the stadium's setTime
  const fogCol = new THREE.Color(), hazeSky = new THREE.Color();
  function setTime(T) {
    fogCol.set(T.fog);
    if (layered) fogCol.lerp(hazeSky.set(T.skyTop), 0.22); // v8.10: the haze leans toward the sky's blue
    air.uHaze.value.copy(fogCol);
    air.uLowFog.value = 0.55 - 0.35 * T.night; // less at night, so the lit windows stay
    air.uSunDir.value.set(T.sunPos[0], 0, T.sunPos[2]).normalize();
    air.uRim.value.set(T.sunColor).multiplyScalar(rimStrength(T.night, T.sunScale));
    for (const e of mats) {
      const { m, base, haze } = e;
      if (e.glow) { m.emissive.setHex(0xffd49a); m.emissiveIntensity = T.night * e.glow; m.color.copy(base).lerp(fogCol, 0.5); continue; } // lamps: lit at night only
      m.color.copy(base).multiplyScalar(1 - 0.5 * T.night).lerp(fogCol, Math.min(0.85, haze * 0.9 + 0.16)); // v8.7.2: a little hazier at distance
      if (e.nightDim) m.color.multiplyScalar(1 - e.nightDim * T.night); // v8.30: the floodlights do not reach the mountains
      if (m.emissive && !e.noEmissive) m.emissive.copy(m.color).multiplyScalar(0.3 * (1 - T.night)); // lifts faces turned away from the sun, so far-off buildings do not go black
      if (e.warm) m.emissive.setHex(0xffc98a).multiplyScalar(e.warm * T.night * 0.55); // v8.11: floodlit marble at night
    }
    if (towerMat) towerMat.emissiveIntensity = T.night * (layered ? 1.85 : 1.8); // v9.6: lit windows glow a little more (was 1.5)
  }
  function dispose() { if (winTex) winTex.dispose(); if (litTex) litTex.dispose(); }
  return { group, setTime, dispose };
}
