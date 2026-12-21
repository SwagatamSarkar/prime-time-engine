// v7.0: weather registry. Pure data plus tiny helpers, no game imports.
// Only `clear` is drawn. Since v8.1.1 `effects` (deltas on the venue's multipliers, read by src/ball/conditions.js) is applied to the ball
// whichever weather is chosen; the visuals (rain, fog, cloud) are still to come. Adding a weather means adding an entry here; the registry test checks it.

export const TIMES = ['day', 'dusk', 'night'];

export const WEATHER = {
  clear: {
    id: 'clear', label: 'Clear',
    light: { sun: 1, hemi: 1 },                // multipliers on the scene's sun and sky light
    fog: { near: 90, far: 220 },               // matches the v6.6.2 scene
    skyTint: null,                             // null = leave the time-of-day sky alone
    rain: 0,                                   // 0..1 particle density (later)
    effects: null,                             // v8.1.1: deltas added to the venue's multipliers (src/ball/conditions.js); null = none
  },
  overcast: {
    id: 'overcast', label: 'Overcast',
    light: { sun: 0.55, hemi: 1.1 }, fog: { near: 70, far: 190 }, skyTint: 0x9aa7b4, rain: 0, effects: { swing: 0.1, seam: 0.04 },
  },
  'light-rain': {
    id: 'light-rain', label: 'Light rain',
    light: { sun: 0.4, hemi: 1.0 }, fog: { near: 50, far: 150 }, skyTint: 0x7d8a96, rain: 0.35, effects: { swing: 0.04, seam: 0.08, turn: -0.08, bounce: -0.05, pace: -0.1 },
  },
  fog: {
    id: 'fog', label: 'Fog',
    light: { sun: 0.45, hemi: 1.15 }, fog: { near: 25, far: 110 }, skyTint: 0xb5bcc2, rain: 0, effects: { swing: 0.08, pace: -0.05 },
  },
};

export const WEATHER_IDS = Object.keys(WEATHER);
/** The weather that is actually drawn in this build. Others exist as data and are chosen only when v7.x draws them. */
export const DRAWN_WEATHER = ['clear'];

export const normalizeWeather = (id, allowed = WEATHER_IDS) => (allowed.includes(id) && WEATHER[id] ? id : 'clear');

// ---------------------------------------------------------------- v8.1.2: how a weather looks on a time of day
// Pure colour and number maths (no three.js): `T` is a stadium time-of-day entry (src/stadium/stadium.js TIMES), the result is what the scene
// sets. Clear returns T unchanged, so the v6.6.2 look is exactly as it was. The weather's own `light`, `fog`, `skyTint` and `rain`
// are the data; a tint is dimmed at night (grey cloud at midnight is not bright) and the fog is kept far enough out that a fielder at
// the boundary and the ball are still easy to see.
export const FOG_FLOOR = { near: 30, far: 130 };
const lerp = (a, b, t) => a + (b - a) * t;
export function lerpHex(a, b, t) {
  const k = Math.max(0, Math.min(1, t));
  const ch = (s) => Math.round(lerp((a >> s) & 255, (b >> s) & 255, k));
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}
const scaleHex = (c, m) => { const ch = (s) => Math.max(0, Math.min(255, Math.round(((c >> s) & 255) * m))); return (ch(16) << 16) | (ch(8) << 8) | ch(0); };
export const TINT_AMOUNT = 0.7;

export function weatherLook(T, weatherId = 'clear') {
  const w = WEATHER[weatherId] || WEATHER.clear;
  const night = T.night || 0;
  const look = {
    skyTop: T.skyTop, skyHorizon: T.skyHorizon, fog: T.fog, fogNear: T.fogNear, fogFar: T.fogFar,
    sun: T.sun * w.light.sun, hemi: T.hemi * w.light.hemi,
    stars: T.stars, cloudOpacity: T.clouds * 0.9, cloudVisible: T.clouds > 0, cloudColor: 0xffffff, rain: w.rain || 0,
  };
  if (w.id === 'clear') return look;
  if (w.skyTint != null) {
    const tint = scaleHex(w.skyTint, 1 - 0.75 * night);
    look.skyTop = lerpHex(T.skyTop, tint, TINT_AMOUNT);
    look.skyHorizon = lerpHex(T.skyHorizon, tint, TINT_AMOUNT);
    look.fog = lerpHex(T.fog, tint, TINT_AMOUNT);
    look.cloudColor = scaleHex(w.skyTint, 1.0 - 0.45 * night);
  }
  look.fogNear = Math.max(FOG_FLOOR.near, T.fogNear * (w.fog.near / WEATHER.clear.fog.near));
  look.fogFar = Math.max(FOG_FLOOR.far, T.fogFar * (w.fog.far / WEATHER.clear.fog.far));
  look.stars = T.stars * (1 - 0.85 * TINT_AMOUNT);
  // a grey sky reads as cloud: the sprites stay up (even at dusk) and fade only with the dark
  look.cloudVisible = night < 0.95;
  look.cloudOpacity = Math.max(look.cloudOpacity, 0.95 * (1 - 0.7 * night));
  return look;
}

// ---------------------------------------------------------------- rain streaks
export const RAIN = { count: 1400, halfW: 24, height: 26, speed: 22, slant: 0.18, len: 0.9 };
/** Initial streak positions (local to the camera's ground point): a flat array of x, y, z per streak, from a seeded generator `rnd`. */
export function rainField(rnd, n = RAIN.count) {
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = (rnd() * 2 - 1) * RAIN.halfW; a[i * 3 + 1] = rnd() * RAIN.height; a[i * 3 + 2] = (rnd() * 2 - 1) * RAIN.halfW; }
  return a;
}
/** How many of the streaks to draw for a weather's `rain` (0..1; Light rain is 0.35 and gets all of them). */
export const rainCount = (rain, n = RAIN.count) => Math.round(n * Math.max(0, Math.min(1, (rain || 0) / 0.35)));
/** Advance one streak's height by dt, wrapping at the ground. Returns the new y. */
export const rainStep = (y, dt) => { const ny = y - RAIN.speed * dt; return ny < 0 ? ny + RAIN.height : ny; };
