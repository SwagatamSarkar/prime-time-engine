// v7.0: quality tiers. Pure, no game imports.
//
// Three tiers: Low / Standard / High. Standard is exactly the v6.6.2 look. High is a placeholder (same as Standard)
// until v7.5 adds post-processing and image-based lighting. The game reads a tier's numbers from QUALITY and applies
// them; this module only decides WHICH tier and keeps the choice stable (hysteresis, so a one-second hiccup or a
// borderline GPU does not make the tier flap up and down).
//
// Target hardware: a fanless MacBook Air M2. Standard must hold 60 fps over a 10-over match. Fanless machines throttle
// after several minutes, so the auto logic watches smoothed frame time and steps DOWN when it creeps up.

export const TIERS = ['low', 'standard', 'high'];
export const TIER_LABEL = { low: 'Low', standard: 'Standard', high: 'High' };
export const QUALITY_SETTINGS = ['auto', ...TIERS];
export const QUALITY_LABEL = { auto: 'Auto', ...TIER_LABEL };

export const QUALITY = {
  low:      { pixelRatioCap: 1,   shadowMap: 1024, shadows: true,  crowd: 0.45, rimLight: false, fxScale: 0.6, antialias: false, detail: false, post: false },
  standard: { pixelRatioCap: 2,   shadowMap: 2048, shadows: true,  crowd: 1,    rimLight: true,  fxScale: 1,   antialias: true, detail: true },
  high:     { pixelRatioCap: 2,   shadowMap: 2048, shadows: true,  crowd: 1,    rimLight: true,  fxScale: 1,   antialias: true, detail: true }, // placeholder until v7.5
};

export const normalizeQuality = (v) => (QUALITY_SETTINGS.includes(v) ? v : 'auto');
export const normalizeTier = (v) => (TIERS.includes(v) ? v : 'standard');

/** A phone or tablet, from the user agent. */
export const isMobileUa = (ua) => /Mobi|Android|iPhone|iPad/.test(String(ua || ''));
/** A device that starts on Low: phones, tablets and Xbox (v8.34). autoRaise may still lift it, autoLower still lowers it. */
export const startsLowUa = (ua) => isMobileUa(ua) || /Xbox/i.test(String(ua || ''));
/** A phone or tablet renders Low at up to 1.5 (sharper than 1.0 on a 3x screen, still cheap). Xbox keeps Low's 1.0. */
export const MOBILE_LOW_CAP = 1.5;

/** The pixel ratio to render at for a tier: the display's ratio, capped (never above 2, and never below 1). `mobile` lifts Low's cap to 1.5. */
export function pixelRatioFor(tier, devicePixelRatio = 1, mobile = false) {
  const t = normalizeTier(tier);
  const cap = mobile && t === 'low' ? MOBILE_LOW_CAP : QUALITY[t].pixelRatioCap;
  const dpr = Number.isFinite(devicePixelRatio) && devicePixelRatio > 0 ? devicePixelRatio : 1;
  return Math.max(1, Math.min(cap, dpr));
}

/**
 * First guess at a tier from what the browser tells us. `info` = { renderer, cores, memoryGB, mobile, dpr }.
 * `renderer` is the unmasked GPU string when the browser exposes it (it often does not; then we fall back on Standard).
 * The guess only has to be sensible: autoLower corrects it from measured frame time within a few seconds.
 */
export function autoPick(info = {}) {
  const gpu = String(info.renderer || '').toLowerCase();
  if (/swiftshader|llvmpipe|software|basic render/.test(gpu)) return 'low';
  if (info.mobile || info.xbox) return 'low';
  if (/apple m[1-9]|apple gpu/.test(gpu)) return 'standard';
  if (/intel.*(hd|uhd|iris)/.test(gpu) && !/iris xe|arc/.test(gpu)) return 'low';
  if (Number.isFinite(info.cores) && info.cores > 0 && info.cores <= 2) return 'low';
  if (Number.isFinite(info.memoryGB) && info.memoryGB > 0 && info.memoryGB <= 2) return 'low';
  return 'standard';
}

/** Exponential moving average step. */
export const smooth = (prev, sample, k = 0.05) => prev + (sample - prev) * k;

export const AUTO = {
  lowerAboveMs: 20,    // smoothed frame time above this for lowerAfterS seconds: step down (60 fps = 16.7 ms)
  lowerAfterS: 4,
  raiseBelowMs: 13,    // comfortably under budget for raiseAfterS seconds: may step up (never above the ceiling)
  raiseAfterS: 30,
  cooldownS: 20,       // after any change, wait this long before another (hysteresis, stops flapping)
  maxRaises: 1,        // a tier we stepped down from is retried once; after that we stay put for the session
};

/**
 * Decide whether to change tier. Stateless: the caller keeps `state` and passes it back in.
 *   state = { slowS, fastS, sinceChangeS, raises }, start with newAutoState().
 *   dt = seconds since the last call; ms = smoothed frame time; tier = current; ceiling = highest tier auto may use.
 * Returns { tier, state, changed: 'lower' | 'raise' | null }.
 */
export const newAutoState = () => ({ slowS: 0, fastS: 0, sinceChangeS: AUTO.cooldownS, raises: 0 });

export function autoStep(state, { dt, ms, tier, ceiling = 'standard' }) {
  const s = { ...state };
  const i = TIERS.indexOf(normalizeTier(tier));
  const top = TIERS.indexOf(normalizeTier(ceiling));
  s.sinceChangeS += dt;
  if (ms > AUTO.lowerAboveMs) { s.slowS += dt; s.fastS = 0; }
  else if (ms < AUTO.raiseBelowMs) { s.fastS += dt; s.slowS = 0; }
  else { s.slowS = 0; s.fastS = 0; }
  if (s.sinceChangeS >= AUTO.cooldownS) {
    if (s.slowS >= AUTO.lowerAfterS && i > 0) {
      return { tier: TIERS[i - 1], state: { ...s, slowS: 0, fastS: 0, sinceChangeS: 0 }, changed: 'lower' };
    }
    if (s.fastS >= AUTO.raiseAfterS && i < Math.min(top, TIERS.length - 1) && s.raises < AUTO.maxRaises) {
      return { tier: TIERS[i + 1], state: { ...s, slowS: 0, fastS: 0, sinceChangeS: 0, raises: s.raises + 1 }, changed: 'raise' };
    }
  }
  return { tier: TIERS[i], state: s, changed: null };
}
