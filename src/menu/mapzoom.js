// v8.4: the "fly down to the ground" overlay. A flat map starts on a continent view, closes in on the country and then on the
// city, where a pin drops. Visual only (wall-clock animation in the menu; the sim never runs here). Any key or click skips it.
// The camera and the outlines are in src/menu/worldmap.js.
import { dual, pick } from '../core/hints.js';
import { CONTINENTS, COUNTRIES, MAP_SECONDS, mapView, project } from './worldmap.js';

let styled = false;
function addStyle() {
  if (styled) return;
  styled = true;
  const st = document.createElement('style');
  st.textContent = `#mz{position:fixed;inset:0;z-index:140;display:none;align-items:center;justify-content:center;background:rgba(4,8,16,.86);backdrop-filter:blur(5px);cursor:pointer}
    #mz.open{display:flex}#mz canvas{width:min(960px,94vw);aspect-ratio:16/9;border-radius:16px;box-shadow:0 20px 60px rgba(0,0,0,.6);border:1px solid rgba(255,255,255,.12)}
    #mz .mz-skip{position:absolute;bottom:18px;left:0;right:0;text-align:center;color:#fff;opacity:.55;font:500 12px system-ui,sans-serif}`;
  document.head.appendChild(st);
}

function ring(ctx, cam, w, h, pts) {
  pts.forEach(([lo, la], i) => { const [x, y] = project(cam, w, h, lo, la); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
  ctx.closePath();
}

// a little blob around a point, for countries that are too small to have an outline
function blob(ctx, cam, w, h, lon, lat, rDeg) {
  const [x, y] = project(cam, w, h, lon, lat), r = Math.max(2.5, rDeg * (w / cam.deg));
  ctx.beginPath(); ctx.ellipse(x, y, r * 1.4, r, -0.3, 0, Math.PI * 2);
}

/** Draw one frame of the map for `venue` at progress t (0..1). `venues` is the game's list (every ground in the country is a dot) and `continentOf` names the continent. */
export function drawMapFrame(ctx, w, h, venue, t, venues, continentOf) {
  const cam = mapView(venue, t, w / h);
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#0d2b4a'); g.addColorStop(1, '#123a5e');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  // graticule: lines every 10 degrees, every 2 when close in
  const step = cam.deg > 60 ? 10 : cam.deg > 14 ? 5 : cam.deg > 6 ? 1 : 0.5;
  ctx.strokeStyle = 'rgba(255,255,255,0.07)'; ctx.lineWidth = 1; ctx.beginPath();
  const half = cam.deg / 2, halfV = half * h / w;
  for (let lo = Math.floor((cam.lon - half) / step) * step; lo <= cam.lon + half; lo += step) { const [x] = project(cam, w, h, lo, 0); ctx.moveTo(x, 0); ctx.lineTo(x, h); }
  for (let la = Math.floor((cam.lat - halfV) / step) * step; la <= cam.lat + halfV; la += step) { const [, y] = project(cam, w, h, 0, la); ctx.moveTo(0, y); ctx.lineTo(w, y); }
  ctx.stroke();
  // land
  ctx.fillStyle = '#2b4f45'; ctx.strokeStyle = 'rgba(190,230,210,0.35)'; ctx.lineWidth = 1;
  for (const pts of Object.values(CONTINENTS)) { ctx.beginPath(); ring(ctx, cam, w, h, pts); ctx.fill(); ctx.stroke(); }
  // the country, lit once the camera has settled on it
  const lit = cam.stage === 'world' ? 0.25 : 1;
  if (COUNTRIES[venue.country]) { ctx.fillStyle = '#2b4f45'; for (const pts of COUNTRIES[venue.country]) { ctx.beginPath(); ring(ctx, cam, w, h, pts); ctx.fill(); } } // solid land under the glow, so a coarse coast never shows sea through it
  ctx.fillStyle = `rgba(120,230,160,${0.16 + 0.22 * lit})`; ctx.strokeStyle = `rgba(150,255,190,${0.35 + 0.5 * lit})`; ctx.lineWidth = 1.8;
  const rings = COUNTRIES[venue.country];
  if (rings) for (const pts of rings) { ctx.beginPath(); ring(ctx, cam, w, h, pts); ctx.fill(); ctx.stroke(); }
  for (const v of venues) if (v.country === venue.country) { // every ground in this country is a dot; small islands get a blob
    if (!rings) { ctx.fillStyle = 'rgba(120,230,160,0.35)'; blob(ctx, cam, w, h, v.geo[1], v.geo[0], 0.45); ctx.fill(); }
    if (v.id === venue.id) continue;
    const [x, y] = project(cam, w, h, v.geo[1], v.geo[0]);
    if (cam.deg < 40) { ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.beginPath(); ctx.arc(x, y, 3, 0, 7); ctx.fill(); }
    if (cam.deg < 14) { ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.font = '500 12px system-ui,sans-serif'; ctx.fillText(v.city, x + 7, y + 4); }
  }
  // city lights: a seeded scatter around the pin that fades in as the camera arrives
  if (cam.stage === 'city' || cam.label > 0) {
    let a = 0; for (const c of venue.id) a = (a * 31 + c.charCodeAt(0)) >>> 0;
    const rnd = () => { a = (a + 0x6d2b79f5) >>> 0; let x = Math.imul(a ^ (a >>> 15), 1 | a); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
    const [cx, cy] = project(cam, w, h, venue.geo[1], venue.geo[0]);
    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, 150); glow.addColorStop(0, `rgba(255,214,90,${0.28 * cam.label})`); glow.addColorStop(1, 'rgba(255,214,90,0)');
    ctx.fillStyle = glow; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) { const r = 12 + 130 * Math.pow(rnd(), 1.6), an = rnd() * 6.283; ctx.fillStyle = `rgba(255,226,150,${(0.55 * (1 - r / 150) + 0.1) * cam.label})`; ctx.fillRect(cx + Math.cos(an) * r * 1.3, cy + Math.sin(an) * r * 0.8, 2, 2); }
  }
  // the pin
  const [px, py] = project(cam, w, h, venue.geo[1], venue.geo[0]);
  const ping = (performance.now() % 1400) / 1400;
  ctx.strokeStyle = `rgba(255,214,90,${(1 - ping) * 0.8})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(px, py, 6 + ping * 26, 0, 7); ctx.stroke();
  ctx.fillStyle = '#ffd65a'; ctx.beginPath(); ctx.arc(px, py - (1 - cam.pin) * 30, 7 * (0.4 + 0.6 * cam.pin), 0, 7); ctx.fill();
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
  // captions
  ctx.textAlign = 'left';
  const cap = (txt, x, y, size, a, weight = 700) => { ctx.fillStyle = `rgba(255,255,255,${a})`; ctx.font = `${weight} ${size}px system-ui,sans-serif`; ctx.fillText(txt, x, y); };
  cap(continentOf(venue).toUpperCase(), 28, 40, 13, cam.stage === 'world' ? 0.8 : 0.35, 600);
  if (cam.stage !== 'world') cap(venue.country, 28, 74, 30, 0.95);
  cap(venue.city, 28, h - 52, 34, cam.label);
  cap(venue.name, 28, h - 24, 15, cam.label * 0.75, 500);
}

/** Play the fly-down for a venue. Returns a function that skips it. Calls `done` once, when it ends or is skipped. */
export function playMapZoom(venue, { done = () => {}, reduced = false, venues = [], continentOf = () => '' } = {}) {
  if (!venue || !venue.geo || typeof document === 'undefined') { done(); return () => {}; }
  addStyle();
  let el = document.getElementById('mz');
  if (!el) {
    el = document.createElement('div'); el.id = 'mz';
    el.innerHTML = '<canvas width="960" height="540"></canvas><div class="mz-skip">'+dual('Click or press any key to skip', 'Tap to skip')+'</div>';
    document.body.appendChild(el);
  }
  const cv = el.querySelector('canvas'), ctx = cv.getContext('2d');
  const total = (reduced ? 0.8 : MAP_SECONDS) * 1000, t0 = performance.now();
  let raf = 0, over = false;
  const finish = () => {
    if (over) return; over = true;
    cancelAnimationFrame(raf); el.classList.remove('open');
    document.removeEventListener('keydown', onKey, true); el.onclick = null;
    done();
  };
  const onKey = (e) => { e.preventDefault(); e.stopPropagation(); finish(); };
  const frame = () => {
    const t = Math.min(1, (performance.now() - t0) / total);
    drawMapFrame(ctx, cv.width, cv.height, venue, reduced ? 0.95 + 0.05 * t : t, venues, continentOf);
    if (t >= 1) { setTimeout(finish, 450); return; }
    raf = requestAnimationFrame(frame);
  };
  el.onclick = finish;
  document.addEventListener('keydown', onKey, true);
  el.classList.add('open');
  frame();
  return finish;
}

