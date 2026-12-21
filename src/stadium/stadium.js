import { shapeFor } from './stadiumshape.js';
import { CITY_STYLES } from '../scenery/cities.js';
import { buildRural, picnicSeats, BANK_DEPTH } from '../scenery/rural.js';
import { buildMediaCentre } from './grounddress.js';
import { splitFor, sideOf } from './crowd.js';
import { createBackdrop } from '../scenery/backdrop.js';
import { createSkyLife } from '../scenery/skylife.js';
import { bowlLayout } from './groundprofile.js';
import { roofTint, standShadow, underRoofShade } from '../render/depth.js';
import { dressBowl, dressRoof, dressTowers, dressScreenFrame, dressForeground, roofMaterials, roofUnderside, roofLip, buildPavilion, buildClubhouse, buildClockTower, buildBoards, buildSightscreens, dressRim, dressBeams, FLAG_TIME } from './grounddress.js';
import * as THREE from 'three';
import { WEATHER, weatherLook, RAIN, rainField, rainCount, rainStep } from '../weather/weather.js';

// Stadium: terraced bowl + animated crowd + roof + floodlight towers + big screen +
// LED ad boards + sky/clouds/stars + camera flashes + confetti, with day/dusk/night looks.
// The crowd is animated in the vertex shader (bob, excitement, Mexican wave), so
// thousands of spectators cost almost nothing per frame.

const SPONSORS = ['VELTRIX', 'KORAVA TEA', 'ZENDOR AIR', 'AUREON BANK', 'BLIPPO MOBILE', 'FJORDA FOODS', 'QUASAR SPORTS', 'MERIDIA'];
const SPONSOR_COLORS = ['#e63946', '#2a9d8f', '#3a86ff', '#f4a261', '#8338ec', '#06d6a0', '#ef476f', '#ffd166'];

export const TIMES = {
  day: {
    skyTop: 0x4a90d9, skyHorizon: 0xcfe8f8, fog: 0xcfe8f8, fogNear: 90, fogFar: 260,
    hemiSky: 0xdceaff, hemiGround: 0x3f7a3a, hemi: 0.68,
    sunColor: 0xffefd2, sun: 2.0, sunPos: [48, 36, 6], // v8.10: lower and from the side, so shadows fall across the pitch where the camera sees them
    flood: 0, glow: 0.12, stars: 0, clouds: 0.95, night: 0, exposure: 1.0, warm: 0xffe3bf, warmAmt: 0.42,
  },
  dusk: {
    skyTop: 0x27356f, skyHorizon: 0xf29a5a, fog: 0xc98660, fogNear: 70, fogFar: 240,
    hemiSky: 0xffb888, hemiGround: 0x30402c, hemi: 0.46,
    sunColor: 0xff9a50, sun: 1.5, sunPos: [-55, 20, 28],
    flood: 0.6, glow: 0.7, stars: 0.25, clouds: 0.6, night: 0.45, exposure: 1.04, warm: 0xff9a55, warmAmt: 0.62,
  },
  night: {
    skyTop: 0x030814, skyHorizon: 0x16264a, fog: 0x0a1428, fogNear: 60, fogFar: 230,
    hemiSky: 0x6f86c0, hemiGround: 0x1b2a1b, hemi: 0.2,
    sunColor: 0xe6eeff, sun: 1.25, sunPos: [50, 40, 10], // v8.10: the night key light sits low like a floodlight tower, so night shadows are long and visible
    flood: 1.0, floodK: 0.6, glow: 1.0, stars: 1, clouds: 0.0, night: 1, exposure: 0.98, warm: 0x35487a, warmAmt: 0.3,
  },
};

function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function inGapOrCut(gaps, a) { for (const g of gaps) { const d = Math.atan2(Math.sin(a - g.a), Math.cos(a - g.a)); if (Math.abs(d) < g.w / 2 + 0.004) return true; } return false; }

/** The big screen when a game does not bring its own: a title and a ticker. `initial` is the starting state, `keys` the fields `setScreen` may change. */
export const DEFAULT_SCOREBOARD = {
  size: [640, 240],
  initial: { team: 'PRIME TIME', ticker: 'WELCOME TO PRIME TIME  •  ' },
  keys: ['team', 'ticker'],
  draw(g, screen, t, W, H) {
    const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#0d1b3a'); bg.addColorStop(1, '#050b1a');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    g.fillStyle = '#fff'; g.font = '800 64px system-ui, sans-serif'; g.textAlign = 'center'; g.fillText(String(screen.team).toUpperCase(), W / 2, 110);
    g.font = '600 24px system-ui, sans-serif'; g.fillStyle = '#cfe3ff';
    const tw = g.measureText(screen.ticker).width || 1, off = -((t * 60) % tw);
    for (let x = off; x < W; x += tw) g.fillText(screen.ticker, x, H - 17);
  },
};

/**
 * @param {object} [o]
 * @param {object} [o.scoreboard]    what the big screen shows: { size, initial, keys, draw(g, screen, t, W, H) } (see DEFAULT_SCOREBOARD).
 *                                   The engine adds the scanlines and the full-screen flash on top.
 * @param {object} [o.celebrations]  kind -> (fx) => void, run by `celebrate(kind, where)`. `fx` = { burst, at, flashScreen, excite, wave, boundary, R0 }.
 * @param {boolean} [o.sightscreens] the white screens behind the bowler's and batter's ends (cricket); off by default
 */
export function createStadium(scene, { boundary = 62, sun, hemi, seed = 7, shape = shapeFor(null), skyline, profile = null, venueId = null, scoreboard = DEFAULT_SCOREBOARD, celebrations = {}, sightscreens = false } = {}) {
  const flat = new URLSearchParams(location.search).has('flat'); // ?flat: the plainer look, for before-and-after comparisons
  profile = profile && !flat ? profile : null; // v8.10: ?flat keeps the single ring
  if (!flat) shape = { ...shape, roofColor: roofTint(venueId, shape.roofColor) }; // v8.14: grounds with the same plain roof get their own tint
  const rnd = mulberry(seed);
  const rural = shape.rural && !flat; // v8.30: a country ground, with no bowl, roof or city round it
  if (rural && skyline) skyline = { ...skyline, towers: [] };
  const U = {
    uTime: { value: 0 }, uExcite: { value: 0 }, uWave: { value: 0 }, uWaveT: { value: 0 },
    uNight: { value: 0 }, uDensity: { value: 1 },
    // v7.5 crowd behaviour: per-side reaction (x side A's fans, y side B's fans, z neutrals; -1 sit and groan .. +1 stand and cheer), idle chatter, flag share
    uReact: { value: new THREE.Vector3() }, uIdle: { value: 0 }, uFlags: { value: 0 },
  };
  const root = new THREE.Group();
  scene.add(root);

  // ---------------------------------------------------------------- terraced bowl
  const ROWS = shape.rows, R0 = boundary + 7.5, DR = shape.dr, H0 = shape.h0, DH = shape.dh;
  const rowR = (k) => R0 + k * DR;
  const rowH = (k) => H0 + k * DH;
  const layout = profile ? bowlLayout(shape, profile, R0) : null; // v8.10: two tiers, stands, gaps (src/stadium/groundprofile.js)
    // a partial roof covers an arc centred behind the batter (+z); the shade, the roof, its rim and its pillars all use these
  const roofArc = shape.arc, roofStart = Math.PI / 2 - roofArc / 2;
  const roofCovers = (a) => shape.roof !== 'none' && (shape.roof !== 'partial' || Math.abs(Math.atan2(Math.sin(a - Math.PI / 2), Math.cos(a - Math.PI / 2))) <= roofArc / 2);
  const shadeAt = (a, row) => (flat || !roofCovers(a) ? 1 : underRoofShade(row, ROWS));
  const dressed = layout ? dressBowl(root, { layout, profile, shape, backShade: profile.backShade ? shadeAt : null }) : null;
  const crowdGaps = dressed ? [...dressed.gaps, ...(dressed.cut ? [{ a: dressed.cut.a, w: dressed.cut.w }] : [])] : [];
  if (!layout && !rural) {
    const pts = [new THREE.Vector2(R0 - DR / 2, 0)];
    for (let k = 0; k < ROWS; k++) {
      pts.push(new THREE.Vector2(rowR(k) - DR / 2, rowH(k)), new THREE.Vector2(rowR(k) + DR / 2, rowH(k)));
    }
    const rb = rowR(ROWS - 1) + DR / 2, hb = rowH(ROWS - 1) + 2.6;
    pts.push(new THREE.Vector2(rb, hb), new THREE.Vector2(rb + 0.5, hb), new THREE.Vector2(rb + 0.5, 0));
    const lathe = new THREE.LatheGeometry(pts, 128);
    { // v8.14: the back rows darken where a roof hangs over them
      const base = new THREE.Color(shape.bowlColor), pos = lathe.attributes.position, col = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) {
        const r = Math.hypot(pos.getX(i), pos.getZ(i)), a = Math.atan2(pos.getZ(i), pos.getX(i));
        const sh = r > rb + 0.1 ? 1 : shadeAt(a, (r - R0) / DR);
        col[i * 3] = base.r * sh; col[i * 3 + 1] = base.g * sh; col[i * 3 + 2] = base.b * sh;
      }
      lathe.setAttribute('color', new THREE.BufferAttribute(col, 3));
    }
    const bowl = new THREE.Mesh(lathe, new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true, side: THREE.DoubleSide }));
    bowl.receiveShadow = true;
    root.add(bowl);
  }
  const topH = layout ? layout.topH : rural ? 3 : rowH(ROWS - 1), outerR = layout ? layout.outerR : rural ? R0 + BANK_DEPTH : rowR(ROWS - 1) + DR / 2 + 0.5;

  // Roof (v7.2: shape per venue) + pillars
  const roofLift = shape.roof === 'none' ? 0 : 4.2;
  const roofY = topH + roofLift;
  const roofDress = layout && shape.roof !== 'none' ? dressRoof(root, { layout, profile, shape, spans: dressed.spans, gaps: dressed.gaps }) : null;
  let roofUnderMat = roofDress ? roofDress.underMat : null;
  if (!layout && shape.roof !== 'none') {
    const accMat = new THREE.MeshLambertMaterial({ color: shape.accent });
    const { top, under } = roofMaterials(shape.roofColor);
    roofUnderMat = under;
    const arc = roofArc, start = roofStart;
    // one roof surface, both faces. CylinderGeometry measures its angle from +z, so an arc centred there starts at -arc/2.
    const skin = (rOut, rIn, h, y, segs, theta0, theta) => {
      const geo = new THREE.CylinderGeometry(rOut, rIn, h, segs, 1, true, theta0, theta);
      const a = new THREE.Mesh(geo, top), b = new THREE.Mesh(roofUnderside(geo.clone(), shape.roofColor, rIn, rOut), under);
      a.position.y = y; b.position.y = y - 0.08; root.add(a, b);
    };
    if (shape.roof === 'sails') {
      const N = 8; // sail-roof: eight canopy segments, alternate ones lifted so the roofline looks like sails
      for (let i = 0; i < N; i++) {
        const a0 = (i / N) * Math.PI * 2, lift = i % 2 ? 2.6 : 0;
        skin(outerR + 4 + lift, R0 + 1.5, 2.2 + lift, roofY + 1.1 + lift / 2, 12, a0, Math.PI * 2 / N * 0.94);
      }
    } else if (shape.roof === 'ring') {
      skin(outerR + 2, R0 + 2.5, 1.2, roofY + 0.6, 96, 0, Math.PI * 2);
      const hoop = new THREE.Mesh(new THREE.TorusGeometry(outerR + 2, 0.5, 6, 96).rotateX(Math.PI / 2), accMat);
      hoop.position.y = roofY + 1.2; root.add(hoop);
    } else {
      skin(outerR + 4, R0 + 1.5, 2.2, roofY + 1.1, 96, -arc / 2, arc);
    }
    const partial = shape.roof === 'partial';
    const rim = new THREE.Mesh(new THREE.TorusGeometry(R0 + 1.5, 0.18, 6, 96, partial ? arc : Math.PI * 2).rotateX(Math.PI / 2), accMat);
    if (partial) rim.rotation.y = -start;
    rim.position.y = roofY;
    root.add(rim);
    if (!flat) { // a pale lip under the rim
      const lip = new THREE.Mesh(roofLip(shape.roof === 'ring' ? R0 + 2.5 : R0 + 1.5, roofY - 0.3, partial ? arc : Math.PI * 2), new THREE.MeshLambertMaterial({ color: shape.roofColor, emissive: 0x333333 }));
      if (partial) lip.rotation.y = -start;
      root.add(lip);
    }
    const N = 32;
    const pil = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.18, 0.22, roofY, 6), new THREE.MeshLambertMaterial({ color: 0x4a5560 }), N);
    const m = new THREE.Matrix4();
    let used = 0;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      const rel = ((a - start) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
      if (shape.roof === 'partial' && rel > arc) continue;
      m.makeTranslation(Math.cos(a) * (R0 + 1.5), roofY / 2, Math.sin(a) * (R0 + 1.5));
      pil.setMatrixAt(used++, m);
    }
    pil.count = used;
    root.add(pil);
  }
  const roofTopH = roofDress ? roofDress.roofTopH : shape.roof === 'none' ? topH + 1 : topH + 4.2 + 2.2;
  if (layout && !rural) dressRim(root, { r: roofDress ? roofDress.roofOuter - 1.2 : outerR - 0.8, y: roofTopH - (roofDress ? 0.4 : 1), count: 14, startDeg: 7 }); // v9.7: flags and bunting round the rim (3 draw calls)

  // v7.2: one landmark per venue feature
  if (shape.extra === 'palms' && (flat || !skyline)) { // v8.14: the backdrop plants the trees; this ring is only for ?flat
    const trunkMat = new THREE.MeshLambertMaterial({ color: 0x7a5a3a }), leafMat = new THREE.MeshLambertMaterial({ color: 0x2f8a46 });
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2 + 0.07, r = outerR + 13 + (i % 3) * 2.2, h = 7 + (i % 4);
      const t = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.36, h, 6), trunkMat);
      t.position.set(Math.cos(a) * r, h / 2, Math.sin(a) * r);
      const lv = new THREE.Mesh(new THREE.ConeGeometry(3.2, 1.6, 7), leafMat);
      lv.position.set(t.position.x, h + 0.2, t.position.z);
      root.add(t, lv);
    }
  } else if (shape.extra === 'pavilion' && !layout && !rural) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(5, 5, 20), new THREE.MeshLambertMaterial({ color: 0xefe9dc }));
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 4.2, 2.6, 4).rotateY(Math.PI / 4).scale(1, 1, 2.6), new THREE.MeshLambertMaterial({ color: 0x8a3b2e }));
    top.position.y = 3.8; g.add(body, top);
    g.position.set(R0 + 3.5 + 2.5, rowH(2) + 2.2, 0);
    root.add(g);
  }

  // ---------------------------------------------------------------- crowd (GPU animated)
  const seats = [];
  const picnic = rural ? picnicSeats(R0, rnd) : null;
  if (picnic) { seats.push(...picnic.seats); buildRural(root, { R0, rnd, blankets: picnic.blankets, desert: venueId === 'gwadar' }); }
  const rowList = rural ? [] : layout ? layout.rows : Array.from({ length: ROWS }, (_, k) => ({ r: rowR(k), h: rowH(k), shade: 1 }));
  for (let k = 0; k < rowList.length; k++) {
    const { r, h, shade } = rowList[k], n = Math.floor((2 * Math.PI * r) / 0.82);
    for (let i = 0; i < n; i++) {
      if (i % 26 < 2) continue;              // aisles
      if (rnd() > shape.fill - k * 0.01) continue; // empty seats
      const a = (i / n) * Math.PI * 2 + (rnd() - 0.5) * 0.004;
      if (layout && inGapOrCut(crowdGaps, a)) continue; // v8.10: no seats in the stairways, or where the signature building stands
      seats.push({ x: Math.cos(a) * (r + (rnd() - 0.5) * 0.15), z: Math.sin(a) * (r + (rnd() - 0.5) * 0.15), y: h, s: 0.92 + rnd() * 0.2, ph: rnd(), shade: layout ? shade * (profile.backShade && rowList[k].tier === 1 ? shadeAt(a, k) : 1) : shadeAt(a, k) });
    }
  }
  const NS = seats.length;
  const bodyGeo = new THREE.CapsuleGeometry(0.2, 0.46, 3, 6).translate(0, 0.52, 0);
  const headGeo = new THREE.SphereGeometry(0.15, 6, 5).translate(0, 1.07, 0);
  const phase = new Float32Array(NS);
  seats.forEach((s, i) => { phase[i] = s.ph; });
  const sideArr = new Float32Array(NS);
  bodyGeo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phase, 1));
  headGeo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phase, 1));
  bodyGeo.setAttribute('aSide', new THREE.InstancedBufferAttribute(sideArr, 1));
  headGeo.setAttribute('aSide', new THREE.InstancedBufferAttribute(sideArr, 1));

  function crowdMaterial() {
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>',
          '#include <common>\nattribute float aPhase;\nattribute float aSide;\nuniform float uTime;\nuniform float uExcite;\nuniform float uWave;\nuniform float uWaveT;\nuniform float uDensity;\nuniform vec3 uReact;\nuniform float uIdle;')
        .replace('#include <begin_vertex>',
          `#include <begin_vertex>
           vec3 ip = instanceMatrix[3].xyz;
           float ang = atan(ip.z, ip.x);
           float wv = smoothstep(0.35, 1.0, sin(ang * 3.0 - uWaveT)) * uWave;
           float bob = 0.025 * sin(uTime * 1.7 + aPhase * 6.28)
                     + uExcite * 0.26 * abs(sin(uTime * (5.0 + aPhase * 3.0) + aPhase * 20.0));
           float rv = aSide < 0.5 ? uReact.z : (aSide < 1.5 ? uReact.x : uReact.y);
           float stand = max(rv, 0.0), sit = max(-rv, 0.0);
           float chant = abs(sin(uTime * (4.0 + aPhase * 2.0) + aPhase * 17.0));
           float hop = uIdle * pow(max(0.0, sin(uTime * 0.9 + aPhase * 60.0)), 24.0) * 0.12;
           transformed.y *= 1.0 + 0.12 * stand - 0.1 * sit;
           transformed.y += stand * (0.16 + 0.12 * chant) - sit * 0.1 + hop;
           transformed.y += bob + wv * 0.5;
           if (aPhase > uDensity) transformed *= 0.0; // v7.0 quality tiers: aPhase is uniform in [0,1), so this thins the crowd evenly
           transformed.x += uExcite * 0.04 * sin(uTime * 9.0 + aPhase * 30.0);`);
    };
    mat.customProgramCacheKey = () => 'crowd';
    return mat;
  }
  const bodies = new THREE.InstancedMesh(bodyGeo, crowdMaterial(), NS);
  const heads = new THREE.InstancedMesh(headGeo, crowdMaterial(), NS);
  bodies.frustumCulled = heads.frustumCulled = false;
  {
    const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
    const HATS = [0xf2f2f2, 0x1b2a49, 0x2a2a2a, 0xb8352c, 0xc9b27a].map((c) => new THREE.Color(c));
    const skins = [0xf1c9a5, 0xe0b48f, 0xc68c5e, 0x9a6a45, 0x6f4a30, 0xffdcb8].map((c) => new THREE.Color(c));
    seats.forEach((s, i) => {
      { const w = 0.9 + 0.22 * ((s.ph * 37.3) % 1), d = 0.9 + 0.2 * ((s.ph * 53.7) % 1); sc.set(s.s * w, s.s, s.s * d); } // v8.7: wider and narrower spectators (from the seat phase, so no extra random draws)
      p.set(s.x, s.y, s.z);
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(-s.x, -s.z));
      m.compose(p, q, sc);
      bodies.setMatrixAt(i, m);
      heads.setMatrixAt(i, m);
      heads.setColorAt(i, skins[(rnd() * skins.length) | 0].clone().multiplyScalar(s.shade ?? 1));
      { const hf = (s.ph * 91.7) % 1; if (hf < 0.13) heads.setColorAt(i, HATS[(hf * 100 | 0) % HATS.length].clone().multiplyScalar(s.shade ?? 1)); } // v8.7: some wear a cap or hat
    });
  }
  const NEUTRALS = [0xeeeeee, 0x222222, 0xc0392b, 0x2980b9, 0xf1c40f, 0x27ae60].map((c) => new THREE.Color(c));

  // v7.5 flags: a small share of spectators carry a flag that is raised and waved when their side cheers.
  const flagSeat = [];
  seats.forEach((s, i) => { if (s.ph < 0.16) flagSeat.push(i); });
  const NF = flagSeat.length;
  const fSide = new Float32Array(NF), fPhase = new Float32Array(NF), fRank = new Float32Array(NF);
  { const r3 = mulberry(seed + 7); flagSeat.forEach((si, j) => { fPhase[j] = seats[si].ph; fRank[j] = r3(); }); }
  function flagMaterial(isCloth) {
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide });
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>',
          '#include <common>\nattribute float aPhase;\nattribute float aSide;\nattribute float aRank;\nuniform float uTime;\nuniform vec3 uReact;\nuniform float uFlags;\nuniform float uIdle;')
        .replace('#include <begin_vertex>',
          `#include <begin_vertex>
           float rv = aSide < 1.5 ? uReact.x : uReact.y;
           float vis = (aSide < 0.5 || aRank > uFlags) ? 0.0 : smoothstep(0.2, 0.6, rv);
           float chant = abs(sin(uTime * (4.0 + aPhase * 2.0) + aPhase * 17.0));
           ${isCloth ? 'transformed.z += sin(uTime * 8.0 + (position.x - 0.15) * 10.0 + aPhase * 6.0) * 0.09 * (position.x - 0.15);' : ''}
           transformed.y = 1.0 + (transformed.y - 1.0) * vis;
           transformed.y += max(rv, 0.0) * (0.16 + 0.12 * chant);
           transformed.x += sin(uTime * 6.0 + aPhase * 9.0) * 0.05 * vis;
           if (vis < 0.01) transformed *= 0.0;`);
    };
    mat.customProgramCacheKey = () => (isCloth ? 'flagcloth' : 'flagpole');
    return mat;
  }
  const clothGeo = new THREE.PlaneGeometry(0.6, 0.36, 6, 1).translate(0.45, 1.52, 0);
  const poleGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.75, 4).translate(0.15, 1.35, 0);
  for (const g of [clothGeo, poleGeo]) {
    g.setAttribute('aPhase', new THREE.InstancedBufferAttribute(fPhase, 1));
    g.setAttribute('aSide', new THREE.InstancedBufferAttribute(fSide, 1));
    g.setAttribute('aRank', new THREE.InstancedBufferAttribute(fRank, 1));
  }
  const cloths = new THREE.InstancedMesh(clothGeo, flagMaterial(true), Math.max(1, NF));
  const poles = new THREE.InstancedMesh(poleGeo, flagMaterial(false), Math.max(1, NF));
  cloths.frustumCulled = poles.frustumCulled = false;
  cloths.count = poles.count = NF;
  {
    const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), pc = new THREE.Color(0xdddddd);
    flagSeat.forEach((si, j) => {
      const s = seats[si];
      p.set(s.x, s.y, s.z); sc.setScalar(s.s);
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(-s.x, -s.z));
      m.compose(p, q, sc);
      cloths.setMatrixAt(j, m); poles.setMatrixAt(j, m);
      poles.setColorAt(j, pc); cloths.setColorAt(j, pc);
    });
  }

  // a/b are the two sides' shirt colours; opts.split picks the share of each side's fans (home bias), opts.flagA/flagB colour the flags.
  function setCrowdColors(a, b, opts = {}) {
    const ca = new THREE.Color(a), cb = new THREE.Color(b), c = new THREE.Color();
    const fa = new THREE.Color(opts.flagA ?? a), fb = new THREE.Color(opts.flagB ?? b);
    const split = opts.split || splitFor({});
    const r2 = mulberry(seed + 99);
    for (let i = 0; i < NS; i++) {
      const side = sideOf(r2(), split);
      sideArr[i] = side;
      if (side === 1) c.copy(ca); else if (side === 2) c.copy(cb); else c.copy(NEUTRALS[(r2() * NEUTRALS.length) | 0]);
      c.offsetHSL(0, 0, (r2() - 0.5) * 0.18);
      c.multiplyScalar(seats[i].shade ?? 1); // v8.10: rows under an overhang sit in shade
      bodies.setColorAt(i, c);
    }
    bodies.instanceColor.needsUpdate = true;
    bodyGeo.attributes.aSide.needsUpdate = true; headGeo.attributes.aSide.needsUpdate = true;
    flagSeat.forEach((si, j) => {
      const side = sideArr[si];
      fSide[j] = side;
      cloths.setColorAt(j, side === 2 ? fb : fa);
    });
    cloths.instanceColor.needsUpdate = true;
    clothGeo.attributes.aSide.needsUpdate = true; poleGeo.attributes.aSide.needsUpdate = true;
  }
  setCrowdColors(0x2255cc, 0xffffff);
  heads.instanceColor.needsUpdate = true;
  root.add(bodies, heads, cloths, poles);

  // ---------------------------------------------------------------- floodlight towers
  const towers = [];
  const floods = [];
  {
    const poleMat = new THREE.MeshLambertMaterial({ color: 0x59636e });
    const lampTex = (() => {
      const c = document.createElement('canvas'); c.width = c.height = 128;
      const g = c.getContext('2d');
      g.fillStyle = '#222'; g.fillRect(0, 0, 128, 128);
      for (let y = 0; y < 6; y++) for (let x = 0; x < 6; x++) {
        const gr = g.createRadialGradient(12 + x * 20, 12 + y * 20, 1, 12 + x * 20, 12 + y * 20, 9);
        gr.addColorStop(0, '#fff'); gr.addColorStop(1, '#bcd');
        g.fillStyle = gr; g.beginPath(); g.arc(12 + x * 20, 12 + y * 20, 8, 0, 7); g.fill();
      }
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
    })();
    const glowMat = (() => { // radial white-warm falloff for the lamp halos
      const c = document.createElement('canvas'); c.width = c.height = 128;
      const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 2, 64, 64, 62);
      gr.addColorStop(0, 'rgba(255,250,235,0.95)'); gr.addColorStop(0.25, 'rgba(255,240,205,0.45)'); gr.addColorStop(1, 'rgba(255,235,190,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      return new THREE.SpriteMaterial({ map: t, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    })();
    const TR = outerR + 8;
    if (layout) towers.push(...dressTowers(root, { angles: shape.towerAngles, TR, H: shape.towerH, lampMatFactory: () => new THREE.MeshBasicMaterial({ map: lampTex, color: 0x555555 }), glowSpriteMat: glowMat }));
    else for (const deg of shape.towerAngles) {
      const a = (deg * Math.PI) / 180;
      const x = Math.cos(a) * TR, z = Math.sin(a) * TR, H = shape.towerH;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.9, H, 8), poleMat);
      pole.position.set(x, H / 2, z);
      const head = new THREE.Group();
      head.position.set(x, H + 2.5, z);
      const mat = new THREE.MeshBasicMaterial({ map: lampTex, color: 0x555555 });
      const panel = new THREE.Mesh(new THREE.BoxGeometry(9, 5.5, 0.6), [poleMat, poleMat, poleMat, poleMat, mat, poleMat]);
      head.add(panel);
      head.lookAt(0, 6, 0);
      // v8.7.2 glare: a soft additive halo in front of each lamp panel, strongest at night (fades with T.glow)
      const halo = new THREE.Sprite(glowMat.clone());
      halo.position.set(x, H + 2.5, z); halo.scale.set(26, 20, 1); halo.renderOrder = 3;
      root.add(pole, head, halo);
      towers.push({ mat, x, z, H, halo });
    }
    for (const t of (towers.length === 6 ? [towers[1], towers[2], towers[4], towers[5]] : towers)) {
      const s = new THREE.SpotLight(0xfff3dd, 0, 0, 0.75, 0.6, 0);
      s.position.set(t.x, t.H + 2, t.z);
      s.target.position.set(0, 0, 0);
      root.add(s, s.target);
      floods.push(s);
    }
  }

  // ---------------------------------------------------------------- LED ad boards
  const ledTex = (() => {
    const c = document.createElement('canvas'); c.width = 2048; c.height = 64;
    const g = c.getContext('2d');
    const w = c.width / SPONSORS.length;
    SPONSORS.forEach((s, i) => {
      g.fillStyle = SPONSOR_COLORS[i]; g.fillRect(i * w, 0, w, 64);
      g.fillStyle = 'rgba(255,255,255,0.95)'; g.font = '800 34px system-ui, sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(s, i * w + w / 2, 34);
      g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(i * w, 0, 3, 64);
    });
    const t = new THREE.CanvasTexture(c);
    t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
    t.repeat.set(-2, 1);
    return t;
  })();
  const ledMat = new THREE.MeshBasicMaterial({ map: ledTex, side: THREE.BackSide, color: 0xaaaaaa });
  buildBoards(root, { boundary, ledMat }); // v8.10: thick boards (a leaning face, a cap, a plinth, a pillar between panels)
  // v8.7: sightscreens behind the bowler's end and the batter's end: white by day, dark under floodlights (v8.10: framed in panels, with legs and wheels)
  let sightMat = null;
  if (sightscreens) {
    sightMat = new THREE.MeshLambertMaterial({ color: 0xf2f2ee });
    buildSightscreens(root, { boundary, sightMat, frameHex: profile ? profile.sightFrame : 0x2a2f36 });
  }

  const beams = layout && towers.length ? dressBeams(root, towers) : null; // v9.7: faint light beams from the floodlight heads
  if (layout) { // v8.10: the signature building, and the things around the field
    const cut = dressed.cut;
    if (cut) {
      const deg = (cut.a * 180) / Math.PI;
      if (profile.sig === 'pavilion') buildPavilion(root, { angle: deg, r: R0 + 0.7, ...(profile.sigColor ? { brickHex: profile.sigColor } : {}) });
      else if (profile.sig === 'clock-tower') { buildClubhouse(root, { angle: deg, r: R0 + 0.7 }); buildClockTower(root, { angle: deg, r: layout.outerR + 1.5 }); }
    }
    dressForeground(root, { boundary, profile, shape, avoid: [-Math.PI / 2, Math.PI / 2] });
  }

  if (profile && profile.mediaCentre !== undefined) buildMediaCentre(root, { angle: profile.mediaCentre, r: outerR + 6, y: roofTopH + 3 });

  // v8.14: the shadow the stands on the sun's side throw over the outfield: a soft dark band inside the rope, placed by setTime
  const shadowU = { uSun: { value: new THREE.Vector2(1, 0) }, uLen: { value: 12 }, uAlpha: { value: 0 }, uEdge: { value: R0 - DR / 2 } };
  if (!flat) {
    const band = new THREE.Mesh(
      new THREE.RingGeometry(R0 - 34, R0 - DR / 2, 160, 1).rotateX(-Math.PI / 2),
      new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, fog: false, uniforms: shadowU,
        vertexShader: 'varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: 'uniform vec2 uSun; uniform float uLen; uniform float uAlpha; uniform float uEdge; varying vec2 vP; void main(){ float r = length(vP); float face = max(dot(vP / r, uSun), 0.0); float reach = uLen * face + 0.001; float a = uAlpha * (1.0 - smoothstep(reach * 0.65, reach, uEdge - r)) * smoothstep(0.0, 0.3, face); gl_FragColor = vec4(0.01, 0.03, 0.06, a); }',
      })
    );
    band.position.y = 0.04; band.renderOrder = 1;
    root.add(band);
  }

  // ---------------------------------------------------------------- big screen
  const [SW, SH] = scoreboard.size || [640, 240];
  const sCanvas = document.createElement('canvas'); sCanvas.width = SW; sCanvas.height = SH;
  const sg = sCanvas.getContext('2d');
  const sTex = new THREE.CanvasTexture(sCanvas); sTex.colorSpace = THREE.SRGBColorSpace;
  const screen = { flagImg: null, ...scoreboard.initial, flash: '', flashColor: '#fff', flashT: 0, dirty: true, last: 0 };
  {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(21.2, 8.7, 0.8), new THREE.MeshLambertMaterial({ color: 0x1b1f26 }));
    const disp = new THREE.Mesh(new THREE.PlaneGeometry(20, 7.5), new THREE.MeshBasicMaterial({ map: sTex }));
    const g = new THREE.Group();
    g.add(frame); disp.position.z = 0.42; g.add(disp);
    g.position.set(0, roofTop() + 6.2, -(outerR + (layout ? 5 : 2)));
    root.add(g);
    if (layout) dressScreenFrame(root, { x: 0, y: g.position.y, z: g.position.z, yaw: 0 }); // v8.10: a steel truss frame with a catwalk
    else for (const sx of [-8, 8]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.7, 12, 0.7), new THREE.MeshLambertMaterial({ color: 0x3a424d }));
      post.position.set(sx, g.position.y - 6, g.position.z - 0.2);
      root.add(post);
    }
  }
  function roofTop() { return roofTopH; }

  function setScreen(o) {
    if (o.flagURL && o.flagURL !== screen._flagURL) {
      screen._flagURL = o.flagURL;
      const img = new Image();
      img.onload = () => { screen.flagImg = img; screen.dirty = true; };
      img.src = o.flagURL;
    }
    for (const k of scoreboard.keys) if (o[k] !== undefined) screen[k] = o[k];
    screen.dirty = true;
  }
  function flashScreen(text, color = '#fff', secs = 2.2) {
    screen.flash = text; screen.flashColor = color; screen.flashT = secs; screen.dirty = true;
  }
  function drawScreen(t) {
    const g = sg;
    scoreboard.draw(g, screen, t, SW, SH);
    // scanlines
    g.fillStyle = 'rgba(0,0,0,0.12)';
    for (let y = 0; y < SH; y += 4) g.fillRect(0, y, SW, 1);
    // celebration flash
    if (screen.flashT > 0) {
      const p = 0.5 + 0.5 * Math.sin(t * 14);
      g.fillStyle = `rgba(0,0,0,${0.55 + 0.15 * p})`; g.fillRect(0, 0, SW, SH);
      g.textAlign = 'center'; g.fillStyle = screen.flashColor;
      g.font = `900 ${96 + 10 * p}px system-ui, sans-serif`;
      g.fillText(screen.flash, SW / 2, SH / 2 + 34);
    }
    sTex.needsUpdate = true;
  }

  // ---------------------------------------------------------------- sky, clouds, stars
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(340, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, warm: { value: new THREE.Color(0xffe3bf) }, warmAmt: { value: 0 } },
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 top; uniform vec3 horizon; uniform vec3 warm; uniform float warmAmt; varying vec3 vP; void main(){ float h = clamp(normalize(vP).y, 0.0, 1.0); vec3 c = mix(horizon, top, pow(h, 0.55)); float w = 1.0 - smoothstep(0.0, 0.34, h); c = mix(c, warm, warmAmt * w * w); gl_FragColor = vec4(c, 1.0); }',
    })
  );
  sky.renderOrder = -10;
  root.add(sky);
  // v7.6: the host city's skyline and signature landmarks, from a plan (src/scenery/skyline.js)
  const backdrop = skyline && !new URLSearchParams(location.search).has('plain') ? createBackdrop(skyline, { layered: !flat, paleFar: !!profile }) : null; // ?plain: no scenery, for isolating freezes
  if (backdrop) root.add(backdrop.group);
  const skylife = backdrop && !flat ? createSkyLife(skyline, venueId, towers.map((t) => ({ x: t.x, y: t.H + 9, z: t.z }))) : null; // v8.28: birds, an aircraft or blimp, boats, ring-road cars, aviation lights (off with ?flat and ?plain)
  if (skylife) root.add(skylife.group);

  const starGeo = new THREE.BufferGeometry();
  {
    const n = 700, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const u = rnd() * Math.PI * 2, v = Math.acos(0.05 + rnd() * 0.95), r = 330;
      a[i * 3] = Math.sin(v) * Math.cos(u) * r; a[i * 3 + 1] = Math.cos(v) * r; a[i * 3 + 2] = Math.sin(v) * Math.sin(u) * r;
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(a, 3));
  }
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }));
  root.add(stars);

  const cloudTex = (() => {
    const c = document.createElement('canvas'); c.width = 256; c.height = 128;
    const g = c.getContext('2d');
    for (let i = 0; i < 9; i++) {
      const x = 50 + rnd() * 156, y = 50 + rnd() * 28, r = 22 + rnd() * 26;
      const gr = g.createRadialGradient(x, y, 2, x, y, r);
      gr.addColorStop(0, 'rgba(255,255,255,0.95)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  // v8.10 (upgraded grounds): three cloud shapes with a flat shaded underside, wispy edges and a lit top, in a low and a high layer
  const cloudTexes = profile ? [0, 1, 2].map((k) => {
    const c = document.createElement('canvas'); c.width = 512; c.height = 192; const g = c.getContext('2d');
    const rr = mulberry(seed * 13 + k * 101 + 5), n = 16 + k * 4, spread = [150, 200, 230][k];
    for (let i = 0; i < n; i++) {
      const u = rr(), x = 256 + (u - 0.5) * spread * 1.6, y = 112 - Math.sin(u * Math.PI) * (34 + rr() * 30) + rr() * 10, r = 20 + rr() * 34 * (1 - Math.abs(u - 0.5));
      const gr = g.createRadialGradient(x, y, 1, x, y, r); gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.6, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
    g.globalCompositeOperation = 'source-atop';
    const sh = g.createLinearGradient(0, 70, 0, 150); sh.addColorStop(0, 'rgba(150,165,190,0)'); sh.addColorStop(1, 'rgba(120,135,165,0.55)');
    g.fillStyle = sh; g.fillRect(0, 0, 512, 192);
    g.globalCompositeOperation = 'destination-out'; const fl = g.createLinearGradient(0, 128, 0, 160); fl.addColorStop(0, 'rgba(0,0,0,0)'); fl.addColorStop(1, 'rgba(0,0,0,0.85)'); g.fillStyle = fl; g.fillRect(0, 128, 512, 64);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }) : null;
  const clouds = [];
  for (let i = 0; i < (cloudTexes ? 16 : 12); i++) {
    const mat = new THREE.SpriteMaterial({ map: cloudTexes ? cloudTexes[i % 3] : cloudTex, transparent: true, opacity: 0.9, depthWrite: false, fog: false });
    const s = new THREE.Sprite(mat);
    const a = rnd() * Math.PI * 2, d = 160 + rnd() * 120;
    if (cloudTexes) { const hi = i % 4 === 3; s.position.set(Math.cos(a) * d, (hi ? 95 : 48) + rnd() * 30, Math.sin(a) * d); s.scale.set((hi ? 150 : 110) + rnd() * 90, (hi ? 36 : 46) + rnd() * 16, 1); }
    else { s.position.set(Math.cos(a) * d, 55 + rnd() * 50, Math.sin(a) * d); s.scale.set(90 + rnd() * 70, 40 + rnd() * 20, 1); }
    s.userData.speed = 1.5 + rnd() * 2;
    root.add(s);
    clouds.push(s);
  }

  // ---------------------------------------------------------------- camera flashes
  const flashMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    uniforms: { uTime: U.uTime, uExcite: U.uExcite, uNight: U.uNight },
    vertexShader: `attribute float aPhase; attribute float aRate; uniform float uTime; uniform float uExcite; varying float vA;
      void main(){
        float rate = aRate * (0.25 + 1.6 * uExcite);
        float f = fract(uTime * rate + aPhase);
        vA = smoothstep(0.0, 0.015, f) * (1.0 - smoothstep(0.015, 0.07, f));
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = clamp(260.0 / -mv.z, 2.0, 9.0);
        gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uNight; varying float vA;
      void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; float a = (1.0 - smoothstep(0.0, 1.0, d)) * vA * (0.25 + 0.75 * uNight);
        gl_FragColor = vec4(vec3(1.0, 0.97, 0.85), a); }`,
  });
  {
    const n = 220, pos = new Float32Array(n * 3), ph = new Float32Array(n), rate = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const s = seats[(rnd() * NS) | 0];
      pos[i * 3] = s.x; pos[i * 3 + 1] = s.y + 1.6; pos[i * 3 + 2] = s.z;
      ph[i] = rnd(); rate[i] = 0.08 + rnd() * 0.25;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aPhase', new THREE.BufferAttribute(ph, 1));
    g.setAttribute('aRate', new THREE.BufferAttribute(rate, 1));
    const pts = new THREE.Points(g, flashMat);
    pts.frustumCulled = false;
    root.add(pts);
  }

  // ---------------------------------------------------------------- confetti / sparks
  const NP = 900;
  const cp = new Float32Array(NP * 3).fill(0), cc = new Float32Array(NP * 3), cv = new Float32Array(NP * 3), life = new Float32Array(NP);
  for (let i = 0; i < NP; i++) cp[i * 3 + 1] = -100;
  const cGeo = new THREE.BufferGeometry();
  cGeo.setAttribute('position', new THREE.BufferAttribute(cp, 3));
  cGeo.setAttribute('color', new THREE.BufferAttribute(cc, 3));
  const confetti = new THREE.Points(cGeo, new THREE.PointsMaterial({ size: 0.55, vertexColors: true, transparent: true, depthWrite: false, fog: false }));
  confetti.frustumCulled = false;
  root.add(confetti);
  let cursor = 0;
  const tmpC = new THREE.Color();
  let palette = [0xffffff, 0xffd23f, 0xff4d6d];

  function burst({ x, y, z, count = 100, speed = 10, up = 8, spread = 3, ttl = 3.2, colors = palette, gravity = 1 }) {
    for (let n = 0; n < count; n++) {
      const i = cursor; cursor = (cursor + 1) % NP;
      cp[i * 3] = x + (rnd() - 0.5) * spread; cp[i * 3 + 1] = y + rnd(); cp[i * 3 + 2] = z + (rnd() - 0.5) * spread;
      const a = rnd() * Math.PI * 2, s = rnd() * speed;
      cv[i * 3] = Math.cos(a) * s * 0.5; cv[i * 3 + 1] = up * (0.5 + rnd() * 0.7); cv[i * 3 + 2] = Math.sin(a) * s * 0.5;
      life[i] = ttl * (0.6 + rnd() * 0.6);
      tmpC.set(colors[(rnd() * colors.length) | 0]);
      cc[i * 3] = tmpC.r; cc[i * 3 + 1] = tmpC.g; cc[i * 3 + 2] = tmpC.b;
    }
    cGeo.attributes.color.needsUpdate = true;
  }

  function celebrate(kind, where) {
    const ang = where ? Math.atan2(where.z, where.x) : -Math.PI / 2;
    const at = (da, r = R0 + 2, y = 6) => ({ x: Math.cos(ang + da) * r, y, z: Math.sin(ang + da) * r });
    const run = celebrations[kind];
    if (run) run({ burst, at, flashScreen, excite, wave, boundary, R0 });
  }

  // ---------------------------------------------------------------- state + update
  let exciteTarget = 0, exciteHold = 0, waveLeft = 0;
  function excite(level, secs = 2.5) { exciteTarget = Math.max(exciteTarget, level); exciteHold = Math.max(exciteHold, secs); }
  function wave(secs = 5) { waveLeft = Math.max(waveLeft, secs); }

  // v8.1.2: rain streaks (line segments around the camera) and the weather's light, fog, sky and cloud
  let weatherId = 'clear';
  const rainPos = rainField(rnd), rainGeo = new THREE.BufferGeometry();
  const rainVerts = new Float32Array(RAIN.count * 6);
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainVerts, 3).setUsage(THREE.DynamicDrawUsage));
  const rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: 0xc8d4e0, transparent: true, opacity: 0.32, depthWrite: false, fog: false }));
  rain.frustumCulled = false; rain.visible = false; rain.renderOrder = 5;
  root.add(rain);
  let rainOn = 0;
  function updateRain(dt, camera) {
    if (!rainOn) return;
    if (camera) rain.position.set(camera.position.x, 0, camera.position.z);
    for (let i = 0; i < rainOn; i++) {
      const y = rainStep(rainPos[i * 3 + 1], dt); rainPos[i * 3 + 1] = y;
      const x = rainPos[i * 3], z = rainPos[i * 3 + 2], j = i * 6;
      rainVerts[j] = x; rainVerts[j + 1] = y; rainVerts[j + 2] = z;
      rainVerts[j + 3] = x - RAIN.slant * RAIN.len; rainVerts[j + 4] = y + RAIN.len; rainVerts[j + 5] = z;
    }
    rainGeo.attributes.position.needsUpdate = true;
  }

  let mode = 'day', curT = TIMES.day;
  function setWeather(id) { weatherId = WEATHER[id] ? id : 'clear'; setTime(curT, mode); }
  // `arg` is a time name, or (v8.10, a match whose light changes) a blended TIMES entry with `name` the nearest named time
  function setTime(arg, name = typeof arg === 'string' ? arg : 'day') {
    const T = typeof arg === 'string' ? (TIMES[arg] || TIMES.day) : arg;
    curT = T;
    const L = weatherLook(T, weatherId);
    mode = name;
    sky.material.uniforms.top.value.set(L.skyTop);
    sky.material.uniforms.horizon.value.set(L.skyHorizon);
    sky.material.uniforms.warm.value.set(T.warm ?? 0xffe3bf); sky.material.uniforms.warmAmt.value = profile ? (T.warmAmt ?? 0) * (1 - 0.5 * (L.cloudVisible === false ? 0 : 0)) : 0; // v8.10: a warm band at the horizon
    const city = skyline && CITY_STYLES[skyline.style];
    if (city) { // v8.30: each kind of city has its own air: grey over British terraces, dusty gold over sandstone, deep blue over water
      const [hex, k] = city.sky, tint = new THREE.Color(hex), amount = k * (1 - T.night);
      sky.material.uniforms.horizon.value.lerp(tint, amount); sky.material.uniforms.top.value.lerp(tint, amount * 0.6);
    }
    scene.background = sky.material.uniforms.horizon.value.clone();
    scene.fog = new THREE.Fog(L.fog, L.fogNear, L.fogFar);
    if (hemi) { hemi.color.set(T.hemiSky); hemi.groundColor.set(T.hemiGround); hemi.intensity = L.hemi; }
    if (sun) { sun.color.set(T.sunColor); sun.intensity = L.sun; sun.position.set(...T.sunPos); }
    stars.material.opacity = L.stars;
    stars.visible = L.stars > 0;
    for (const c of clouds) { c.material.opacity = L.cloudOpacity; c.material.color.set(L.cloudColor); c.visible = L.cloudVisible; }
    rainOn = rainCount(L.rain); rain.visible = rainOn > 0; rain.material.opacity = 0.32 * (1 - 0.5 * T.night);
    for (const t of towers) { for (const m of (t.mats || [t.mat])) m.color.setScalar(0.3 + 0.9 * T.glow); t.halo.material.opacity = 0.75 * T.glow * T.glow; }
    if (dressed) { dressed.glowMat.color.setScalar(0.16 + 0.84 * T.night).multiply(new THREE.Color(1.0, 0.82, 0.5)); }
    if (beams) { const b = Math.max(0, T.glow - 0.2) * 0.07 * (document.body.classList.contains('touch-only') ? 0 : 1); beams.material.opacity = b; beams.visible = b > 0.003; }
    for (const s of floods) s.intensity = T.flood * (T.floodK || 1.1); // v8.10: at night the towers fill less, so the key light's shadows read
    U.uNight.value = T.night;
    const sunScale = T.sun ? L.sun / T.sun : 1; // how much the weather dims the sun
    { const sh = standShadow({ sunPos: T.sunPos, topH, night: T.night, sunScale }); shadowU.uSun.value.set(sh.dirX, sh.dirZ); shadowU.uLen.value = sh.length; shadowU.uAlpha.value = sh.alpha; }
    if (roofUnderMat) roofUnderMat.emissiveIntensity = 1 - 0.75 * T.night;
    if (backdrop) backdrop.setTime({ ...T, fog: L.fog, sunScale });
    if (skylife) { skylife.setTime(T); skylife.setRain(rainOn > 0); }
    ledMat.color.setScalar(0.65 + 0.35 * T.night * 1.0);
    if (sightMat) sightMat.color.setScalar(0.95 - 0.8 * T.night);
    scene.userData.nightFactor = T.night;
  }
  setTime('day');

  function update(dt, camera, reducedMotion = false) {
    U.uTime.value += dt;
    updateRain(dt, camera);
    if (exciteHold > 0) exciteHold -= dt; else exciteTarget = Math.max(0, exciteTarget - dt * 0.5);
    const k = 1 - Math.exp(-dt * 3);
    U.uExcite.value += (exciteTarget - U.uExcite.value) * k;
    if (waveLeft > 0) { waveLeft -= dt; U.uWaveT.value += dt * 2.6; }
    U.uWave.value += ((waveLeft > 0 ? 1 : 0) - U.uWave.value) * (1 - Math.exp(-dt * 2));

    if (camera) { sky.position.copy(camera.position); stars.position.copy(camera.position); }
    for (const c of clouds) {
      c.position.x += c.userData.speed * dt;
      if (c.position.x > 300) c.position.x = -300;
    }
    ledTex.offset.x += dt * 0.012;
    if (!reducedMotion) FLAG_TIME.value += dt; // v8.28: the pavilion flag
    if (skylife) { skylife.setReduced(reducedMotion); skylife.update(dt); }

    // confetti physics
    let any = false;
    for (let i = 0; i < NP; i++) {
      if (life[i] <= 0) continue;
      any = true;
      life[i] -= dt;
      if (life[i] <= 0) { cp[i * 3 + 1] = -100; continue; }
      cv[i * 3 + 1] -= 7 * dt;
      cv[i * 3] *= 1 - 0.5 * dt; cv[i * 3 + 2] *= 1 - 0.5 * dt;
      if (cv[i * 3 + 1] < -2.5) cv[i * 3 + 1] = -2.5; // flutter terminal speed
      cp[i * 3] += cv[i * 3] * dt; cp[i * 3 + 1] += cv[i * 3 + 1] * dt; cp[i * 3 + 2] += cv[i * 3 + 2] * dt;
      if (cp[i * 3 + 1] < 0.05) { life[i] = 0; cp[i * 3 + 1] = -100; }
    }
    if (any) cGeo.attributes.position.needsUpdate = true;

    // screen refresh (~10 Hz while animating, or when data changed)
    if (screen.flashT > 0) { screen.flashT -= dt; if (screen.flashT <= 0) screen.dirty = true; }
    screen.last += dt;
    if (screen.dirty || screen.last > 0.1) {
      drawScreen(U.uTime.value);
      screen.dirty = false; screen.last = 0;
    }
  }

  return {
    root, update, setTime, setWeather, setCrowdColors, setScreen, flashScreen, celebrate, excite, wave,
    get floodTowers() { return floods.map((f) => ({ x: f.position.x, z: f.position.z, H: f.position.y })); }, // v9.5: where the floodlight towers stand (for the extra night shadows)
    get mode() { return mode; }, get weather() { return weatherId; }, get spectators() { return NS; }, uniforms: U,
    setConfettiPalette(p) { palette = p; },
    dispose() {
      scene.remove(root);
      root.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
        for (const m of ms) { if (m.map) m.map.dispose(); if (m.emissiveMap) m.emissiveMap.dispose(); m.dispose(); }
      });
    },
    // v7.0: fraction of spectators drawn (1 = everyone). Thinning is by each spectator's random phase, so it is even all round the bowl.
    setCrowdDensity(d) { U.uDensity.value = Math.max(0, Math.min(1, d)); },
    // v7.5: how the sides feel right now (-1 .. 1 each), the idle-chatter amount, and the share of flags shown (0 = none)
    setReaction(a, b, neutral) { U.uReact.value.set(a, b, neutral); },
    setIdle(x) { U.uIdle.value = Math.max(0, Math.min(1, x)); },
    setFlags(x) { U.uFlags.value = Math.max(0, Math.min(1, x)); },
    wave,
  };
}
