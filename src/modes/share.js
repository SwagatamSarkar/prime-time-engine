// Share links and the daily match for any game. Pure: no DOM, no globals except what is imported.
// A share link holds a setup (the game decides which fields) and the seed, and the build it was made on. A seed only
// repeats within one build, so a link made on another build says so.
import { toSeed } from '../core/rng.js';

/** Local calendar date as YYYY-MM-DD. */
export const dateKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** The seed of the daily match: the same date and build always give the same number. A game draws its setup from it. */
export const dailySeed = (date, build) => toSeed(`daily:${date}:${build}`);

/** The part of a link after the address, e.g. "#share=1&u=IND&...&s=123&b=9.0.0". `fields` are the short names -> strings. */
export function makeShareHash(key, fields, seed, build) {
  const p = new URLSearchParams({ [key]: '1', ...fields, s: String(toSeed(seed)), b: build });
  return `#${p.toString()}`;
}

/**
 * Reads a full URL, a hash, or just the part after "#". Returns { params, seed, build } or null (not a share, or no valid seed).
 * The game turns `params` (a URLSearchParams) into its own setup and rejects it if the setup is unusable. Never throws.
 */
export function readShareParams(text, key) {
  try {
    const raw = String(text || '').trim();
    const i = raw.indexOf('#');
    const p = new URLSearchParams(i >= 0 ? raw.slice(i + 1) : raw.replace(/^[?#]/, ''));
    if (p.get(key) !== '1') return null;
    const s = p.get('s');
    if (s == null || !/^\d{1,10}$/.test(s)) return null;
    return { params: p, seed: Number(s) >>> 0, build: String(p.get('b') || '').slice(0, 24) };
  } catch { return null; }
}

/** A line for the setup screen when a link or the daily match is loaded; warns when the build differs. */
export function shareNote({ kind, date, seed, build }, currentBuild) {
  const head = kind === 'daily' ? `Daily match ${date}` : 'Shared match';
  const warn = build && build !== currentBuild ? ` · made on ${build}, you have ${currentBuild}: the same seed may play differently` : '';
  return `${head} · seed ${seed}${warn}`;
}
