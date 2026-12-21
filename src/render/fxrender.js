// v6.1 rendering for the effects described by src/render/connect.js: sparks, dust puffs, flashes, shockwave and
// bounce rings, the ball trail and streak, and an ellipse ring for the bowling spread. Everything is pooled
// and allocated once, so nothing is created while a match is running. No game logic lives here.
import * as THREE from 'three';

const rand = (a, b) => a + (b - a) * Math.random();

function canvasTexture(draw, size = 64) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const softTex = () => canvasTexture((g, s) => {
  const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,0.55)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, s, s);
});
const ringTex = () => canvasTexture((g, s) => {
  g.strokeStyle = 'rgba(255,255,255,1)'; g.lineWidth = s * 0.07;
  g.beginPath(); g.arc(s / 2, s / 2, s * 0.42, 0, Math.PI * 2); g.stroke();
});

// ---------------------------------------------------------------- a flat ring that follows an ellipse
// The line keeps the same width whatever the size, which a scaled RingGeometry would not.
export class EllipseRing {
  constructor({ color = 0xffe27a, opacity = 0.75, thickness = 0.06, segments = 64 } = {}) {
    this.n = segments; this.th = thickness;
    const pos = new Float32Array((segments + 1) * 2 * 3);
    const idx = [];
    for (let i = 0; i < segments; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setIndex(idx);
    this.mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthTest: false, side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.renderOrder = 4;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.set(0.5, 0.5);
  }
  set(rx, rz) {
    const p = this.mesh.geometry.attributes.position, h = this.th / 2;
    for (let i = 0; i <= this.n; i++) {
      const a = (i / this.n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      p.setXYZ(i * 2, (rx + h) * c, 0, (rz + h) * s);
      p.setXYZ(i * 2 + 1, Math.max(0, rx - h) * c, 0, Math.max(0, rz - h) * s);
    }
    p.needsUpdate = true;
  }
}

// ---------------------------------------------------------------- a ribbon that follows the ball
class Ribbon {
  constructor(max, { additive = true } = {}) {
    this.max = max;
    this.pts = []; // { x, y, z, t }
    this.pos = new Float32Array(max * 2 * 3);
    this.col = new Float32Array(max * 2 * 4);
    const idx = [];
    for (let i = 0; i < max - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.col, 4));
    geo.setIndex(idx);
    geo.setDrawRange(0, 0);
    this.mat = new THREE.MeshBasicMaterial({
      vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 7;
    this.mesh.visible = false;
    this.life = 0.3; this.width = 0.12; this.rgb = [1, 1, 1]; this.gain = 1;
  }
  clear() { this.pts.length = 0; this.mesh.visible = false; this.mesh.geometry.setDrawRange(0, 0); }
  add(x, y, z, now) {
    const l = this.pts[this.pts.length - 1];
    if (l && Math.abs(l.x - x) + Math.abs(l.y - y) + Math.abs(l.z - z) < 0.02) return;
    this.pts.push({ x, y, z, t: now });
    if (this.pts.length > this.max) this.pts.shift();
  }
  build(now, camPos, tmp) {
    const pts = this.pts;
    while (pts.length && now - pts[0].t > this.life) pts.shift();
    const n = pts.length;
    if (n < 2) { this.mesh.visible = false; return; }
    for (let i = 0; i < n; i++) {
      const p = pts[i], a = pts[Math.min(n - 1, i + 1)], b = pts[Math.max(0, i - 1)];
      tmp.d.set(a.x - b.x, a.y - b.y, a.z - b.z);
      tmp.v.set(camPos.x - p.x, camPos.y - p.y, camPos.z - p.z);
      tmp.s.crossVectors(tmp.d, tmp.v);
      const len = tmp.s.length();
      if (len > 1e-6) tmp.s.multiplyScalar(1 / len); else tmp.s.set(0, 1, 0);
      const age = Math.max(0, Math.min(1, (now - p.t) / this.life)); // 0 at the ball, 1 at the tail
      const w = this.width * (1 - age) * 0.5;
      const o = i * 6;
      this.pos[o] = p.x + tmp.s.x * w; this.pos[o + 1] = p.y + tmp.s.y * w; this.pos[o + 2] = p.z + tmp.s.z * w;
      this.pos[o + 3] = p.x - tmp.s.x * w; this.pos[o + 4] = p.y - tmp.s.y * w; this.pos[o + 5] = p.z - tmp.s.z * w;
      const al = (1 - age) * (1 - age) * this.gain, c = i * 8;
      for (let k = 0; k < 2; k++) {
        this.col[c + k * 4] = this.rgb[0]; this.col[c + k * 4 + 1] = this.rgb[1]; this.col[c + k * 4 + 2] = this.rgb[2]; this.col[c + k * 4 + 3] = al;
      }
    }
    const g = this.mesh.geometry;
    g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true;
    g.setDrawRange(0, (n - 1) * 6);
    this.mesh.visible = true;
  }
}

// ---------------------------------------------------------------- the effect renderer
export function createFxRender(scene, { flashEl = null } = {}) {
  const soft = softTex(), ringT = ringTex();
  const col = new THREE.Color();
  const tmp = { d: new THREE.Vector3(), v: new THREE.Vector3(), s: new THREE.Vector3() };
  let now = 0;

  // Sparks: one pooled Points object, additive.
  const SP = 160;
  const sPos = new Float32Array(SP * 3), sCol = new Float32Array(SP * 3);
  const sVel = new Float32Array(SP * 3), sLife = new Float32Array(SP), sMax = new Float32Array(SP), sRgb = new Float32Array(SP * 3);
  const sGeo = new THREE.BufferGeometry();
  sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
  sGeo.setAttribute('color', new THREE.BufferAttribute(sCol, 3));
  const sparks = new THREE.Points(sGeo, new THREE.PointsMaterial({
    size: 0.16, map: soft, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  sparks.frustumCulled = false; sparks.renderOrder = 8; sparks.visible = false;
  scene.add(sparks);
  let sNext = 0, sLive = 0;
  for (let i = 0; i < SP; i++) sPos[i * 3 + 1] = -100;

  // Sprites: flashes, dust puffs and shockwave rings share one pool.
  const SPR = 40;
  const sprites = [];
  for (let i = 0; i < SPR; i++) {
    const m = new THREE.SpriteMaterial({ map: soft, transparent: true, depthWrite: false, opacity: 0 });
    const sp = new THREE.Sprite(m);
    sp.visible = false; sp.renderOrder = 9;
    scene.add(sp);
    sprites.push({ sp, m, life: 0, max: 1, s0: 1, s1: 1, a0: 1, vx: 0, vy: 0, vz: 0, grow: 1 });
  }
  let prNext = 0;
  function sprite(kind, x, y, z, { color = '#ffffff', s0 = 0.5, s1 = 1, a0 = 1, life = 0.2, vx = 0, vy = 0, vz = 0, additive = true, onTop = true } = {}) {
    const it = sprites[prNext]; prNext = (prNext + 1) % SPR;
    it.m.map = kind === 'ring' ? ringT : soft;
    it.m.color.set(color);
    it.m.blending = additive ? THREE.AdditiveBlending : THREE.NormalBlending;
    it.m.depthTest = !onTop; // v8.0.2: no needsUpdate (blending and depthTest are render state, not shader changes; the flag forced a program lookup per sprite on every hit)
    Object.assign(it, { life, max: life, s0, s1, a0, vx, vy, vz });
    it.sp.position.set(x, y, z); it.sp.scale.setScalar(s0); it.sp.visible = true; it.m.opacity = a0;
  }

  // Flat rings on the ground for the bounce.
  const GR = 6;
  const rings = [];
  for (let i = 0; i < GR; i++) {
    const m = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, depthTest: false });
    const mesh = new THREE.Mesh(new THREE.RingGeometry(0.82, 1, 32).rotateX(-Math.PI / 2), m);
    mesh.visible = false; mesh.renderOrder = 6;
    scene.add(mesh);
    rings.push({ mesh, m, life: 0, max: 1, r1: 1, a0: 0.4 });
  }
  let grNext = 0;
  function groundRing(x, z, r1, a0) {
    const it = rings[grNext]; grNext = (grNext + 1) % GR;
    Object.assign(it, { life: 0.35, max: 0.35, r1, a0 });
    it.mesh.position.set(x, 0.035, z); it.mesh.scale.setScalar(0.1); it.m.opacity = a0; it.mesh.visible = true;
  }

  // Trails: a soft tinted ribbon and a thin bright streak.
  const trail = new Ribbon(80), streak = new Ribbon(80);
  scene.add(trail.mesh, streak.mesh);
  let trailOn = false;

  const burstSparks = (n, x, y, z, hex, speed = 1) => {
    col.set(hex);
    for (let k = 0; k < n; k++) {
      const i = sNext; sNext = (sNext + 1) % SP;
      const th = Math.random() * Math.PI * 2, up = Math.random() * 0.9 + 0.1, sp = rand(2.5, 8) * speed;
      sPos[i * 3] = x; sPos[i * 3 + 1] = y; sPos[i * 3 + 2] = z;
      sVel[i * 3] = Math.cos(th) * sp * (1 - up * 0.4); sVel[i * 3 + 1] = up * sp; sVel[i * 3 + 2] = Math.sin(th) * sp * (1 - up * 0.4);
      sMax[i] = sLife[i] = rand(0.25, 0.55);
      sRgb[i * 3] = col.r; sRgb[i * 3 + 1] = col.g; sRgb[i * 3 + 2] = col.b;
    }
    sLive = SP;
  };

  return {
    // v8.0.2: every effect object starts hidden, so three.js compiled their shaders and uploaded their textures at the first
    // contact (a hitch on the hit). Show them all for one compile and restore.
    warm(renderer, camera) {
      const keep = [[sparks, sparks.visible], [trail.mesh, trail.mesh.visible], [streak.mesh, streak.mesh.visible], [sprites[0].sp, sprites[0].sp.visible], [rings[0].mesh, rings[0].mesh.visible]];
      for (const [o] of keep) o.visible = true;
      try {
        renderer.compile(scene, camera);
        renderer.initTexture(soft); renderer.initTexture(ringT);
      } catch (e) { console.warn('fx warm-up skipped', e); } finally { for (const [o, v] of keep) o.visible = v; }
    },
    // A bat-ball connection, release or wicket: `p` is a profile from src/render/connect.js (already scaled for
    // reduce motion), at world position (x, y, z).
    burst(p, x, y, z, { speed = 1 } = {}) {
      if (p.flash > 0.02) sprite('soft', x, y, z, { color: p.color, s0: 0.5, s1: 0.9 + 2.2 * p.flash, a0: Math.min(1, 0.4 + p.flash), life: 0.16 });
      if (p.shock > 0.05) sprite('ring', x, y, z, { color: p.color, s0: 0.3, s1: 0.9 + 2.2 * p.shock, a0: 0.85, life: 0.28 });
      if (p.particles > 0) burstSparks(p.particles, x, y, z, p.color, speed);
      for (let i = 0; i < Math.min(p.dust, 8); i++) {
        sprite('soft', x + rand(-0.15, 0.15), Math.max(0.1, y - 0.3), z + rand(-0.15, 0.15), {
          color: '#c9b890', s0: 0.2, s1: rand(0.7, 1.2), a0: 0.35, life: rand(0.35, 0.6), vx: rand(-0.8, 0.8), vy: rand(0.3, 1), vz: rand(-0.8, 0.8), additive: false, onTop: false,
        });
      }
    },
    // The ball pitching: a ring on the ground and a puff of dust.
    bounce(b, x, z) {
      groundRing(x, z, b.ring + 0.25, b.ringAlpha);
      for (let i = 0; i < b.dust; i++) {
        sprite('soft', x + rand(-0.12, 0.12), 0.08, z + rand(-0.12, 0.12), {
          color: '#d8c79a', s0: 0.12, s1: rand(0.45, 0.8) * (b.spot ? 1.25 : 1), a0: 0.5, life: rand(0.3, 0.55),
          vx: rand(-0.9, 0.9), vy: rand(0.5, 1.4), vz: rand(-0.9, 0.9), additive: false, onTop: false,
        });
      }
    },
    // v9.5: flecks of grass where a hit ball lands on the outfield (n small flecks, thrown up `lift` m/s)
    grass(x, z, n, lift = 1.2) {
      for (let i = 0; i < n; i++) {
        sprite('soft', x + rand(-0.1, 0.1), 0.06, z + rand(-0.1, 0.1), {
          color: i % 2 ? '#5d8c38' : '#7ba34a', s0: 0.05, s1: rand(0.12, 0.22), a0: 0.75, life: rand(0.25, 0.45),
          vx: rand(-1.2, 1.2), vy: lift * rand(0.7, 1.3), vz: rand(-1.2, 1.2), additive: false, onTop: false,
        });
      }
    },
    // Start a trail for the ball: seconds of history, a tint, and whether it also gets the bright streak.
    startTrail({ life = 0.3, color = '#ffe08a', width = 0.16, streak: withStreak = false } = {}) {
      this.clearTrail();
      if (life <= 0.01) return;
      trailOn = true;
      col.set(color);
      trail.life = life; trail.width = width; trail.rgb = [col.r, col.g, col.b]; trail.gain = 0.55;
      streak.life = Math.min(life, 0.25); streak.width = width * 0.28; streak.rgb = [1, 1, 0.92]; streak.gain = withStreak ? 0.95 : 0;
    },
    stopTrail() { trailOn = false; }, // the ribbon keeps fading out
    clearTrail() { trailOn = false; trail.clear(); streak.clear(); },
    track(x, y, z) {
      if (!trailOn) return;
      trail.add(x, y, z, now);
      if (streak.gain > 0) streak.add(x, y, z, now);
    },
    reset() {
      this.clearTrail();
      sLive = 0; sparks.visible = false;
      for (const it of sprites) { it.life = 0; it.sp.visible = false; }
      for (const r of rings) { r.life = 0; r.mesh.visible = false; }
      if (flashEl) flashEl.style.opacity = '0';
    },
    // dt: real seconds. flash: 0..1 screen flash from the FxClock.
    update(dt, camera, flash = 0) {
      now += dt;
      if (sLive > 0) {
        let alive = 0;
        for (let i = 0; i < SP; i++) {
          if (sLife[i] <= 0) { sCol[i * 3] = sCol[i * 3 + 1] = sCol[i * 3 + 2] = 0; continue; }
          sLife[i] -= dt;
          if (sLife[i] <= 0) { sCol[i * 3] = sCol[i * 3 + 1] = sCol[i * 3 + 2] = 0; sPos[i * 3 + 1] = -100; continue; }
          alive++;
          sVel[i * 3 + 1] -= 9.8 * 0.7 * dt;
          sPos[i * 3] += sVel[i * 3] * dt; sPos[i * 3 + 1] = Math.max(0.03, sPos[i * 3 + 1] + sVel[i * 3 + 1] * dt); sPos[i * 3 + 2] += sVel[i * 3 + 2] * dt;
          const f = sLife[i] / sMax[i];
          sCol[i * 3] = sRgb[i * 3] * f; sCol[i * 3 + 1] = sRgb[i * 3 + 1] * f; sCol[i * 3 + 2] = sRgb[i * 3 + 2] * f;
        }
        sGeo.attributes.position.needsUpdate = true; sGeo.attributes.color.needsUpdate = true;
        sparks.visible = alive > 0;
        if (!alive) sLive = 0;
      }
      for (const it of sprites) {
        if (it.life <= 0) continue;
        it.life -= dt;
        if (it.life <= 0) { it.sp.visible = false; continue; }
        const u = 1 - it.life / it.max;
        it.sp.scale.setScalar(it.s0 + (it.s1 - it.s0) * (1 - (1 - u) * (1 - u)));
        it.m.opacity = it.a0 * (1 - u) * (1 - u);
        if (it.vx || it.vy || it.vz) { it.sp.position.x += it.vx * dt; it.sp.position.y += it.vy * dt; it.sp.position.z += it.vz * dt; it.vy *= 0.94; }
      }
      for (const r of rings) {
        if (r.life <= 0) continue;
        r.life -= dt;
        if (r.life <= 0) { r.mesh.visible = false; continue; }
        const u = 1 - r.life / r.max;
        r.mesh.scale.setScalar(0.1 + (r.r1 - 0.1) * (1 - (1 - u) * (1 - u)));
        r.m.opacity = r.a0 * (1 - u);
      }
      if (trail.pts.length || trailOn) { trail.build(now, camera.position, tmp); streak.build(now, camera.position, tmp); }
      if (flashEl) {
        const o = flash > 0.01 ? Math.min(0.6, flash * 0.4).toFixed(3) : '0';
        if (flashEl.dataset.o !== o) { flashEl.dataset.o = o; flashEl.style.opacity = o; }
      }
    },
  };
}
