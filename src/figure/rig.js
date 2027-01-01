// The shared figure rig, copied from Prime Time Cricket's players/humanoid.js (v9.7.0) without its pads, helmet, keeper gloves
// and debugging switches. A game supplies the poses (see update), the props it holds and its kit colours.
import * as THREE from 'three';
import { finite, headLookAngles, stepHead } from '../core/safe.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { stubbleColor } from './color.js';
import { buildCricketGlove, buildGrilleHelmet, buildPad } from './gear.js';
import { BIND, BONES, LOOSE, bodyPart, capParts, paintBody, paintFace, paintShoe, smoothGeometry } from './body.js';

// v7.1: every character registers a detail switch so the quality tier can change them all at once.
let characterDetail = true, nextBlink = 0;
const rigDetail = new Set();
export function setCharacterDetail(on) { characterDetail = !!on; for (const f of rigDetail) f(characterDetail); }
// v9.6 secondary motion: every figure gets a light spring layer (torso lag and overshoot, a head nod, a shirt hem that trails and flutters).
// View only: hands and feet stay exactly on their targets, so the bat, the catch points and the sim never change. Off with Reduced motion or V8OFF=secondary.
let secondaryOn = true;
export function setSecondaryMotion(on) { secondaryOn = !!on; }
/** One damped spring step (semi-implicit Euler, split so a long frame stays stable). `s` is { x, v }; it chases `target`. */
function spring(s, target, dt, w, z) {
  const n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n;
  for (let i = 0; i < n; i++) { s.v += (w * w * (target - s.x) - 2 * z * w * s.v) * h; s.x += s.v * h; }
}
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const clampAbs = (x, m) => Math.max(-m, Math.min(m, x));

// Articulated low-poly human. Torso/head are a normal hierarchy; arms and legs are
// solved each frame with two-bone IK so hands can grip a bat and feet can stay planted.
//
// Local frame of `root`: +z = the way the figure faces, +x = the figure's LEFT, +y = up.

const UP = new THREE.Vector3(0, 1, 0);
const usable = (v) => !!v && Number.isFinite(v.x + v.y + v.z) && v.x * v.x + v.y * v.y + v.z * v.z > 1e-6;
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _q = new THREE.Quaternion();

function placeLimb(mesh, a, b) {
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  _a.subVectors(b, a);
  const len = _a.length();
  const g = mesh.userData.g || 1;
  mesh.scale.set(g, Math.max(len, 1e-4), g);
  mesh.quaternion.setFromUnitVectors(UP, _a.normalize());
}

// Two-bone IK. Writes the (possibly clamped) end point into `hand` and the joint into `elbow`.
function solveTwoBone(S, T, l1, l2, pole, elbow, hand) {
  _a.subVectors(T, S);
  let d = _a.length();
  const maxD = l1 + l2 - 1e-3;
  const minD = Math.abs(l1 - l2) + 1e-3;
  d = Math.min(Math.max(d, minD), maxD);
  const dir = _a.normalize().clone();
  hand.copy(S).addScaledVector(dir, d);
  const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, l1 * l1 - along * along));
  _b.copy(pole).addScaledVector(dir, -pole.dot(dir));
  if (_b.lengthSq() < 1e-6) _b.set(0, -1, 0);
  _b.normalize();
  elbow.copy(S).addScaledVector(dir, along).addScaledVector(_b, h);
}

let _contactMat = null;
function contactMat() { // a radial dark fade shared by every figure
  if (_contactMat) return _contactMat;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), grd = g.createRadialGradient(32, 32, 2, 32, 32, 31);
  grd.addColorStop(0, 'rgba(0,0,0,0.42)'); grd.addColorStop(0.55, 'rgba(0,0,0,0.2)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  _contactMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  return _contactMat;
}

// Soft rim light so the figures separate from the pitch and the crowd. v8.6 shading: the direct light also wraps a little past the
// terminator (a half-Lambert, WRAP = 0.3), so the shadowed side of a body, limb or shirt is not flat and dark. `softLit` below gives
// every other figure material the same treatment, so kit, hair and boots match.
const WRAP = 0.3;
// v0.21 back light: a second, coloured rim from behind and above the figure as the camera sees it, shared by every figure. Off (strength 0) unless a game asks.
const backLight = { uBackLight: { value: new THREE.Color(0, 0, 0) } };
/** `setBackLight({ color, strength })`: a warm light behind the players, as on a TV court. It lights figures only, never the ground. */
export function setBackLight({ color = 0xffd9a8, strength = 0 } = {}) { backLight.uBackLight.value.set(color).multiplyScalar(Math.max(0, strength)); }
const softShader = (strength) => (sh) => {
    sh.uniforms.uBackLight = backLight.uBackLight;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uBackLight;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_lambert_pars_fragment>',
      THREE.ShaderChunk.lights_lambert_pars_fragment.replace('float dotNL = saturate( dot( geometryNormal, directLight.direction ) );',
        `float dotNL = saturate( ( dot( geometryNormal, directLight.direction ) + ${WRAP.toFixed(2)} ) / ${(1 + WRAP).toFixed(2)} );`));
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>',
      `float rimF = pow(1.0 - clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0.0, 1.0), 2.5);
       outgoingLight += vec3(1.0, 0.93, 0.82) * rimF * ${strength.toFixed(2)};
       vec3 backN = normalize(vNormal);
       outgoingLight += uBackLight * (0.35 + 0.65 * diffuseColor.rgb) * pow(1.0 - clamp(dot(backN, normalize(vViewPosition)), 0.0, 1.0), 1.7) * smoothstep(-0.15, 0.85, dot(backN, vec3(0.32, 0.8, -0.5)));
       #include <opaque_fragment>`);
};
function addRim(mat, strength = 0.22) {
  mat.userData.soft = true;
  mat.onBeforeCompile = softShader(strength);
  return mat;
}

// Canvas texture for the shirt back: surname over a big number.
function drawBack(canvas, number, name, color) {
  const g = canvas.getContext('2d');
  g.clearRect(0, 0, canvas.width, canvas.height);
  g.fillStyle = color;
  g.textAlign = 'center';
  g.font = '700 26px system-ui, sans-serif';
  g.fillText((name || '').toUpperCase().slice(0, 10), canvas.width / 2, 34);
  g.font = '800 92px system-ui, sans-serif';
  g.fillText(String(number ?? ''), canvas.width / 2, 120);
}

export function createFigure(scene, {
  shirt = 0x2255cc, pants = 0xf2f2f2, skin = 0xe0b48f,
  shoes = 0x222222, hat = null,
  hair = 0x2a1b12, trim = 0xffffff, number = null, name = '', beard = false,
} = {}) {
  const matShirt = addRim(new THREE.MeshLambertMaterial({ color: shirt }));
  const matPants = addRim(new THREE.MeshLambertMaterial({ color: pants }));
  const matSkin = addRim(new THREE.MeshLambertMaterial({ color: skin }), 0.14);
  const matShoe = new THREE.MeshLambertMaterial({ color: shoes });
  const matSole = new THREE.MeshLambertMaterial({ color: 0xf2f2f2 });
  const matTrim = new THREE.MeshLambertMaterial({ color: trim });
  const matHair = new THREE.MeshLambertMaterial({ color: hair });
  const matEye = new THREE.MeshBasicMaterial({ color: 0x15100d });
  const matGlove = new THREE.MeshLambertMaterial({ color: skin });
  const cast = (m) => { m.castShadow = true; return m; };
  const lodFine = []; // v0.13: parts a lite figure (setLod 1) leaves out: trim, hoops, plackets, cuffs, wristbands, back, sponsor, pattern, ears, nose, catchlights, turban

  const L = { upperArm: 0.38, foreArm: 0.36, thigh: 0.46, shin: 0.46 };

  const root = new THREE.Group();
  scene.add(root);
  // Limbs and shoes are placed in world space, so they live in their own group at the origin: hide or remove it with the root.
  const body = new THREE.Group();
  scene.add(body);

  const hips = new THREE.Group();
  hips.position.y = 0.88;
  root.add(hips);
  const pelvis = cast(new THREE.Mesh(new THREE.SphereGeometry(0.17, 18, 12), matPants));
  pelvis.scale.set(1.15, 0.8, 0.85);
  hips.add(pelvis);

  const torso = new THREE.Group();
  torso.rotation.order = 'YXZ';
  hips.add(torso);
  // v8.6 stylised body: a tapered chest (broad shoulders, narrower waist), round shoulders, a shirt hem over the trousers.
  // Everything that should fatten with the player's build lives in `shell` (scaled in x and z).
  const shell = new THREE.Group();
  torso.add(shell);
  const chest = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.16, 0.5, 18), matShirt));
  chest.position.y = 0.36;
  chest.scale.set(1.1, 1, 0.72);
  shell.add(chest);
  const yoke = cast(new THREE.Mesh(new THREE.SphereGeometry(0.21, 18, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), matShirt));
  yoke.position.y = 0.61; yoke.scale.set(1.1, 0.4, 0.72);
  shell.add(yoke);
  const hem = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.162, 0.19, 0.15, 18), matShirt));
  let hemY = 0.14, hemLong = 1; // v0.14: shirtTrim 'plain' also lengthens the hem (an untucked sports shirt), so no pelvis shows under it
  hem.position.y = hemY; hem.scale.set(1.1, hemLong, 0.74);
  shell.add(hem);
  const shoulderBalls = [-1, 1].map((sx) => {
    const m = cast(new THREE.Mesh(new THREE.SphereGeometry(0.078, 16, 12), matShirt));
    m.position.set(sx * 0.24, 0.585, 0); shell.add(m); return m;
  });
  // collar and two hoops of trim colour, plus the shirt back
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.022, 6, 14), matTrim);
  collar.position.y = 0.66; collar.rotation.x = Math.PI / 2; collar.scale.set(1.1, 1, 0.9);
  torso.add(collar); lodFine.push(collar);
  const hoopBits = []; // v0.14: setKit({ shirtTrim: 'plain' }) hides the hoops and the V-neck placket
  for (const y of [0.3, 0.37]) {
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.16 + (y - 0.11) / 0.5 * 0.06 + 0.004, 0.01, 4, 28), matTrim);
    hoop.position.y = y; hoop.rotation.x = Math.PI / 2; hoop.scale.set(1.1, 0.73, 1);
    shell.add(hoop); lodFine.push(hoop); hoopBits.push(hoop);
  }
  // v8.6 slice 4: a V-neck placket in the trim colour on the chest front
  for (const sx of [-1, 1]) {
    const vb = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.11, 0.012), matTrim);
    vb.position.set(sx * 0.034, 0.585, 0.157); vb.rotation.z = -sx * 0.5;
    shell.add(vb); lodFine.push(vb); hoopBits.push(vb);
  }
  const backCanvas = document.createElement('canvas');
  backCanvas.width = 128; backCanvas.height = 128;
  const backTex = new THREE.CanvasTexture(backCanvas);
  backTex.colorSpace = THREE.SRGBColorSpace;
  const back = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.24),
    new THREE.MeshBasicMaterial({ map: backTex, transparent: true, depthWrite: false }));
  back.position.set(0, 0.44, -0.152);
  back.rotation.y = Math.PI;
  back.visible = number != null;
  torso.add(back); lodFine.push(back);
  let backColor = '#ffffff';
  if (number != null) { drawBack(backCanvas, number, name, backColor); backTex.needsUpdate = true; }

  // v8.7 kit pattern: a thin shell over the chest with a drawn texture (pinstripe or a diagonal sash) in the trim colour
  const patCanvas = document.createElement('canvas'); patCanvas.width = 128; patCanvas.height = 64;
  const patTex = new THREE.CanvasTexture(patCanvas); patTex.colorSpace = THREE.SRGBColorSpace; patTex.wrapS = THREE.RepeatWrapping;
  const patMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.2155, 0.1655, 0.5, 24, 1, true), new THREE.MeshLambertMaterial({ map: patTex, transparent: true, depthWrite: false }));
  patMesh.position.y = 0.36; patMesh.scale.set(1.1, 1, 0.72); patMesh.visible = false;
  shell.add(patMesh); lodFine.push(patMesh);
  let patName = 'plain', patColor = '#ffffff';
  const drawPattern = () => {
    const g = patCanvas.getContext('2d');
    g.clearRect(0, 0, 128, 64);
    g.fillStyle = patColor; g.strokeStyle = patColor;
    if (patName === 'pinstripe') { for (let x = 4; x < 128; x += 8) g.fillRect(x, 0, 2, 64); }
    else if (patName === 'sash') { g.lineWidth = 14; g.globalAlpha = 0.9; for (const o of [-128, 0, 128]) { g.beginPath(); g.moveTo(o, 64); g.lineTo(o + 128, 0); g.stroke(); } }
    patTex.needsUpdate = true;
    patMesh.visible = patName !== 'plain';
  };

  // v8.6 slice 4: a (fictional) sponsor across the chest, bent to follow the chest surface (radius about 0.2 at this height)
  const spCanvas = document.createElement('canvas');
  spCanvas.width = 256; spCanvas.height = 72;
  const spTex = new THREE.CanvasTexture(spCanvas);
  spTex.colorSpace = THREE.SRGBColorSpace;
  const spGeo = new THREE.PlaneGeometry(0.27, 0.075, 12, 1);
  { const pos = spGeo.attributes.position; // chest radius at y = 0.42, x scale 1.1, z scale 0.72
    for (let i = 0; i < pos.count; i++) { const x = pos.getX(i); pos.setZ(i, 0.72 * Math.sqrt(Math.max(0, 0.2 * 0.2 - (x / 1.1) ** 2)) + 0.004); }
    spGeo.computeVertexNormals(); }
  const sponsor = new THREE.Mesh(spGeo, new THREE.MeshBasicMaterial({ map: spTex, transparent: true, depthWrite: false }));
  sponsor.position.y = 0.46; sponsor.visible = false;
  shell.add(sponsor); lodFine.push(sponsor);
  let sponsorText = '', sponsorColor = '#ffffff';
  const drawSponsor = () => {
    const g = spCanvas.getContext('2d');
    g.clearRect(0, 0, 256, 72);
    g.fillStyle = sponsorColor; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '800 54px system-ui, sans-serif';
    g.fillText(sponsorText, 128, 38, 246);
    spTex.needsUpdate = true;
  };

  const head = new THREE.Group();
  head.position.y = 0.815;
  // stylised: a bigger head reads better from a broadcast camera
  head.scale.setScalar(1.24);
  head.rotation.order = 'YXZ';
  torso.add(head);
  const skull = cast(new THREE.Mesh(new THREE.SphereGeometry(0.125, 14, 12), matSkin));
  head.add(skull);
  // ---- v7.1 face, hair and headgear. Features are merged per material so a character adds only a few draw calls.
  const matWhite = new THREE.MeshBasicMaterial({ color: 0xf4f1ea });
  const matMouth = new THREE.MeshBasicMaterial({ color: 0x4a1f1d });
  const matBrow = new THREE.MeshLambertMaterial({ color: new THREE.Color(hair).multiplyScalar(0.6) }); // brows a shade darker than the hair so they read on pale and dark skin
  const matStubble = new THREE.MeshLambertMaterial({ color: skin });
  const matHairCap = new THREE.MeshLambertMaterial({ color: hair });
  const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
  const at = (geo, x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, rz = 0) => {
    _m4.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, 0, rz)), _s.set(sx, sy, sz));
    return geo.clone().applyMatrix4(_m4);
  };
  // always returns a plain BufferGeometry (the body-swap code looks for TorusGeometry by type)
  const merged = (geos) => mergeGeometries(geos.map((g) => (g.index ? g : g.toNonIndexed())));
  const sph = (r, w = 8, h = 6) => new THREE.SphereGeometry(r, w, h);
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const part = (geo, mat, parent = head) => { const m = new THREE.Mesh(geo, mat); parent.add(m); return m; };

  const eyes = new THREE.Group();
  head.add(eyes);
  // v8.6 faces: bolder brows and a wider mouth so a head still reads at 15 to 20 m.
  // v8.22: eyes back to about their size before v8.6, and the pupils are flat discs lying on the white. Round pupils stood
  // 1.4 cm proud of it, so from a little to one side they slid across the eye and the player seemed to look away.
  part(merged([at(sph(0.0215, 12, 8), -0.048, 0.0, 0.11, 1, 0.9, 0.5), at(sph(0.0215, 12, 8), 0.048, 0.0, 0.11, 1, 0.9, 0.5)]), matWhite, eyes); // v0.14: smaller whites, larger pupils (less googly)
  part(merged([at(sph(0.0148, 10, 8), -0.048, -0.001, 0.12, 1, 1, 0.35), at(sph(0.0148, 10, 8), 0.048, -0.001, 0.12, 1, 1, 0.35)]), matEye, eyes);
  // v0.11 catchlights: a tiny white dot on each pupil so the eyes look alive close up (flat discs, same trick as the pupils)
  lodFine.push(part(merged([at(sph(0.0055, 6, 4), -0.0425, 0.006, 0.1245, 1, 1, 0.3), at(sph(0.0055, 6, 4), 0.0535, 0.006, 0.1245, 1, 1, 0.3)]), matWhite, eyes));
  // v8.6 expressions: each brow is its own mesh so they can tilt and lift (inner end up = worried or sad, inner end down = angry or focused)
  const brows = new THREE.Group(); head.add(brows);
  const browGeo = new THREE.CapsuleGeometry(0.0085, 0.05, 2, 6).rotateZ(Math.PI / 2).scale(1, 1, 0.8); // v0.11: a rounded stroke, not a slab
  const browL = new THREE.Mesh(browGeo, matBrow), browR = new THREE.Mesh(browGeo, matBrow);
  browL.position.set(-0.05, 0.04, 0.111); browR.position.set(0.05, 0.04, 0.111);
  browL.rotation.z = 0.14; browR.rotation.z = -0.14;
  brows.add(browL, browR);
  const mouthGeo = {
    // v0.11: the resting mouth is a shallow, soft arc (a lower arc of a large circle), not a bar
    neutral: merged([at(new THREE.TorusGeometry(0.07, 0.0055, 4, 10, 0.8), 0, 0.012, 0.114, 1, 1, 1, 0, Math.PI * 1.5 - 0.4)]),
    smile: merged([at(new THREE.TorusGeometry(0.032, 0.007, 4, 8, Math.PI), 0, -0.04, 0.117, 1, 1, 1, 0, Math.PI)]),
    // expression mouths (not personalities): a wide grin, an open roar, a frown and a tight line
    grin: merged([at(new THREE.TorusGeometry(0.038, 0.0065, 4, 10, Math.PI * 0.85), 0, -0.024, 0.115, 1, 1, 1, 0, Math.PI * 1.5 - Math.PI * 0.425)]), // v0.11: slimmer, a shorter arc
    open: merged([at(sph(0.034, 10, 8), 0, -0.062, 0.108, 1.15, 1.0, 0.35)]),
    frown: merged([at(new THREE.TorusGeometry(0.03, 0.008, 4, 8, Math.PI), 0, -0.07, 0.116, 1, 1, 1, 0, 0)]),
    tight: merged([at(new THREE.CapsuleGeometry(0.005, 0.03, 2, 4).rotateZ(Math.PI / 2), 0, -0.058, 0.116)]),
  };
  const mouth = part(mouthGeo.neutral, matMouth);
  let mouthBase = 'neutral';
  const ears = part(merged([at(sph(0.025, 6, 5), -0.124, -0.005, -0.005, 0.5, 1, 0.8), at(sph(0.025, 6, 5), 0.124, -0.005, -0.005, 0.5, 1, 0.8)]), matSkin);
  lodFine.push(ears);
  const nose = part(merged([at(sph(0.02, 8, 6), 0, 0.004, 0, 0.9, 1.25, 1.05), at(sph(0.014, 6, 5), 0, -0.012, 0.008, 1.5, 0.8, 0.9)]), matSkin); // v0.11: a bridge and a rounder tip
  nose.position.set(0, -0.016, 0.12); lodFine.push(nose);
  const nape = new THREE.Mesh(new THREE.SphereGeometry(0.128, 12, 8, Math.PI * 0.85, Math.PI * 1.3, Math.PI * 0.32, Math.PI * 0.3), matHair); // v0.11: the back half only (it used to ring the whole head and hid the forehead)
  nape.position.set(0, 0.0, -0.012);
  nape.rotation.x = 0.35;
  head.add(nape);
  const stubble = part(new THREE.SphereGeometry(0.1275, 12, 8, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.3), matStubble);
  stubble.position.set(0, 0, 0.004);
  stubble.visible = false;
  const beardMesh = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8, 0, Math.PI * 2, Math.PI * 0.55, Math.PI * 0.32), matHair);
  beardMesh.position.set(0, -0.015, 0.03);
  beardMesh.visible = !!beard;
  head.add(beardMesh);
  // v8.6 beard styles besides the full beard: a goatee and a moustache
  const goateeMesh = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 6), matHair);
  goateeMesh.scale.set(1, 1.3, 0.9); goateeMesh.position.set(0, -0.088, 0.1); goateeMesh.visible = false;
  head.add(goateeMesh);
  const mousMesh = part(merged([at(box(0.04, 0.014, 0.014), -0.02, -0.032, 0.119, 1, 1, 1, 0, 0.18), at(box(0.04, 0.014, 0.014), 0.02, -0.032, 0.119, 1, 1, 1, 0, -0.18)]), matHair);
  mousMesh.visible = false;
  // hair: a cap of hair plus a few shapes per style; the cap is hidden under headgear
  // v0.11: ends at brow height (was 0.52 pi, a fringe that covered the brows and half the forehead)
  const hairCap = part(new THREE.SphereGeometry(0.1305, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.36), matHairCap);
  hairCap.position.y = 0.004;
  // every head wears something (cap or hat), so styles show below the rim: sideburns, a longer back, or curls
  const sideburns = [at(sph(0.03, 6, 5), -0.108, 0.004, 0.05, 0.4, 1.1, 0.7), at(sph(0.03, 6, 5), 0.108, 0.004, 0.05, 0.4, 1.1, 0.7)]; // v0.11: tapered pads hugging the head, not flat panels
  const curls = [];
  for (let k = 0; k < 9; k++) { const a = (Math.PI * 0.4) + (k / 8) * Math.PI * 1.2; curls.push(at(sph(0.036, 6, 5), Math.sin(a) * 0.118, 0.0 + (k % 2) * 0.012, Math.cos(a) * 0.118)); }
  // v0.18 tied hair: the shapes stand clear of the head so they read from behind, where a game camera usually is
  const bead = ([y, z, r], x = 0) => at(sph(r, 8, 6), x, y, z);
  // one smooth tail: a tie at the crown and a turned teardrop hanging from it, swung a little clear of the neck
  const tail = new THREE.LatheGeometry([[0, -0.235], [0.018, -0.215], [0.036, -0.165], [0.05, -0.095], [0.047, -0.045], [0.028, -0.008], [0, 0]].map(([r, y]) => new THREE.Vector2(r, y)), 10);
  const ponytail = [at(sph(0.034, 8, 6), 0, 0.035, -0.138), at(tail, 0, 0.042, -0.155, 1, 1, 0.85, 0.22)];
  const bun = [at(sph(0.068, 10, 8), 0, 0.045, -0.14, 1, 0.92, 0.85)];
  const braids = [-1, 1].flatMap((s) => [[-0.025, -0.11, 0.034], [-0.07, -0.118, 0.031], [-0.112, -0.122, 0.028], [-0.152, -0.122, 0.025], [-0.19, -0.12, 0.022], [-0.224, -0.116, 0.017]].map((b) => bead(b, s * 0.082)));
  const TIED = new Set(['ponytail', 'bun', 'braids']);
  const hairGeo = {
    crop: merged(sideburns),
    parted: merged([...sideburns, at(box(0.15, 0.075, 0.035), 0, -0.012, -0.118)]),
    curly: merged([...sideburns, ...curls]),
    long: merged([...sideburns, at(box(0.17, 0.16, 0.05), 0, -0.07, -0.108)]),
    ponytail: merged([...sideburns, ...ponytail]),
    bun: merged([...sideburns, ...bun]),
    braids: merged([...sideburns, ...braids]),
    shaved: merged([at(box(0.001, 0.001, 0.001), 0, 0, 0)]),
  };
  const hairExtra = part(hairGeo.crop, matHair);
  let hairStyle = 'crop';
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.068, 0.14, 16), matSkin);
  neck.position.y = 0.67;
  torso.add(neck);
  let capGroup = null, turbanGroup = null;
  if (hat !== null) {
    const hm = new THREE.MeshLambertMaterial({ color: hat });
    const brim = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.012, 16), hm));
    brim.position.y = 0.07;
    const crown = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.09, 14), hm));
    crown.position.y = 0.115;
    head.add(brim, crown);
  } else {
    capGroup = new THREE.Group(); head.add(capGroup);
    const cap = cast(new THREE.Mesh(
      new THREE.SphereGeometry(0.135, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), matShirt));
    cap.position.y = 0.05; // v8.6: 3.5 cm higher so the forehead and brows show under it
    capGroup.add(cap);
    // a peak in the trim colour, and a trim band
    const halfDisc = new THREE.CylinderGeometry(0.115, 0.115, 0.01, 12, 1, false, 0, Math.PI).rotateY(-Math.PI / 2);
    part(merged([at(halfDisc, 0, 0.066, 0.098, 1, 1, 0.9, 0.1), at(new THREE.TorusGeometry(0.134, 0.006, 4, 16), 0, 0.088, 0, 1, 1, 1, Math.PI / 2)]), matTrim, capGroup); // v8.6: band and peak move up with the cap
    // v8.6 turban (team colour): a wrapped dome with crossing bands and a front knot; shown instead of the cap by setKit({ headwear: 'turban' })
    turbanGroup = new THREE.Group(); turbanGroup.visible = false; head.add(turbanGroup); lodFine.push(turbanGroup);
    const tdome = cast(new THREE.Mesh(new THREE.SphereGeometry(0.142, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), matShirt));
    tdome.scale.set(1.06, 1.12, 1.1); tdome.position.y = 0.04;
    turbanGroup.add(tdome);
    const bandGeos = [];
    [[0.062, 0.14], [0.092, 0.132], [0.12, 0.112]].forEach(([y, r], k) => bandGeos.push(at(new THREE.TorusGeometry(r, 0.017, 6, 20), 0, y, 0.004, 1.02, 1.08, 1, Math.PI / 2 + (k % 2 ? 0.14 : -0.14), k % 2 ? 0.2 : -0.2)));
    cast(part(merged(bandGeos), matShirt, turbanGroup));
    part(merged([at(sph(0.042, 8, 6), 0, 0.15, 0.1, 1, 0.8, 0.7), at(new THREE.TorusGeometry(0.139, 0.005, 4, 16), 0, 0.052, 0.004, 1.02, 1.08, 1, Math.PI / 2)]), matTrim, turbanGroup);
  }

  // ---- look application (called from setKit; every field optional)
  const mix3 = (a, b, t) => {
    const ca = new THREE.Color(a), cb = new THREE.Color(b);
    return ca.lerp(cb, t);
  };
  let skinNow = skin, hairNow = hair, bareHead = false;
  function applyFace() {
    matStubble.color.set(stubbleColor(skinNow, hairNow, stubble.userData.level || 1));
    matHairCap.color.copy(hairStyle === 'shaved' ? mix3(skinNow, hairNow, 0.45) : new THREE.Color(hairNow));
  }
  function setLook({ hairStyle: hs, stubble: st, brow, eyeGap, noseSize, mouth: mo } = {}) {
    if (hs !== undefined && hairGeo[hs]) { hairStyle = hs; hairExtra.geometry = hairGeo[hs]; hairCap.scale.setScalar(hs === 'shaved' ? 0.975 : hs === 'curly' ? 1.06 : 1); hairExtra.visible = detailOn || TIED.has(hs); }
    if (st !== undefined) { stubble.userData.level = st; stubble.visible = st > 0 && detailOn && !beardMesh.visible; }
    if (brow !== undefined) brows.scale.y = brow;
    if (eyeGap !== undefined) eyes.scale.x = eyeGap;
    if (noseSize !== undefined) nose.scale.setScalar(noseSize);
    if (mo !== undefined && mouthGeo[mo]) { mouthBase = mo; if (faceNow === 'neutral') mouth.geometry = mouthGeo[mo]; }
    if (sculpt) { sculpt.uniforms.uStubble.value = beardMesh.visible ? 0 : (stubble.userData.level || 0); if (sculpt.on) hairExtra.geometry = sculpt.extra(); }
    hairCap.visible = bareHead; // under headgear it is hidden (the styles are drawn by hairExtra); v0.12.1: a bare head shows it
    applyFace();
  }
  // v7.1 quality: Low skips the fine face detail (whites of the eyes, stubble, hair shapes, mouth)
  let detailOn = characterDetail, sculpt = null; // sculpt: v0.22, see dressFace
  function setDetail(on) {
    detailOn = !!on;
    eyes.children[0].visible = detailOn;
    mouth.visible = detailOn && !sculpt?.on;
    hairExtra.visible = detailOn || TIED.has(hairStyle);   // tied hair is part of who a player is: it stays on Low
    stubble.visible = detailOn && (stubble.userData.level || 0) > 0 && !beardMesh.visible;
  }
  rigDetail.add(setDetail);
  setDetail(detailOn);

  const shoulderLocal = { R: new THREE.Vector3(-0.24, 0.6, 0), L: new THREE.Vector3(0.24, 0.6, 0) };
  const hipLocal = { R: new THREE.Vector3(-0.12, 0, 0), L: new THREE.Vector3(0.12, 0, 0) };

  // v8.6 smoothing: limbs are lathes with a shaped profile (t = 0 at the start joint, 1 at the end joint; the mesh's +y runs
  // start to end, and placeLimb scales y by the segment length), 16 sides, smooth normals.
  // v0.14: `cut` (a profile segment, 0..8) splits the limb's faces into two material groups, so a short sleeve or a pair of shorts can end in a clean ring
  const SIDES = 16, SIDES_LO = 12; // v0.14: limb sides (was 12), so the seams at shoulder, elbow and knee are smooth; v0.15: a lite figure (setLod 1 or 2) uses SIDES_LO, which pays for the finer art
  const detailSwap = []; // v0.15: { m, hi, lo, mkLo }: setLod swaps a mesh between its fine geometry and a coarse one (built on first use)
  const limb = (r, mat, shape, cut = null) => {
    const mk = (sides) => {
      const pts = [new THREE.Vector2(0, -0.5)];
      const N = 8;
      for (let i = 0; i <= N; i++) { const t = i / N; pts.push(new THREE.Vector2(r * (typeof shape === 'function' ? shape(t) : shape), t - 0.5)); }
      pts.push(new THREE.Vector2(0, 0.5));
      const geo = new THREE.LatheGeometry(pts, sides);
      if (cut !== null) { const per = sides * 6, n = (cut + 1) * per; geo.clearGroups(); geo.addGroup(0, n, 0); geo.addGroup(n, geo.index.count - n, 1); }
      return geo;
    };
    const m = new THREE.Mesh(mk(SIDES), mat); m.castShadow = true; body.add(m); detailSwap.push({ m, hi: m.geometry, lo: null, mkLo: () => mk(SIDES_LO) }); return m;
  };
  const PROFILE = {
    upperArm: (t) => 1 - 0.28 * t + 0.1 * Math.sin(Math.PI * Math.min(1, t * 1.2)),   // deltoid, a little biceps, slim above the elbow
    foreArm: (t) => 0.98 - 0.36 * t + 0.14 * Math.sin(Math.PI * Math.min(1, t * 1.15)), // fuller near the elbow, narrow at the wrist
    thigh: (t) => 1 - 0.3 * t + 0.06 * Math.sin(Math.PI * t),                         // wide at the hip, narrowing to the knee
    shin: (t) => 0.82 + 0.3 * Math.sin(Math.PI * Math.min(1, t * 1.9)) * (1 - 0.35 * t) - 0.3 * t * t, // calf, then the ankle
  };
  const SLEEVE_CUT = 4; // profile segment 4 ends at 0.5 of the limb: short sleeves reach mid upper arm, shorts mid thigh
  const ball = (r, mat) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), mat); m.castShadow = true; body.add(m); detailSwap.push({ m, hi: m.geometry, lo: null, mkLo: () => new THREE.SphereGeometry(r, 10, 7) }); return m; };
  const handR_ = 0.078;
  const parts = {
    upperArmR: limb(0.075, matShirt, PROFILE.upperArm, SLEEVE_CUT), foreArmR: limb(0.062, matSkin, PROFILE.foreArm), handR: ball(handR_, matGlove),
    upperArmL: limb(0.075, matShirt, PROFILE.upperArm, SLEEVE_CUT), foreArmL: limb(0.062, matSkin, PROFILE.foreArm), handL: ball(handR_, matGlove),
    thighR: limb(0.108, matPants, PROFILE.thigh, SLEEVE_CUT), shinR: limb(0.084, matPants, PROFILE.shin),
    thighL: limb(0.108, matPants, PROFILE.thigh, SLEEVE_CUT), shinL: limb(0.084, matPants, PROFILE.shin),
  };
  // elbow and knee balls hide the gap where two tapered segments meet
  const joint = (r, mat) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), mat); m.castShadow = true; body.add(m); detailSwap.push({ m, hi: m.geometry, lo: null, mkLo: () => new THREE.SphereGeometry(r, 10, 7) }); return m; };
  const jointBalls = {
    elbowR: joint(0.0635, matSkin), elbowL: joint(0.0635, matSkin), // v0.15: covers the forearm's top disc (0.0608), which poked out of the upper arm as a jagged ring; // v0.14: no wider than the limb ends they join, so they do not show as lumps
    kneeR: joint(0.081, matPants), kneeL: joint(0.081, matPants), // v0.15: a hair wider than the thigh end (0.0756), so the shorts hem and knee do not z-fight into a jagged ring
  };
  // v8.6 slice 4: a sleeve trim band at the end of each upper arm, and (a trouser side stripe on thigh and shin
  const cuffs = [];
  for (const ua of [parts.upperArmR, parts.upperArmL]) {
    const cuffTrim = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.059, 0.1, 14), matTrim);
    cuffTrim.position.y = 0.4;
    ua.add(cuffTrim); lodFine.push(cuffTrim); cuffs.push(cuffTrim);
  }
  const stripes = {};
  for (const k of ['thighR', 'shinR', 'thighL', 'shinL']) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.014, 1, 0.034), matTrim);
    body.add(m); stripes[k] = m; lodFine.push(m);
  }
  const bootGeo = () => mergeGeometries([
    new THREE.BoxGeometry(0.125, 0.085, 0.2).translate(0, 0, -0.03).toNonIndexed(),
    new THREE.SphereGeometry(0.0625, 10, 8).scale(1, 0.8, 1.35).translate(0, -0.003, 0.085).toNonIndexed(),
  ]);
  const shoeR = cast(new THREE.Mesh(bootGeo(), matShoe));
  const shoeL = cast(new THREE.Mesh(bootGeo(), matShoe));
  for (const sh of [shoeR, shoeL]) {
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.02, 0.3), matSole);
    sole.position.set(0, -0.045, 0.02);
    sh.add(sole);
  }
  body.add(shoeR, shoeL);
  // v8.29: a sweatband above the wrist, in the trim colour
  const wrists = [parts.foreArmR, parts.foreArmL].map((fa) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.054, 0.2, 12), matTrim);
    m.position.y = 0.3; m.visible = false; fa.add(m); lodFine.push(m); return m;
  });
  /** long sleeves put the shirt on the forearms and elbows */
  function setSleeves(kind) {
    const long = kind === true || kind === 'long', short = kind === 'short';
    for (const m of [parts.foreArmR, parts.foreArmL, jointBalls.elbowR, jointBalls.elbowL]) m.material = long ? matShirt : matSkin;
    for (const m of [parts.upperArmR, parts.upperArmL]) m.material = short ? [matShirt, matSkin] : matShirt; // v0.14 'short': the sleeve ends mid upper arm
    for (const c of cuffs) { c.position.y = 0.4; c.visible = !short; } // a short sleeve ends in a plain hem
  }

  /** v0.12 legwear: 'long' (trousers over thigh and shin, the default), 'shorts' (trousers on the thigh, bare shin and knee) or 'bare' (skin all the way up, for a skirt or a dress) */
  function setLegwear(kind) {
    const bare = kind === 'bare', shorts = kind === 'shorts';
    for (const s of ['R', 'L']) {
      parts['thigh' + s].material = bare ? matSkin : shorts ? [matPants, matSkin] : matPants; // v0.14: shorts end mid thigh
      parts['shin' + s].material = bare || shorts ? matSkin : matPants;
      jointBalls['knee' + s].material = bare || shorts ? matSkin : matPants;
      if (stripes['thigh' + s]) stripes['thigh' + s].visible = stripes['shin' + s].visible = !bare && !shorts;
    }
  }
  const poleArmR = new THREE.Vector3(-0.7, -0.7, -0.2);
  const poleArmL = new THREE.Vector3(0.7, -0.7, -0.2);
  const tmp = {
    S: new THREE.Vector3(), T: new THREE.Vector3(), E: new THREE.Vector3(),
    H: new THREE.Vector3(), P: new THREE.Vector3(), Q: new THREE.Quaternion(),
  };

  const joints = { armL: { a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3() }, armR: { a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3() }, legL: { a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3() }, legR: { a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3() } };

  // v0.15 hands: setKit({ hands: 'fist' }) swaps each mitt (a ball) for a palm with four curled fingers and a thumb, one merged mesh, turned to the forearm.
  // The hand-local frame: +y along the forearm toward the fingertips, +z the way the figure faces, +x toward the thumb side (flipped by scale for a mirrored figure).
  let handsFist = false;
  const fistGeo = (lite = false) => { const cap = lite ? 1 : 2, round = lite ? 5 : 6; return merged([
    at(sph(0.054, lite ? 8 : 12, lite ? 6 : 8), 0, 0.02, 0, 1, 1.05, 0.78),
    ...[0, 1, 2, 3].flatMap((i) => { const x = -0.035 + i * 0.023, k = i === 1 || i === 2 ? 1.1 : 0.95; return [
      at(new THREE.CapsuleGeometry(0.0155, 0.04 * k, cap, round), x, 0.06 + 0.0276 * k, 0.012 + 0.0169 * k, 1, 1, 1, 0.55),
      at(new THREE.CapsuleGeometry(0.0145, 0.032 * k, cap, round), x, 0.115 + 0.002 * k, 0.046 + 0.0275 * k, 1, 1, 1, 1.5)]; }),
    at(new THREE.CapsuleGeometry(0.017, 0.04, cap, round), 0.05, 0.021, 0.044, 1, 1, 1, 0.9, 0.25),
  ]); };
  let fistHi = null;
  /** Give a swapped mesh another shape: `hi` at full detail and `mkLo` for a lite figure (v0.27: a lite hand is still a hand, not a ball). */
  function reshape(e, hi, mkLo) {
    if (e.lo) { e.lo.dispose(); e.lo = null; }
    e.hi = hi; e.mkLo = mkLo;
    if (lodNow >= 1) e.lo = mkLo();
    e.m.geometry = lodNow >= 1 ? e.lo : e.hi;
  }
  function setHands(kind) {
    handsFist = kind === 'fist';
    if (handsFist && !fistHi) fistHi = fistGeo();
    for (const side of ['R', 'L']) {
      const e = detailSwap.find((d) => d.m === parts['hand' + side]);
      e.ball ??= e.hi; e.ballLo ??= e.mkLo;
      reshape(e, handsFist ? fistHi : e.ball, handsFist ? () => fistGeo(true) : e.ballLo);
      if (!handsFist) { e.m.quaternion.identity(); e.m.scale.set(1, 1, 1); }
    }
  }
  const _hx = new THREE.Vector3(), _hy = new THREE.Vector3(), _hz = new THREE.Vector3(), _hm = new THREE.Matrix4();
  function orientHand(side, E, H) {
    _hy.subVectors(H, E).normalize();
    _hz.set(0, 0, 1).transformDirection(root.matrixWorld); _hz.addScaledVector(_hy, -_hz.dot(_hy)).normalize();
    _hx.crossVectors(_hy, _hz);
    parts['hand' + side].quaternion.setFromRotationMatrix(_hm.makeBasis(_hx, _hy, _hz));
    parts['hand' + side].scale.set((side === 'R' ? 1 : -1) * (mirrorNow < 0 ? -1 : 1), 1, 1);
  }

  // `elbow` (v0.23, optional): the way the elbow points, in torso space, for a pose the usual "down and out" cannot draw (a cocked throwing arm)
  // ---- v0.24 gear (figure/gear.js): pads, gloves and a grille helmet, built only when asked for and placed from the solved joints
  const gear = { pads: false, gloves: 'none', helmet: null, built: {}, mats: null };
  const gearMats = () => (gear.mats ??= {
    pad: addRim(new THREE.MeshLambertMaterial({ color: 0xf6f6f6, side: THREE.DoubleSide }), 0.1),
    strap: addRim(new THREE.MeshLambertMaterial({ color: 0x33405c, side: THREE.DoubleSide }), 0.1),
    trim: matTrim,
    batting: addRim(new THREE.MeshLambertMaterial({ color: 0xf2efe6 }), 0.1),
    keeper: addRim(new THREE.MeshLambertMaterial({ color: 0xd8b56a }), 0.1),
    helmet: addRim(new THREE.MeshLambertMaterial({ color: 0x16356f, side: THREE.DoubleSide }), 0.16),
    grille: new THREE.MeshLambertMaterial({ color: 0x8a8f96 }),
  });
  const _gx = new THREE.Vector3(), _gy = new THREE.Vector3(), _gz = new THREE.Vector3(), _gm = new THREE.Matrix4();
  /** Lay a one-unit group from joint `b` (bottom) to joint `a` (top), its +z toward the way the figure faces. */
  function placeAlong(group, a, b, fat) {
    _gy.subVectors(a, b); const len = _gy.length() || 1e-4; _gy.divideScalar(len);
    _gz.setFromMatrixColumn(root.matrixWorld, 2).normalize().addScaledVector(_gy, -_gz.dot(_gy));
    if (_gz.lengthSq() < 1e-6) _gz.set(0, 0, 1);
    _gz.normalize(); _gx.crossVectors(_gy, _gz);
    group.position.copy(a).add(b).multiplyScalar(0.5);
    group.quaternion.setFromRotationMatrix(_gm.makeBasis(_gx, _gy, _gz));
    group.scale.set(fat, len, fat);
  }
  function placeGear() {
    const fat = heightNow * girthNow;
    for (const side of ['R', 'L']) {
      const pad = gear.pads && gear.built['pad' + side];
      if (pad) { const j = joints['leg' + side]; placeAlong(pad.shin, j.b, j.c, fat); }
      const glove = gear.gloves !== 'none' && gear.built[gear.gloves + side];
      if (glove) {
        const j = joints['arm' + side];
        placeAlong(glove.group, j.c, j.b, 1); // +y from elbow to hand
        glove.group.position.copy(j.c); glove.group.scale.setScalar(fat);
      }
    }
  }
  /** Show what `gear` asks for, build it the first time, and drop the fine pieces on a lite figure. */
  function dressGear() {
    const m = gearMats();
    for (const [key, g] of Object.entries(gear.built)) {
      const on = key.startsWith('pad') ? gear.pads : key.slice(0, -1) === gear.gloves;
      (g.shin || g.group).visible = on;
    }
    for (const side of ['R', 'L']) {
      if (gear.pads && !gear.built['pad' + side]) { const p = (gear.built['pad' + side] = buildPad(m)); body.add(p.shin); }
      if (gear.gloves !== 'none' && !gear.built[gear.gloves + side]) {
        const g = (gear.built[gear.gloves + side] = buildCricketGlove({ kind: gear.gloves, glove: m[gear.gloves], strap: m.strap, side: side === 'R' ? 1 : -1 }));
        body.add(g.group);
      }
      parts['hand' + side].visible = gear.gloves === 'none';
    }
    for (const g of Object.values(gear.built)) for (const o of g.fine) o.visible = lodNow === 0;
    placeGear();
  }
  function setHelmet(on) {
    if (on && !gear.helmet) { const m = gearMats(); gear.helmet = buildGrilleHelmet({ shell: m.helmet, grille: m.grille }); head.add(gear.helmet); }
    if (gear.helmet) gear.helmet.visible = on;
  }

  function solveArm(side, target, elbow = null) {
    const S = tmp.S.copy(shoulderLocal[side]);
    torso.localToWorld(S);
    if (target) tmp.T.copy(target); // already world
    else tmp.T.set(side === 'R' ? -0.12 : 0.12, -0.62, 0.05).applyMatrix4(torso.matrixWorld).setY(S.y - 0.6);
    torso.getWorldQuaternion(tmp.Q);
    tmp.P.copy(usable(elbow) ? elbow : side === 'R' ? poleArmR : poleArmL).transformDirection(torso.matrixWorld); // v8.9: matrix, not quaternion, so a mirrored (left-handed) rig keeps its elbows right
    solveTwoBone(S, tmp.T, L.upperArm, L.foreArm, tmp.P, tmp.E, tmp.H);
    { const j = joints['arm' + side]; j.a.copy(S); j.b.copy(tmp.E); j.c.copy(tmp.H); }
    placeLimb(parts['upperArm' + side], S, tmp.E);
    placeLimb(parts['foreArm' + side], tmp.E, tmp.H);
    parts['hand' + side].position.copy(tmp.H);
    if (handsFist) orientHand(side, tmp.E, tmp.H);
    jointBalls['elbow' + side].position.copy(tmp.E);
  }

  // v8.6: a thin trim strip along the outer side of a leg segment (a, b in world space; tmp.Q is the root's world rotation)
  const _sx = new THREE.Vector3(), _sy = new THREE.Vector3(), _sz = new THREE.Vector3(), _sm = new THREE.Matrix4();
  function placeStripe(m, a, b, side, off, g) {
    _sy.subVectors(b, a); const len = _sy.length(); _sy.normalize();
    _sx.set(side === 'R' ? -1 : 1, 0, 0).transformDirection(root.matrixWorld);
    _sx.addScaledVector(_sy, -_sx.dot(_sy)).normalize();
    _sz.crossVectors(_sx, _sy);
    _sm.makeBasis(_sx, _sy, _sz);
    m.quaternion.setFromRotationMatrix(_sm);
    m.position.copy(a).add(b).multiplyScalar(0.5).addScaledVector(_sx, off * g);
    m.scale.set(1, Math.max(len, 1e-4), 1);
  }

  // `turn` (v0.21, optional): { pitch, yaw } of the shoe against the figure, in radians. Pitch above zero lifts the heel over a planted toe, below zero
  // lifts the toe over a planted heel; the ankle rises with it, so the shoe rolls on the ground and never goes through it.
  function solveLeg(side, footWorld, poleWorld, turn = null) {
    const Hh = tmp.S.copy(hipLocal[side]);
    hips.localToWorld(Hh);
    const fp = turn ? finite(turn.pitch) : 0, fy = turn ? finite(turn.yaw) : 0, rise = (fp > 0 ? 0.15 : 0.06) * Math.sin(Math.abs(fp)) * heightNow;
    const ankle = tmp.T.copy(footWorld).setY(footWorld.y + 0.07 + rise);
    solveTwoBone(Hh, ankle, L.thigh, L.shin, poleWorld, tmp.E, tmp.H);
    { const j = joints['leg' + side]; j.a.copy(Hh); j.b.copy(tmp.E); j.c.copy(tmp.H); }
    placeLimb(parts['thigh' + side], Hh, tmp.E);
    placeLimb(parts['shin' + side], tmp.E, tmp.H);
    jointBalls['knee' + side].position.copy(tmp.E);
    if (stripes['thigh' + side]) {
      root.getWorldQuaternion(tmp.Q);
      placeStripe(stripes['thigh' + side], Hh, tmp.E, side, 0.092, parts['thigh' + side].userData.g || 1);
      placeStripe(stripes['shin' + side], tmp.E, tmp.H, side, 0.082, parts['shin' + side].userData.g || 1);
    }
    const shoe = side === 'R' ? shoeR : shoeL;
    shoe.position.set(tmp.H.x, Math.max(0.035, footWorld.y + 0.035 + rise * 0.72), tmp.H.z);
    shoe.quaternion.copy(root.quaternion);
    if (fp || fy) shoe.quaternion.multiply(_shoeQ.setFromEuler(_shoeE.set(fp, fy, 0, 'YXZ')));
  }

  const _shoeQ = new THREE.Quaternion(), _shoeE = new THREE.Euler();
  const wp = { handR: new THREE.Vector3(), handL: new THREE.Vector3(), footR: new THREE.Vector3(), footL: new THREE.Vector3(), pole: new THREE.Vector3() };

  // pose fields (all in root-local space): hipsY, hipsX, yaw, pitch, roll,
  // handR / handL (Vector3 or null), footR / footL (Vector3), lookAt (world Vector3 or null)
  let headYaw = 0, headPitch = 0;
  // v8.6 expressions. `setFace(name)` picks a target; brows and eyes ease toward it in `update`, the mouth swaps at once.
  //  r: brow tilt (+ inner end up, - inner end down), dy: brow lift, sy: eye openness (a squint for joy, anger and focus).
  const FACES = {
    neutral: { r: 0.14, dy: 0, sy: 1, mouth: null, smile: 0.12, open: 0 },
    joy: { r: 0.04, dy: 0.012, sy: 0.82, mouth: 'grin', smile: 1, open: 0.62 },
    roar: { r: -0.32, dy: -0.004, sy: 0.7, mouth: 'open', smile: 0.25, open: 1.15 },
    sad: { r: 0.38, dy: 0.004, sy: 0.95, mouth: 'frown', smile: -0.75, open: 0 },
    focus: { r: -0.1, dy: -0.006, sy: 0.8, mouth: 'tight', smile: -0.08, open: 0 },
  };
  let faceNow = 'neutral';
  const faceCur = { r: 0.14, dy: 0, sy: 1, smile: 0.12, open: 0 };
  let blinkT = (nextBlink++ * 1.37) % 4;   // figures do not blink together
  function setFace(name) {
    if (!FACES[name] || name === faceNow) return;
    faceNow = name;
    const f = FACES[name];
    mouth.geometry = mouthGeo[f.mouth || mouthBase];
  }
  function faceStep(dt) {
    const f = FACES[faceNow], k = 1 - Math.exp(-dt * 14);
    faceCur.r += (f.r - faceCur.r) * k; faceCur.dy += (f.dy - faceCur.dy) * k; faceCur.sy += (f.sy - faceCur.sy) * k; faceCur.smile += (f.smile - faceCur.smile) * k; faceCur.open += (f.open - faceCur.open) * k;
    blinkT = (blinkT + dt) % 4.1;
    if (sculpt?.on) {
      const u = sculpt.uniforms, shut = Math.max(0, 1 - Math.abs(blinkT - 0.08) / 0.08);
      u.uBrow.value.set(faceCur.r * 0.9 - 0.1, faceCur.dy * 0.55); u.uLid.value = Math.max(0.02, (0.25 + 0.75 * faceCur.sy) * (1 - shut)); u.uSmile.value = faceCur.smile; u.uOpen.value = faceCur.open < 0.02 ? 0 : faceCur.open;
    }
    browL.rotation.z = faceCur.r; browR.rotation.z = -faceCur.r;
    browL.position.y = browR.position.y = 0.04 + faceCur.dy;
    eyes.scale.y = faceCur.sy;
  }

  // ---- v9.6 secondary motion state (see setSecondaryMotion)
  const sec = { p: { x: 0, v: 0 }, y: { x: 0, v: 0 }, r: { x: 0, v: 0 }, hy: { x: 0.88, v: 0 }, hx: { x: 0, v: 0 }, hz: { x: 0, v: 0 }, hr: { x: 0, v: 0 }, ready: false, lp: 0, ly: 0, lr: 0, lhy: 0.88, rx: 0, rz: 0 };
  let secExtra = { p: 0, y: 0, r: 0, nod: 0 };
  function secondaryStep(pose, dt) {
    const tp = finite(pose.pitch), ty = finite(pose.yaw), tr = finite(pose.roll), thy = finite(pose.hipsY, 0.88);
    const rx = root.position.x, rz = root.position.z;
    // a cut in the pose (a new mode, a figure placed by the game) restarts the springs from rest instead of swinging
    const jump = !sec.ready || dt <= 0 || Math.abs(tp - sec.lp) > 0.9 || Math.abs(ty - sec.ly) > 0.9 || Math.abs(tr - sec.lr) > 0.9 || Math.abs(thy - sec.lhy) > 0.35 || Math.hypot(rx - sec.rx, rz - sec.rz) > 0.5;
    if (jump) {
      sec.p.x = tp; sec.y.x = ty; sec.r.x = tr; sec.hy.x = thy;
      for (const k of ['p', 'y', 'r', 'hy', 'hx', 'hz', 'hr']) sec[k].v = 0;
      sec.hx.x = sec.hz.x = sec.hr.x = 0; sec.ready = true;
      secExtra = { p: 0, y: 0, r: 0, nod: 0 };
    } else {
      spring(sec.p, tp, dt, 17, 0.38); spring(sec.y, ty, dt, 17, 0.38); spring(sec.r, tr, dt, 17, 0.38); spring(sec.hy, thy, dt, 20, 0.35);
      // the body follows its own pose a beat late and swings a little past where it stops; the extra is small and capped
      secExtra.p = clampAbs(0.42 * (sec.p.x - tp), 0.13); secExtra.y = clampAbs(0.42 * (sec.y.x - ty), 0.16); secExtra.r = clampAbs(0.42 * (sec.r.x - tr), 0.1);
      secExtra.nod = clampAbs(-0.7 * (sec.hy.x - thy), 0.1); // the head stays up a moment when the hips drop, then settles
      // the hem trails the way the figure moves (local frame) and flutters back; yaw swirl comes from the torso turning
      const c = Math.cos(root.rotation.y), sn = Math.sin(root.rotation.y), dx = (rx - sec.rx) / dt, dz = (rz - sec.rz) / dt;
      const vxl = dx * c - dz * sn, vzl = dx * sn + dz * c;
      spring(sec.hx, clampAbs(vzl * 0.05, 0.34), dt, 15, 0.28); spring(sec.hz, clampAbs(-vxl * 0.05, 0.3), dt, 15, 0.28); spring(sec.hr, clampAbs((sec.y.x - ty) * 0.9, 0.25), dt, 14, 0.3);
    }
    sec.lp = tp; sec.ly = ty; sec.lr = tr; sec.lhy = thy; sec.rx = rx; sec.rz = rz;
  }

  function update(pose) {
    faceStep(Number.isFinite(pose.dt) && pose.dt > 0 ? Math.min(pose.dt, 0.1) : 1 / 60);
    // Every pose value is checked: a single NaN would otherwise stick in the rig and make a body part vanish.
    hips.position.set(finite(pose.hipsX), finite(pose.hipsY, 0.88), finite(pose.hipsZ));
    const secDt = Number.isFinite(pose.dt) ? Math.min(pose.dt, 0.05) : 1 / 60;
    if (secondaryOn) secondaryStep(pose, secDt); else { sec.ready = false; secExtra = { p: 0, y: 0, r: 0, nod: 0 }; sec.hx.x = sec.hz.x = sec.hr.x = 0; }
    torso.rotation.set(finite(pose.pitch) + secExtra.p, finite(pose.yaw) + secExtra.y, finite(pose.roll) + secExtra.r);
    hem.rotation.set(sec.hx.x, sec.hr.x, sec.hz.x);
    hem.position.set(sec.hz.x * 0.12, hemY, -sec.hx.x * 0.12); // pivot is the hem's centre, so shift it too: it visibly trails
    root.updateMatrixWorld(true);

    let look = null;
    if (pose.lookAt) look = headLookAngles(torso.worldToLocal(tmp.P.copy(pose.lookAt)), head.position.y);
    // smooth the head so it tracks rather than snaps
    ({ yaw: headYaw, pitch: headPitch } = stepHead({ yaw: headYaw, pitch: headPitch }, look, pose.dt));
    head.rotation.set(headPitch + secExtra.nod, headYaw, 0);
    root.updateMatrixWorld(true);

    solveArm('R', pose.handR ? root.localToWorld(wp.handR.copy(pose.handR)) : null, pose.elbowR);
    solveArm('L', pose.handL ? root.localToWorld(wp.handL.copy(pose.handL)) : null, pose.elbowL);

    root.localToWorld(wp.footR.copy(pose.footR));
    root.localToWorld(wp.footL.copy(pose.footL));
    // Knees point the way the figure faces (+z local), slightly outward.
    root.getWorldQuaternion(tmp.Q);
    // `kneeR` / `kneeL` (v0.23, optional): the way a knee points, in the figure's frame; by default a little out from straight ahead
    if (usable(pose.kneeR)) wp.pole.copy(pose.kneeR).transformDirection(root.matrixWorld); else wp.pole.set(-0.15, 0.1, 1).transformDirection(root.matrixWorld);
    solveLeg('R', wp.footR, wp.pole, pose.shoeR);
    if (usable(pose.kneeL)) wp.pole.copy(pose.kneeL).transformDirection(root.matrixWorld); else wp.pole.set(0.15, 0.1, 1).transformDirection(root.matrixWorld);
    solveLeg('L', wp.footL, wp.pole, pose.shoeL);
    if (smooth?.on) poseSmooth();
    if (gear.mats) placeGear();
  }

  // v8.6 build: height scales the whole figure (root, bone lengths, shoes and the scene-level limbs), girth fattens the
  // chest, arms, legs and hands. Both are small (height 0.95..1.06, girth 0.9..1.15) and come from the player's name.
  const L0 = { ...L };
  let heightNow = 1, girthNow = 1, mirrorNow = 1;
  // v8.9: a left-hander is the same figure mirrored left to right (root scale.x = -1); heading and pose maths stay in the same local frame.
  function setMirror(on) { const m = on ? -1 : 1; if (m === mirrorNow) return; mirrorNow = m; applyBuild(); }
  function applyBuild(h = heightNow, g = girthNow) {
    heightNow = h; girthNow = g;
    root.scale.set(h * mirrorNow, h, h);
    back.scale.x = sponsor.scale.x = mirrorNow; // the shirt number and chest mark read the right way round on a mirrored figure
    for (const k of Object.keys(L0)) L[k] = L0[k] * h;
    shell.scale.set(g, 1, g);
    back.position.z = -0.152 * g;
    const sx = smooth?.on ? BIND.shoulder * (0.5 + 0.5 * g) : 0.24 * g, hx = smooth?.on ? BIND.hip : 0.12;
    shoulderLocal.R.x = -sx; shoulderLocal.L.x = sx; hipLocal.R.x = -hx; hipLocal.L.x = hx;
    shoulderLocal.R.y = shoulderLocal.L.y = smooth?.on ? BIND.shoulderY : 0.6;
    for (const k of Object.keys(parts)) {
      const m = parts[k];
      if (k.startsWith('hand')) m.scale.setScalar(h * (0.7 + 0.3 * g));
      else m.userData.g = h * g;
    }
    for (const m of Object.values(jointBalls)) m.scale.setScalar(h * g);
    shoeR.scale.setScalar(h); shoeL.scale.setScalar(h);
  }

  // Recolour the kit at runtime (any field optional). Hex numbers or CSS colours.
  function setKit({ shirt: s, pants: p, skin: k, hair: hr, trim: tr, number: n, name: nm, beard: bd, numColor, hairStyle, stubble: stb, brow, eyeGap, noseSize, mouth: mth, height, girth, headwear, beardStyle, sponsor: sp, pattern, sleeves, wristbands, legwear, shirtTrim, hands, build, figure, neck: nk, design, socks, fit, face, eyes: eyeColor, capColor, pads, gloves: gloveKind, helmetColor } = {}) {
    if (face !== undefined) faceKind = face === 'sculpted' ? 'sculpted' : 'classic';
    if (fit !== undefined) fitKind = fit === 'loose' ? 'loose' : 'fitted';
    if (figure !== undefined) figKind = ['man', 'woman', 'athlete', 'athleteMan'].includes(figure) ? figure : 'any';
    if (nk !== undefined) neckKind = nk; if (design !== undefined) designNow = Number(design) || 0; if (socks !== undefined) sockTop = socks === 'ankle' ? -0.845 : -0.775;
    if (hands !== undefined) setHands(hands);
    if (legwear !== undefined) { legKind = legwear; setLegwear(legwear); }
    if (sleeves !== undefined) { sleeveKind = sleeves === true ? 'long' : sleeves || 'plain'; setSleeves(sleeves); }
    if (build !== undefined) buildKind = build === 'athletic' || build === 'smooth' ? build : 'classic';
    if (build !== undefined || legwear !== undefined || sleeves !== undefined || figure !== undefined || nk !== undefined || design !== undefined || socks !== undefined || fit !== undefined || face !== undefined) dressBuild();
    if (shirtTrim !== undefined) { for (const m of hoopBits) m.visible = shirtTrim !== 'plain'; hemY = shirtTrim === 'plain' ? 0.11 : 0.14; hemLong = shirtTrim === 'plain' ? 1.4 : 1; hem.scale.set(1.1, hemLong, shirtTrim === 'plain' ? 0.84 : 0.74); }
    if (wristbands !== undefined) { bandsOn = !!wristbands; for (const m of wrists) m.visible = !!wristbands && sleeves !== 'long'; }
    if (smooth?.on) smooth.uniforms.uBand.value = bandsOn && sleeveKind !== 'long' ? 1 : 0;
    if (height !== undefined || girth !== undefined) applyBuild(height ?? heightNow, girth ?? girthNow);
    if (s !== undefined) matShirt.color.set(s);
    if (p !== undefined) matPants.color.set(p);
    if (k !== undefined) { matSkin.color.set(k); skinNow = k; matGlove.color.set(k); }
    if (hr !== undefined) { matHair.color.set(hr); matBrow.color.set(hr).multiplyScalar(0.6); hairNow = hr; }
    if (tr !== undefined) matTrim.color.set(tr);
    if (pattern !== undefined || tr !== undefined) { if (pattern !== undefined) patName = pattern; if (tr !== undefined) patColor = typeof tr === 'number' ? '#' + tr.toString(16).padStart(6, '0') : tr; drawPattern(); }
    if (bd !== undefined) beardMesh.visible = !!bd;
    if (beardStyle !== undefined) { beardMesh.visible = beardStyle === 'full'; goateeMesh.visible = beardStyle === 'goatee'; mousMesh.visible = beardStyle === 'moustache'; }
    if (headwear !== undefined && capGroup) { capGroup.visible = headwear !== 'turban' && headwear !== 'none' && headwear !== 'helmet'; turbanGroup.visible = headwear === 'turban'; bareHead = headwear === 'none'; } // v0.12: 'none' is a bare head
    if (headwear !== undefined) setHelmet(headwear === 'helmet');
    if (helmetColor !== undefined) gearMats().helmet.color.set(helmetColor);
    if (pads !== undefined || gloveKind !== undefined) {
      if (pads !== undefined) gear.pads = !!pads;
      if (gloveKind !== undefined) gear.gloves = gloveKind === 'batting' || gloveKind === 'keeper' ? gloveKind : 'none';
      dressGear();
    }
    if (athletic) { athletic.shirtOpen.color.copy(matShirt.color); athletic.pantsOpen.color.copy(matPants.color); }
    if (eyeColor !== undefined) irisNow.set(eyeColor);
    setLook({ hairStyle, stubble: stb, brow, eyeGap, noseSize, mouth: mth });
    if (numColor !== undefined) backColor = numColor;
    if (sp !== undefined || numColor !== undefined) {
      if (sp !== undefined) sponsorText = sp;
      if (numColor !== undefined) sponsorColor = typeof numColor === 'number' ? '#' + numColor.toString(16).padStart(6, '0') : numColor;
      sponsor.visible = !!sponsorText;
      if (sponsorText) drawSponsor();
    }
    if (smooth) smooth.uniforms.uHasMark.value = sponsorText ? 1 : 0;
    if (n !== undefined || nm !== undefined || numColor !== undefined) {
      if (n !== undefined) number = n;
      if (nm !== undefined) name = nm;
      back.visible = number != null;
      if (number != null) { drawBack(backCanvas, number, name, backColor); backTex.needsUpdate = true; }
    }
    if (smooth) smooth.uniforms.uHasBack.value = number != null ? 1 : 0;
    // v0.23 `capColor`: a cap of its own colour (without it the crown is the shirt's). Applied last, as a change of face swaps the cap.
    if (capColor !== undefined) { matCap ??= addRim(new THREE.MeshLambertMaterial()); matCap.color.set(capColor); }
    if (matCap) capGroup?.traverse((o) => { if (o.material === matShirt) o.material = matCap; });
  }
  let matCap = null;

  // v0.19 build: setKit({ build: 'athletic' }) is for a game that shows its figures large: a shaped torso, shorts and short sleeves that stand
  // off the limb, a jaw, fuller hair and rounded shoes. 'classic' (the default) is the figure as before.
  let athletic = null;
  function makeAthletic() {
    const lathe = (pts, n = 20) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), n);
    const mesh = (geo, mat, casts = false) => { const m = new THREE.Mesh(geo, mat); m.castShadow = casts; soften(m); return m; }; // only the waist casts: the rest lie on parts that already do
    const torsoGeo = lathe([[0, 0.1], [0.15, 0.105], [0.145, 0.2], [0.162, 0.3], [0.197, 0.42], [0.21, 0.5], [0.202, 0.57], [0.17, 0.625], [0.085, 0.665], [0, 0.668]]);
    const bootG = () => mergeGeometries([
      new THREE.CapsuleGeometry(0.062, 0.13, 3, 10).rotateX(Math.PI / 2).scale(1, 0.82, 1).translate(0, 0.002, 0.026),
      new THREE.CylinderGeometry(0.056, 0.062, 0.07, 10).translate(0, 0.03, -0.03),
    ]);
    const tube = (rEnd, rRoot, from, to, mat) => mesh(new THREE.CylinderGeometry(rEnd, rRoot, to - from, 14, 1, true).translate(0, (from + to) / 2, 0), mat); // a limb runs from y -0.5 (root) to +0.5
    const cloth = (m) => { m.side = THREE.DoubleSide; return m; };
    const shirtOpen = cloth(matShirt.clone()), pantsOpen = cloth(matPants.clone()); addRim(shirtOpen); addRim(pantsOpen);
    const shorts = ['thighR', 'thighL'].map((k) => { const m = tube(0.11, 0.122, -0.56, 0.2, pantsOpen); parts[k].add(m); return m; });
    const sleeves = ['upperArmR', 'upperArmL'].map((k) => { const m = tube(0.081, 0.09, -0.52, 0.04, shirtOpen); parts[k].add(m); return m; });
    const waist = mesh(lathe([[0, -0.11], [0.12, -0.095], [0.168, -0.02], [0.155, 0.08], [0.148, 0.12], [0, 0.125]]), matPants, true); waist.scale.set(1.14, 1, 0.82); hips.add(waist);
    const jaw = mesh(new THREE.SphereGeometry(0.092, 14, 10).scale(1, 0.82, 1.04).translate(0, -0.045, 0.018), matSkin); head.add(jaw);
    return { shirtOpen, pantsOpen, shorts, sleeves, waist, jaw, torsoGeo, classicGeo: chest.geometry, boots: [bootG(), bootG()], classicBoots: [shoeR.geometry, shoeL.geometry] };
  }
  let faceKind = 'classic'; const irisNow = new THREE.Color(0x4a2f1c);
  /**
   * v0.22 `face: 'sculpted'`, on the smooth build: a head with sockets, a bridge, lips and ears of its own, its face painted on the surface (figure/body.js,
   * paintFace), sideburns that belong to the hair, and a cap shaped to the head. Its expressions ease from one to the next and the eyes blink.
   */
  function dressFace(on) {
    const sm = smooth; if (!sm) return;
    const part = figKind === 'athlete' ? 'faceAthlete' : figKind === 'athleteMan' ? 'faceAthleteMan' : figKind === 'woman' ? 'faceWoman' : 'face';
    if (on && !sculpt) {
      const uniforms = { uBrow: { value: new THREE.Vector2(0, 0) }, uLid: { value: 1 }, uSmile: { value: 0.12 }, uOpen: { value: 0 }, uStubble: { value: 0 }, uWoman: { value: 0 }, uSport: { value: 0 }, uHairC: { value: matHair.color }, uBrowC: { value: matBrow.color }, uIris: { value: irisNow } };
      const mat = paintFace(new THREE.MeshLambertMaterial(), uniforms, softShader(0.12)); mat.color = matSkin.color; mat.userData.soft = true;
      const { crown, peak } = capParts(), cap2 = new THREE.Group();
      const crownMesh = cast(new THREE.Mesh(crown, matShirt)), peakMat = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide }); peakMat.color = matTrim.color; addRim(peakMat, 0.12);
      const peakMesh = cast(new THREE.Mesh(peak, peakMat)), button = new THREE.Mesh(new THREE.SphereGeometry(0.009, 8, 6).scale(1, 0.6, 1).translate(0, 0.162, -0.006), matTrim);
      cap2.add(crownMesh, peakMesh, button); cap2.rotation.x = -0.06; lodShadow.push(crownMesh, peakMesh);
      const plain = { parted: [at(box(0.15, 0.075, 0.035), 0, -0.012, -0.118)], curly: curls, long: [at(box(0.17, 0.16, 0.05), 0, -0.07, -0.108)], ponytail, bun, braids }, made = {};   // the styles without the old sideburns
      sculpt = { on: false, uniforms, mat, cap: cap2, extra: () => (made[hairStyle] ??= plain[hairStyle] ? merged(plain[hairStyle]) : hairGeo.shaved), made, was: { geo: [sm.headSwap.hi, sm.headSwap.lo, sm.headSwap.mkLo], cap: capGroup ? [...capGroup.children] : [] } };
    }
    if (!sculpt || (!on && !sculpt.on)) return;
    const e = sm.headSwap;
    if (on && sculpt.part !== part) { sculpt.part = part; e.hi = smoothGeometry(part); e.lo = null; e.mkLo = () => smoothGeometry(part, true); }
    if (!on) { [e.hi, e.lo, e.mkLo] = sculpt.was.geo; sculpt.part = null; }
    if (lodNow >= 1 && !e.lo) e.lo = e.mkLo();
    sm.skull.geometry = lodNow >= 1 ? e.lo : e.hi; sm.skull.material = on ? sculpt.mat : matSkin;
    sculpt.uniforms.uWoman.value = figKind === 'woman' || figKind === 'athlete' ? 1 : 0;
    sculpt.uniforms.uSport.value = figKind === 'athlete' || figKind === 'athleteMan' ? 1 : 0;
    if (on === sculpt.on) return;
    sculpt.on = on; eyes.visible = brows.visible = !on; mouth.visible = detailOn && !on;
    hairExtra.geometry = on ? sculpt.extra() : hairGeo[hairStyle];
    if (capGroup) { for (const c of sculpt.was.cap) c.visible = !on; if (on) capGroup.add(sculpt.cap); else capGroup.remove(sculpt.cap); }
  }
  let fitKind = 'fitted'; // v0.22, the smooth build in long trousers: 'loose' is a hanging shirt and real trousers
  let figKind = 'any', neckKind = 'crew', designNow = 0, sockTop = -0.775; // v0.21, the smooth build only
  let buildKind = 'classic', sleeveKind = 'long', legKind = 'long', bandsOn = false;
  // build 'smooth': one skinned surface for trunk and limbs (figure/body.js), posed from the same joints; shaped head, hair, hands and shoes.
  let smooth = null;
  function makeSmooth() {
    const uniforms = {
      uShirt: { value: matShirt.color }, uPants: { value: matPants.color }, uSkin: { value: matSkin.color }, uTrim: { value: matTrim.color },
      uSleeve: { value: 0.19 }, uHem: { value: 0.27 }, uBand: { value: 0 }, uSkirt: { value: 0 }, uHasBack: { value: number != null ? 1 : 0 }, uHasMark: { value: sponsorText ? 1 : 0 }, uDesign: { value: 0 }, uNeck: { value: 0 }, uSock: { value: -0.775 }, uSeams: { value: 0 }, uLoose: { value: 0 },
      uBack: { value: backTex }, uMark: { value: spTex },
    };
    const mat = paintBody(new THREE.MeshLambertMaterial(), uniforms, softShader(0.16));
    mat.userData.soft = true;
    const shape = shapeNow(), geo = smoothGeometry(shape);   // the body asked for, so no other is meshed first
    const mesh = new THREE.SkinnedMesh(geo, mat);
    mesh.castShadow = true; mesh.frustumCulled = false;
    const bones = BONES.map(() => { return new THREE.Bone(); });   // each holds a plain position, turn and scale, so a replay can record and restore it like any other node
    // each bone's bind pose: the trunk at the origin, a limb at its joint with its local -y down the limb
    const down = new THREE.Vector3(0, -1, 0);
    const binds = BONES.map((name) => {
      const s = name.endsWith('R') ? -1 : 1, m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3();
      if (name.includes('Arm') || name.startsWith('shoulder')) {
        const d = new THREE.Vector3(...BIND.armDir(s));
        p.set(s * BIND.shoulder, BIND.shoulderY, 0); if (name.startsWith('foreArm')) p.addScaledVector(d, BIND.upperArm);
        q.setFromUnitVectors(down, d);
      } else if (name.startsWith('thigh') || name.startsWith('shin')) p.set(s * BIND.hip, name.startsWith('shin') ? -BIND.thigh : 0, 0);
      return { q, m: m.compose(p, q, new THREE.Vector3(1, 1, 1)) };
    });
    mesh.bind(new THREE.Skeleton(bones, binds.map((b) => b.m.clone().invert())), new THREE.Matrix4());
    body.add(mesh, ...bones);
    const swapOf = (m, part) => { const e = { m, hi: m.geometry, lo: null, mkLo: () => smoothGeometry(part, true) }; detailSwap.push(e); if (lodNow >= 1) { e.lo = e.mkLo(); m.geometry = e.lo; } return e; };
    const bodySwap = swapOf(mesh, shape);
    const skull2 = new THREE.Mesh(smoothGeometry('head'), matSkin); skull2.castShadow = true; head.add(skull2); const headSwap = swapOf(skull2, 'head'); addRim(matSkin, 0.14);
    const hairTop = new THREE.Mesh(smoothGeometry('hair'), matHairCap); addRim(matHairCap, 0.1); head.add(hairTop); swapOf(hairTop, 'hair');
    const shoeMat = paintShoe(new THREE.MeshLambertMaterial({ color: matShoe.color }), uniforms, softShader(0.1));
    shoeMat.color = matShoe.color; shoeMat.userData.soft = true;
    const hands = ['R', 'L'].map((s) => ({ s, geo: smoothGeometry('hand'), lo: null }));
    const shoes = [shoeR, shoeL].map(() => smoothGeometry('shoe'));
    lodShadow.push(mesh, skull2);
    if (lodNow >= 2) { mesh.castShadow = false; skull2.castShadow = false; }
    return { uniforms, mesh, bodySwap, headSwap, bodies: { [shape]: bodySwap.hi }, shape, bones, binds, skull: skull2, hairTop, shoeMat, hands, shoes, on: false, was: null };
  }
  const looseNow = () => fitKind === 'loose' && legKind === 'long' && sleeveKind !== 'none';
  const shapeNow = () => bodyPart(figKind, legKind === 'bare', sleeveKind === 'none', looseNow());
  function dressSmooth(on) {
    if (on && !smooth) smooth = makeSmooth();
    if (!smooth) return;
    const sm = smooth;
    sm.uniforms.uSleeve.value = sleeveKind === 'long' ? 0.68 : sleeveKind === 'none' ? -1 : sleeveKind === 'cap' ? 0.105 : looseNow() ? LOOSE.sleeve : 0.19;
    sm.uniforms.uLoose.value = looseNow() ? 1 : 0;
    sm.uniforms.uDesign.value = designNow; sm.uniforms.uNeck.value = neckKind === 'polo' ? 1 : 0; sm.uniforms.uSock.value = sockTop; sm.uniforms.uSeams.value = figKind === 'woman' ? 1 : 0;
    sm.uniforms.uHem.value = looseNow() ? LOOSE.hem : legKind === 'long' ? 0.86 : 0.27;
    sm.uniforms.uBand.value = bandsOn && sleeveKind !== 'long' ? 1 : 0;
    // bare legs mean a skirt or a dress: a body with no shorts shape under it
    const shape = shapeNow();
    sm.uniforms.uSkirt.value = legKind === 'bare' ? 1 : 0;
    if (shape !== sm.shape) {
      const e = sm.bodySwap;
      sm.shape = shape; sm.bodies[shape] ??= smoothGeometry(shape);
      e.lo?.dispose(); e.lo = null; e.hi = sm.bodies[shape]; e.mkLo = () => smoothGeometry(shape, true);
      if (lodNow >= 1) e.lo = e.mkLo();
      sm.mesh.geometry = lodNow >= 1 ? e.lo : e.hi;
    }
    sm.mesh.visible = sm.skull.visible = sm.hairTop.visible = on;
    dressFace(on && faceKind === 'sculpted');
    if (on) {
      for (const [k, m] of Object.entries(parts)) if (!k.startsWith('hand')) m.visible = false;
      for (const m of [...Object.values(jointBalls), ...Object.values(stripes)]) m.visible = false;
    }
    if (on === sm.on) return;
    sm.on = on;
    for (const m of [shell, pelvis, neck, skull, nape, ears, nose, stubble]) m.visible = !on;
    collar.scale.set(on ? 0 : 1.1, on ? 0 : 1, on ? 0 : 0.9);
    back.material.visible = !on; matHairCap.visible = true;
    hairCap.material = matHairCap; hairCap.layers.set(on ? 31 : 0); // the old cap of hair stays in the tree, drawn by no camera
    head.scale.setScalar(on ? 1.15 : 1.24);
    mouth.position.set(0, on ? -0.02 : 0, on ? -0.003 : 0); // v0.22: the shaped head's nose is longer, so the mouth sits lower than on the ball head
    if (!on) { for (const [k, m] of Object.entries(parts)) if (!k.startsWith('hand')) m.visible = true; for (const m of Object.values(jointBalls)) m.visible = true; stubble.visible = (stubble.userData.level || 0) > 0 && detailOn && !beardMesh.visible; if (legKind !== undefined) setLegwear(legKind); }
    // hands and shoes change shape in place
    for (const h of sm.hands) {
      const e = detailSwap.find((d) => d.m === parts['hand' + h.s]);
      if (on) { sm.was ??= {}; sm.was[h.s] = { hi: e.hi, mkLo: e.mkLo }; reshape(e, h.geo, () => smoothGeometry('hand', true)); }
      else if (sm.was) reshape(e, sm.was[h.s].hi, sm.was[h.s].mkLo);
    }
    [shoeR, shoeL].forEach((sh, i) => {
      if (on) { sh.userData.was = [sh.geometry, sh.material]; sh.geometry = sm.shoes[i]; sh.material = sm.shoeMat; }
      else [sh.geometry, sh.material] = sh.userData.was;
      for (const c of sh.children) c.visible = !on;
    });
    applyBuild();
  }
  const _bm = new THREE.Matrix4();
  const _bh = new THREE.Vector3(), _bm0 = new THREE.Vector3(), _qh2 = new THREE.Quaternion();
  const _qt = new THREE.Quaternion(), _qu = new THREE.Quaternion(), _qf = new THREE.Quaternion(), _qd = new THREE.Quaternion(), _qh = new THREE.Quaternion(), _bd = new THREE.Vector3(), _bn = new THREE.Vector3();
  /** Point the skinned body's bones at the joints the IK just solved. */
  function poseSmooth() {
    const sm = smooth, flip = mirrorNow < 0, g = 0.35 + 0.65 * girthNow, h = heightNow;
    // the trunk's bones follow hips and torso, without the mirror (the mesh is the same on both sides; left and right joints swap instead)
    const trunk = (i, node, quat) => {
      _bm.copy(node.matrixWorld).multiply(_bt.makeScale(mirrorNow * g, 1, g));
      const b = sm.bones[i]; b.matrixWorld.copy(_bm);
      _bm.decompose(b.position, b.quaternion, b.scale); quat.copy(b.quaternion);
    };
    trunk(0, hips, _qh); trunk(1, torso, _qt);
    // `via`, when given, is the turn the shoulder bone has already made from the trunk: the limb goes on from there, so it never takes the long way round.
    const limb2 = (i, a, b, parentDelta, out, via = parentDelta) => {
      const bind = sm.binds[i].q;
      _bd.set(0, -1, 0).applyQuaternion(bind).applyQuaternion(via);              // where the limb would point if it only followed the turn so far
      _bn.subVectors(b, a); const len = _bn.length(); _bn.normalize();
      _qd.setFromUnitVectors(_bd, _bn).multiply(via);                            // that turn, then the swing onto the limb
      out.copy(_qd);
      _qd.multiply(bind);
      const bindLen = i === 2 || i === 4 ? BIND.upperArm : i === 3 || i === 5 ? BIND.foreArm : i === 6 || i === 8 ? BIND.thigh : BIND.shin;
      const o = sm.bones[i]; o.position.copy(a); o.quaternion.copy(_qd); o.scale.set(g * h, len / bindLen, g * h); o.matrixWorld.compose(o.position, o.quaternion, o.scale);
    };
    for (const [s, i] of [['R', 2], ['L', 4]]) {
      const j = joints['arm' + (flip ? (s === 'R' ? 'L' : 'R') : s)];
      // the shoulder bone: at the joint, half way between the bind pose (against the trunk) and where the upper arm now points. An arm raised
      // across the body points almost straight away from its bind pose, where "half way" has no answer of its own: it is taken forward and out.
      const n = s === 'R' ? 10 : 11, o = sm.bones[n], bind = sm.binds[n].q;
      _bd.set(0, -1, 0).applyQuaternion(bind);
      _bm0.set(s === 'R' ? -0.35 : 0.35, 0.1, 1).normalize().applyQuaternion(_qt);
      _bd.applyQuaternion(_qt); _bn.subVectors(j.b, j.a).normalize();
      const away = clamp01((-_bd.dot(_bn) - 0.2) / 0.8);
      _bh.addVectors(_bd, _bn).addScaledVector(_bm0, 1.2 * away).normalize();
      _qh2.setFromUnitVectors(_bd, _bh).multiply(_qt);
      o.position.copy(j.a); o.quaternion.copy(_qh2).multiply(bind); o.scale.set(g * h, h, g * h);
      o.matrixWorld.compose(o.position, o.quaternion, o.scale);
      limb2(i, j.a, j.b, _qt, _qu, _qh2);
      limb2(i + 1, j.b, j.c, _qu, _qf);
    }
    for (const [s, i] of [['R', 6], ['L', 8]]) {
      const j = joints['leg' + (flip ? (s === 'R' ? 'L' : 'R') : s)];
      limb2(i, j.a, j.b, _qh, _qu); limb2(i + 1, j.b, j.c, _qu, _qf);
    }
  }
  const _bt = new THREE.Matrix4();
  /** Show the parts of the build in use, over whatever `setSleeves` and `setLegwear` last chose. */
  function dressBuild() {
    const on = buildKind === 'athletic';
    if (smooth && buildKind !== 'smooth') dressSmooth(false);
    if (on && !athletic) athletic = makeAthletic();
    if (!athletic) { dressSmooth(buildKind === 'smooth'); return; }
    const a = athletic, shortSleeves = on && sleeveKind === 'short', shorts = on && legKind === 'shorts';
    for (const m of a.sleeves) m.visible = shortSleeves;
    for (const m of a.shorts) m.visible = shorts;
    if (shortSleeves) for (const k of ['upperArmR', 'upperArmL']) parts[k].material = matSkin;
    if (shorts) for (const k of ['thighR', 'thighL']) parts[k].material = matSkin;
    a.waist.visible = a.jaw.visible = on;
    pelvis.visible = !on; yoke.visible = !on; hem.visible = !on;
    sponsor.scale.z = on ? 1.05 : 1;   // the shaped chest stands a little prouder than the tapered one
    chest.geometry = on ? a.torsoGeo : a.classicGeo;
    chest.position.y = on ? 0 : 0.36;
    shoeR.geometry = on ? a.boots[0] : a.classicBoots[0]; shoeL.geometry = on ? a.boots[1] : a.classicBoots[1];
    hairCap.scale.set(on ? 1.06 : 1, on ? 1.13 : 1, on ? 1.07 : 1);
    for (const m of shoulderBalls) m.scale.setScalar(on ? 1.1 : 1);
    applyBuild();
    if (buildKind === 'smooth') dressSmooth(true);
  }

  // v7.2: hide or show the whole character. The limbs and shoes live in the scene, not under `root`, so hiding the root alone
  // left floating arms and legs behind (seen in the nets).
  // v8.6 shading: every figure material gets the soft light, and a faint contact shadow sits under the feet so players are grounded
  // even where the sun shadow falls away from them.
  const soften = (o) => { if (o.material && o.material.isMeshLambertMaterial && !o.material.userData.soft) addRim(o.material); };
  root.traverse(soften);
  for (const m of [...Object.values(parts), ...Object.values(jointBalls), ...Object.values(stripes), shoeR, shoeL]) { soften(m); m.traverse(soften); }
  {
    const blob = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 1.0).rotateX(-Math.PI / 2), contactMat());
    blob.position.y = 0.03; blob.renderOrder = 1; blob.userData.contact = true;
    root.add(blob);
  }
  // v0.13 level of detail, per figure (setCharacterDetail is the global quality tier; this is how many nodes a figure is).
  //  0 full (the default). 1 lite: no trim, hoops, plackets, cuffs, wristbands, shirt back, sponsor, pattern, collar, ears, nose, catchlights or
  //  turban (23 nodes fewer: 74 to 51). 2 minimal: also no face (eyes, brows, mouth, stubble), and the figure casts no shadow (8 more: 43). Elbows and
  //  knees stay (v0.27): without them a far figure's limbs break at the joint. Parts are taken out of the scene graph, so they cost nothing to update or draw; a level 0 call puts them back.
  const lodMore = [eyes, brows, mouth, stubble];
  const lodAll = [...lodFine.map((o) => ({ o, lvl: 1, parent: o.parent })), ...lodMore.map((o) => ({ o, lvl: 2, parent: o.parent }))];
  const lodShadow = [];
  root.traverse((o) => { if (o.isMesh && o.castShadow) lodShadow.push(o); });
  body.traverse((o) => { if (o.isMesh && o.castShadow) lodShadow.push(o); });
  let lodNow = 0;
  function setLod(level) {
    const lv = Math.max(0, Math.min(2, Math.round(Number(level) || 0)));
    if (lv === lodNow) return;
    lodNow = lv;
    for (const e of lodAll) { const hide = e.lvl <= lv; if (hide && e.o.parent) e.parent.remove(e.o); else if (!hide && !e.o.parent) e.parent.add(e.o); }
    for (const m of lodShadow) m.castShadow = lv < 2;
    for (const e of detailSwap) { if (lv >= 1 && !e.lo) e.lo = e.mkLo(); e.m.geometry = lv >= 1 ? e.lo : e.hi; } // v0.15: fewer sides on a lite figure
    for (const g of Object.values(gear.built)) for (const o of g.fine) o.visible = lv === 0;
  }

  let shown = true;
  function setVisible(on) {
    if (on === shown) return;
    shown = on; root.visible = on; body.visible = on;
  }

  /** Take the figure out of the scene and free what it owns (the shared contact-shadow material stays). */
  function dispose() {
    rigDetail.delete(setDetail); setLod(0); // put every part back so it is freed with the rest
    for (const e of detailSwap) { e.lo?.dispose(); e.ball?.dispose(); e.hi?.dispose(); }
    if (smooth) { smooth.mesh.skeleton.dispose(); smooth.shoeMat.dispose(); for (const g of [...Object.values(smooth.bodies), ...smooth.shoes, ...smooth.hands.map((h) => h.geo), ...Object.values(smooth.was || {}).map((w) => w.hi)]) g.dispose(); }
    if (sculpt) { sculpt.mat.dispose(); for (const g of Object.values(sculpt.made)) g.dispose(); sculpt.cap.traverse((o) => { o.geometry?.dispose(); }); for (const g of sculpt.was.geo) g?.dispose?.(); }
    if (gear.mats) for (const mt of Object.values(gear.mats)) if (mt !== matTrim) mt.dispose(); // some may never have been worn
    scene.remove(root, body);
    if (athletic) for (const g of [athletic.torsoGeo, athletic.classicGeo, ...athletic.boots, ...athletic.classicBoots]) g.dispose(); // the ones not on the figure just now
    for (const g of [root, body]) g.traverse((o) => {
      o.geometry?.dispose();
      for (const mt of [].concat(o.material || [])) if (mt !== _contactMat) { mt.map?.dispose(); mt.dispose(); }
    });
  }

  return { get bones() { return smooth?.on ? smooth.bones : null; }, dispose, body, root, hips, torso, head, update, setKit, setMirror, get mirrored() { return mirrorNow < 0; }, setFace, get face() { return faceNow; }, setVisible, setLod, get lod() { return lodNow; }, lengths: L, joints };
}
