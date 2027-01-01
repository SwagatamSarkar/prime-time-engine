// The figure rig builds and poses without a browser: a stub canvas stands in for the drawn textures.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

const ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => { t[k] = v; return true; } });
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };
const { createFigure, setCharacterDetail } = await import('../src/figure/rig.js');

const pose = () => ({ hipsY: 0.86, pitch: 0.4, yaw: 0.2, handR: new THREE.Vector3(-0.05, 0.8, 0.45), handL: new THREE.Vector3(0.05, 0.8, 0.45), footR: new THREE.Vector3(-0.2, 0, 0), footL: new THREE.Vector3(0.2, 0, 0), dt: 1 / 60 });
const finiteScene = (s) => { s.updateMatrixWorld(true); s.traverse((o) => assert.ok(o.matrixWorld.elements.every(Number.isFinite))); };

test('a figure is two groups in the scene and poses to finite numbers, even with bad input', () => {
  const scene = new THREE.Scene(), f = createFigure(scene);
  assert.equal(scene.children.length, 2);
  f.update(pose()); finiteScene(scene);
  f.update({ ...pose(), pitch: NaN, hipsY: Infinity, dt: NaN }); finiteScene(scene);
});

test('hands reach a target inside arm length', () => {
  const f = createFigure(new THREE.Scene()), p = pose();
  f.update(p);
  assert.ok(f.joints.armR.c.distanceTo(p.handR) < 0.02);
});

test('setVisible hides the limbs too, and dispose empties the scene', () => {
  const scene = new THREE.Scene(), f = createFigure(scene);
  f.setVisible(false);
  assert.ok(scene.children.every((c) => !c.visible));
  f.dispose();
  assert.equal(scene.children.length, 0);
});

test('legwear and a bare head (v0.12)', () => {
  const scene = new THREE.Scene(), f = createFigure(scene, { pants: 0x123456, skin: 0xabcdef });
  const body = scene.children.find((c) => c.children.length > 10 && !c.children.some((k) => k.userData?.contact));
  const isPants = (mt) => [].concat(mt || []).some((x) => x.color?.getHex?.() === 0x123456);
  const trousers = () => body.children.filter((m) => m.visible && isPants(m.material)).length;
  const long = trousers();
  f.setKit({ legwear: 'shorts' }); const shorts = trousers();
  f.setKit({ legwear: 'bare' }); const bare = trousers();
  f.setKit({ legwear: 'long' });
  assert.ok(long > shorts && shorts > bare, `${long} ${shorts} ${bare}`);
  assert.equal(trousers(), long);
  const cap = f.head.children.filter((c) => c.isGroup && c.visible && c.children.length > 1);
  f.setKit({ headwear: 'none' });
  assert.ok(f.head.children.filter((c) => c.isGroup && c.visible && c.children.length > 1).length < cap.length);
  const hairCap = () => f.head.children.find((c) => c.isMesh && c.geometry.type === 'SphereGeometry' && c.geometry.parameters.radius === 0.1305);
  assert.equal(hairCap().visible, true); // v0.12.1: a bare head shows its hair
  f.setKit({ headwear: 'cap' });
  assert.equal(hairCap().visible, false);
  assert.equal(f.head.children.filter((c) => c.isGroup && c.visible && c.children.length > 1).length, cap.length);
  f.update(pose()); finiteScene(scene);
});

test('setLod takes parts out of the scene graph and level 0 puts them back (v0.13)', () => {
  const scene = new THREE.Scene(), f = createFigure(scene, { skin: 0xabcdef });
  const nodes = () => { let n = 0; scene.traverse(() => n++); return n; };
  const meshes = () => { let n = 0; scene.traverse((o) => { if (o.isMesh && o.castShadow) n++; }); return n; };
  const full = nodes(), shadows = meshes();
  assert.equal(f.lod, 0);
  f.setLod(1); const lite = nodes();
  f.setLod(2); const min = nodes();
  assert.ok(full - lite >= 15, `lite ${full} -> ${lite}`);
  assert.ok(lite - min >= 8, `minimal ${lite} -> ${min}`);
  assert.equal(meshes(), 0); // minimal casts no shadow
  assert.equal(f.lod, 2);
  // a lite or minimal figure still poses, and its hands still reach
  const p = pose(); f.update(p); finiteScene(scene);
  assert.ok(f.joints.armR.c.distanceTo(p.handR) < 0.02);
  f.setKit({ shirt: 0x336699, legwear: 'shorts', headwear: 'none', wristbands: true }); f.setFace('joy'); f.update(p); finiteScene(scene);
  f.setLod(1); assert.equal(nodes(), lite); assert.ok(meshes() > 0 && meshes() <= shadows); // lite still casts a shadow
  f.setLod(0); assert.equal(nodes(), full); assert.equal(meshes(), shadows); // everything is back
  f.setLod(7); assert.equal(f.lod, 2); f.setLod(-3); assert.equal(f.lod, 0); f.setLod(NaN); assert.equal(f.lod, 0);
  f.setLod(2); f.dispose(); assert.equal(scene.children.length, 0);
});

test('close-up kit options: plain shirt, short sleeves, shorts end mid thigh (v0.14)', () => {
  const scene = new THREE.Scene(), f = createFigure(scene, { shirt: 0x112233, pants: 0x123456, skin: 0xabcdef });
  const visible = () => { let n = 0; scene.traverse((o) => { if (o.isMesh && o.visible) { let v = true; for (let p = o; p; p = p.parent) if (!p.visible) v = false; if (v) n++; } }); return n; };
  f.setKit({}); // the first setKit settles the hair cap under the headgear
  const full = visible();
  f.setKit({ shirtTrim: 'plain' });
  assert.equal(full - visible(), 4); // two hoops and two placket bars
  f.setKit({ shirtTrim: 'full' }); assert.equal(visible(), full);
  const arms = []; scene.traverse((o) => { if (o.isMesh && Array.isArray(o.material) === false && o.geometry.type === 'LatheGeometry') arms.push(o); });
  f.setKit({ sleeves: 'short', legwear: 'shorts' });
  const split = []; scene.traverse((o) => { if (o.isMesh && Array.isArray(o.material)) split.push(o); });
  assert.equal(split.length, 4); // two sleeves and two thighs have a shirt (or trouser) zone and a skin zone
  for (const m of split) { assert.equal(m.geometry.groups.length, 2); const g = m.geometry.groups; assert.equal(g[0].start + g[0].count, g[1].start); assert.equal(g[1].start + g[1].count, m.geometry.index.count); }
  f.setKit({ sleeves: 'half', legwear: 'long' });
  const left = []; scene.traverse((o) => { if (o.isMesh && Array.isArray(o.material)) left.push(o); });
  assert.equal(left.length, 0); // back to the defaults: whole-limb materials
  f.setKit({ sleeves: 'short', legwear: 'shorts', shirtTrim: 'plain' }); f.update(pose()); finiteScene(scene);
  f.dispose(); assert.equal(scene.children.length, 0);
});

test('hands: fist is opt-in, one mesh a hand, turned to the forearm; a lite figure has fewer triangles (v0.15)', () => {
  const scene = new THREE.Scene(), f = createFigure(scene, { skin: 0xabcdef });
  const tris = () => { let n = 0; scene.traverse((o) => { if (o.isMesh && o.visible) n += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; }); return n; };
  const nodes = () => { let n = 0; scene.traverse(() => n++); return n; };
  const p = pose(); f.setKit({}); f.update(p); // the first setKit settles the hair cap
  const base = tris(), baseNodes = nodes();
  assert.ok(f.body.children.length > 0);
  f.setKit({ hands: 'fist' }); f.update(p); finiteScene(scene);
  assert.equal(nodes(), baseNodes); // a hand is still one mesh
  assert.ok(tris() > base, 'the fist has more triangles than the ball');
  const hand = f.body.children.find((m) => m.geometry.type === 'BufferGeometry' && m.position.distanceTo(f.joints.armR.c) < 1e-6);
  assert.ok(hand, 'the right hand is the merged fist at the wrist');
  assert.ok(Math.abs(hand.quaternion.length() - 1) < 1e-6);
  f.setLod(1); f.update(p); const lite = tris(); finiteScene(scene);
  f.setLod(0); assert.ok(tris() > lite, 'lite has fewer triangles'); // fewer limb sides and ball segments
  f.setMirror(true); f.update(p); finiteScene(scene);
  f.setKit({ hands: 'ball' }); f.update(p); assert.equal(tris(), base + 0); // the ball is back (the knee fix changed no count)
  f.setLod(2); f.dispose(); assert.equal(scene.children.length, 0);
});

test('tied hair: three shapes of their own, kept on Low (v0.18)', () => {
  const f = createFigure(new THREE.Scene(), {});
  const nape = () => f.head.children.filter((c) => c.isMesh);
  const counts = {};
  for (const hairStyle of ['crop', 'long', 'ponytail', 'bun', 'braids']) { f.setKit({ hairStyle }); counts[hairStyle] = nape().reduce((n, c) => n + (c.visible ? c.geometry.attributes.position.count : 0), 0); }
  assert.equal(new Set(Object.values(counts)).size, 5, JSON.stringify(counts));
  setCharacterDetail(false);
  f.setKit({ hairStyle: 'crop' }); const low = nape().filter((c) => c.visible).length;
  f.setKit({ hairStyle: 'ponytail' }); assert.equal(nape().filter((c) => c.visible).length, low + 1);
  setCharacterDetail(true);
});

test('the smooth build is one skinned body that follows the joints, and switches back (v0.20)', () => {
  const scene = new THREE.Scene(), f = createFigure(scene, { skin: 0xabcdef });
  const p = pose(); f.setKit({ sleeves: 'short', legwear: 'shorts' }); f.update(p);
  const seen = () => { let n = 0; scene.traverse((o) => { let v = o.isMesh && o.visible && o.layers.test(new THREE.Layers()); for (let q = o.parent; q; q = q.parent) if (!q.visible) v = false; if (v) n++; }); return n; };
  const classic = seen();
  f.setKit({ build: 'smooth' }); f.update(p); finiteScene(scene);
  const skinned = f.body.children.find((m) => m.isSkinnedMesh);
  assert.ok(skinned && skinned.visible);
  assert.ok(seen() < classic, `${seen()} draws against ${classic}`);
  const { bones } = skinned.skeleton, at = (i) => new THREE.Vector3().setFromMatrixPosition(bones[i].matrixWorld);
  assert.ok(bones.every((b) => b.matrixWorld.elements.every(Number.isFinite)));
  assert.ok(at(2).distanceTo(f.joints.armR.a) < 1e-6 && at(3).distanceTo(f.joints.armR.b) < 1e-6 && at(9).distanceTo(f.joints.legL.b) < 1e-6);
  f.setMirror(true); f.update(p); assert.ok(at(2).distanceTo(f.joints.armL.a) < 1e-6); // the mesh is not mirrored: its joints swap
  assert.ok(bones[1].matrixWorld.determinant() > 0);
  f.setLod(2); f.update(p); finiteScene(scene); f.setLod(0);
  f.setMirror(false); f.setKit({ build: 'classic' }); f.update(p);
  assert.equal(skinned.visible, false); assert.equal(seen(), classic);
  f.setKit({ build: 'smooth' }); f.update(p); assert.equal(skinned.visible, true);
  f.setKit({ legwear: 'bare' }); const bare = skinned.geometry; f.update(p); finiteScene(scene);
  f.setKit({ legwear: 'shorts' }); assert.notEqual(skinned.geometry, bare); // a skirt goes over a body with no shorts shape
  f.dispose(); assert.equal(scene.children.length, 0);
});

test('the smooth body mesh is closed and its weights add up', async () => {
  const { smoothGeometry } = await import('../src/figure/body.js');
  for (const lite of [false, true]) {
    const g = smoothGeometry('body', lite), idx = g.index.array, edges = new Map();
    for (let i = 0; i < idx.length; i += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { const u = idx[i + a], v = idx[i + b]; const k = u < v ? `${u},${v}` : `${v},${u}`; edges.set(k, (edges.get(k) || 0) + (u < v ? 1 : -1)); }
    assert.equal([...edges.values()].filter((n) => n !== 0).length, 0, 'every edge is met once from each side');
    const w = g.attributes.skinWeight;
    for (let i = 0; i < w.count; i++) assert.ok(Math.abs(w.getX(i) + w.getY(i) + w.getZ(i) + w.getW(i) - 1) < 1e-5);
  }
});

test('v0.21: the two builds and their clothes are closed meshes with the same joints; a replay moves the smooth body', async () => {
  const { smoothGeometry, bodyPart } = await import('../src/figure/body.js'), { collectNodes, frameSize, capture, apply } = await import('../src/camera/replayrig.js');
  for (const part of [bodyPart('man', false, false), bodyPart('woman', true, true), bodyPart('woman', true, false)]) {
    const g = smoothGeometry(part, true), idx = g.index.array, edges = new Map();
    for (let i = 0; i < idx.length; i += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { const u = idx[i + a], v = idx[i + b]; const k = u < v ? `${u},${v}` : `${v},${u}`; edges.set(k, (edges.get(k) || 0) + (u < v ? 1 : -1)); }
    assert.equal([...edges.values()].filter((n) => n !== 0).length, 0, part);
  }
  const width = (part, y) => { const p = smoothGeometry(part, true).attributes.position; let w = 0; for (let i = 0; i < p.count; i++) if (Math.abs(p.getY(i) - y) < 0.03 && Math.abs(p.getX(i)) < 0.19) w = Math.max(w, Math.abs(p.getX(i))); return w; };
  assert.ok(width('man', 0.24) > width('womanSkirtTank', 0.24) + 0.015, 'a waist');
  const scene = new THREE.Scene(), f = createFigure(scene, {}); f.setKit({ build: 'smooth', figure: 'woman', sleeves: 'none', legwear: 'bare', design: 3, neck: 'scoop', socks: 'ankle' });
  const p = pose(); f.update(p); const nodes = collectNodes([scene]), a = new Float32Array(frameSize(nodes)); capture(nodes, a);
  const hand = () => { scene.updateMatrixWorld(true); return new THREE.Vector3().setFromMatrixPosition(f.bones[3].matrixWorld); }, was = hand();
  f.root.position.x = 2; f.update({ ...p, shoeR: { pitch: 0.6, yaw: 0.3 }, shoeL: { pitch: -0.3, yaw: 0 } }); finiteScene(scene); assert.ok(hand().distanceTo(was) > 1.5);
  apply(nodes, a); assert.ok(hand().distanceTo(was) < 1e-4, 'the recorded pose comes back');
  f.dispose();
});

test("v0.22: fit 'loose' is a closed body of its own, wider in the shirt and the lower leg, and only in long trousers", async () => {
  const { smoothGeometry, bodyPart, LOOSE } = await import('../src/figure/body.js');
  for (const fig of ['any', 'man', 'woman']) {
    const g = smoothGeometry(bodyPart(fig, false, false, true), true), idx = g.index.array, edges = new Map();
    for (let i = 0; i < idx.length; i += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { const u = idx[i + a], v = idx[i + b]; const k = u < v ? `${u},${v}` : `${v},${u}`; edges.set(k, (edges.get(k) || 0) + (u < v ? 1 : -1)); }
    assert.equal([...edges.values()].filter((n) => n !== 0).length, 0, fig);
  }
  const reach = (part, y) => { const p = smoothGeometry(part, true).attributes.position; let w = 0; for (let i = 0; i < p.count; i++) if (Math.abs(p.getY(i) - y) < 0.03 && Math.abs(p.getX(i)) < 0.25) w = Math.max(w, Math.abs(p.getX(i))); return w; };
  assert.ok(reach('manLoose', -0.8) > reach('man', -0.8) + 0.012, 'a trouser leg, not a calf'); assert.ok(reach('manLoose', 0.2) > reach('man', 0.2), 'the shirt hangs clear of the waist');
  const scene = new THREE.Scene(), f = createFigure(scene, {}); f.setKit({ build: 'smooth', figure: 'man', sleeves: 'short', legwear: 'long' });
  const skin = f.body.children.find((m) => m.isSkinnedMesh), fitted = skin.geometry; f.update(pose());
  f.setKit({ fit: 'loose' }); assert.notEqual(skin.geometry, fitted); f.update(pose()); finiteScene(scene);
  f.setKit({ legwear: 'shorts' }); assert.equal(skin.geometry, fitted, 'shorts have no loose body'); f.setKit({ legwear: 'long' }); assert.notEqual(skin.geometry, fitted);
  assert.ok(LOOSE.sleeve > 0.19); f.dispose(); assert.equal(scene.children.length, 0);
});

test("v0.22: face 'sculpted' is a closed head with a painted face; expressions ease, eyes blink, and 'classic' comes back", async () => {
  const { smoothGeometry } = await import('../src/figure/body.js');
  for (const part of ['face', 'faceWoman']) {
    const idx = smoothGeometry(part).index.array, edges = new Map();
    for (let i = 0; i < idx.length; i += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { const u = idx[i + a], v = idx[i + b]; const k = u < v ? `${u},${v}` : `${v},${u}`; edges.set(k, (edges.get(k) || 0) + (u < v ? 1 : -1)); }
    assert.equal([...edges.values()].filter((n) => n !== 0).length, 0, part);
    assert.ok(idx.length / 3 < 9000, `${part} ${idx.length / 3} triangles`);
  }
  const scene = new THREE.Scene(), f = createFigure(scene, {}), seen = () => { let n = 0; scene.traverse((o) => { let v = o.isMesh && o.visible && o.layers.test(new THREE.Layers()); for (let q = o.parent; q; q = q.parent) if (!q.visible) v = false; if (v) n++; }); return n; };
  f.setKit({ build: 'smooth', figure: 'man', hairStyle: 'ponytail' }); f.update(pose()); const old = seen();
  f.setKit({ face: 'sculpted' }); f.update(pose()); assert.ok(seen() < old, `${seen()} draws against ${old}`);
  let u = null; f.head.traverse((o) => { if (o.material?.customProgramCacheKey?.() === 'smooth-face-1') u = o.material; }); assert.ok(u);
  const sh = { uniforms: {}, vertexShader: '', fragmentShader: '' }; u.onBeforeCompile(sh);
  f.setFace('joy'); f.update(pose()); const first = sh.uniforms.uSmile.value; let shut = 1;
  for (let i = 0; i < 300; i++) { f.update(pose()); shut = Math.min(shut, sh.uniforms.uLid.value); }
  assert.ok(first > 0.12 && first < 0.5 && sh.uniforms.uSmile.value > 0.98, 'eases to a grin'); assert.ok(shut < 0.3, 'a blink in five seconds');
  f.setLod(1); f.update(pose()); f.setKit({ figure: 'woman' }); f.setLod(0); f.update(pose()); finiteScene(scene);
  f.setKit({ face: 'classic' }); f.update(pose()); assert.equal(seen(), old);
  f.setKit({ face: 'sculpted' }); f.dispose(); assert.equal(scene.children.length, 0);
});

test('pads, gloves and a helmet are opt-in, follow the joints and free cleanly (v0.24)', () => {
  const scene = new THREE.Scene(), f = createFigure(scene);
  const count = () => { let n = 0; scene.traverse(() => n++); return n; };
  const before = count();
  f.setKit({ shirt: 0x112233 }); assert.equal(count(), before); // nothing is built unless asked
  f.setKit({ build: 'smooth' });
  const smooth = count();
  f.setKit({ pads: true, gloves: 'batting', headwear: 'helmet', helmetColor: 0x224488 });
  assert.ok(count() > smooth);
  const p = pose(); f.update(p); finiteScene(scene);
  const near = (v) => { let hit = false; f.body.children.forEach((c) => { if (c.isGroup && c.visible && c.position.distanceTo(v) < 0.01) hit = true; }); return hit; };
  assert.ok(near(f.joints.armR.c) && near(f.joints.armL.c)); // a glove on each hand
  assert.ok(near(f.joints.legR.b.clone().add(f.joints.legR.c).multiplyScalar(0.5))); // a pad on the shin
  const all = count();
  f.setKit({ gloves: 'keeper' }); f.setKit({ gloves: 'batting' }); f.setKit({ gloves: 'keeper' }); f.setKit({ gloves: 'batting' });
  const both = count(); f.setKit({ gloves: 'keeper' }); assert.equal(count(), both); assert.ok(both > all); // built once each
  f.setMirror(true); f.setKit({ height: 1.05, girth: 1.1 }); f.setLod(1); f.update(p); finiteScene(scene); f.setLod(0);
  f.setKit({ pads: false, gloves: 'none', headwear: 'cap' });
  assert.ok(f.body.children.filter((c) => c.isGroup).every((c) => !c.visible));
  f.dispose(); assert.equal(scene.children.length, 0);
});

test('v0.25: the sporting frames have bodies and faces of their own, and the classic ones come back', () => {
  const scene = new THREE.Scene(), f = createFigure(scene, {});
  const shapes = () => { const out = []; scene.traverse((o) => { if (o.isMesh && o.visible) out.push(o.geometry.attributes.position.count); }); return out.sort((a, b) => a - b).join(); };
  const wear = (figure) => { f.setKit({ build: 'smooth', face: 'sculpted', figure }); f.update(pose()); finiteScene(scene); return shapes(); };
  const woman = wear('woman'), man = wear('man'), athlete = wear('athlete'), athleteMan = wear('athleteMan');
  assert.equal(new Set([woman, man, athlete, athleteMan]).size, 4);
  assert.equal(wear('woman'), woman);
  assert.equal(wear('man'), man);
});

test('v0.27: an arm swept across the body turns its shoulder smoothly, and a lite hand is not a ball', () => {
  const scene = new THREE.Scene(), f = createFigure(scene, {});
  f.setKit({ build: 'smooth', hands: 'fist' });
  const p = { ...pose(), pitch: 0, yaw: 0 }, S = 0.213;
  let last = null, worst = 0;
  // the left hand goes from down and out (the bind pose) up across the body, through straight opposite to it
  for (let i = 0; i <= 120; i++) {
    const a = 0.7 + (i / 120) * Math.PI * 1.25;
    p.handL.set(S + Math.sin(a) * 0.7, 1.45 - Math.cos(a) * 0.7, 0.02);
    f.update(p);
    const q = f.bones[11].quaternion.clone();
    if (last) worst = Math.max(worst, q.angleTo(last));
    last = q;
  }
  assert.ok(worst < 0.15, `the shoulder jumped ${worst.toFixed(2)} rad in one step`);
  const hand = () => f.body.children.find((c) => c.isMesh && c.geometry.attributes.position.count > 300 && c.position.distanceTo(f.joints.armL.c) < 1e-3);
  f.setLod(1); f.update(p);
  assert.ok(hand(), 'the lite hand is still a meshed hand');
  assert.notEqual(hand().geometry.type, 'SphereGeometry');
  f.setLod(0); f.dispose();
});
