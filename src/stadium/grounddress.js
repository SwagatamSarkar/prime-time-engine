// v8.10: the meshes of an upgraded ground (see src/stadium/groundprofile.js for the plan): a bowl in separate stands over two tiers with an overhang,
// stairways and exits in the gaps, shaded undersides, a truss roof, railings, a lattice of floodlight towers, a framed big screen, a signature
// structure, and the things around the field (dugouts, camera towers, boundary cushions). Also better ad boards and sightscreens for every
// ground. Everything is built from primitives; no files.
import * as THREE from 'three';
import { standSpans, roofedSpans } from './groundprofile.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const TAU = Math.PI * 2;
const lam = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });
// Many small parts that share a material are merged into one mesh (a draw call each otherwise): collect with add(), build with flush().
function batcher(root) {
  const map = new Map();
  return {
    add(mat, geo) { if (!map.has(mat)) map.set(mat, []); map.get(mat).push(geo); },
    flush(opts = {}) { for (const [mat, geos] of map) { const m = new THREE.Mesh(mergeGeometries(geos.map((g) => (g.index ? g : g.toNonIndexed()))), mat); m.receiveShadow = !!opts.receive; m.castShadow = !!opts.cast; root.add(m); geos.forEach((g) => g.dispose()); } map.clear(); },
  };
}
const yawTo = (a) => Math.PI / 2 - a; // rotation.y that turns local +z to the outward direction at world angle a (x = cos a, z = sin a)

function box(w, h, d, mat, x = 0, y = 0, z = 0) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y + h / 2, z); m.castShadow = true; return m; }
function cyl(rt, rb, h, seg, mat, x = 0, y = 0, z = 0) { const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat); m.position.set(x, y + h / 2, z); m.castShadow = true; return m; }

/** A lathe for one stand from a profile of { r, h, shade }, with the shade painted on as vertex colours (dark under overhangs). */
function standLathe(pts, base, a0, a1, segs, extra) {
  const v = pts.map((p) => new THREE.Vector2(p.r, p.h));
  const g = new THREE.LatheGeometry(v, segs, Math.PI / 2 - a1, a1 - a0);
  const col = new Float32Array(g.attributes.position.count * 3), c = new THREE.Color();
  const n = v.length;
  for (let i = 0, k = 0; i < g.attributes.position.count; i++, k++) {
    const p = pts[i % n], pos = g.attributes.position;
    const s = p.shade * (extra ? extra(p, Math.atan2(pos.getZ(i), pos.getX(i))) : 1); c.copy(base).multiplyScalar(s);
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

export function dressBowl(root, { layout, profile, shape, backShade = null }) {
  const { spans, gaps, cut } = standSpans(profile, layout.R0);
  const base = new THREE.Color(shape.bowlColor);
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true, side: THREE.DoubleSide });
  const bt = batcher(root), capMat = lam(profile.wall, { side: THREE.DoubleSide });
  // v8.15: the upper-tier points darken toward the back where `backShade(angle, row)` says a roof hangs over them
  const up0 = layout.rows[layout.lowerN], rise = layout.rows[layout.lowerN + 1].h - up0.h;
  const upperShade = backShade && ((p, a) => (p.shade === 1 && p.h > up0.h - 0.01 && p.h < layout.topH + 0.01 ? backShade(a, layout.lowerN + (p.h - up0.h) / rise) : 1));
  const lathes = [];
  for (const s of spans) {
    const segs = Math.max(6, Math.round(((s.a1 - s.a0) / TAU) * 128));
    const m = { geometry: standLathe(layout.pts, base, s.a0, s.a1, segs, upperShade) };
    lathes.push(m.geometry);
    // end caps: a flat wall at each side of a gap, so the gap is a cut through the bowl and not a hole
    const shp = new THREE.Shape(); shp.moveTo(layout.pts[0].r, 0);
    for (const p of layout.pts) shp.lineTo(p.r, p.h);
    shp.lineTo(layout.pts[layout.pts.length - 1].r, 0);
    const capGeo = new THREE.ShapeGeometry(shp);
    for (const a of [s.a0, s.a1]) {
      const cg = capGeo.clone().rotateY(-a); bt.add(capMat, cg);
    }
  }
  { const all = new THREE.Mesh(mergeGeometries(lathes), mat); all.receiveShadow = true; root.add(all); } // every stand's seating in one mesh
  // stairways: solid steps (a block per row) up through each gap, a landing at the concourse
  const steps = [];
  const rows = layout.rows;
  for (let k = 0; k < rows.length; k++) {
    const dr = k ? rows[k].r - rows[k - 1].r : 1.2;
    steps.push({ r: rows[k].r, h: rows[k].h, d: Math.max(1.2, dr) });
  }
  steps.push({ r: (layout.rLast + layout.rLip + 3) / 2 + 0.5, h: layout.hWall, d: 4 }); // the landing
  const stairMat = lam(profile.step), stairs = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), stairMat, steps.length * gaps.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  let n = 0;
  for (const g of gaps) {
    q.setFromAxisAngle(up, yawTo(g.a));
    for (const st of steps) {
      const w = Math.max(1.6, st.r * g.w * 0.86);
      p.set(Math.cos(g.a) * st.r, st.h / 2, Math.sin(g.a) * st.r); sc.set(w, st.h, st.d);
      stairs.setMatrixAt(n++, m4.compose(p, q, sc));
    }
  }
  stairs.receiveShadow = true; root.add(stairs);
  // exits: dark openings in the concourse wall, three to a stand, with a lit strip above that glows at night
  const portalMat = lam(0x15181c), glowMat = new THREE.MeshBasicMaterial({ color: 0x2a2a2a });
  const portals = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), portalMat, spans.length * 3);
  const strips = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), glowMat, spans.length * 3);
  n = 0;
  for (const s of spans) for (const f of [0.2, 0.5, 0.8]) {
    const a = s.a0 + (s.a1 - s.a0) * f, r = layout.rLast + 0.12;
    q.setFromAxisAngle(up, yawTo(a));
    p.set(Math.cos(a) * r, layout.hLast + 0.05 + 0.95, Math.sin(a) * r); sc.set(3.0, 1.9, 0.3); portals.setMatrixAt(n, m4.compose(p, q, sc));
    p.set(Math.cos(a) * r, layout.hLast + 0.05 + 2.05, Math.sin(a) * r); sc.set(3.4, 0.14, 0.3); strips.setMatrixAt(n, m4.compose(p, q, sc));
    n++;
  }
  root.add(portals, strips);
  // railings: a rail in front of the lower tier and along the concourse lip
  const railMat = lam(0xcfd3d8);
  for (const s of spans) {
    for (const [r, y] of [[layout.R0 - 0.8, layout.rows[0].h + 0.9], [layout.rLip + 0.35, layout.hLip + 2.0]]) {
      bt.add(railMat, new THREE.TorusGeometry(r, 0.035, 4, 40, s.a1 - s.a0).rotateX(Math.PI / 2).rotateY(-s.a0).translate(0, y, 0));
      bt.add(railMat, new THREE.TorusGeometry(r, 0.025, 4, 40, s.a1 - s.a0).rotateX(Math.PI / 2).rotateY(-s.a0).translate(0, y - 0.4, 0));
    }
  }
  bt.flush();
  if (cut) { // behind the signature building: a tall back wall that closes the bowl, and a floor
    const r = layout.R0 + 6.4, w = 2 * Math.tan(cut.w / 2) * r + 1;
    const wall = box(w, layout.topH + 1, 0.7, lam(profile.backWall || profile.wall), 0, 0, 0); wall.position.set(Math.cos(cut.a) * r, (layout.topH + 1) / 2, Math.sin(cut.a) * r); wall.rotation.y = yawTo(cut.a); root.add(wall);
    const win = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), lam(0x2a2018), 28), wm = new THREE.Matrix4(), wq = new THREE.Quaternion(), wp = new THREE.Vector3(), ws = new THREE.Vector3();
    wq.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yawTo(cut.a)); let wn = 0; // tall arched-style windows in two rows on the wall that faces the field
    for (const row of [0, 1]) for (let i = 0; i < 14; i++) {
      const off = ((i + 0.5) / 14 - 0.5) * (w - 3), rr = r - 0.4;
      wp.set(Math.cos(cut.a) * rr - Math.sin(cut.a) * off, row ? layout.topH * 0.72 : layout.topH * 0.4, Math.sin(cut.a) * rr + Math.cos(cut.a) * off); ws.set(1.5, 3.4, 0.2);
      win.setMatrixAt(wn++, wm.compose(wp, wq, ws));
    }
    root.add(win);
  }
  return { gaps, spans, cut, glowMat, portalMat };
}

/**
 * A sloped roof surface, rIn (the lip, over the field) to rOut (the back). v8.14: the face turned down toward the ground is a lighter grey of
 * the roof colour, darkening toward the back; the other face is the roof colour. (The cone's front faces point DOWN, which is easy to get backwards.)
 */
export function roofMaterials(roofHex) {
  const under = new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true, side: THREE.FrontSide, emissive: new THREE.Color(roofHex).multiplyScalar(0.16) });
  return { top: new THREE.MeshLambertMaterial({ color: roofHex, side: THREE.BackSide }), under };
}
export function roofUnderside(geo, roofHex, rIn, rOut) {
  const base = new THREE.Color(roofHex).lerp(new THREE.Color(0x8b95a5), 0.45), c = new THREE.Color(), pos = geo.attributes.position;
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const t = Math.min(1, Math.max(0, (Math.hypot(pos.getX(i), pos.getZ(i)) - rIn) / Math.max(1, rOut - rIn)));
    c.copy(base).multiplyScalar(1 - 0.4 * t); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}
/** A thin pale edge along the front of a roof, so the stand has an outline against the sky. */
export function roofLip(r, y, arc, segs = 96) { return new THREE.TorusGeometry(r, 0.16, 4, segs, arc).rotateX(Math.PI / 2).translate(0, y, 0); }

/** The roof over the upper deck: a sloped skin with a dark underside, radial trusses, purlin rings and pillars at the back. `style` 'truss' or 'sails'. */
export function dressRoof(root, { layout, profile, shape, spans, gaps }) {
  const rIn = layout.rLip - 0.8, hIn = layout.hLip + 6.2, rOut = layout.outerR + 3.5, hOut = layout.topH + 5.2;
  const steel = lam(0x6a737d), rim = lam(shape.accent), lip = lam(profile.trim);
  const sails = profile.roofStyle === 'sails', hoop = sails || profile.roofStyle === 'ring';
  const covered = roofedSpans(spans, profile.roofArc);
  const bt = batcher(root), rimMat = new THREE.MeshLambertMaterial({ color: new THREE.Color(shape.accent).lerp(new THREE.Color(0xffffff), 0.22), side: THREE.DoubleSide }), { top, under } = roofMaterials(shape.roofColor);
  covered.forEach((s, i) => {
    const lift = sails && i % 2 ? 1.8 : 0, len = s.a1 - s.a0 + (sails ? 0 : 0.02);
    const geo = new THREE.CylinderGeometry(rOut, rIn, hOut - hIn, Math.max(6, Math.round((len / TAU) * 96)), 1, true, Math.PI / 2 - s.a1, len);
    const ty = (hIn + hOut) / 2 + lift;
    bt.add(top, geo.clone().translate(0, ty, 0));
    bt.add(under, roofUnderside(geo.clone().translate(0, ty - 0.12, 0), shape.roofColor, rIn, rOut));
    // front edge: a deep fascia in the accent colour
    bt.add(rimMat, new THREE.CylinderGeometry(rIn, rIn, 0.9, Math.max(6, Math.round((len / TAU) * 96)), 1, true, Math.PI / 2 - s.a1, len).translate(0, hIn + lift - 0.3, 0));
    bt.add(lip, roofLip(rIn, hIn + lift - 0.78, len, 64).rotateY(-s.a0));
    if (hoop) bt.add(rim, new THREE.TorusGeometry(rOut - 0.2, 0.22, 5, 24, len).rotateX(Math.PI / 2).rotateY(-s.a0).translate(0, hOut + lift, 0));
  });
  bt.flush();
  // trusses: a thin steel beam under the roof at each rib angle, with a hanging brace; purlin rings tie them together
  const ribs = [], slope = Math.atan2(hOut - hIn, rOut - rIn), len = Math.hypot(rOut - rIn, hOut - hIn);
  for (const s of covered) { const nr = Math.max(2, Math.round(profile.roofRibs * (s.a1 - s.a0) / TAU)); for (let k = 0; k <= nr; k++) ribs.push(s.a0 + (s.a1 - s.a0) * k / nr); }
  const beams = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.34, 0.2), steel, ribs.length * 2);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), qy = new THREE.Quaternion(), qz = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), zz = new THREE.Vector3(0, 0, 1);
  let n = 0;
  for (const a of ribs) {
    const rm = (rIn + rOut) / 2, hm = (hIn + hOut) / 2 - 0.5;
    qy.setFromAxisAngle(up, -a); qz.setFromAxisAngle(zz, slope); q.copy(qy).multiply(qz);
    p.set(Math.cos(a) * rm, hm, Math.sin(a) * rm); sc.set(len, 1, 1); beams.setMatrixAt(n++, m4.compose(p, q, sc));
    qz.setFromAxisAngle(zz, slope * 0.7); q.copy(qy).multiply(qz); p.set(Math.cos(a) * rm, hm - 0.9, Math.sin(a) * rm); sc.set(len * 0.92, 0.7, 0.7); beams.setMatrixAt(n++, m4.compose(p, q, sc));
  }
  beams.castShadow = false; root.add(beams);
  const bt2 = batcher(root);
  for (const f of [0.34, 0.68]) for (const s of covered) {
    const r = rIn + (rOut - rIn) * f, h = hIn + (hOut - hIn) * f - 0.55;
    bt2.add(steel, new THREE.TorusGeometry(r, 0.09, 4, 36, s.a1 - s.a0).rotateX(Math.PI / 2).rotateY(-s.a0).translate(0, h, 0));
  }
  bt2.flush();
  // pillars at the back of each stand and beside every gap, with a pair of raked struts to the roof edge
  const pil = lam(0x59636e);
  const cols = [];
  const roofed = (a) => covered.some((s) => { const d = Math.atan2(Math.sin(a - s.mid), Math.cos(a - s.mid)); return Math.abs(d) <= (s.a1 - s.a0) / 2 + 0.08; });
  for (const g of gaps) for (const d of [-0.026, 0.026]) if (roofed(g.a + d)) cols.push(g.a + d);
  for (const s of covered) { if (s.cut0) cols.push(s.a0 + 0.01); if (s.cut1) cols.push(s.a1 - 0.01); } // where a partial roof ends mid-stand
  const bt3 = batcher(root);
  for (const a of cols) { const r = rOut - 1.2, h = hOut - 0.6; bt3.add(pil, new THREE.CylinderGeometry(0.38, 0.5, h, 8).translate(Math.cos(a) * r, h / 2, Math.sin(a) * r)); }
  bt3.flush();
  return { roofTopH: hOut + 2.4, roofInner: rIn, roofOuter: rOut, hOut, hIn, underMat: under };
}

/** Lattice floodlight towers: four legs that taper, ring braces, a walkway and a head of two rows of lamp panels. Returns the same record src/stadium/stadium.js keeps. */
export function dressTowers(root, { angles, TR, H, lampMatFactory, glowSpriteMat, steelHex = 0x59636e }) {
  const steel = lam(steelHex), out = [];
  for (const deg of angles) {
    const a = (deg * Math.PI) / 180, x = Math.cos(a) * TR, z = Math.sin(a) * TR;
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = yawTo(a);
    const half0 = 2.6, half1 = 0.9;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const bot = new THREE.Vector3(sx * half0, 0, sz * half0), topP = new THREE.Vector3(sx * half1, H, sz * half1), d = topP.clone().sub(bot);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, d.length(), 5), steel);
      leg.position.copy(bot).addScaledVector(d, 0.5); leg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()); leg.castShadow = true; g.add(leg);
    }
    const lines = [];
    const rings = 7;
    for (let k = 0; k <= rings; k++) {
      const y = (k / rings) * H, hf = half0 + (half1 - half0) * (k / rings);
      lines.push(-hf, y, -hf, hf, y, -hf, hf, y, -hf, hf, y, hf, hf, y, hf, -hf, y, hf, -hf, y, hf, -hf, y, -hf);
      if (k < rings) {
        const y2 = ((k + 1) / rings) * H, hf2 = half0 + (half1 - half0) * ((k + 1) / rings);
        const flip = k % 2 ? -1 : 1;
        for (const [ax, az, bx, bz] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) lines.push(ax * hf, y, az * hf, bx * hf2 * flip, y2, bz * hf2 * flip);
      }
    }
    const lg = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
    g.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: steelHex })));
    g.add(box(5.2, 0.35, 5.2, steel, 0, H - 0.2, 0)); // walkway under the head
    const head = new THREE.Group(); head.position.set(0, H + 2.7, 0);
    const mats = [];
    for (const [py, w] of [[1.7, 9.5], [-1.5, 9.5]]) {
      const mat = lampMatFactory(); mats.push(mat);
      const panel = new THREE.Mesh(new THREE.BoxGeometry(w, 2.9, 0.6), [steel, steel, steel, steel, steel, mat]); // the -z face (toward the field) is the lamp
      panel.position.y = py; head.add(panel);
    }
    head.add(box(1.2, 4.6, 1.2, steel, 0, -5.3)); // the mast carrying the head
    head.rotation.x = -0.26; // tilted down toward the pitch
    g.add(head); root.add(g);
    const wx = x, wy = H + 2.7, wz = z;
    const halo = new THREE.Sprite(glowSpriteMat.clone());
    halo.position.set(wx, wy, wz); halo.scale.set(28, 22, 1); halo.renderOrder = 3; root.add(halo);
    out.push({ mat: mats[0], mats, x, z, H: H + 0.2, halo });
  }
  return out;
}

/** A big screen on a proper frame: steel truss posts, top and bottom beams, a catwalk with railing, speaker boxes and a roof over the top. */
export function dressScreenFrame(root, { x, y, z, w = 21.2, h = 8.7, yaw = 0 }) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = yaw;
  const steel = lam(0x3a424d), dark = lam(0x1b1f26);
  const hh = y + h / 2 + 1.2; // from the ground to a little above the screen
  for (const sx of [-1, 1]) {
    const post = new THREE.Group(); post.position.set(sx * (w / 2 + 0.7), -y + hh / 2, -0.9);
    for (const [dx, dz] of [[-0.5, -0.4], [0.5, -0.4], [-0.5, 0.4], [0.5, 0.4]]) post.add(cyl(0.12, 0.12, hh, 5, steel, dx, -hh / 2, dz));
    const lines = [];
    for (let k = 0; k < hh - 1.6; k += 1.6) lines.push(-0.5, k - hh / 2, -0.4, 0.5, k + 1.6 - hh / 2, -0.4, 0.5, k - hh / 2, -0.4, -0.5, k + 1.6 - hh / 2, -0.4);
    post.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(lines, 3)), new THREE.LineBasicMaterial({ color: 0x3a424d })));
    g.add(post);
  }
  g.add(box(w + 3.4, 0.5, 1.4, steel, 0, h / 2 + 0.1, -0.5), box(w + 3.4, 0.5, 1.4, steel, 0, -h / 2 - 0.6, -0.5)); // top and bottom beams
  g.add(box(w + 2.4, 0.2, 2.2, dark, 0, -h / 2 - 0.9, 0.2)); // catwalk
  const rail = lam(0xcfd3d8); g.add(box(w + 2.4, 0.06, 0.06, rail, 0, -h / 2 + 0.2, 1.25), box(w + 2.4, 0.06, 0.06, rail, 0, -h / 2 - 0.2, 1.25));
  for (const sx of [-1, 1]) g.add(box(1.4, 1.6, 0.9, dark, sx * (w / 2 + 2.2), h / 2 - 1.6, 0.2)); // speakers
  g.add(box(w + 1.6, 0.35, 2.2, steel, 0, h / 2 + 0.8, -0.2)); // a little roof over the top
  root.add(g); return g;
}

// ---------------------------------------------------------------- signature structures
function gablePrism(len, w, h, mat) { // a gabled roof along x: triangle in z/y
  const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(0, h); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: len, bevelEnabled: false }); g.translate(0, 0, -len / 2); g.rotateY(Math.PI / 2);
  const m = new THREE.Mesh(g, mat); return m; // v9.6: only players, the ball, the bat and the stumps cast real shadows
}
const clockFace = (r, mat, rimMat) => { const g = new THREE.Group(); const f = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.15, 20), mat); f.rotation.x = Math.PI / 2; g.add(f); const rm = new THREE.Mesh(new THREE.TorusGeometry(r, 0.12, 5, 20), rimMat); g.add(rm); const h1 = box(0.12, r * 0.8, 0.05, rimMat, 0, 0, 0.1); h1.position.y = r * 0.4; const h2 = box(r * 0.6, 0.1, 0.05, rimMat, 0, 0, 0.1); h2.position.x = r * 0.3; g.add(h1, h2); return g; };

/** v8.28: the pavilion flag's clock. stadium.update adds the frame's dt to it (not under Reduced motion); the wave is in the vertex shader, so it costs no extra draw call. */
export const FLAG_TIME = { value: 0 };
function flagMaterial(vertexTint = false) {
  const m = new THREE.MeshLambertMaterial({ color: vertexTint ? 0xffffff : 0xc8202b, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uFlagT = FLAG_TIME;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uFlagT;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat fk = clamp((position.x + 1.1) / 2.2, 0.0, 1.0);\ntransformed.z += sin(position.x * 4.2 - uFlagT * 5.0) * 0.22 * fk;\ntransformed.y += sin(position.x * 3.1 - uFlagT * 3.4 + 1.3) * 0.05 * fk;');
  };
  m.customProgramCacheKey = () => (vertexTint ? 'rim-flag' : 'pavilion-flag');
  return m;
}

/** v9.7: faint light beams from each floodlight head toward the pitch, one merged additive mesh (one draw call). Bright at the lamp, fading to nothing; stadium.setTime sets the opacity from the night factor. */
export function dressBeams(root, towers) {
  const pos = [], col = [], idx = [], SIDES = 10;
  towers.forEach((t, k) => {
    const A = new THREE.Vector3(t.x, t.H + 2.4, t.z), T = new THREE.Vector3(0, 0, 0), D = T.clone().sub(A), C = A.clone().addScaledVector(D, 0.8);
    const side = new THREE.Vector3(-D.z, 0, D.x).normalize(), up = D.clone().cross(side).normalize(), R = 11;
    const base = k * (SIDES + 1);
    pos.push(A.x, A.y, A.z); col.push(1, 1, 1);
    for (let i = 0; i < SIDES; i++) {
      const a = (i / SIDES) * TAU, v = C.clone().addScaledVector(side, Math.cos(a) * R).addScaledVector(up, Math.sin(a) * R);
      pos.push(v.x, v.y, v.z); col.push(0, 0, 0);
      idx.push(base, base + 1 + i, base + 1 + ((i + 1) % SIDES));
    }
  });
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx);
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xfff0d0, vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }));
  m.frustumCulled = false; m.renderOrder = 2; m.visible = false; m.name = 'flood-beams'; root.add(m);
  return m;
}

/** v9.7: flags and bunting round the stand rim. Poles are one instanced mesh, the flags another (same wave shader as the pavilion flag, per-instance colour), and the pennant strings between the pole tops one merged mesh. Three draw calls; never casts a shadow. */
export function dressRim(root, { r, y, count = 14, startDeg = 0 }) {
  const cols = [0xc8202b, 0xf5f2ea, 0xe0b040, 0x2d62a8], c = new THREE.Color();
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), pv = new THREE.Vector3(), sv = new THREE.Vector3(1, 1, 1), Y = new THREE.Vector3(0, 1, 0);
  const PH = 7; // pole height above the rim
  const poles = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.09, 0.12, PH, 5).translate(0, PH / 2, 0), lam(0xd8dce0), count);
  const flags = new THREE.InstancedMesh(new THREE.PlaneGeometry(2.2, 1.3, 10, 2), flagMaterial(true), count);
  const tops = [];
  for (let i = 0; i < count; i++) {
    const a = (startDeg * Math.PI) / 180 + (i / count) * TAU, x = Math.cos(a) * r, z = Math.sin(a) * r;
    poles.setMatrixAt(i, m4.compose(pv.set(x, y, z), q.identity(), sv));
    // the flag streams away from the pole, tangent to the rim, its hoist edge on the pole (the plane's local x runs -1.1..1.1)
    q.setFromAxisAngle(Y, Math.atan2(Math.cos(a), Math.sin(a)) - Math.PI / 2 + (i % 2 ? Math.PI : 0));
    flags.setMatrixAt(i, m4.compose(pv.set(x - Math.sin(a) * 1.1 * (i % 2 ? -1 : 1), y + PH - 0.8, z + Math.cos(a) * 1.1 * (i % 2 ? -1 : 1)), q, sv));
    flags.setColorAt(i, c.setHex(cols[i % cols.length]));
    tops.push({ x, y: y + PH - 0.3, z });
  }
  poles.instanceMatrix.needsUpdate = flags.instanceMatrix.needsUpdate = true; flags.instanceColor.needsUpdate = true;
  poles.frustumCulled = flags.frustumCulled = false;
  // pennants hung in a shallow sag between neighbouring pole tops
  const pos = [], col = [], N = 34, w = 0.5, hgt = 1.1;
  for (let i = 0; i < count; i++) {
    const A = tops[i], B = tops[(i + 1) % count];
    for (let k = 0; k < N; k++) {
      const u = (k + 0.5) / N, x = A.x + (B.x - A.x) * u, z = A.z + (B.z - A.z) * u, yy = A.y - 2.6 * Math.sin(u * Math.PI);
      const tx = (B.x - A.x), tz = (B.z - A.z), L = Math.hypot(tx, tz) || 1, dx = (tx / L) * w, dz = (tz / L) * w;
      pos.push(x - dx, yy, z - dz, x + dx, yy, z + dz, x, yy - hgt, z); c.setHex(cols[(k + i) % cols.length]); for (let j = 0; j < 3; j++) col.push(c.r, c.g, c.b);
    }
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const string = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })); string.frustumCulled = false;
  const g = new THREE.Group(); g.name = 'rim-flags'; g.add(poles, flags, string); root.add(g);
  return g;
}

/** London: a long Victorian pavilion with a brick ground floor, a white balcony storey, a gabled slate roof, end turrets, a clock gable and a flag. */
export function buildPavilion(root, { angle, r, groundY = 0, brickHex = 0x9c4a3a }) {
  const a = (angle * Math.PI) / 180, g = new THREE.Group();
  g.position.set(Math.cos(a) * r, groundY, Math.sin(a) * r); g.rotation.y = yawTo(a); // local +z points out of the ground, so the front faces -z
  const brick = lam(brickHex), cream = lam(0xf0e6d0), slate = lam(0x4f5560), tile = lam(0x7a3b2e), glass = lam(0x2a3a4a), white = lam(0xf5f2ea), stone = lam(0xb7b0a0);
  g.add(box(32, 1.0, 9.6, stone, 0, 0, 0), box(30, 3.6, 8.2, brick, 0, 1.0, 0.2));
  for (let i = -6; i <= 6; i++) g.add(box(1.5, 1.7, 0.1, glass, i * 2.2, 1.8, -3.95), box(1.7, 0.2, 0.2, stone, i * 2.2, 3.5, -4.0));
  g.add(box(28, 3.2, 6.4, cream, 0, 4.6, 0.9)); g.add(box(29, 0.35, 3.4, white, 0, 4.4, -2.9)); // first floor, balcony slab
  for (let i = -6; i <= 6; i++) { g.add(cyl(0.11, 0.11, 2.6, 6, white, i * 2.2, 4.75, -4.4)); g.add(box(1.5, 1.5, 0.1, glass, i * 2.2, 5.5, -2.28)); }
  g.add(box(28.6, 0.1, 0.1, white, 0, 7.15, -4.4), box(28.6, 0.1, 0.1, white, 0, 6.3, -4.4)); // balcony rails
  const roof = gablePrism(30, 8.8, 3.4, slate); roof.position.set(0, 7.8, 0.9); g.add(roof);
  const gable = gablePrism(7, 7, 3.2, tile); gable.rotation.y = Math.PI / 2; gable.position.set(0, 7.8, -2.2); gable.scale.set(1, 1.1, 1); g.add(gable);
  const face = clockFace(1.1, white, lam(0x2b2b2b)); face.position.set(0, 9.0, -3.95); g.add(face);
  for (const sx of [-1, 1]) { g.add(box(3.4, 7.6, 3.4, brick, sx * 15.8, 1.0, 0.2), box(3.8, 0.4, 3.8, stone, sx * 15.8, 8.4, 0.2)); const cap = new THREE.Mesh(new THREE.ConeGeometry(2.7, 3.4, 4), slate); cap.rotation.y = Math.PI / 4; cap.position.set(sx * 15.8, 8.8 + 1.7, 0.2); cap.castShadow = true; g.add(cap); }
  g.add(cyl(0.07, 0.09, 6.5, 5, white, 0, 10.8, 0.9));
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.3, 10, 2), flagMaterial()); flag.position.set(1.2, 16.4, 0.9); g.add(flag); // v8.28: flutters (see FLAG_TIME)
  g.add(buntingString(-15.8, 15.8, 8.3, 7.1, -4.7)); // v8.28: pennants strung between the end turrets, in front of the balcony
  root.add(g);
  return { group: g, windows: [glass] };
}
/** v8.30, London: a media centre in the shape of the famous white pod, a long rounded shell with a glazed front, on two tubular legs. */
export function buildMediaCentre(root, { angle, r, y }) {
  const a = (angle * Math.PI) / 180, g = new THREE.Group();
  g.position.set(Math.cos(a) * r, 0, Math.sin(a) * r); g.rotation.y = yawTo(a); // the front faces -z, into the ground
  const shell = new THREE.MeshLambertMaterial({ color: 0xf4f6f8, emissive: 0x4a5058 }), glass = lam(0x274a6a), frame = lam(0xc8d0d8);
  const pod = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), shell); pod.scale.set(15, 4.6, 5.5); pod.position.y = y;
  const front = new THREE.Mesh(new THREE.SphereGeometry(1.012, 48, 8, Math.PI + 0.32, Math.PI - 0.64, Math.PI * 0.37, Math.PI * 0.25), glass); front.scale.copy(pod.scale); front.position.y = y;
  g.add(pod, front);
  for (let i = -5; i <= 5; i++) g.add(box(0.18, 2.9, 0.18, frame, i * 2.1, y - 1.3, -5.5 * Math.sqrt(1 - (i * 2.1 / 15) ** 2) - 0.05));
  for (const x of [-6.5, 6.5]) g.add(cyl(1.6, 1.8, y, 20, frame, x, 0, 1.2));
  root.add(g);
  return g;
}

/** v8.28: a string of small pennants hanging in a shallow curve from (x0, yTop) to (x1, yTop), sagging to yLow in the middle; one mesh with vertex colours. */
function buntingString(x0, x1, yTop, yLow, z, n = 38) {
  const cols = [0xc8202b, 0xf5f2ea, 0xe0b040, 0x2d62a8], pos = [], col = [], c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) / n, x = x0 + (x1 - x0) * u, y = yTop - (yTop - yLow) * Math.sin(u * Math.PI), w = 0.32;
    pos.push(x - w, y, z, x + w, y, z, x, y - 0.75, z + 0.05); c.setHex(cols[i % cols.length]); for (let k = 0; k < 3; k++) col.push(c.r, c.g, c.b);
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
}

/** Kolkata: a long colonnaded club house with small domed kiosks, and an old clock tower behind the stand. */
export function buildClubhouse(root, { angle, r, groundY = 0 }) {
  const a = (angle * Math.PI) / 180, g = new THREE.Group();
  g.position.set(Math.cos(a) * r, groundY, Math.sin(a) * r); g.rotation.y = yawTo(a);
  const cream = lam(0xe6dcc2), ochre = lam(0xc9a86a), arch = lam(0x2a1f18), white = lam(0xf5f0e2), dome = lam(0x3f7f6a), stone = lam(0xb3aa94);
  g.add(box(34, 1.0, 8, stone, 0, 0, 0), box(32, 4.2, 6.4, cream, 0, 1.0, 0.4), box(33, 0.5, 7, white, 0, 5.2, 0.4));
  for (let i = -7; i <= 7; i++) { g.add(box(1.5, 2.8, 0.2, arch, i * 2.1, 1.3, -2.82)); const t = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.2, 10, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI), arch); t.position.set(i * 2.1, 4.1, -2.82); g.add(t); g.add(cyl(0.16, 0.16, 3.8, 6, white, i * 2.1 + 1.05, 1.0, -3.2)); }
  g.add(box(33, 0.7, 0.2, ochre, 0, 5.6, -3.0)); for (let i = -15; i <= 15; i += 2) g.add(box(0.6, 0.9, 0.3, white, i, 5.7, -3.05)); // parapet with crenels
  for (const sx of [-1, 1]) { g.add(box(4.4, 3.2, 4.4, cream, sx * 14, 5.7, 0.4)); for (const dx of [-1.6, 1.6]) for (const dz of [-1.6, 1.6]) g.add(cyl(0.18, 0.18, 2.3, 6, white, sx * 14 + dx, 5.7, 0.4 + dz)); const dm = new THREE.Mesh(new THREE.SphereGeometry(2.4, 14, 8, 0, TAU, 0, Math.PI / 2), dome); dm.position.set(sx * 14, 8.9, 0.4); dm.castShadow = true; g.add(dm); g.add(cyl(0.05, 0.12, 1.6, 4, white, sx * 14, 11.2, 0.4)); }
  root.add(g);
  return { group: g };
}
export function buildClockTower(root, { angle, r, groundY = 0 }) {
  const a = (angle * Math.PI) / 180, g = new THREE.Group();
  g.position.set(Math.cos(a) * r, groundY, Math.sin(a) * r); g.rotation.y = yawTo(a);
  const brick = lam(0xb08a64), cream = lam(0xefe6cf), copper = lam(0x3f8a74), dark = lam(0x2b2b2b), glass = lam(0x2a3a4a), stone = lam(0xb7b0a0);
  g.add(box(8.4, 1.6, 8.4, stone, 0, 0, 0), box(6.6, 22, 6.6, brick, 0, 1.6, 0));
  for (const y of [8, 15]) g.add(box(7.2, 0.5, 7.2, cream, 0, y, 0));
  for (const [x, z, ry] of [[0, -3.35, 0], [0, 3.35, Math.PI], [-3.35, 0, Math.PI / 2], [3.35, 0, -Math.PI / 2]]) { const f = clockFace(2.2, cream, dark); f.position.set(x, 19.2, z); f.rotation.y = ry; g.add(f); for (const y of [4.5, 11]) g.add(box(1.0, 2.4, 0.2, glass, x * 0.985, y, z * 0.985)); }
  g.add(box(7.4, 0.6, 7.4, cream, 0, 23.6, 0), box(5.2, 3.4, 5.2, brick, 0, 24.2, 0)); // belfry
  for (const [x, z] of [[0, -2.7], [0, 2.7], [-2.7, 0], [2.7, 0]]) g.add(box(x ? 0.2 : 1.6, 2.2, z ? 0.2 : 1.6, dark, x, 24.8, z));
  const roof = new THREE.Mesh(new THREE.ConeGeometry(4.6, 7.4, 4), copper); roof.rotation.y = Math.PI / 4; roof.position.y = 27.6 + 3.7; roof.castShadow = true; g.add(roof);
  g.add(cyl(0.06, 0.14, 4, 5, cream, 0, 35, 0));
  root.add(g);
  return { group: g, windows: [glass] };
}

// ---------------------------------------------------------------- the foreground
export function dressForeground(root, { boundary, profile, shape, avoid = [] }) {
  const glass = lam(0x7fa6c4, { transparent: true, opacity: 0.35, side: THREE.DoubleSide }), steel = lam(0x59636e), dark = lam(0x20252b), teamBlue = lam(profile.cushions);
  const ok = (a) => !avoid.some((v) => Math.abs(Math.atan2(Math.sin(a - v), Math.cos(a - v))) < 0.16);
  // dugouts at both sides: a low block with a curved clear roof, a bench and a back wall
  if (profile.dugouts) for (const side of [0, Math.PI]) {
    const g = new THREE.Group(); g.position.set(Math.cos(side) * (boundary + 6.2), 0, Math.sin(side) * (boundary + 6.2)); g.rotation.y = yawTo(side);
    g.add(box(10, 2.4, 0.3, dark, 0, 0, 1.6), box(0.3, 2.4, 3.2, dark, -5, 0, 0), box(0.3, 2.4, 3.2, dark, 5, 0, 0), box(9.4, 0.5, 1.0, teamBlue, 0, 0.1, 1.0));
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 1.8, 10.4, 10, 1, true, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2), glass); roof.position.set(0, 2.3, 0.1); roof.rotation.y = 0; roof.scale.set(1, 0.7, 1); g.add(roof);
    for (const sx of [-5, 5]) g.add(cyl(0.08, 0.08, 2.4, 5, steel, sx, 0, -1.55));
    root.add(g);
  }
  // television camera towers: scaffold, a platform with a rail, a camera on a head and a small canopy
  const ctw = profile.cameraTowers || 0;
  for (let i = 0; i < ctw; i++) {
    const a = (i ? 1 : -1) * 0.62 + Math.PI / 2 * (i ? 0 : 0) - Math.PI / 2 + (i ? 0.0 : 0.0), r = boundary + 10;
    const g = new THREE.Group(); g.position.set(Math.cos(a) * r, 0, Math.sin(a) * r); g.rotation.y = yawTo(a);
    for (const [dx, dz] of [[-1.1, -1.1], [1.1, -1.1], [-1.1, 1.1], [1.1, 1.1]]) g.add(cyl(0.07, 0.07, 6.6, 5, steel, dx, 0, dz));
    const lines = [], H = 6.6;
    for (let k = 0; k < 3; k++) { const y = (k + 1) * 2.2, y0 = k * 2.2; lines.push(-1.1, y0, -1.1, 1.1, y, -1.1, 1.1, y0, -1.1, -1.1, y, -1.1, -1.1, y, -1.1, 1.1, y, -1.1, 1.1, y0, 1.1, -1.1, y, 1.1); }
    g.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(lines, 3)), new THREE.LineBasicMaterial({ color: 0x59636e })));
    g.add(box(3.2, 0.2, 3.2, dark, 0, H, 0), box(3.2, 0.9, 0.06, steel, 0, H + 0.2, -1.55), box(0.06, 0.9, 3.2, steel, -1.55, H + 0.2, 0), box(0.06, 0.9, 3.2, steel, 1.55, H + 0.2, 0));
    g.add(box(0.9, 0.7, 1.6, lam(0x15181c), 0, H + 0.2, -0.2)); const lens = cyl(0.22, 0.22, 0.6, 8, lam(0x080808), 0, 0, 0); lens.rotation.x = Math.PI / 2; lens.position.set(0, H + 0.55, -1.2); g.add(lens);
    g.add(box(3.6, 0.15, 3.6, lam(0xcfd3d8), 0, H + 2.5, 0), cyl(0.05, 0.05, 2.3, 4, steel, -1.5, H + 0.2, -1.5), cyl(0.05, 0.05, 2.3, 4, steel, 1.5, H + 0.2, -1.5), cyl(0.05, 0.05, 2.3, 4, steel, -1.5, H + 0.2, 1.5), cyl(0.05, 0.05, 2.3, 4, steel, 1.5, H + 0.2, 1.5));
    root.add(g);
  }
  // boundary cushions: rope-side pads along the boards, in the sponsor-neutral accent colour
  const N = 54, cush = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), teamBlue, N), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  let n = 0;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * TAU + 0.03; if (!ok(a)) continue;
    const r = boundary + 0.85; q.setFromAxisAngle(up, yawTo(a)); p.set(Math.cos(a) * r, 0.24, Math.sin(a) * r); sc.set(3.6, 0.48, 0.42);
    cush.setMatrixAt(n++, m4.compose(p, q, sc));
  }
  cush.count = n; root.add(cush);
}

// ---------------------------------------------------------------- boards and sightscreens (every ground)
/** Thick advertising boards: a leaning face, a top cap, a plinth and a pillar between each panel. Returns the face material for the night tint. */
export function buildBoards(root, { boundary, ledMat }) {
  const b = boundary + 1.4, H = 1.0;
  const face = new THREE.Mesh(new THREE.CylinderGeometry(b + 0.2, b, H, 128, 1, true), ledMat);   // leans back 20 cm at the top
  face.position.y = H / 2; root.add(face);
  const dark = lam(0x20252b, { side: THREE.DoubleSide });
  const cap = new THREE.Mesh(new THREE.RingGeometry(b + 0.2 - 0.02, b + 0.2 + 0.5, 128, 1).rotateX(-Math.PI / 2), dark); cap.position.y = H; root.add(cap);
  const capFront = new THREE.Mesh(new THREE.CylinderGeometry(b + 0.2 - 0.02, b + 0.2 - 0.02, 0.1, 128, 1, true), dark); capFront.position.y = H - 0.05; capFront.material = lam(0x2e353d, { side: THREE.BackSide }); root.add(capFront);
  const back = new THREE.Mesh(new THREE.CylinderGeometry(b + 0.7, b + 0.5, H, 96, 1, true), dark); back.position.y = H / 2; root.add(back);
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(b - 0.02, b - 0.14, 0.14, 128, 1, true), lam(0x2e353d, { side: THREE.BackSide })); plinth.position.y = 0.07; root.add(plinth);
  const N = 120, pill = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), lam(0x2a2f36), N), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < N; i++) { const a = (i / N) * TAU; q.setFromAxisAngle(up, yawTo(a)); p.set(Math.cos(a) * (b - 0.03), H / 2, Math.sin(a) * (b - 0.03)); sc.set(0.12, H, 0.2); pill.setMatrixAt(i, m4.compose(p, q, sc)); }
  root.add(pill);
}

/** A cricket sightscreen: a framed white board in panels, a top rail, a base rail, raked back legs and small wheels. Two of them, at the ends. */
export function buildSightscreens(root, { boundary, sightMat, frameHex = 0x2a2f36, bayZ = 2.4 }) {
  const frameMat = lam(frameHex), out = [];
  for (const sz of [-1, 1]) {
    const g = new THREE.Group();
    const W = 14, Hh = 5.6, T = 0.4;
    g.add(box(W, Hh, 0.18, sightMat, 0, 0.9, 0));                                    // the white face
    g.add(box(W + 0.5, 0.32, T, frameMat, 0, 0.9 + Hh, 0), box(W + 0.5, 0.32, T, frameMat, 0, 0.7, 0)); // top and bottom rails
    for (let i = 0; i <= 4; i++) g.add(box(0.22, Hh, T, frameMat, -W / 2 + (W / 4) * i, 0.9, 0));      // posts between four panels
    for (const sx of [-W / 2 + W / 4, W / 2 - W / 4]) { const leg = cyl(0.1, 0.14, 7.2, 5, frameMat, sx, 0, 2.2); leg.rotation.x = -0.52; leg.position.set(sx, 3.0, 2.0); g.add(leg); } // raked back legs
    for (const sx of [-W / 2 + 0.6, W / 2 - 0.6]) { const wh = cyl(0.45, 0.45, 0.3, 10, lam(0x15181c), sx, 0, 0); wh.rotation.z = Math.PI / 2; wh.position.y = 0.45; g.add(wh); }
    for (const sx of [-W / 2 + W / 8, W / 2 - W / 8]) for (const f of [0.28, 0.72]) g.add(box(0.5, 0.05, 0.1, frameMat, sx, 0.9 + Hh * f, -0.12)); // panel seams
    g.position.set(0, 0, sz * (boundary + bayZ)); g.rotation.y = sz < 0 ? 0 : Math.PI;
    root.add(g); out.push(g);
  }
  return out;
}
