// v7.8, pure: what the ground picker shows for each venue: a small painted scene (an SVG string built from the venue's own
// skyline data), a few pitch-character tags, and search matching. No DOM, no randomness beyond a tiny local hash.

const SNOW = new Set(['snow-peaks', 'snow-range', 'jagged-alps']);
const DESERT = new Set(['desert-ridge', 'desert-dunes', 'hammerhead']);
const GREEN = new Set(['pine-hills', 'rolling-hills', 'tea-terraces', 'patchwork-fields', 'broad-mountain', 'table-mountain']);
const VOLCANO = new Set(['soufriere', 'twin-pitons']);
const SEA = new Set(['sea-strip', 'lake-strip']);

const SKY = { day: ['#6fa8e6', '#cfe6f7'], dusk: ['#5b4b8a', '#f4a261'], night: ['#08122a', '#1f3568'] };
const hash = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const rng = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

/** The terrain kinds a venue's landmarks add up to, e.g. ['alps', 'sea']. */
export function terrainOf(venue) {
  const ids = (venue.skyline && venue.skyline.landmarks) || [];
  const out = [];
  if (ids.some((i) => SNOW.has(i))) out.push('alps');
  if (ids.some((i) => DESERT.has(i))) out.push('desert');
  if (ids.some((i) => VOLCANO.has(i))) out.push('volcano');
  if (ids.some((i) => GREEN.has(i))) out.push('green');
  if (ids.some((i) => SEA.has(i))) out.push('sea');
  return out;
}

/** Short pitch-character tags from the venue's conditions (0 to 1 scales). */
export function venueTags(venue) {
  const c = venue.conditions || {};
  const tags = [];
  if ((c.pace ?? 0.5) >= 0.58 || (c.bounce ?? 0.5) >= 0.58) tags.push('Pace & bounce');
  if ((c.turn ?? 0.5) >= 0.62) tags.push('Spin');
  if ((c.swing ?? 0.5) >= 0.6) tags.push('Swing');
  if (!tags.length) tags.push('Balanced');
  return tags;
}

/** Does `q` (case-insensitive, any word order) match the venue's city, country or ground name? */
export function matchesQuery(venue, q) {
  const words = String(q || '').toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const hay = `${venue.city} ${venue.country} ${venue.name} ${venue.id} ${venue.continent || ''}`.toLowerCase();
  return words.every((w) => hay.includes(w));
}

/** A 160 x 90 SVG scene: sky for the ground's usual time of day, terrain, a skyline and the field. */
export function sceneSvg(venue, time = venue.defaultTime || 'day') {
  const r = rng(hash(venue.id)), W = 160, H = 90, horizon = 62;
  const [top, bot] = SKY[time] || SKY.day;
  const kinds = terrainOf(venue), sky = `g${hash(venue.id).toString(36)}`;
  const night = time === 'night';
  const desert = kinds.includes('desert');
  const shade = (c) => (night ? '#101a30' : time === 'dusk' ? c.dusk : c.day);
  const parts = [`<defs><linearGradient id="${sky}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bot}"/></linearGradient></defs>`,
    `<rect width="${W}" height="${H}" fill="url(#${sky})"/>`];
  if (night) for (let i = 0; i < 14; i++) parts.push(`<circle cx="${(r() * W).toFixed(0)}" cy="${(r() * 34).toFixed(0)}" r="0.7" fill="#fff" opacity="0.8"/>`);
  const peaks = (n, hMin, hMax, rock, cap, wide) => {
    for (let i = 0; i < n; i++) {
      const cx = (i + 0.5) * (W / n) + (r() - 0.5) * 10, h = hMin + r() * (hMax - hMin), w = wide * (0.8 + r() * 0.5);
      parts.push(`<polygon points="${cx - w},${horizon} ${cx},${horizon - h} ${cx + w},${horizon}" fill="${rock}"/>`);
      if (cap) parts.push(`<polygon points="${cx - w * 0.36},${horizon - h * 0.64} ${cx},${horizon - h} ${cx + w * 0.36},${horizon - h * 0.64}" fill="${cap}"/>`);
    }
  };
  if (kinds.includes('alps')) peaks(6, 24, 46, shade({ day: '#6b7685', dusk: '#6a5a78' }), night ? '#9fb0cc' : '#f4f8fc', 22);
  if (kinds.includes('desert')) peaks(5, 14, 28, shade({ day: '#b48d5e', dusk: '#a8704a' }), null, 26);
  if (kinds.includes('volcano')) { peaks(2, 34, 44, shade({ day: '#3d7a48', dusk: '#3b5a52' }), null, 20); parts.push(`<polygon points="${W * 0.62 - 12},${horizon - 40} ${W * 0.62 + 12},${horizon - 40} ${W * 0.62 + 8},${horizon - 46} ${W * 0.62 - 8},${horizon - 46}" fill="#7a7468"/>`); }
  if (kinds.includes('green')) {
    for (let i = 0; i < 5; i++) { const cx = (i + 0.5) * (W / 5) + (r() - 0.5) * 12, rx = 30 + r() * 12, ry = 14 + r() * 10; parts.push(`<ellipse cx="${cx}" cy="${horizon}" rx="${rx}" ry="${ry}" fill="${shade({ day: '#5f9a4a', dusk: '#4c6a52' })}"/>`); }
  }
  if (kinds.includes('sea')) parts.push(`<rect y="${horizon - 8}" width="${W}" height="9" fill="${night ? '#16305a' : '#3d8fa0'}" opacity="0.9"/>`);
  const t = venue.skyline && venue.skyline.towers;
  if (t && t.count) {
    const tall = t.kind === 'highrise', n = Math.min(20, Math.max(5, t.count)), wInd = W / n;
    for (let i = 0; i < n; i++) {
      const h = (tall ? 16 + r() * 34 : 5 + r() * 12), x = i * wInd + 1;
      parts.push(`<rect x="${x.toFixed(1)}" y="${horizon - h}" width="${(wInd - 2).toFixed(1)}" height="${h}" fill="${night ? '#1b2748' : '#8d98a8'}" opacity="0.92"/>`);
      if (night || time === 'dusk') for (let k = 0; k < 3; k++) parts.push(`<rect x="${(x + 1.5).toFixed(1)}" y="${(horizon - h + 3 + k * 5).toFixed(1)}" width="1.6" height="1.6" fill="#ffd98a"/>`);
    }
  }
  parts.push(`<rect y="${horizon}" width="${W}" height="${H - horizon}" fill="${desert ? '#c9ad7a' : night ? '#14341f' : '#3f8a3e'}"/>`);
  parts.push(`<rect y="${horizon + 8}" width="${W}" height="${H - horizon - 8}" fill="${night ? '#1a4527' : '#4a9a46'}"/>`);
  parts.push(`<rect x="${W / 2 - 4}" y="${horizon + 6}" width="8" height="${H - horizon - 6}" fill="${night ? '#6b5a3a' : '#c9b27c'}" opacity="0.9"/>`);
  return `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${venue.city}">${parts.join('')}</svg>`;
}
