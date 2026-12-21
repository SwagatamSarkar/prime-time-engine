// v8.10 turf: code-made grass and pitch textures (no files). A grass tile (colour + normal map) and a pitch strip (colour + normal map).
// The height field -> normal conversion is pure (tested); canvas drawing needs a browser.

/** Seeded 0..1 generator (LCG), so every ground gets the same turf. */
export function lcg(seed = 1) { let s = seed >>> 0 || 1; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }

/** Tangent-space normal map bytes (RGBA, Uint8ClampedArray) from a size*size height field, wrapping at the edges so it tiles. */
export function heightToNormal(h, size, strength = 2) {
  const out = new Uint8ClampedArray(size * size * 4);
  const at = (x, y) => h[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = (at(x + 1, y) - at(x - 1, y)) * strength, dy = (at(x, y + 1) - at(x, y - 1)) * strength;
    const l = Math.hypot(dx, dy, 1), i = (y * size + x) * 4;
    out[i] = Math.round((-dx / l * 0.5 + 0.5) * 255); out[i + 1] = Math.round((dy / l * 0.5 + 0.5) * 255); out[i + 2] = Math.round((1 / l * 0.5 + 0.5) * 255); out[i + 3] = 255;
  }
  return out;
}

function toTexture(THREE, canvas, srgb) {
  const t = new THREE.CanvasTexture(canvas);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}
function normalCanvas(h, size, strength) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'), img = g.createImageData(size, size);
  img.data.set(heightToNormal(h, size, strength)); g.putImageData(img, 0, 0);
  return c;
}

/** A tileable grass tile: `map` is a near-white tint with blade-scale light and dark flecks (multiplied by the material colour), `normalMap` the blades. */
export function makeGrass(THREE, { size = 512, seed = 3 } = {}) {
  const r = lcg(seed), c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'); g.fillStyle = '#e4e4e4'; g.fillRect(0, 0, size, size);
  const h = new Float32Array(size * size);
  const stamp = (x, y, len, ang, w, shade) => { // one blade: a short stroke, drawn again over the wrap so the tile joins
    for (const ox of [-size, 0, size]) for (const oy of [-size, 0, size]) {
      const px = x + ox, py = y + oy; if (px < -len || px > size + len || py < -len || py > size + len) continue;
      g.strokeStyle = `rgba(${shade},${shade},${shade},0.35)`; g.lineWidth = w; g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(ang) * len, py + Math.sin(ang) * len); g.stroke();
    }
  };
  for (let i = 0; i < 9000; i++) {
    const x = r() * size, y = r() * size, len = 5 + r() * 9, ang = -Math.PI / 2 + (r() - 0.5) * 1.1, light = r() < 0.5;
    stamp(x, y, len, ang, 1 + r() * 0.8, light ? 255 : 150);
    // height: a small ridge along the blade
    const sx = Math.cos(ang), sy = Math.sin(ang), amp = light ? 1 : 0.55;
    for (let k = 0; k < len; k += 1) {
      const px = Math.round(x + sx * k), py = Math.round(y + sy * k);
      h[(((py % size) + size) % size) * size + (((px % size) + size) % size)] += amp * (1 - k / len * 0.4);
    }
  }
  return { map: toTexture(THREE, c, true), normalMap: toTexture(THREE, normalCanvas(h, size, 0.9), false) };
}

/** The pitch strip (3.05 m x 22 m, v across the length): hard clay with scuffs, bare ends with a little grass at the edges, a fine grain. */
export function makePitch(THREE, { w = 256, h = 1024, seed = 5 } = {}) {
  const r = lcg(seed), c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'), ht = new Float32Array(w * h);
  const base = g.createLinearGradient(0, 0, 0, h); base.addColorStop(0, '#c4a974'); base.addColorStop(0.5, '#cdb683'); base.addColorStop(1, '#c4a974');
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 2200; i++) { // a fine grain, lighter and darker clay
    const x = r() * w, y = r() * h, a = 0.05 + r() * 0.08; g.fillStyle = r() < 0.5 ? `rgba(255,240,200,${a})` : `rgba(110,80,40,${a})`;
    g.fillRect(x, y, 1 + r() * 3, 1 + r() * 5);
  }
  for (let i = 0; i < 22; i++) { // long roller scuffs
    const x = r() * w, y = r() * h; g.fillStyle = `rgba(150,115,70,${0.04 + r() * 0.05})`; g.fillRect(x, y, 4 + r() * 18, 60 + r() * 220);
  }
  for (const end of [0, 1]) { // grass creeping in at the edges and the far ends
    for (let i = 0; i < 160; i++) {
      const edge = r() < 0.5 ? 0 : 1, x = edge ? w - r() * 12 : r() * 12, y = end ? h - r() * 70 : r() * 70;
      g.fillStyle = `rgba(${70 + r() * 30},${110 + r() * 30},${50},${0.35 + r() * 0.3})`; g.fillRect(x, y, 2 + r() * 4, 2 + r() * 8);
    }
  }
  // fine height noise so the clay catches the sun
  for (let i = 0; i < w * h; i++) ht[i] = r() * 0.6;
  for (let i = 0; i < 900; i++) { const x = (r() * w) | 0, y = (r() * h) | 0; for (let k = 0; k < 6; k++) ht[((y + k) % h) * w + x] += 0.8; }
  const nc = document.createElement('canvas'); nc.width = w; nc.height = h;
  const ng = nc.getContext('2d'), img = ng.createImageData(w, h);
  // heightToNormal expects a square field: run it row-block wise on a w x w wrap by tiling, then stretch the height by simple copies
  const sq = new Float32Array(w * w), out = new Uint8ClampedArray(w * h * 4);
  for (let by = 0; by < h / w; by++) {
    for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) sq[y * w + x] = ht[(by * w + y) * w + x];
    out.set(heightToNormal(sq, w, 1.2), by * w * w * 4);
  }
  img.data.set(out); ng.putImageData(img, 0, 0);
  const mk = (cv, srgb) => { const t = new THREE.CanvasTexture(cv); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  return { map: mk(c, true), normalMap: mk(nc, false) };
}
