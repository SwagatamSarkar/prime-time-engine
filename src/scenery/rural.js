// v8.30: the open, country-ground look for some small venues (`rural: true` in src/stadium/venues.js). No bowl and no roof: low grass banks with
// picnickers, a picket fence, one pavilion, marquees, then fields, cottages and trees. A desert ground gets sand banks and scrub.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { buildPavilion } from '../stadium/grounddress.js';

export const PAVILION_DEG = 55; // where the pavilion stands: in view behind the batter, clear of the sightscreen
export const BANK_DEPTH = 17;
const DEG = Math.PI / 180;
const near = (a, deg, half) => Math.abs(Math.atan2(Math.sin(a - deg * DEG), Math.cos(a - deg * DEG))) < half * DEG;
/** No people or tents where the pavilion stands or in front of a sightscreen. */
export const clearAt = (a) => near(a, PAVILION_DEG, 15) || near(a, 90, 9) || near(a, -90, 9);
/** Height of the bank `d` metres out from its foot. */
export const bankHeight = (d) => (d < 9 ? (d / 9) * 2.4 : d < 13 ? 2.4 : Math.max(0, 2.4 * (BANK_DEPTH - d) / 4));

/** The picnickers, as crowd seats ({x, y, z, s, ph, shade}) in small groups, and a blanket under each group. */
export function picnicSeats(R0, rnd, groups = 150) {
  const seats = [], blankets = [];
  for (let i = 0; i < groups; i++) {
    const a = rnd() * Math.PI * 2, d = 1.2 + rnd() * 9.5;
    if (clearAt(a)) continue;
    const r = R0 + d, n = 2 + Math.floor(rnd() * 4);
    blankets.push({ x: Math.cos(a) * r, y: bankHeight(d), z: Math.sin(a) * r, a });
    for (let k = 0; k < n; k++) {
      const rr = r + (rnd() - 0.5) * 1.4, aa = a + ((rnd() - 0.5) * 2) / r;
      seats.push({ x: Math.cos(aa) * rr, z: Math.sin(aa) * rr, y: bankHeight(rr - R0) - 0.28, s: 0.82 + rnd() * 0.18, ph: rnd(), shade: 1 });
    }
  }
  return { seats, blankets };
}

export function buildRural(root, { R0, rnd, blankets, desert = false }) {
  const lam = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });
  const matrix = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  const put = (inst, i, x, y, z, yaw = 0, sx = 1, sy = 1, sz = 1, colour) => {
    inst.setMatrixAt(i, matrix.compose(new THREE.Vector3(x, y, z), q.setFromAxisAngle(up, yaw), new THREE.Vector3(sx, sy, sz)));
    if (colour !== undefined) inst.setColorAt(i, new THREE.Color(colour));
  };
  const instanced = (geo, n, mat = lam(0xffffff)) => { const m = new THREE.InstancedMesh(geo, mat, n); m.frustumCulled = false; root.add(m); return m; };
  const polar = (a, r) => [Math.cos(a) * r, Math.sin(a) * r];

  // the bank
  const profile = [0, 9, 13, BANK_DEPTH].map((d) => new THREE.Vector2(R0 + d, d === BANK_DEPTH ? 0 : bankHeight(d)));
  const bank = new THREE.Mesh(new THREE.LatheGeometry(profile, 128), lam(desert ? 0xc2a270 : 0x5c9440, { side: THREE.DoubleSide }));
  bank.receiveShadow = true; root.add(bank);

  // picket fence just inside it
  const posts = 520, fence = lam(0xf4f1e8), picket = instanced(new THREE.BoxGeometry(0.22, 1.05, 0.08).translate(0, 0.52, 0), posts, fence);
  for (let i = 0; i < posts; i++) { const a = (i / posts) * Math.PI * 2, [x, z] = polar(a, R0 - 0.9); put(picket, i, x, 0, z, Math.PI / 2 - a); }
  for (const y of [0.35, 0.8]) { const rail = new THREE.Mesh(new THREE.TorusGeometry(R0 - 0.9, 0.045, 4, 200).rotateX(Math.PI / 2), fence); rail.position.y = y; root.add(rail); }

  buildPavilion(root, { angle: PAVILION_DEG, r: R0 + 8, groundY: 1.6, brickHex: desert ? 0xb08a60 : 0x9c4a3a });

  // marquees along the top of the bank
  const tents = [8, 28, 128, 150, 196, 222, 318, 342].map((d) => d * DEG);
  const wall = instanced(new THREE.BoxGeometry(6, 2.3, 4.2).translate(0, 1.15, 0), tents.length), top = instanced(new THREE.ConeGeometry(4.5, 2.2, 4).rotateY(Math.PI / 4).scale(1, 1, 0.72).translate(0, 3.4, 0), tents.length);
  tents.forEach((a, i) => { const [x, z] = polar(a, R0 + 12), yaw = -a - Math.PI / 2; put(wall, i, x, 2.3, z, yaw, 1, 1, 1, 0xf6f3ea); put(top, i, x, 2.3, z, yaw, 1, 1, 1, [0xffffff, 0xc8402f, 0xffffff, 0x2f6fa8][i % 4]); });

  const rugs = instanced(new THREE.BoxGeometry(2.2, 0.06, 1.8), blankets.length);
  blankets.forEach((b, i) => put(rugs, i, b.x, b.y + 0.05, b.z, -b.a, 1, 1, 1, [0xc8402f, 0x2f6fa8, 0xe0b040, 0xf0e8d8, 0x7a4a8a][i % 5]));

  if (!desert) { // farm fields with hedgerows
    const fields = instanced(new THREE.BoxGeometry(1, 0.08, 1), 170), hedge = instanced(new THREE.BoxGeometry(1, 0.9, 0.9).translate(0, 0.45, 0), 170);
    for (let i = 0; i < 170; i++) {
      const a = (i % 34) / 34 * Math.PI * 2 + rnd() * 0.05, r = R0 + 28 + Math.floor(i / 34) * 13 + rnd() * 3, [x, z] = polar(a, r), w = 2 * Math.PI * r / 34 * 0.96, yaw = -a - Math.PI / 2;
      put(fields, i, x, 0.02 + (i % 3) * 0.01, z, yaw, w, 1, 12, [0x6fa040, 0x8fb048, 0xc8b456, 0x5a9038, 0xa8864e][Math.floor(rnd() * 5)]);
      const [hx, hz] = polar(a, r + 6.2);
      put(hedge, i, hx, 0, hz, yaw, w, 1, 1, 0x2f5a2c);
    }
    const homes = [20, 47, 112, 140, 205, 238, 300, 332].map((d) => d * DEG);
    const body = instanced(new THREE.BoxGeometry(7, 3.6, 5).translate(0, 1.8, 0), homes.length), roof = instanced(new THREE.CylinderGeometry(3.4, 3.4, 7.6, 3, 1).rotateZ(Math.PI / 2).rotateX(Math.PI).scale(1, 0.75, 1).translate(0, 4.8, 0), homes.length);
    homes.forEach((a, i) => { const [x, z] = polar(a, R0 + 36 + (i % 3) * 9), yaw = -a - Math.PI / 2 + (i % 2 ? 0.3 : -0.2); put(body, i, x, 0, z, yaw, 1, 1, 1, [0xf2ead8, 0xe8d8b8, 0xb8604a, 0xf6f4ee][i % 4]); put(roof, i, x, 0, z, yaw, 1, 1, 1, [0x8a3b2e, 0x4f5560, 0x5a4030][i % 3]); });
  }

  // trees in clumps with open country between them; low scrub in the desert
  const crown = mergeGeometries([[0, 0, 0, 1], [0.75, -0.2, 0.2, 0.7], [-0.7, -0.15, -0.2, 0.75], [0.1, 0.55, 0, 0.62]].map(([x, y, z, k]) => new THREE.IcosahedronGeometry(k, 1).translate(x, y, z)));
  const n = desert ? 260 : 150, leaves = instanced(crown, n), trunks = desert ? null : instanced(new THREE.CylinderGeometry(0.3, 0.45, 1, 5).translate(0, 0.5, 0), n);
  let clump = 0;
  for (let i = 0; i < n; i++) {
    if (i % 6 === 0) clump = rnd() * Math.PI * 2;
    const a = clump + (rnd() - 0.5) * 0.16, [x, z] = polar(a, R0 + 24 + rnd() * (desert ? 70 : 55)), s = desert ? 0.5 + rnd() * 0.9 : 2.2 + rnd() * 1.8, h = desert ? s * 0.4 : s * 1.5;
    put(leaves, i, x, h, z, rnd() * 6, s, desert ? s * 0.55 : s, s, desert ? [0x7a7a46, 0x8a8250, 0x6a6a3a][i % 3] : [0x35692f, 0x2c5c30, 0x467a34, 0x647a30][i % 4]);
    if (trunks) put(trunks, i, x, 0, z, 0, 1, h, 1, 0x6a4a30);
  }
}
