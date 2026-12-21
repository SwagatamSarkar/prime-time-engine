// v8.30: one signature landmark per ground, each a simplified, generated silhouette of a real place in that city (no names on the
// buildings, no logos). `kit` is backdrop.js's primitive helpers. Base at y = 0, centre at x = 0, front faces +z. The sizes are only
// proportions: backdrop.js fits every one of these to the same height and width (see LANDMARK_FIT).
import * as THREE from 'three';

export function heroBuilders(kit) {
  const { M, box, cyl, cone, dome, mesh, strut } = kit;
  const G = () => new THREE.Group();
  const stone = (c = 0xcfc0a0) => M(c, 0.2), dark = () => M(0x3c4650, 0.2), white = () => M(0xf1eee6, 0.2), gold = () => M(0xd9b04a, 0.15);
  // rows of dark windows on a front face at depth z
  const windows = (g, w, h, y, z, cols, rows, m = dark()) => {
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) g.add(box(w / cols * 0.5, h / rows * 0.6, 0.5, m, -w / 2 + (c + 0.5) * w / cols, y + r * h / rows, z));
  };
  const columns = (g, w, h, y, z, n, m) => { for (let i = 0; i < n; i++) g.add(cyl(0.8, 0.9, h, 8, m, -w / 2 + i * w / (n - 1), y, z)); };
  const pyramid = (r, h, m, x, y, z = 0) => { const o = cone(r, h, 4, m, x, y, z); o.rotation.y = Math.PI / 4; return o; };
  const clockFace = (g, r, y, z, x = 0) => { g.add(mesh(new THREE.CircleGeometry(r, 20), white(), x, y, z)); g.add(box(0.4, r * 0.8, 0.3, dark(), x, y, z + 0.2), box(r * 0.6, 0.4, 0.3, dark(), x + r * 0.3, y, z + 0.2)); };
  const clockTower = (g, x, w, h, wall, roof, roofH = w) => { g.add(box(w, h, w, wall, x, 0, 0), box(w + 1.4, 1.4, w + 1.4, stone(0xe4dac4), x, h, 0), pyramid(w * 0.75, roofH, roof, x, h + 1.4)); clockFace(g, w * 0.3, h - w * 0.6, w / 2 + 0.2, x); };
  const onion = (r, m, x, y, z = 0) => { const pts = [[0.72, 0], [1, 0.34], [0.94, 0.62], [0.62, 0.9], [0.22, 1.12], [0.04, 1.36]].map(([a, b]) => new THREE.Vector2(a * r, b * r)); return mesh(new THREE.LatheGeometry(pts, 18), m, x, y, z); };
  const arch = (w, h, t, m, x, y, z) => { const o = mesh(new THREE.TorusGeometry(w / 2, t, 6, 24, Math.PI), m, x, y, z); o.scale.y = h / (w / 2); return o; };
  const doorway = (g, w, h, x, z, m = dark()) => { g.add(box(w, h - w / 2, 0.6, m, x, 0, z), mesh(new THREE.CircleGeometry(w / 2, 16, 0, Math.PI), m, x, h - w / 2, z + 0.31)); };
  const suspension = (g, span, tower, deck, wall, cable) => {
    for (const s of [-1, 1]) g.add(box(7, tower, 9, wall, s * span / 2, 0, 0), box(9, 3, 11, wall, s * span / 2, tower, 0), box(3.4, 14, 9.4, dark(), s * span / 2, deck + 2, 0));
    g.add(box(span * 1.6, 1.8, 7, dark(), 0, deck, 0));
    const at = (x) => deck + 4 + (tower - deck - 4) * Math.pow(x / (span / 2), 2);
    for (let i = -10; i < 10; i++) { const a = i * span / 20, b = (i + 1) * span / 20; g.add(strut([a, at(a), 3], [b, at(b), 3], 0.8, cable)); if (i % 2 === 0) g.add(strut([a, deck, 3], [a, at(a), 3], 0.25, cable)); }
    for (const s of [-1, 1]) g.add(strut([s * span / 2, tower, 3], [s * span * 0.8, deck, 3], 0.8, cable));
  };

  return {
    'station-dome': () => { // Melbourne: the yellow terminus with its clock dome
      const g = G(), y = stone(0xd9a441), band = stone(0xa8503c), roof = M(0x5a7a62, 0.2);
      g.add(box(66, 16, 16, y, 14, 0, 0), box(68, 1.6, 17, band, 14, 16, 0), box(24, 26, 22, y, -28, 0, 0), dome(12, roof, -28, 26, 0, 1.1), cyl(1.4, 1.4, 7, 8, y, -28, 39, 0));
      windows(g, 62, 14, 2, 8.2, 16, 2); doorway(g, 13, 18, -28, 11.2); clockFace(g, 2.6, 23, 11.4, -28);
      clockTower(g, 46, 9, 30, y, roof);
      return g;
    },
    chalice: () => { // Christchurch: the open steel cone in the square, beside the broken cathedral front
      const g = G(), m = M(0x9fc0c8, 0.15), m2 = M(0x3f8f8a, 0.15);
      for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, b = a + 1.6; g.add(strut([Math.cos(a) * 2, 0, Math.sin(a) * 2], [Math.cos(b) * 15, 48, Math.sin(b) * 15], 0.9, i % 2 ? m : m2)); }
      for (let k = 1; k <= 4; k++) { const r = 2 + 13 * k / 4; const o = mesh(new THREE.TorusGeometry(r * 0.95, 0.5, 5, 28), m, 0, 12 * k, 0); o.rotation.x = Math.PI / 2; g.add(o); }
      return g;
    },
    'gothic-town-hall': () => { // Manchester
      const g = G(), s = stone(0xb59a7c), roof = M(0x55606a, 0.2);
      g.add(box(70, 24, 16, s), pyramid(8, 16, roof, -32, 24), pyramid(8, 16, roof, 32, 24), box(14, 58, 14, s), box(10, 10, 10, s, 0, 58, 0), pyramid(7.5, 26, roof, 0, 68));
      for (let x = -26; x <= 26; x += 8.6) if (Math.abs(x) > 9) g.add(pyramid(3, 8, roof, x, 24, 6));
      for (const [x, z] of [[-6, 6], [6, 6]]) g.add(cyl(1.2, 1.2, 12, 6, s, x, 56, z), cone(1.6, 7, 6, roof, x, 68, z));
      windows(g, 66, 18, 3, 8.2, 18, 2); clockFace(g, 3.6, 50, 7.4);
      return g;
    },
    'triple-spire': () => { // Adelaide: the cathedral with two west spires and a taller crossing spire
      const g = G(), s = stone(0xc8a880), roof = M(0x66707a, 0.2);
      g.add(box(52, 18, 18, s, 6, 0, 0), pyramid(13, 12, roof, 16, 18));
      for (const x of [-26, -10]) g.add(box(10, 38, 10, s, x, 0, 4), pyramid(6.4, 30, s, x, 38, 4));
      g.add(box(12, 32, 12, s, 16, 0, 0), pyramid(7.5, 44, s, 16, 32));
      doorway(g, 6, 14, -18, 9.2); windows(g, 30, 10, 4, 9.2, 6, 1);
      return g;
    },
    'round-tower-castle': () => { // Malahide
      const g = G(), s = stone(0x9a9488), roof = M(0x5a5f66, 0.2);
      g.add(box(40, 26, 16, s));
      for (let x = -18; x <= 18; x += 4.5) g.add(box(2.4, 2.6, 16, s, x, 26, 0));
      for (const x of [-26, 26]) { g.add(cyl(8, 8.6, 36, 16, s, x, 0, 2), cyl(9, 9, 2, 16, s, x, 36, 2)); for (let a = 0; a < 8; a++) g.add(box(2.4, 2.8, 2.4, s, x + Math.cos(a * 0.785) * 8, 38, 2 + Math.sin(a * 0.785) * 8)); windows(g, 5, 24, 6, 10.4, 1, 3); }
      windows(g, 36, 18, 4, 8.2, 7, 2); doorway(g, 6, 12, 0, 8.3); g.add(cone(3, 6, 8, roof, 0, 28.5, 0));
      return g;
    },
    'city-hall-clock': () => { // Bulawayo and East London share the Edwardian form, in different colours
      const g = G(), s = stone(0xe8d9b8), roof = M(0x9a4a3a, 0.2);
      g.add(box(60, 18, 16, s), box(62, 1.6, 17, white(), 0, 18, 0), pyramid(10, 8, roof, -24, 19.6), pyramid(10, 8, roof, 24, 19.6));
      clockTower(g, 0, 12, 40, s, roof, 9); columns(g, 34, 12, 2, 9.5, 8, white()); windows(g, 56, 13, 2.5, 8.2, 14, 2);
      return g;
    },
    'oxblood-city-hall': () => {
      const g = G(), s = stone(0x8a3a32), w = white(), roof = M(0x6a6f74, 0.2);
      g.add(box(54, 20, 16, s), box(56, 1.8, 17, w, 0, 20, 0), box(56, 1.2, 17, w, 0, 9.6, 0), pyramid(10, 9, roof, -20, 21.8));
      clockTower(g, 16, 11, 40, s, roof, 12); columns(g, 48, 8, 0.6, 8.8, 12, w); windows(g, 50, 7, 11.5, 8.2, 12, 1);
      return g;
    },
    'needle-tower': () => { // Dubai: stepped, spiralling setbacks and a very fine spire
      const g = G(), m = M(0xb4c6d6, 0.2), band = M(0x6a8098, 0.2); let y = 0;
      for (let i = 0; i < 9; i++) { const r = 11 - i * 1.1, h = 17 - i * 0.6; for (let k = 0; k < 3; k++) { const a = k * 2.094 + i * 0.5, rr = r * 0.6; g.add(cyl(r * 0.55, r * 0.6, h * (1 - k * 0.14), 10, m, Math.cos(a) * rr, y, Math.sin(a) * rr)); } g.add(cyl(r * 0.6, r * 0.6, h, 10, band, 0, y, 0)); y += h * 0.82; }
      g.add(cyl(0.5, 1.4, 24, 6, m, 0, y + 2, 0), cyl(0.15, 0.4, 16, 4, white(), 0, y + 26, 0));
      return g;
    },
    'telecom-tower': () => { // Johannesburg: the concrete mast with the drum of platforms, and the round residential tower
      const g = G(), c = stone(0xc9c4ba), d = dark(), red = M(0xc2443a, 0.15);
      g.add(cyl(3.6, 6, 90, 14, c));
      for (const [y, r] of [[72, 11], [78, 9], [84, 10], [90, 7]]) g.add(cyl(r, r - 2, 4, 20, c, 0, y, 0), cyl(r + 0.2, r + 0.2, 1.4, 20, d, 0, y + 1.4, 0));
      for (let i = 0; i < 6; i++) g.add(cyl(0.9, 1, 5, 6, i % 2 ? white() : red, 0, 94 + i * 5, 0));
      g.add(cyl(9, 9, 56, 24, stone(0x9a948a), 30, 0, -4), cyl(9.6, 9.6, 5, 24, red, 30, 50, -4));
      for (let y = 4; y < 48; y += 5) g.add(cyl(9.1, 9.1, 1.8, 24, d, 30, y, -4));
      return g;
    },
    'granite-cube': () => { // Centurion / Pretoria: the massive monument on its hill
      const g = G(), s = stone(0xc7a88a), d = stone(0x7a6252);
      g.add(box(52, 8, 44, s), box(34, 34, 30, s, 0, 8, 0), box(36, 2.4, 32, d, 0, 42, 0), box(26, 5, 24, s, 0, 44.4, 0), pyramid(15, 7, s, 0, 49.4));
      mesh(new THREE.CircleGeometry(1), d);
      const a = arch(18, 9, 1.4, d, 0, 28, 15.3); g.add(a, box(18, 14, 0.5, dark(), 0, 14, 15.2));
      for (let x = -7; x <= 7; x += 2.8) g.add(box(0.7, 22, 1, s, x, 14, 15.6));
      for (const x of [-17, 17]) g.add(box(5, 36, 5, s, x, 8, 14), box(4, 5, 4, d, x, 36, 16));
      return g;
    },
    'sky-arch': () => { // Durban: the great white arch over an open bowl, splitting into two legs on one side
      const g = G(), w = white(), seat = stone(0xb8bcc2);
      g.add(cyl(46, 36, 18, 40, seat), cyl(47, 47, 3, 40, w, 0, 18, 0), arch(108, 72, 2.2, w, 0, 2, 0), arch(108, 66, 1.6, w, 0, 2, -12));
      for (let x = -42; x <= 42; x += 7) g.add(strut([x, 20, 0], [x, 2 + 72 * Math.sqrt(1 - (x / 54) ** 2), 0], 0.25, w));
      return g;
    },
    'red-mosque': () => { // Lahore: red sandstone, three white marble domes, four tall minarets
      const g = G(), red = stone(0xb0553c), w = white();
      g.add(box(64, 20, 20, red), box(22, 30, 4, red, 0, 0, 10), onion(10, w, 0, 26, -2), onion(7, w, -20, 20), onion(7, w, 20, 20), cyl(10 * 0.74, 10 * 0.74, 8, 18, red, 0, 20, -2));
      doorway(g, 12, 23, 0, 12.3); for (let x = -28; x <= 28; x += 7) if (Math.abs(x) > 12) doorway(g, 4.4, 13, x, 10.3);
      for (const x of [-42, 42]) for (const z of [10, -10]) g.add(cyl(2.4, 3.6, 46, 8, red, x, 0, z), cyl(4, 4, 1.4, 8, w, x, 30, z), cyl(4, 4, 1.4, 8, w, x, 46, z), cyl(2, 2, 6, 8, red, x, 47, z), onion(3, w, x, 53, z));
      return g;
    },
    'marble-mausoleum': () => { // Karachi: a white cube with tall pointed arches under one dome
      const g = G(), w = white(), s = stone(0xd8d4ca);
      g.add(box(66, 8, 46, s), box(36, 28, 36, w, 0, 8, 0), box(38, 2, 38, s, 0, 36, 0), cyl(14, 14, 4, 24, w, 0, 38, 0), dome(14, w, 0, 42, 0, 1.15), cone(0.6, 7, 6, gold(), 0, 58, 0));
      for (const x of [-11, 0, 11]) { const o = box(7, 13, 0.6, dark(), x, 10, 18.2); g.add(o, cone(3.5, 7, 3, dark(), x, 23, 18.2)); }
      return g;
    },
    'river-footbridge': () => { // Ahmedabad: the colourful kite-like canopy over the river footbridge
      const g = G(), steel = M(0xdfe3e6, 0.15), tones = [0xe4572e, 0xf3a712, 0x29a19c, 0x3a6ea5, 0x8ac926].map((c) => M(c, 0.1));
      g.add(box(120, 2, 9, steel, 0, 14, 0));
      for (const s of [-1, 1]) g.add(cyl(2, 4, 14, 10, stone(), s * 26, 0, 0));
      for (const z of [-4.5, 4.5]) { g.add(arch(64, 22, 1, steel, 0, 14, z), arch(32, 11, 0.8, steel, -46, 14, z), arch(32, 11, 0.8, steel, 46, 14, z)); }
      for (let i = -14; i <= 14; i++) { const x = i * 3.8, y = 16 + (Math.abs(x) < 32 ? 22 * Math.sqrt(1 - (x / 32) ** 2) : 11 * Math.sqrt(Math.max(0, 1 - ((Math.abs(x) - 46) / 16) ** 2))); const o = box(3.6, 0.8, 11, tones[(i + 14) % 5], x, y, 0); o.rotation.z = (i % 2 ? 0.22 : -0.22); g.add(o); }
      return g;
    },
    'granite-assembly': () => { // Bangalore: the domed granite legislature
      const g = G(), s = stone(0xd6cdb8), d = stone(0x9a8a70);
      g.add(box(90, 6, 20, d), box(86, 18, 16, s, 0, 6, 0), box(88, 2, 18, d, 0, 24, 0), box(26, 24, 4, s, 0, 6, 10), cyl(11, 12, 10, 20, s, 0, 26, 0), dome(12, s, 0, 36, 0, 1.1), cone(1.2, 8, 6, gold(), 0, 49, 0));
      columns(g, 24, 16, 6, 13, 7, white()); columns(g, 80, 14, 8, 9.2, 22, white());
      for (const x of [-38, -19, 19, 38]) g.add(cyl(4.6, 5, 4, 12, s, x, 26, 0), dome(5, s, x, 30, 0, 1.1));
      return g;
    },
    'bell-spire': () => { // Perth: a tall glass spire between two curved copper sails
      const g = G(), glass = M(0x8fc8d8, 0.15), copper = M(0x3f9a86, 0.15), steel = white();
      g.add(cyl(5, 6, 52, 12, glass), cone(3, 26, 8, steel, 0, 52, 0), cyl(9, 9, 2, 24, stone(), 0, 0, 0));
      for (const s of [-1, 1]) { const p = [[4, 0], [17, 10], [20, 24], [14, 40], [3, 56]]; for (let i = 0; i < 4; i++) { const [a, b] = p[i], [c, e] = p[i + 1]; g.add(strut([s * a, b, 0], [s * c, e, 0], 4.6 - i * 0.7, copper)); } }
      for (let y = 8; y < 52; y += 7) g.add(box(16, 0.7, 0.7, steel, 0, y, 0));
      return g;
    },
    'steel-story-bridge': () => kit.cantilever(),
    'columned-town-hall': () => { // Leeds: a colonnade and a tall domed clock tower
      const g = G(), s = stone(0xc9b48a), roof = stone(0x8a7a5a);
      g.add(box(66, 6, 22, roof), box(58, 20, 16, s, 0, 6, 0), box(64, 3, 22, s, 0, 26, 0), box(18, 16, 18, s, 0, 29, 0), dome(9, roof, 0, 57, 0, 1.3), cyl(2, 2, 6, 8, s, 0, 68, 0));
      columns(g, 58, 20, 6, 10, 14, s); for (const x of [-7, -2.4, 2.4, 7]) for (const z of [8, -8]) g.add(cyl(0.9, 0.9, 12, 6, s, x, 45, z)); g.add(box(17, 1.6, 17, s, 0, 56, 0)); clockFace(g, 3.4, 37, 9.3);
      return g;
    },
    'round-tower-clock': () => { // Birmingham: the banded round tower and the tall brick clock tower
      const g = G(), brick = stone(0xa8503a), trim = stone(0xd8ccb0), w = white(), roof = M(0x5a7a6a, 0.2);
      g.add(cyl(10, 10, 58, 28, w, -18, 0, 0), cyl(10.6, 10.6, 3, 28, stone(0x9a9aa0), -18, 58, 0));
      for (let y = 4; y < 56; y += 4) g.add(cyl(10.1, 10.1, 1.8, 28, dark(), -18, y, 0));
      g.add(box(9, 70, 9, brick, 18, 0, 0), box(11, 3, 11, trim, 18, 70, 0), pyramid(7.4, 16, roof, 18, 73)); clockFace(g, 3.4, 64, 4.8, 18);
      g.add(box(30, 16, 14, brick, 32, 0, -6));
      return g;
    },
    'domed-council': () => { // Nottingham
      const g = G(), s = stone(0xe0d6c0), d = stone(0x9a9484);
      g.add(box(62, 20, 18, s), box(64, 2, 20, d, 0, 20, 0), box(20, 6, 4, s, 0, 22, 9), cyl(11, 11, 14, 24, s, 0, 22, 0), dome(12, d, 0, 36, 0, 1.2), cyl(2.4, 2.4, 8, 10, s, 0, 49, 0), dome(2.8, d, 0, 57, 0));
      columns(g, 30, 14, 5, 10, 8, white()); columns(g, 19, 12, 22, 9.4, 8, white()); windows(g, 58, 14, 3, 9.2, 16, 2);
      return g;
    },
    'flag-hill': () => { // Canberra: the parliament under its four-legged flag mast
      const g = G(), w = white(), grass = M(0x5a8a42, 0.2), steel = M(0xdde2e6, 0.1);
      g.add(box(84, 10, 14, w), box(30, 14, 16, w, 0, 0, 0)); columns(g, 28, 11, 0, 9, 9, w); windows(g, 80, 7, 2, 7.2, 24, 1);
      for (const s of [-1, 1]) { const o = box(26, 3, 12, grass, s * 30, 10, -2); g.add(o); }
      for (const [x, z] of [[-17, 7], [17, 7], [-17, -7], [17, -7]]) g.add(strut([x, 14, z], [x * 0.1, 56, z * 0.1], 1.5, steel));
      g.add(cyl(0.6, 0.9, 20, 8, steel, 0, 55, 0), box(14, 8, 0.4, M(0x1c3f8a, 0.05), 7.2, 66, 0));
      return g;
    },
    'tiered-parliament': () => { // Darwin: the white stepped "wedding cake"
      const g = G(), w = white(), d = M(0x6a7a86, 0.2);
      g.add(box(70, 5, 36, stone()), box(60, 12, 28, w, 0, 5, 0), box(64, 1.6, 32, w, 0, 17, 0), box(46, 8, 22, w, 0, 18.6, 0), box(50, 1.4, 25, w, 0, 26.6, 0), box(24, 6, 14, w, 0, 28, 0), box(28, 1.2, 17, w, 0, 34, 0));
      columns(g, 58, 12, 5, 15, 17, w); windows(g, 56, 9, 6, 14.2, 16, 1, d); windows(g, 42, 5, 20, 11.2, 12, 1, d);
      return g;
    },
    'town-gate': () => { // Southampton: the medieval gatehouse with round towers
      const g = G(), s = stone(0xb4a890), roof = M(0x8a4a3a, 0.2);
      g.add(box(30, 30, 14, s));
      for (const x of [-20, 20]) { g.add(cyl(9, 9.5, 30, 16, s, x, 0, 3), cyl(10, 10, 2, 16, s, x, 30, 3)); for (let a = 0; a < 8; a++) g.add(box(2.6, 3, 2.6, s, x + Math.cos(a * 0.785) * 9, 32, 3 + Math.sin(a * 0.785) * 9)); windows(g, 6, 16, 8, 12.2, 1, 2); }
      for (let x = -12; x <= 12; x += 6) g.add(box(3, 3, 14, s, x, 30, 0));
      doorway(g, 12, 19, 0, 7.3); windows(g, 24, 6, 21, 7.3, 5, 1); g.add(pyramid(9, 7, roof, 0, 33));
      return g;
    },
    'gorge-bridge': () => { // Bristol: the suspension bridge between two wooded cliffs
      const g = G(), rock = stone(0x9a7a66), green = M(0x3f6a3a, 0.2);
      suspension(g, 76, 52, 22, stone(0xc8b496), white());
      for (const s of [-1, 1]) g.add(cyl(12, 20, 22, 7, rock, s * 56, 0, 0), dome(13, green, s * 56, 22, 0, 0.5));
      return g;
    },
    'blue-tile-tomb': () => { // Multan: the tapering octagon of brick and blue tile, three tiers under a white dome
      const g = G(), brick = stone(0xb06a44), tile = M(0x2f7fa8, 0.15), w = white();
      g.add(cyl(22, 24, 24, 8, brick), cyl(22.4, 22.6, 2.4, 8, tile, 0, 18, 0), cyl(17, 18, 16, 8, brick, 0, 24, 0), cyl(17.3, 17.5, 1.8, 8, tile, 0, 35, 0), cyl(13, 13, 5, 16, w, 0, 40, 0), dome(13.5, w, 0, 45, 0, 1.15), cone(0.6, 6, 6, tile, 0, 60, 0));
      for (let i = 0; i < 8; i++) { const a = (i + 0.5) * Math.PI / 4; const x = Math.sin(a) * 23, z = Math.cos(a) * 23; g.add(cyl(1.4, 2.4, 30, 8, brick, x, 0, z), dome(1.8, tile, x, 30, z, 1.3)); }
      for (const a of [-Math.PI / 4, 0, Math.PI / 4]) { const o = box(6, 12, 0.6, dark(), Math.sin(a) * 22.4, 0, Math.cos(a) * 22.4); o.rotation.y = a; g.add(o); }
      return g;
    },
    'pyramid-lighthouse': () => { // Port Elizabeth: the stone pyramid and lighthouse on the reserve
      const g = G(), w = white(), red = M(0xc4372e, 0.15), s = stone(0xc9b28a);
      g.add(pyramid(20, 30, s, -18, 0), cyl(4, 5.6, 44, 14, w, 16, 0, 0), cyl(6.4, 6.4, 1.6, 14, dark(), 16, 44, 0), cyl(3.4, 3.4, 6, 10, M(0x9fd2e8, 0.1), 16, 45.6, 0), cone(4.6, 6, 12, red, 16, 51.6, 0), box(30, 10, 10, w, 36, 0, -4), pyramid(9, 7, red, 36, 10, -4));
      windows(g, 4, 32, 6, 5.6 + 0, 1, 4);
      return g;
    },
    'concrete-mast': () => { // Toronto, and (pod lower and slimmer) Auckland
      const g = G(), c = stone(0xc4c4c0), d = dark();
      g.add(cyl(2.6, 6, 84, 6, c)); for (let i = 0; i < 3; i++) g.add(strut([Math.cos(i * 2.09) * 11, 0, Math.sin(i * 2.09) * 11], [0, 50, 0], 2.4, c));
      g.add(cyl(10, 6, 4, 28, c, 0, 66, 0), cyl(10.6, 10.6, 3, 28, d, 0, 70, 0), cyl(8, 10, 3, 28, white(), 0, 73, 0), cyl(5, 5, 3.4, 18, c, 0, 90, 0), cyl(1.2, 2.2, 22, 8, c, 0, 84, 0), cyl(0.3, 0.8, 24, 5, white(), 0, 106, 0));
      return g;
    },
    'sky-needle': () => {
      const g = G(), c = stone(0xd6d2c8), d = dark();
      g.add(cyl(3.4, 4.2, 70, 16, c)); for (let i = 0; i < 8; i++) { const a = i * 0.785; g.add(strut([Math.cos(a) * 9, 0, Math.sin(a) * 9], [Math.cos(a) * 3.6, 22, Math.sin(a) * 3.6], 0.9, c)); }
      g.add(cyl(9, 4.5, 8, 24, c, 0, 66, 0), cyl(9.4, 9.4, 3, 24, d, 0, 74, 0), cyl(7, 9, 4, 24, c, 0, 77, 0), cyl(5, 5, 5, 20, d, 0, 81, 0), cone(5, 6, 20, c, 0, 86, 0), cyl(0.5, 1, 30, 6, white(), 0, 90, 0), cyl(0.7, 0.7, 3, 6, M(0xd0453a, 0.05), 0, 108, 0));
      return g;
    },
    'three-towers-deck': () => { // Singapore: three towers carrying one long sky deck, with the lotus-shaped museum
      const g = G(), glass = M(0x9ab8cc, 0.2), slab = M(0x5f7c94, 0.2), w = white();
      for (const x of [-30, 0, 30]) { for (const s of [-1, 1]) g.add(strut([x + s * 2, 0, s * 9], [x, 66, s * 2], 7, glass)); for (let y = 6; y < 62; y += 6) g.add(box(9, 0.9, 20 - y * 0.2, slab, x, y, 0)); }
      const deck = box(98, 5, 14, w, 5, 66, 0); g.add(deck, box(90, 1.4, 11, M(0x3f8a4a, 0.1), 5, 71, 0));
      for (let i = 0; i < 9; i++) { const a = (i / 8 - 0.5) * 2.6; g.add(strut([54, 2, 6], [54 + Math.sin(a) * 15, 6 + Math.cos(a) * 16, 6], 4.2, w)); }
      return g;
    },
    'prism-tower': () => { // Hong Kong: the faceted tower of crossed triangles
      const g = G(), glass = M(0x5a7f9a, 0.15), edge = white();
      const tiers = [[24, 26], [21, 24], [16, 24], [10, 22]]; let y = 0;
      for (const [w, h] of tiers) {
        g.add(box(w, h, w * 0.8, glass, 0, y, 0)); const z = w * 0.4 + 0.3;
        g.add(strut([-w / 2, y, z], [w / 2, y + h, z], 0.8, edge), strut([w / 2, y, z], [-w / 2, y + h, z], 0.8, edge), strut([-w / 2, y, z], [-w / 2, y + h, z], 0.8, edge), strut([w / 2, y, z], [w / 2, y + h, z], 0.8, edge), strut([-w / 2, y + h, z], [w / 2, y + h, z], 0.8, edge)); y += h;
      }
      for (const x of [-2.5, 2.5]) g.add(cyl(0.3, 0.7, 22, 5, edge, x, y, 0));
      return g;
    },
    'parliament-plates': () => { // Dhaka: massive concrete drums cut with giant circles and triangles, ringed by water
      const g = G(), c = stone(0xc8c2b6), hole = M(0x4a4640, 0.2), water = M(0x3f7f96, 0.15);
      g.add(box(100, 1.5, 34, water, 0, 0, 14), box(26, 36, 24, c), cyl(12, 12, 40, 8, c, 0, 0, 0));
      for (const x of [-30, 30]) g.add(cyl(13, 13, 28, 8, c, x, 0, 0));
      for (const x of [-15, 15]) g.add(box(10, 30, 16, c, x, 0, 2));
      const circ = (r, x, y, z) => mesh(new THREE.CircleGeometry(r, 24), hole, x, y, z);
      g.add(circ(8, 0, 22, 12.4), circ(7, -30, 16, 13.2), circ(7, 30, 16, 13.2));
      for (const x of [-15, 15]) { const t = mesh(new THREE.CircleGeometry(6, 3, Math.PI / 2), hole, x, 18, 10.3); g.add(t); }
      for (let y = 6; y < 36; y += 6) g.add(box(26.4, 0.4, 0.4, white(), 0, y, 12.6));
      return g;
    },
    'white-horse-hill': () => { // Bloemfontein: the white stone horse on the hillside above the town
      const g = G(), hill = M(0x8a8a52, 0.2), w = M(0xfaf8f0, 0.02);
      const h = dome(50, hill, 0, 0, 0, 0.62); h.scale.z = 0.55; g.add(h);
      const z = 29, seg = (a, b, t) => g.add(strut([a[0], a[1], a[2] ?? z], [b[0], b[1], b[2] ?? z], t, w));
      seg([-12, 17], [9, 18], 5.5); seg([8, 18], [15, 27, 26], 3.6); seg([15, 27, 26], [22, 24, 26], 2.6); seg([-11, 16], [-14, 7, 29], 1.6); seg([-7, 16], [-6, 7, 29], 1.6); seg([5, 16], [4, 7, 29], 1.6); seg([9, 16], [13, 7, 29], 1.6); seg([-12, 18], [-19, 12, 29], 1.8);
      return g;
    },
    'tent-mosque': () => { // Rawalpindi / Islamabad: the white tent-shaped prayer hall and four needle minarets
      const g = G(), w = white(), s = stone(0xd8d8d2);
      g.add(box(70, 4, 40, s), pyramid(28, 30, w, 0, 4), pyramid(15, 13, s, -14, 4, 12), pyramid(15, 13, s, 14, 4, 12), cyl(0.3, 0.3, 8, 5, gold(), 0, 33, 0));
      for (const x of [-34, 34]) for (const z of [14, -14]) g.add(cyl(1.2, 2.2, 52, 8, w, x, 0, z), cyl(2, 2, 1.2, 8, s, x, 38, z), cone(1.3, 14, 8, w, x, 52, z), cyl(0.2, 0.2, 4, 4, gold(), x, 65, z));
      return g;
    },
    'war-arch': () => { // New Delhi: the tall sandstone triumphal arch
      const g = G(), s = stone(0xd4a878), d = stone(0x8a6a4a);
      g.add(box(52, 4, 22, d), box(13, 36, 16, s, -15, 4, 0), box(13, 36, 16, s, 15, 4, 0), box(44, 8, 16, s, 0, 36, 0), box(47, 2, 18, d, 0, 44, 0), box(32, 7, 14, s, 0, 46, 0), box(36, 1.6, 15, d, 0, 53, 0), box(20, 4, 11, s, 0, 54.6, 0), dome(6, d, 0, 58.6, 0, 0.45));
      g.add(mesh(new THREE.TorusGeometry(9, 1.2, 6, 24, Math.PI), d, 0, 27, 8.2)); for (const x of [-15, 15]) doorway(g, 5, 14, x, 8.2);
      return g;
    },
    'four-minarets': () => { // Hyderabad: four arches, four minarets
      const g = G(), s = stone(0xe0c088), d = stone(0x9a7a50);
      g.add(box(8, 26, 30, s, -13, 0, 0), box(8, 26, 30, s, 13, 0, 0), box(34, 8, 30, s, 0, 26, 0), box(36, 1.6, 32, d, 0, 34, 0), box(30, 8, 24, s, 0, 35.6, 0), box(32, 1.4, 26, d, 0, 43.6, 0));
      g.add(mesh(new THREE.TorusGeometry(9, 1.3, 6, 24, Math.PI), d, 0, 17, 15.2)); windows(g, 28, 5, 37, 12.2, 9, 1);
      for (const x of [-19, 19]) for (const z of [15, -15]) { g.add(cyl(3, 3.6, 58, 10, s, x, 0, z)); for (const y of [26, 43, 57]) g.add(cyl(4.4, 3.6, 2, 12, d, x, y, z)); g.add(onion(3.4, s, x, 59, z), cone(0.3, 4, 4, gold(), x, 63.6, z)); }
      return g;
    },
    'sound-shell': () => { // Napier: the Art Deco arch and shell on the seafront
      const g = G(), cream = stone(0xf0e2c0), pink = stone(0xd8927a), teal = M(0x3f8f8a, 0.15);
      for (const x of [-30, -12]) g.add(box(5, 30, 7, cream, x, 0, 0), box(6, 3, 8, teal, x, 30, 0));
      g.add(box(28, 8, 6, cream, -21, 33, 0), box(16, 3, 6.4, pink, -21, 41, 0), box(8, 3, 6.6, teal, -21, 44, 0));
      for (let i = 0; i < 4; i++) g.add(mesh(new THREE.TorusGeometry(19 - i * 4, 1.8, 6, 28, Math.PI), [cream, pink, cream, teal][i], 22, 2, -i * 2.4));
      g.add(mesh(new THREE.CircleGeometry(9, 24, 0, Math.PI), pink, 22, 2, -8), box(50, 2, 14, cream, 22, 0, 0));
      columns(g, 16, 12, 0, 2, 4, cream); g.add(box(20, 1.6, 4, cream, -1, 12, 2));
      return g;
    },
    'gingerbread-station': () => { // Dunedin: dark basalt with pale stone trim and a corner clock tower
      const g = G(), basalt = stone(0x55504e), trim = stone(0xf0e6d0), roof = M(0xa8503c, 0.2);
      g.add(box(68, 16, 15, basalt), pyramid(12, 11, roof, -26, 16), pyramid(9, 9, roof, 0, 16), pyramid(9, 9, roof, 20, 16));
      for (const y of [6, 11, 16]) g.add(box(69, 0.9, 15.6, trim, 0, y, 0));
      for (let x = -32; x <= 32; x += 8) g.add(box(1.4, 16, 0.8, trim, x, 0, 7.8));
      windows(g, 62, 11, 2, 7.7, 16, 2, trim); clockTower(g, 34, 10, 40, basalt, roof, 11); for (let y = 8; y < 36; y += 7) g.add(box(10.4, 1, 10.4, trim, 34, y, 0));
      return g;
    },
    'castle-clock-tower': () => { // Cardiff: the ornate clock tower on the castle wall
      const g = G(), s = stone(0xc0ac88), roof = M(0x4a6a62, 0.2);
      g.add(box(74, 16, 8, s, 10, 0, 0)); for (let x = -26; x <= 46; x += 6) g.add(box(3, 3, 8, s, x, 16, 0));
      g.add(box(15, 46, 15, s, -28, 0, 0), box(18, 9, 18, stone(0x9a5a44), -28, 46, 0), pyramid(12, 12, roof, -28, 55), cyl(0.5, 0.7, 12, 6, gold(), -28, 66, 0));
      clockFace(g, 3.6, 39, 7.7, -28); windows(g, 12, 6, 47, -28 * 0 + 9.2, 3, 1);
      for (const [x, z] of [[-36, 8], [-20, 8]]) g.add(cyl(1.2, 1.2, 14, 6, s, x, 44, z), cone(1.8, 6, 6, roof, x, 58, z));
      g.add(cyl(9, 9.6, 24, 14, s, 40, 0, 0), cone(10, 12, 14, roof, 40, 24, 0));
      return g;
    },
    'crag-castle': () => { // Edinburgh: the castle on its black volcanic rock
      const g = G(), rock = stone(0x5a524c), green = M(0x5a7a42, 0.2), s = stone(0xb4a48a), roof = M(0x56606a, 0.2);
      for (const [x, r, h] of [[-16, 22, 34], [6, 26, 38], [28, 18, 28], [-38, 16, 18]]) g.add(cyl(r * 0.72, r, h, 7, rock, x, 0, 0));
      g.add(dome(46, green, 14, 0, 4, 0.2), box(52, 10, 14, s, 0, 37, 0), box(18, 18, 14, s, 10, 40, -2), pyramid(10, 9, roof, 10, 58, -2), box(14, 14, 12, s, -14, 42, 0), pyramid(9, 8, roof, -14, 56), cyl(9, 9, 12, 14, s, 28, 36, 4));
      for (let x = -24; x <= 24; x += 5) g.add(box(2.6, 2.4, 14, s, x, 47, 0)); windows(g, 46, 6, 39, 7.2, 12, 1);
      return g;
    },
    'bank-tower': () => { // Harare: the tallest tower, a glass shaft with a pointed crown, above the granite kopje
      const g = G(), glass = M(0x5a8a9a, 0.15), trim = stone(0xd8ccb4), rock = stone(0x8a7a6a);
      g.add(box(22, 66, 18, glass)); for (const x of [-11.5, 0, 11.5]) g.add(box(2, 68, 19, trim, x, 0, 0)); for (let y = 5; y < 66; y += 6) g.add(box(22.6, 0.8, 18.6, trim, 0, y, 0));
      g.add(box(16, 8, 14, glass, 0, 68, 0), pyramid(11, 12, trim, 0, 76), cyl(0.3, 0.5, 14, 5, white(), 0, 88, 0));
      g.add(dome(24, rock, -40, 0, 0, 0.7), dome(13, M(0x5a7a3a, 0.2), -52, 8, 6, 0.6));
      return g;
    },
    'titan-crane': () => { // Glasgow: the giant cantilever crane by the river, with the shell-roofed hall
      const g = G(), steel = M(0x3f4a52, 0.15), red = M(0x8a3a2e, 0.15), shell = M(0xd4dade, 0.15);
      for (const s of [-1, 1]) for (const z of [-4, 4]) g.add(strut([s * 8, 0, z], [s * 4, 54, z], 1.6, steel));
      for (let y = 6; y < 54; y += 9) g.add(strut([-8 + y * 0.07, y, 4], [8 - (y + 9) * 0.07, y + 9, 4], 0.7, steel));
      g.add(box(76, 4, 7, red, 16, 56, 0), box(14, 9, 9, steel, -18, 54, 0), strut([0, 72, 0], [50, 60, 0], 0.6, steel), strut([0, 72, 0], [-20, 62, 0], 0.6, steel), box(3, 16, 3, steel, 0, 56, 0), box(0.5, 20, 0.5, steel, 44, 36, 0), box(4, 3, 4, red, 44, 33, 0));
      for (let i = 0; i < 4; i++) { const o = dome(16 - i * 2.4, shell, -48 + i * 8, 0, -2 - i, 1); o.scale.z = 0.7; o.scale.x = 0.55; g.add(o); }
      return g;
    },
    'open-hand': () => { // Mohali / Chandigarh: the great metal hand that turns on its post
      const g = G(), m = M(0x9aa4ac, 0.15), c = stone(0xc4bcae);
      g.add(cyl(3, 5, 34, 10, c), box(30, 3, 16, c));
      g.add(box(26, 20, 2.4, m, 0, 36, 0));
      for (const [x, h, w, tilt] of [[-10, 18, 5.6, 0.1], [-3.4, 24, 5.8, 0.02], [3.6, 25, 5.8, -0.04], [10.4, 20, 5.4, -0.12]]) { const f = box(w, h, 2.4, m, x, 55, 0); f.rotation.z = tilt; g.add(f); }
      const t = box(7, 24, 2.4, m, -12, 40, 0.2); t.rotation.z = 0.85; g.add(t);
      return g;
    },
    'wind-palace': () => { // Jaipur: the pink, five-storey screen of little windows
      const g = G(), pink = stone(0xd87a62), trim = stone(0xf4dcc4), roof = stone(0xc46a50);
      [[70, 0], [62, 11], [48, 22], [32, 33], [18, 44]].forEach(([w, y], row) => {
        const n = Math.round(w / 7);
        g.add(box(w, 11, 8, pink, 0, y, 0), box(w + 1, 0.9, 9, trim, 0, y + 10.4, 0));
        for (let i = 0; i < n; i++) { const x = -w / 2 + (i + 0.5) * w / n; g.add(cyl(2.4, 2.4, 9, 6, pink, x, y + 0.6, 4), box(1.6, 3.6, 0.5, dark(), x, y + 3, 6.4), box(2.4, 0.7, 0.6, trim, x, y + 7, 6.3), dome(2.6, roof, x, y + 9.6, 4, row === 4 ? 1.4 : 0.9), cone(0.3, 2.2, 4, gold(), x, y + 9.6 + (row === 4 ? 3.6 : 2.3), 4)); }
      });
      return g;
    },
    'great-gate': () => { // Lucknow: the huge ornate arched gateway
      const g = G(), s = stone(0xd8b882), d = stone(0x9a7648);
      for (const x of [-24, 24]) { g.add(box(16, 40, 16, s, x, 0, 0), cyl(2.6, 3, 54, 10, s, x * 1.42, 0, 6), onion(3.4, s, x * 1.42, 54, 6)); doorway(g, 7, 18, x, 8.3); doorway(g, 6, 34, x, 8.2, d); }
      g.add(mesh(new THREE.TorusGeometry(16, 3.4, 8, 30, Math.PI), s, 0, 28, 3), mesh(new THREE.TorusGeometry(21, 1.6, 6, 34, Math.PI), d, 0, 29, 5));
      for (let i = 0; i <= 14; i++) { const a = i / 14 * Math.PI, x = Math.cos(a) * 24, y = 30 + Math.sin(a) * 24; const o = cone(1.3, 5, 6, s, x, y, 5); o.rotation.z = a - Math.PI / 2; g.add(o); }
      g.add(box(8, 6, 8, s, 0, 54, 0), onion(4, s, 0, 60, 0));
      return g;
    },
    'iron-market': () => { // Georgetown: the iron market hall and its clock tower, red roofs
      const g = G(), iron = stone(0xd8d4c8), red = M(0xb0463a, 0.15);
      g.add(box(62, 12, 20, iron), box(20, 26, 14, iron));
      for (const x of [-22, 22]) { const r = cyl(11, 11, 18, 3, red, x, 12, 0); r.rotation.z = Math.PI / 2; r.scale.x = 0.55; r.position.set(x + (x < 0 ? 9 : 9), 15, 0); g.add(r); }
      g.add(box(10, 24, 10, iron, 0, 26, 0), box(12, 1.4, 12, red, 0, 50, 0), box(8, 6, 8, iron, 0, 51.4, 0), pyramid(8, 14, red, 0, 57.4), cyl(0.2, 0.3, 6, 4, dark(), 0, 71, 0));
      clockFace(g, 3.4, 43, 5.2); windows(g, 58, 8, 2, 10.2, 16, 1);
      return g;
    },
    'hill-court': () => { // Chittagong: the red-and-white Indo-Saracenic court on Fairy Hill
      const g = G(), red = stone(0xb25a44), w = white();
      g.add(box(72, 20, 16, red), box(74, 1.6, 18, w, 0, 9.4, 0), box(74, 1.8, 18, w, 0, 20, 0), box(20, 30, 18, red), onion(8, w, 0, 30, 0));
      for (const x of [-33, 33]) g.add(box(10, 27, 18, red, x, 0, 0), onion(4.6, w, x, 27, 0));
      for (let x = -28; x <= 28; x += 5.6) if (Math.abs(x) > 10) { doorway(g, 3.4, 8, x, 8.3, w); doorway(g, 3, 7.6, x, 8.6); g.add(box(3, 6, 0.5, dark(), x, 12, 8.3)); }
      doorway(g, 9, 18, 0, 9.3);
      return g;
    },
    'college-clock': () => { // Port of Spain: the German-renaissance college on the Savannah
      const g = G(), s = stone(0xd8b478), brick = stone(0xa85a40), roof = M(0x8a4a3a, 0.2);
      g.add(box(64, 16, 16, s), box(66, 1.4, 17, brick, 0, 8, 0), box(66, 1.4, 17, brick, 0, 16, 0));
      for (const x of [-26, 26]) { g.add(box(14, 22, 18, s, x, 0, 0), pyramid(10, 12, roof, x, 22)); windows(g, 11, 14, 4, 9.2, 3, 2); }
      clockTower(g, 0, 12, 40, s, roof, 14); for (let x = -16; x <= 16; x += 6.4) if (Math.abs(x) > 6) doorway(g, 4, 9, x, 8.3);
      for (const x of [-6, 6]) for (const z of [-6, 6]) g.add(cyl(0.9, 0.9, 8, 6, brick, x, 40, z), cone(1.4, 4, 6, roof, x, 48, z));
      return g;
    },
    'georgian-mansion': () => { // Kingston: the white two-storey great house with its verandas
      const g = G(), w = white(), roof = M(0x7a3a30, 0.2), green = M(0x3f6a4a, 0.2);
      g.add(box(54, 22, 18, w), box(58, 1.2, 24, w, 0, 11, 2), box(58, 1.2, 24, w, 0, 22, 2), pyramid(10, 10, roof, -17, 23), pyramid(10, 10, roof, 17, 23), box(36, 6, 16, roof, 0, 23, 0), box(12, 8, 10, w, 0, 29, 0), pyramid(9, 7, roof, 0, 37));
      columns(g, 54, 11, 0, 13, 11, w); columns(g, 54, 11, 11, 13, 11, w); windows(g, 50, 6, 3, 9.2, 10, 1, green); windows(g, 50, 6, 14, 9.2, 10, 1, green); doorway(g, 6, 9, 0, 9.4);
      return g;
    },
    'circus-clock': () => { // Basseterre: the green cast-iron clock with four faces over its fountain
      const g = G(), green = M(0x2f6a4a, 0.1), trim = gold(), s = stone();
      g.add(cyl(16, 17, 2, 16, s), cyl(9, 10, 4, 8, green, 0, 2, 0), box(7, 26, 7, green, 0, 6, 0), box(9, 1.4, 9, trim, 0, 32, 0), box(10, 11, 10, green, 0, 33.4, 0), box(12, 1.2, 12, trim, 0, 44.4, 0), pyramid(8, 10, green, 0, 45.6), cyl(0.3, 0.3, 9, 5, trim, 0, 55, 0));
      clockFace(g, 3.8, 39, 5.2);
      for (const x of [-6, 6]) for (const z of [-6, 6]) g.add(cyl(0.7, 0.9, 30, 6, green, x, 2, z), dome(1.2, trim, x, 32, z));
      return g;
    },
    'language-spires': () => { // Paarl: tapering concrete needles of different heights on the granite
      const g = G(), c = stone(0xe0d8c8);
      const needle = (pts, t) => { for (let i = 0; i < pts.length - 1; i++) g.add(strut([pts[i][0], pts[i][1], 0], [pts[i + 1][0], pts[i + 1][1], 0], t * (1 - i * 0.22), c)); };
      needle([[-6, 0], [1, 22], [5, 42], [6, 62]], 8); needle([[18, 0], [15, 16], [14, 30]], 5.4);
      for (const [x, r] of [[-26, 9], [-38, 7], [-48, 5]]) g.add(dome(r, c, x, 0, 0, 0.9));
      g.add(box(90, 3, 24, stone(0x9a948c)));
      return g;
    },
    'beehive': () => { // Wellington: the round, stepped drum of government
      const g = G(), c = stone(0xc8b898), d = dark(); let y = 6;
      g.add(box(64, 18, 16, stone(0xa8a29a), 34, 0, -6), cyl(27, 28, 6, 32, c)); windows(g, 56, 12, 3, 2.2, 14, 2);
      for (let i = 0; i < 8; i++) { const r = 24 - i * i * 0.18 - i * 0.9; g.add(cyl(r - 0.4, r, 2.6, 36, d, 0, y, 0), cyl(r + 0.8, r + 0.8, 1.3, 36, c, 0, y + 2.6, 0)); for (let k = 0; k < 24; k++) { const a = k / 24 * Math.PI * 2; g.add(box(0.7, 2.6, 0.7, c, Math.sin(a) * r, y, Math.cos(a) * r)); } y += 3.9; }
      g.add(cyl(7, 12, 4, 24, c, 0, y, 0), cyl(0.3, 0.3, 12, 4, white(), 0, y + 4, 0));
      return g;
    },
    'arch-river-bridge': () => { // Hamilton: the three concrete arches over the Waikato
      const g = G(), c = stone(0xd4cec0);
      g.add(box(116, 3, 9, c, 0, 30, 0));
      for (const x of [-34, 0, 34]) { g.add(arch(32, 22, 1.6, c, x, 6, 3), arch(32, 22, 1.6, c, x, 6, -3)); for (let k = -12; k <= 12; k += 6) g.add(box(0.9, 30 - (6 + 22 * Math.sqrt(1 - (k / 16) ** 2)), 8, c, x + k, 6 + 22 * Math.sqrt(1 - (k / 16) ** 2), 0)); }
      for (const x of [-51, -17, 17, 51]) g.add(box(4, 30, 10, c, x, 0, 0));
      for (let x = -56; x <= 56; x += 4) g.add(box(0.5, 2.4, 0.5, c, x, 33, 4.2));
      return g;
    },
    'twin-mills': () => { // Antigua: the two stone sugar mills at Betty's Hope, one with its sails restored
      const g = G(), s = stone(0xc4a47c), trim = stone(0xe8e2d2);
      for (const [x, h, sails] of [[-20, 40, true], [22, 32, false]]) {
        g.add(cyl(8, 13, h, 16, s, x, 0, 0), cyl(8.6, 8.6, 2, 16, trim, x, h, 0)); doorway(g, 6, 12, x, 12.4);
        if (!sails) continue;
        g.add(cone(9, 9, 14, trim, x, h + 2, 0));
        for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.55, c = Math.cos(a), n = Math.sin(a), hy = h - 2; g.add(strut([x, hy, 12], [x + c * 27, hy + n * 27, 12], 1, trim)); for (let i = 8; i <= 26; i += 3) g.add(strut([x + c * i, hy + n * i, 12], [x + c * i - n * 6, hy + n * i + c * 6, 12], 0.6, trim)); }
      }
      return g;
    },
    'iron-truss-bridge': () => { // Sylhet: the humped iron bridge with the tin clock tower at its foot
      const g = G(), iron = M(0x3f6a8a, 0.12), red = M(0xb0342e, 0.1), w = white(), water = M(0x4a7a7a, 0.15);
      g.add(box(110, 1, 36, water, 0, 0, 6), box(96, 2, 9, stone(0x8a847a), 0, 10, 0));
      for (const z of [-4.5, 4.5]) { const top = (x) => 12 + 26 * Math.pow(Math.cos(x / 96 * Math.PI), 0.8); for (let i = -8; i < 8; i++) { const a = i * 5.9, b = (i + 1) * 5.9; g.add(strut([a, top(a), z], [b, top(b), z], 1.5, iron), strut([a, 12, z], [a, top(a), z], 0.7, iron), strut([a, 12, z], [b, top(b), z], 0.6, iron)); } }
      for (const x of [-26, 26]) g.add(box(6, 10, 10, stone(), x, 0, 0));
      g.add(box(10, 34, 10, w, 62, 0, 6), box(12, 2, 12, red, 62, 34, 6), box(8, 8, 8, w, 62, 36, 6), pyramid(8, 12, red, 62, 44, 6)); clockFace(g, 3, 40, 10.2, 62);
      return g;
    },
  };
}
