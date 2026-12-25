// v8.10 post-processing: HDR scene -> light bloom -> grade (contrast, saturation, vignette) -> tone map + sRGB (OutputPass).
// Pure look, no sim. `?flat` and V8OFF=post turn it off; the Low tier skips it.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { FXAAPass } from 'three/examples/jsm/postprocessing/FXAAPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

/** Bloom and grade numbers per time of day (v9.6: `split` is the strength of the High-only split-tone, 0 on every other tier): bloom threshold is in linear light (floodlights and the sun glint only). */
export const POST_LOOK = {
  day:   { threshold: 1.05, strength: 0.16, radius: 0.55, contrast: 1.06, saturation: 1.10, vignette: 0.26, split: 0.5 },
  dusk:  { threshold: 0.85, strength: 0.30, radius: 0.65, contrast: 1.07, saturation: 1.12, vignette: 0.32, split: 0.9 },
  night: { threshold: 0.70, strength: 0.42, radius: 0.70, contrast: 1.08, saturation: 1.06, vignette: 0.38, split: 0.8 },
};

// The post chain draws at most this many pixels per CSS pixel: a retina screen at 2x would cost 4x the fill for a soft effect.
const POST_MAX_RATIO = 1.0; // v8.10 perf step 1 (was 1.5); UnrealBloomPass already starts its mips at half this size

const GRADE = {
  uniforms: { tDiffuse: { value: null }, contrast: { value: 1.05 }, saturation: { value: 1.08 }, vignette: { value: 0.3 }, split: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float contrast; uniform float saturation; uniform float vignette; uniform float split; varying vec2 vUv;
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
      c.rgb = mix(vec3(l), c.rgb, saturation);
      c.rgb = (c.rgb - 0.18) * contrast + 0.18;           // contrast about mid grey (linear)
      // v9.6 High only: split-tone (cool shadows, warm highlights), in linear light so it stays subtle
      c.rgb += split * ((1.0 - smoothstep(0.02, 0.35, l)) * vec3(-0.006, 0.001, 0.010) + smoothstep(0.35, 1.2, l) * vec3(0.026, 0.010, -0.018));
      vec2 d = vUv - 0.5; float v = smoothstep(0.35, 0.95, length(d * vec2(1.0, 0.85)) * 1.25);
      c.rgb *= 1.0 - vignette * v;
      gl_FragColor = vec4(max(c.rgb, 0.0), c.a);
    }`,
};

// v9.6 High + Broadcast only: a light depth of field. Only what is far behind the play (the top of the stands, the skyline) softens, so the
// players, the ball and the boundary fielders stay sharp. `uFrom`/`uTo` are metres from the camera (set every frame from the camera's distance to the pitch); `uMax` is the biggest blur in pixels.
const DOF = {
  uniforms: { tDiffuse: { value: null }, tDepth: { value: null }, uNear: { value: 0.1 }, uFar: { value: 1000 }, uFrom: { value: 85 }, uTo: { value: 200 }, uMax: { value: 3.5 }, uTexel: { value: new THREE.Vector2(1 / 1280, 1 / 720) } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform sampler2D tDepth; uniform float uNear; uniform float uFar; uniform float uFrom; uniform float uTo; uniform float uMax; uniform vec2 uTexel; varying vec2 vUv;
    float dist(vec2 uv){ float z = texture2D(tDepth, uv).x * 2.0 - 1.0; return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear)); }
    float coc(vec2 uv){ return smoothstep(uFrom, uTo, dist(uv)); }
    void main(){
      float c0 = coc(vUv);
      vec4 base = texture2D(tDiffuse, vUv);
      if (c0 < 0.02) { gl_FragColor = base; return; }
      vec3 acc = base.rgb; float wsum = 1.0;
      for (int i = 0; i < 8; i++) {
        float a = float(i) * 2.399963, r = sqrt((float(i) + 0.5) / 8.0) * c0 * uMax;
        vec2 uv = vUv + vec2(cos(a), sin(a)) * r * uTexel;
        float w = 0.15 + coc(uv);                       // a sharp neighbour (a player in front of the stand) barely bleeds into the blur
        acc += texture2D(tDiffuse, uv).rgb * w; wsum += w;
      }
      gl_FragColor = vec4(acc / wsum, base.a);
    }`,
};
class DofPass extends ShaderPass {
  constructor() { super(DOF); this.enabled = false; }
  render(renderer, writeBuffer, readBuffer, deltaTime, maskActive) {
    if (!readBuffer.depthTexture) return;
    this.uniforms.tDepth.value = readBuffer.depthTexture;
    this.uniforms.uTexel.value.set(1 / readBuffer.width, 1 / readBuffer.height);
    super.render(renderer, writeBuffer, readBuffer, deltaTime, maskActive);
  }
}

/** `maxRatio`: the most pixels per CSS pixel the chain draws (default 1; a game whose top tier renders sharper than that passes more, or its image goes soft).
 *  `samples`: MSAA samples of the HDR buffers (default 4; the biggest cost on a Retina screen). `fxaa`: smooth edges in one cheap last pass instead. */
export function createPost(renderer, scene, camera, { maxRatio = POST_MAX_RATIO, samples = 4, fxaa = false } = {}) {
  const size = renderer.getSize(new THREE.Vector2());
  const target = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples });
  const composer = new EffectComposer(renderer, target);
  composer.setPixelRatio(Math.min(renderer.getPixelRatio(), maxRatio));
  composer.setSize(size.x, size.y);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), 0.2, 0.6, 1.0);
  composer.addPass(bloom);
  const dof = new DofPass();
  composer.addPass(dof);
  const grade = new ShaderPass(GRADE);
  composer.addPass(grade);
  composer.addPass(new OutputPass());
  if (fxaa) composer.addPass(new FXAAPass()); // last: it reads display colours
  let on = true, finish = false, look = [POST_LOOK.day, POST_LOOK.day, 0];
  // v9.6 screen finish (High tier on a desktop): the split-tone and, for the Broadcast camera, the depth of field. The depth buffer is only
  // attached while it is wanted (a depth texture costs a resolve each frame), and both composer buffers get one because they swap.
  const buffers = [composer.renderTarget1, composer.renderTarget2];
  const attachDepth = (want) => {
    for (const rt of buffers) {
      if (want === !!rt.depthTexture) continue;
      rt.dispose(); // forces the framebuffer to be rebuilt with (or without) the depth texture
      if (want) { const d = new THREE.DepthTexture(rt.width, rt.height); d.type = THREE.UnsignedIntType; rt.depthTexture = d; } else { rt.depthTexture.dispose(); rt.depthTexture = null; }
    }
  };
  return {
    get on() { return on; },
    setOn(v) { on = !!v; },
    setSize(w, h) { composer.setPixelRatio(Math.min(renderer.getPixelRatio(), maxRatio)); composer.setSize(w, h); },
    /** Called every frame. `fin`: the High-only finish (split-tone). `dofWanted`: the depth of field is allowed (Broadcast camera setting, not switched off):
     *  only then is a depth buffer attached, since a depth texture costs a resolve every frame. `dofNow`: draw it this frame (a replay shows Broadcast even on Classic). */
    setFinish(fin, dofWanted, dofNow = dofWanted) {
      fin = !!fin; const wantDepth = fin && !!dofWanted;
      if (fin !== finish) { finish = fin; grade.uniforms.split.value = fin ? this._split() : 0; }
      if (wantDepth !== !!buffers[0].depthTexture) attachDepth(wantDepth);
      dof.enabled = wantDepth && !!dofNow;
      if (dof.enabled) {
        // the blur starts past the boundary however far back the camera is (a wide six shot is 100 m+ from everything): d + 75 m clears the rope,
        // so the players, the ball and the boundary fielders stay sharp and only the stands' top rows and the skyline soften
        const d = camera.position.length();
        dof.uniforms.uNear.value = camera.near; dof.uniforms.uFar.value = camera.far; dof.uniforms.uFrom.value = d + 75; dof.uniforms.uTo.value = d + 190;
      }
    },
    _split() { const [A, B, t] = look; return A.split + (B.split - A.split) * t; },
    get finish() { return finish; },
    get dofOn() { return dof.enabled; },
    setLook(name, name2 = name, t = 0) {
      const A = POST_LOOK[name] || POST_LOOK.day, B = POST_LOOK[name2] || POST_LOOK.day, L = {};
      for (const k of Object.keys(A)) L[k] = A[k] + (B[k] - A[k]) * t;
      look = [A, B, t];
      bloom.threshold = L.threshold; bloom.strength = L.strength; bloom.radius = L.radius;
      grade.uniforms.contrast.value = L.contrast; grade.uniforms.saturation.value = L.saturation; grade.uniforms.vignette.value = L.vignette; grade.uniforms.split.value = finish ? L.split : 0;
    },
    render(dt) { composer.render(dt); },
  };
}

/** A small sky-colour environment map (top, horizon, ground), for reflections on glossy things. Regenerated when the time of day changes. */
export function makeSkyEnv(renderer, { top, horizon, ground }) {
  const s = new THREE.Scene();
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { top: { value: new THREE.Color(top) }, hor: { value: new THREE.Color(horizon) }, gnd: { value: new THREE.Color(ground) } },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 top; uniform vec3 hor; uniform vec3 gnd; varying vec3 vP; void main(){ float y = normalize(vP).y; vec3 c = y > 0.0 ? mix(hor, top, pow(y, 0.5)) : mix(hor, gnd, pow(-y, 0.4)); gl_FragColor = vec4(c, 1.0); }',
  });
  s.add(new THREE.Mesh(new THREE.SphereGeometry(50, 24, 12), m));
  const pm = new THREE.PMREMGenerator(renderer);
  const rt = pm.fromScene(s, 0.04);
  pm.dispose(); m.dispose(); s.children[0].geometry.dispose();
  return rt;
}
