// v8.28 moving life, the 3D side of src/scenery/lifeplan.js: birds, one aircraft or blimp, boats on the sea and lake strips, cars on the ring road,
// and blinking aviation lights. Visual only: it runs on the frame's dt, uses no Math.random and no wall clock, never touches the sim or a replay.
// Draw calls: birds 1, air 1, boats 2, cars 1, lights 1 (all instanced or merged). Reduced motion freezes everything and lights steady.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { planLife } from './lifeplan.js';

const TAU = Math.PI * 2;

export function createSkyLife(plan, venueId, towerTops = []) {
  const life = planLife(plan, venueId);
  const group = new THREE.Group();
  group.name = 'skylife';
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), col = new THREE.Color();
  const Y = new THREE.Vector3(0, 1, 0);
  const basic = (hex, o = {}) => new THREE.MeshBasicMaterial({ color: hex, fog: false, ...o });
  let t = 0, reduced = false, night = 0, rainy = false;
  const mats = []; // [material, base shade]
  const shade = (m) => { mats.push([m, m.color.clone()]); return m; };

  // ---- birds: a flat "V" with raised tips; the flap is a squash of its height
  let birds = null; const flocks = life.birds.map((f) => ({ ...f }));
  const nBirds = flocks.reduce((n, f) => n + f.n, 0);
  if (nBirds) {
    const v = new Float32Array([0.5, 0, 0, -0.5, 0, 0.12, -1.5, 0.7, 1.7, 0.5, 0, 0, -1.5, 0.7, -1.7, -0.5, 0, -0.12]);
    // two triangles: nose (0.5,0,0) back-centre (-0.5,0,±0.12) and the wing tip (-1.5,0.7,±1.7)
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(v, 3));
    birds = new THREE.InstancedMesh(geo, shade(basic(0x20242a, { side: THREE.DoubleSide })), nBirds);
    birds.frustumCulled = false; birds.renderOrder = 2;
    group.add(birds);
  }
  // ---- one aircraft or blimp, merged into a single mesh
  let air = null; const airState = { a: life.airA, r: life.air === 'blimp' ? 255 : 300, y: life.air === 'blimp' ? 78 : 138, w: life.air === 'blimp' ? 0.0035 : 0.008 };
  if (life.air) {
    let geo;
    if (life.air === 'aircraft') {
      const body = new THREE.CylinderGeometry(1.2, 1.0, 24, 8).rotateZ(Math.PI / 2);
      const wing = new THREE.BoxGeometry(5, 0.35, 26).translate(-1, 0, 0);
      const tailF = new THREE.BoxGeometry(3.5, 5, 0.3).translate(-10.5, 2.4, 0), tailW = new THREE.BoxGeometry(2.6, 0.3, 9).translate(-10.8, 0.4, 0);
      geo = mergeGeometries([body, wing, tailF, tailW]);
    } else {
      const hull = new THREE.SphereGeometry(1, 14, 8).scale(19, 5.6, 5.6), gond = new THREE.BoxGeometry(6, 1.6, 2.4).translate(1, -5.6, 0);
      const fins = [new THREE.BoxGeometry(5, 0.3, 6.5).translate(-17, 0, 0), new THREE.BoxGeometry(5, 6.5, 0.3).translate(-17, 0, 0)];
      geo = mergeGeometries([hull, gond, ...fins]);
    }
    air = new THREE.Mesh(geo, shade(basic(life.air === 'blimp' ? 0xe6e8ea : 0xdfe3e8))); air.frustumCulled = false; air.renderOrder = 1;
    group.add(air);
  }
  // ---- boats, instanced: hulls (boxes with a colour each) and sails (triangles)
  let hulls = null, sails = null; const boats = life.boats.map((b) => ({ ...b }));
  const strips = plan.landmarks.filter((l) => l.id === 'sea-strip' || l.id === 'lake-strip').map((l) => {
    const o = new THREE.Object3D(); const x = Math.cos(l.a) * l.r, z = Math.sin(l.a) * l.r;
    o.position.set(x, 0, z); o.rotation.y = Math.atan2(-x, -z); o.scale.setScalar(l.scale); o.updateMatrix(); return o.matrix.clone();
  });
  if (boats.length) {
    const HULL = { sail: [[1, 0.16, 0.28, 0x8a2f2a]], ferry: [[1, 0.2, 0.26, 0x1f4470], [0.5, 0.22, 0.2, 0xd8b23a]], cargo: [[1, 0.13, 0.2, 0x6e241c], [0.16, 0.34, 0.2, 0x3a3f46]] };
    const nH = boats.reduce((n, b) => n + HULL[b.kind].length, 0), nS = boats.filter((b) => b.kind === 'sail').length;
    hulls = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), shade(basic(0xffffff)), nH);
    hulls.frustumCulled = false; group.add(hulls);
    const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, 0, 0, 0.5, 0, 0, -0.35, 1, 0]), 3));
    sails = new THREE.InstancedMesh(tri, shade(basic(0xfafaf6, { side: THREE.DoubleSide })), Math.max(1, nS)); sails.frustumCulled = false; sails.count = nS; group.add(sails);
    let i = 0;
    for (const b of boats) { b.parts = HULL[b.kind]; b.first = i; for (const h of b.parts) { hulls.setColorAt(i++, col.setHex(h[3])); } }
    hulls.instanceColor.needsUpdate = true;
    boats.forEach((b, k) => { b.sailIdx = b.kind === 'sail' ? boats.slice(0, k).filter((o) => o.kind === 'sail').length : -1; });
  }
  // ---- cars on the ring road, with a dark road ring under them
  let cars = null; const CAR_R = 123;
  const carState = [];
  if (life.cars) {
    const road = new THREE.Mesh(new THREE.RingGeometry(CAR_R - 2.5, CAR_R + 2.5, 72).rotateX(-Math.PI / 2), shade(basic(0x3a3c40)));
    road.position.y = 0.05; road.renderOrder = -1; group.add(road);
    cars = new THREE.InstancedMesh(new THREE.BoxGeometry(4.6, 1.5, 1.9).translate(0, 0.9, 0), shade(basic(0xffffff)), life.cars);
    cars.frustumCulled = false; group.add(cars);
    const tones = [0xc23b32, 0xe8e6e0, 0x2f5b9a, 0xd8b23a, 0x3a3f46, 0xf2f2ee];
    for (let i = 0; i < life.cars; i++) {
      const lane = i % 2 ? 1.2 : -1.2; // two lanes, two directions
      carState.push({ a: (i / life.cars) * TAU + (i % 3) * 0.09, lane, w: (lane > 0 ? 1 : -1) * (0.012 + (i % 4) * 0.004) });
      cars.setColorAt(i, col.setHex(tones[i % tones.length]));
    }
    cars.instanceColor.needsUpdate = true;
  }
  let dot = null; // one soft round dot shared by both sets of lights
  const dotTex = () => {
    if (dot) return dot;
    const cv = document.createElement('canvas'); cv.width = cv.height = 32;
    const c2 = cv.getContext('2d'), gr = c2.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,0.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    c2.fillStyle = gr; c2.fillRect(0, 0, 32, 32);
    return (dot = new THREE.CanvasTexture(cv));
  };
  // ---- aviation lights: one Points object; blink on a shared clock, red
  let lights = null; const nLights = life.beacons.length + (air ? 1 : 0); // (v9.7: the stadium's own tower lights are further down)
  const lightCol = new Float32Array(Math.max(1, nLights) * 3), lightPos = new Float32Array(Math.max(1, nLights) * 3);
  if (nLights) {
    life.beacons.forEach((b, i) => { lightPos.set([b.x, b.y, b.z], i * 3); });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(lightPos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(lightCol, 3));
    lights = new THREE.Points(geo, new THREE.PointsMaterial({ size: 7, map: dotTex(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    lights.frustumCulled = false; lights.renderOrder = 3; group.add(lights);
  }

  // ---- v9.7: red lights on the stadium's own floodlight towers (a smaller point, they stand close), and a warm glow of city light on the horizon at night
  let towerLights = null; const nTL = towerTops.length;
  const tlCol = new Float32Array(Math.max(1, nTL) * 3);
  if (nTL) {
    const tlPos = new Float32Array(nTL * 3); towerTops.forEach((q0, i) => tlPos.set([q0.x, q0.y, q0.z], i * 3));
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(tlPos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(tlCol, 3));
    towerLights = new THREE.Points(geo, new THREE.PointsMaterial({ size: 2.6, map: dotTex(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    towerLights.frustumCulled = false; towerLights.renderOrder = 3; group.add(towerLights);
  }
  let glow = null; const bigCity = (plan && plan.towers ? plan.towers.length : 0);
  if (bigCity >= 4) { // a few towers still means a town; the bigger the city the stronger the glow
    const GH = 46, segs = 48, pos = [], colr = [], idx = [];
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * TAU, x = Math.cos(a) * 236, z = Math.sin(a) * 236;
      pos.push(x, -2, z, x, GH, z); colr.push(1, 1, 1, 0, 0, 0); // the bottom edge is lit, the top fades to nothing
      if (i < segs) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3)); geo.setIndex(idx);
    glow = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xff9a4e, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide, opacity: 0 }));
    glow.frustumCulled = false; glow.renderOrder = 1; glow.visible = false; group.add(glow);
  }
  const glowK = Math.min(1, 0.45 + bigCity / 40); // 0.45 for a small town, up to 1 for a big city

  function place() {
    // birds
    if (birds) {
      let i = 0;
      for (const f of flocks) {
        const cx = Math.cos(f.a) * f.r, cz = Math.sin(f.a) * f.r, tx = -Math.sin(f.a) * f.dir, tz = Math.cos(f.a) * f.dir, yaw = Math.atan2(-tz, tx);
        for (let k = 0; k < f.n; k++) {
          const row = Math.ceil(k / 2), side = k % 2 ? 1 : -1, back = -row * 3.2, lat = side * row * 2.6 * (k ? 1 : 0), ph = f.a * 40 + k * 1.7;
          p.set(cx + tx * back - tz * lat, f.y + Math.sin(t * 0.9 + ph) * 0.8 + (k % 3), cz + tz * back + tx * lat);
          q.setFromAxisAngle(Y, yaw);
          const flap = reduced ? 0.5 : Math.sin(t * 7 + ph * 2.3) * 0.75 + 0.25;
          birds.setMatrixAt(i++, m4.compose(p, q, s.set(1.6, flap, 1.6)));
        }
      }
      birds.instanceMatrix.needsUpdate = true;
    }
    if (air) {
      const a = airState.a, tx = -Math.sin(a), tz = Math.cos(a);
      p.set(Math.cos(a) * airState.r, airState.y, Math.sin(a) * airState.r);
      air.position.copy(p); air.rotation.y = Math.atan2(-tz, tx);
      lightPos.set([p.x, p.y + (life.air === 'blimp' ? 6 : 1.4), p.z], life.beacons.length * 3);
    }
    if (hulls) {
      let hi = 0;
      for (const b of boats) {
        const strip = strips[b.strip]; if (!strip) continue;
        const yaw = b.speed > 0 ? 0 : Math.PI; // local x is the direction of travel along the strip
        q.setFromAxisAngle(Y, yaw);
        const bob = reduced ? 0 : Math.sin(t * 0.8 + b.x) * 0.12;
        for (const h of b.parts) { // [length share, height share, width share]
          p.set(b.x + (h[0] < 1 && h !== b.parts[0] ? (b.kind === 'cargo' ? -b.len * 0.32 : b.len * 0.05) * (b.speed > 0 ? 1 : -1) : 0), 0.5 + bob + (h !== b.parts[0] ? b.len * b.parts[0][1] * 0.8 : 0), b.z);
          hulls.setMatrixAt(hi++, m4.compose(p, q, s.set(b.len * h[0], b.len * h[1], b.len * h[2])).premultiply(strip));
        }
        if (b.sailIdx >= 0) { p.set(b.x, 0.5 + bob + b.len * 0.16, b.z); sails.setMatrixAt(b.sailIdx, m4.compose(p, q, s.set(b.len * 0.5, b.len * 1.0, 1)).premultiply(strip)); }
      }
      hulls.instanceMatrix.needsUpdate = true; if (sails.count) sails.instanceMatrix.needsUpdate = true;
    }
    if (cars) {
      carState.forEach((c, i) => {
        const r = CAR_R + c.lane, x = Math.cos(c.a) * r, z = Math.sin(c.a) * r, d = c.w > 0 ? 1 : -1;
        q.setFromAxisAngle(Y, Math.atan2(-Math.cos(c.a) * d, -Math.sin(c.a) * d)); // +x of the box follows the tangent
        cars.setMatrixAt(i, m4.compose(p.set(x, 0, z), q, s.set(1, 1, 1)));
      });
      cars.instanceMatrix.needsUpdate = true;
    }
  }

  function paint() {
    // lights: red, blinking (steady under reduced motion), only as the light goes
    const on = Math.min(1, Math.max(0, night * 1.6 - 0.1));
    for (let i = 0; i < nLights; i++) {
      const phase = i < life.beacons.length ? life.beacons[i].phase : 0.5;
      const blink = reduced ? 0.8 : (((t / 1.6 + phase) % 1) < 0.22 ? 1 : 0.08);
      const v = on * blink;
      lightCol.set([v, v * 0.12, v * 0.1], i * 3);
    }
    if (lights) lights.geometry.attributes.color.needsUpdate = true, lights.geometry.attributes.position.needsUpdate = true;
    for (let i = 0; i < nTL; i++) { // the towers blink slowly, out of step with each other
      const blink = reduced ? 0.8 : ((((t / 2.0) + i * 0.37) % 1) < 0.3 ? 1 : 0.1), v = on * blink;
      tlCol.set([v, v * 0.12, v * 0.1], i * 3);
    }
    if (towerLights) towerLights.geometry.attributes.color.needsUpdate = true;
    if (glow) { const g = Math.min(1, Math.max(0, night * 1.4 - 0.2)); glow.visible = g > 0.01 && !rainy; glow.material.opacity = 0.65 * g * glowK; }
  }

  function update(dt) {
    if (!reduced) {
      t += dt;
      for (const f of flocks) f.a += f.dir * f.speed * dt;
      if (air) airState.a += airState.w * dt;
      for (const c of carState) c.a += c.w * dt;
      for (const b of boats) { b.x += b.speed * dt; if (b.x > 170) b.x = -170; else if (b.x < -170) b.x = 170; }
    }
    place(); paint();
  }
  function setTime(T) {
    night = T.night || 0;
    const k = 1 - 0.55 * night;
    for (const [m, base] of mats) m.color.copy(base).multiplyScalar(k);
    if (birds) birds.visible = night < 0.6 && !rainy;
    if (cars) { /* headlights are not drawn; the cars simply darken with the rest */ }
    paint();
  }
  function setRain(on) { rainy = !!on; if (birds) birds.visible = night < 0.6 && !rainy; }
  function setReduced(r) { reduced = !!r; paint(); }
  update(0);
  return { group, update, setTime, setRain, setReduced, plan: life, dispose() { group.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } }); } };
}
