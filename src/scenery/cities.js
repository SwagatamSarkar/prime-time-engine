// v8.30: five kinds of city, so the big grounds do not share one skyline. A venue names its kind in `skyline.style`; the layout here is
// pure (and unit-tested), and buildCity turns it into geometry with backdrop.js's helpers. Stylised, generated, no real buildings.
import * as THREE from 'three';

const TAU = Math.PI * 2;
const R = (i) => { const x = Math.sin(i * 91.7 + 47.3) * 43758.5453; return x - Math.floor(x); };

// h = building height range (m), w = width range, n = buildings at each end of the ground, sky = [colour, strength] of the daytime tint
export const CITY_STYLES = {
  british:    { n: 30, h: [29, 44], w: [11, 22], walls: [0x9c4a38, 0x8a4232, 0xa8644a, 0xc8b490, 0x6f4a40], roof: [0x3f4650, 0x4c525c], sky: [0x98a2ac, 0.55] },
  southasia:  { n: 44, h: [28, 50], w: [9, 17], walls: [0xe8d2a8, 0xd98a68, 0x8fc0b0, 0xe6b8b0, 0xf0e8d8, 0x9fb4d8, 0xd8b450], roof: [0x2f6fb0, 0x222428, 0xb04a32], sky: [0xe6c59a, 0.4] },
  oldcity:    { n: 34, h: [29, 45], w: [13, 24], walls: [0xd4906a, 0xc87858, 0xdcae72, 0xe8c89a, 0xb86a50], roof: [0xf0e2c4, 0xb4603e], sky: [0xeccb95, 0.35] },
  glass:      { n: 17, h: [46, 118], w: [12, 22], walls: [0x6fa8cc, 0x4f86b0, 0x8fd0d0, 0xb8c8d8, 0x5a7090, 0xc8b078], roof: [0xdfe6ee, 0x8a98a8], sky: [0x6fb4f4, 0.25] },
  waterfront: { n: 18, h: [38, 100], w: [12, 22], walls: [0xf0eee8, 0xc8d4dc, 0x9ab4c8, 0xe4d8c4, 0x7c98ac], roof: [0x5a6a78, 0xd8dce0], sky: [0x57a6f2, 0.25] },
};

/** Buildings {a, r, w, d, h, tone, form, key} at both ends, leaving the signature landmark at `heroAngles` in the open. */
export function cityLayout(style, heroAngles = []) {
  const s = CITY_STYLES[style];
  if (!s) return [];
  const out = [];
  [-Math.PI / 2, Math.PI / 2].forEach((end, e) => {
    for (let i = 0; i < s.n; i++) {
      const key = e * 500 + i;
      let u = (i + 0.5) / s.n * 2 - 1 + (R(key) - 0.5) * 0.08; // -1 .. 1 across this end
      // waterfront cities bunch their towers to one side and leave the other to parkland
      const a = style === 'waterfront' ? end + (e ? 1 : -1) * (0.52 + u * 0.47) : end + u * 1.35;
      if (heroAngles.some((h) => Math.abs(Math.atan2(Math.sin(a - h), Math.cos(a - h))) < 0.27)) continue;
      const tall = style === 'waterfront' ? 1 - Math.abs(u) * 0.55 : 1;
      out.push({
        a, r: 168 + ((i * 7) % 5) * 11 + R(key + 1) * 6, key,
        w: s.w[0] + R(key + 2) * (s.w[1] - s.w[0]), d: s.w[0] * (0.8 + R(key + 3) * 0.3),
        h: (s.h[0] + R(key + 4) * (s.h[1] - s.h[0])) * tall,
        tone: Math.floor(R(key + 5) * s.walls.length), form: Math.floor(R(key + 6) * 6),
      });
    }
  });
  return out;
}

// v9.6: every lit window is warm (tungsten amber, soft yellow, warm white) with a little variety between rooms; the glass towers' lit floors used to be a cool blue-white
const WARM = ['#ffd08a', '#ffc470', '#ffe0a8', '#ffe9c4', '#ffb866'];
/** One window tile (4 bays x 6 floors) drawn in the city's manner: the day wall, or the lit windows for the night. */
export function drawFacade(g, style, lit, PX = 32) {
  g.fillStyle = lit ? '#000' : '#f4f1ea'; g.fillRect(0, 0, 4 * PX, 6 * PX);
  for (let f = 0; f < 6; f++) for (let b = 0; b < 4; b++) {
    const x = b * PX, y = f * PX, on = R(f * 13 + b * 7 + 3) > 0.4;
    if (lit && !on) continue;
    const pane = lit ? WARM[Math.floor(R(f * 31 + b * 11 + 9) * WARM.length)] : style === 'glass' ? (on ? '#a8c4dc' : '#7f9cb8') : '#3c4652';
    const rect = (dx, dy, w, h, c = pane) => { g.fillStyle = c; g.fillRect(x + dx, y + dy, w, h); };
    if (style === 'glass') { if (lit) rect(3, 11, PX - 6, 9, WARM[Math.floor(R(f * 17 + b * 5 + 2) * 3)]); else rect(1, 2, PX - 2, PX - 4); continue; } // curtain wall; thin lit floors at night
    if (style === 'waterfront') { rect(2, 7, PX - 4, PX - 16); if (!lit) rect(0, PX - 7, PX, 4, '#c4c0b8'); continue; } // balconies
    if (style === 'british') { if (!lit) rect(8, 5, 16, 22, '#ffffff'); rect(10, 7, 12, 18); if (!lit) rect(10, 15, 12, 2, '#ffffff'); continue; } // sash windows
    if (style === 'oldcity') { // pointed arches in a pale frame
      if (!lit) rect(7, 5, 18, 23, '#fff6e4');
      g.fillStyle = pane; g.beginPath(); g.moveTo(x + 10, y + 26); g.lineTo(x + 10, y + 15); g.quadraticCurveTo(x + 11, y + 9, x + 16, y + 7); g.quadraticCurveTo(x + 21, y + 9, x + 22, y + 15); g.lineTo(x + 22, y + 26); g.fill();
      continue;
    }
    rect(8, 9, 16, 16); if (!lit) rect(5, 26, 22, 3, '#8a8478'); // southasia: a window over a ledge
  }
}

export function buildCity({ style, buildings, tint, place, wbox, parts, roofs }) {
  const s = CITY_STYLES[style], white = new THREE.Color(0xffffff);
  const C = (hex) => new THREE.Color(hex);
  for (const t of buildings) {
    const { w, d, h, key } = t, x = Math.cos(t.a) * t.r, z = Math.sin(t.a) * t.r, rot = Math.atan2(-x, -z), wall = { x, z };
    const band = 0.04 + (t.r - 168) / 500, col = C(s.walls[t.tone]).offsetHSL(0, 0, (R(key + 7) - 0.5) * 0.06);
    const roofCol = C(s.roof[key % s.roof.length]);
    const body = (bw, bh, bd, y = 0, c = col) => parts.push(tint(place(wbox(bw, bh, bd, R(key), R(key + 9)), x, z, rot, y), c, band, 0, wall));
    const solid = (geo, dx, y, dz, c) => roofs.push(tint(place(geo.translate(dx, 0, dz), x, z, rot, y), c, band, 0));
    const boxS = (bw, bh, bd) => new THREE.BoxGeometry(bw, bh, bd).translate(0, bh / 2, 0);
    const cylS = (rt, rb, ch, n = 10) => new THREE.CylinderGeometry(rt, rb, ch, n).translate(0, ch / 2, 0);
    const domeS = (r, sy = 1) => new THREE.SphereGeometry(r, 14, 7, 0, TAU, 0, Math.PI / 2).scale(1, sy, 1);
    const coneS = (r, ch, n = 4) => new THREE.ConeGeometry(r, ch, n).translate(0, ch / 2, 0);

    if (style === 'british') {
      if (t.form === 0 && key % 3 === 0) { // church tower and spire
        body(8, h, 8, 0, C(0xc4b89c)); solid(coneS(5.6, 22, 8), 0, h, 0, C(0x8a8678));
      } else if (t.form === 1 && key % 4 === 1) { // gasholder frame
        for (let k = 0; k < 10; k++) { const a = k / 10 * TAU; solid(boxS(0.8, h + 4, 0.8), Math.cos(a) * 12, 0, Math.sin(a) * 12, C(0x3f5a50)); }
        for (const y of [h * 0.5, h + 3]) solid(new THREE.TorusGeometry(12, 0.5, 5, 24).rotateX(Math.PI / 2), 0, y, 0, C(0x3f5a50));
      } else {
        body(w, h, d);
        const ridge = w * 0.22 + 3; // a pitched slate roof along the terrace, then chimney stacks
        solid(new THREE.CylinderGeometry(1, 1, w, 3, 1).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2).scale(1, ridge / 1.5, d / 1.7).translate(0, ridge / 3, 0), 0, h, 0, roofCol);
        for (const k of [-0.38, 0, 0.38]) solid(boxS(1.8, ridge + 3, 2.4), k * w, h, 0, C(0x7a3a2c));
      }
    } else if (style === 'southasia') {
      body(w, h, d);
      solid(boxS(w + 0.8, 1.2, d + 0.8), 0, h, 0, col.clone().lerp(white, 0.3)); // parapet
      if (t.form < 3) solid(cylS(2, 2, 3.4), w * 0.22, h + 2.4, 0, roofCol); // rooftop water tank on its stand
      if (t.form < 3) solid(boxS(3, 1.4, 3), w * 0.22, h + 1.2, 0, C(0x8a8478));
      if (t.form === 3) body(w * 0.5, 7, d * 0.6, h + 1.2, col.clone().lerp(white, 0.2)); // a room added on top
      if (t.form === 4 && key % 2 === 0) { solid(cylS(w * 0.24, w * 0.24, 4), 0, h + 1.2, 0, white); solid(domeS(w * 0.3, 1.25), 0, h + 5.2, 0, C(key % 4 ? 0xf2eee4 : 0x3f8f7a)); }
      if (t.form === 5) solid(boxS(w * 0.8, 4, 0.5), 0, h + 1.2, d * 0.3, C([0xc8402f, 0x2f6fa8, 0xe0a030][key % 3])); // hoarding
    } else if (style === 'oldcity') {
      body(w, h, d);
      for (let k = -w / 2 + 1; k <= w / 2 - 1; k += 3) solid(boxS(1.6, 2.2, d), k, h, 0, col); // crenellations
      if (t.form < 3) for (const sx of [-1, 1]) { // chhatris: small domed pavilions at the corners
        for (const px of [-1.4, 1.4]) solid(cylS(0.35, 0.35, 3.6, 5), sx * (w / 2 - 2) + px, h + 2, 0, roofCol);
        solid(domeS(2.6, 1.2), sx * (w / 2 - 2), h + 5.6, 0, roofCol);
      }
      if (t.form === 3) { solid(cylS(w * 0.26, w * 0.28, 4), 0, h + 2, 0, col); solid(domeS(w * 0.28, 1.2), 0, h + 6, 0, roofCol); }
      if (t.form === 4 && key % 3 === 0) { solid(cylS(1.8, 2.6, h + 16, 8), w / 2 + 2, 0, 0, col); solid(domeS(2.4, 1.6), w / 2 + 2, h + 16, 0, roofCol); }
    } else if (style === 'glass') {
      const spire = () => solid(coneS(0.9, h * 0.22, 6), 0, h, 0, roofCol);
      if (t.form < 2) { body(w, h * 0.55, d); body(w * 0.75, h * 0.3, d * 0.75, h * 0.55); body(w * 0.5, h * 0.15, d * 0.5, h * 0.85); spire(); } // stepped
      else if (t.form === 2) { // round tower with a domed cap
        parts.push(tint(place(cylS(w * 0.38, w * 0.46, h, 18), x, z, rot), col, band, 0, wall)); solid(domeS(w * 0.38, 1.7), 0, h, 0, roofCol);
      } else if (t.form === 3) { body(w, h, d); solid(new THREE.CylinderGeometry(1, 1, d, 3, 1).rotateX(Math.PI / 2).scale(w * 0.58, 7, 1).translate(0, 3.5, 0), 0, h, 0, col.clone().multiplyScalar(0.85)); } // wedge crown
      else if (t.form === 4) { body(w * 0.45, h, d); solid(boxS(w * 0.12, h * 1.08, d * 0.3), w * 0.3, 0, 0, roofCol); body(w * 0.3, h * 0.86, d, 0, col.clone().multiplyScalar(0.85)); }
      else { body(w, h, d); for (let y = h * 0.25; y < h; y += h * 0.25) solid(boxS(w + 1.4, 1, d + 1.4), 0, y, 0, roofCol); spire(); }
    } else { // waterfront
      if (t.form < 2) { parts.push(tint(place(cylS(w * 0.42, w * 0.42, h, 16), x, z, rot), col, band, 0, wall)); solid(cylS(w * 0.46, w * 0.46, 1.4, 16), 0, h, 0, roofCol); }
      else { body(w, h, d); solid(boxS(w * 0.6, 3, d * 0.6), 0, h, 0, roofCol); }
    }
  }
  if (style === 'waterfront') { // the parkland side: big spreading trees standing clear above the stands
    [-Math.PI / 2, Math.PI / 2].forEach((end, e) => {
      for (let i = 0; i < 16; i++) {
        const a = end + (e ? -1 : 1) * (0.62 + i * 0.05), r = 150 + (i % 3) * 9, x = Math.cos(a) * r, z = Math.sin(a) * r, h = 22 + R(i + 80) * 9;
        roofs.push(tint(new THREE.CylinderGeometry(0.9, 1.4, h, 6).translate(x, h / 2, z), C(0x5a4030), 0.05, 0));
        for (const [dx, dy, k] of [[0, 0, 1], [5, -3, 0.75], [-5, -2, 0.8]]) roofs.push(tint(new THREE.SphereGeometry(7 * k, 9, 7).translate(x + Math.cos(a + Math.PI / 2) * dx, h + 2 + dy, z + Math.sin(a + Math.PI / 2) * dx), C([0x35692f, 0x467a34, 0x2c5c30][(i + Math.round(dx)) % 3 < 0 ? 0 : (i + Math.abs(dx)) % 3]), 0.05, 0));
      }
    });
  }
}
