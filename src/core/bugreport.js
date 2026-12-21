// The "Copy bug report" text: a few readable lines, then the event log, gzipped and base64 so it fits in a chat message.
// Pure (no DOM, no three.js). A game builds a reporter with `createBugReport` (its log marker, its title and the lines that describe a
// run); the game builds the text and a tool can read it back.
import { parseLog } from './eventlog.js';

export const MAX_ERRORS = 5;

/** Keep the last few distinct errors. */
export function noteError(list, message, max = MAX_ERRORS) {
  const m = String(message).replace(/\s+/g, ' ').trim().slice(0, 300);
  if (!m || list[list.length - 1] === m) return list;
  list.push(m);
  if (list.length > max) list.shift();
  return list;
}

async function through(bytes, stream) {
  const out = new Blob([bytes]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

function toBase64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

/**
 * Plain text lines about the device (v8.34). Every field is optional; a missing one prints "unknown".
 * `d` = { avgMs, p99Ms, frames, tier, tierStart, tierChanges, pixelRatio, dpr, screen, window, touch, gamepad }.
 */
export function deviceLines(d = {}) {
  const n = (x, k = 1) => (Number.isFinite(x) ? x.toFixed(k) : 'unknown');
  const yn = (b) => (b === true ? 'yes' : b === false ? 'no' : 'unknown');
  const changes = Array.isArray(d.tierChanges) ? d.tierChanges : [];
  const tierText = d.tier ? `${d.tier}${changes.length ? `, changed during the session (started ${d.tierStart || '?'}; ${changes.join(', ')})` : ', not changed during the session'}` : 'unknown';
  return [
    `Frame time: avg ${n(d.avgMs)} ms, p99 ${n(d.p99Ms)} ms, over the last ${Number.isFinite(d.frames) ? d.frames : 0} frames`,
    `Quality tier: ${tierText}`,
    `Pixel ratio: ${n(d.pixelRatio, 2)} used of ${n(d.dpr, 2)} on the display`,
    `Screen: ${d.screen || 'unknown'} · window ${d.window || 'unknown'}`,
    `Touch: ${yn(d.touch)} · gamepad connected: ${yn(d.gamepad)}`,
  ];
}

/**
 * @param {object} o
 * @param {string} o.marker   the name inside the log block, e.g. 'CRICKET LOG' (the block reads -----BEGIN <marker> gzip-----)
 * @param {string} o.title    the first line of the report
 * @param {(log: object|null, info: object) => string[]} o.describeRun  the lines that describe a run (what was played, the log size, extras); `log` is null when nothing was played yet
 */
export function createBugReport({ marker, title, describeRun }) {
  const BEGIN = `-----BEGIN ${marker}`;
  const END = `-----END ${marker}-----`;

  /** The log block. Plain JSON when the browser cannot compress. */
  async function packLog(log) {
    const json = JSON.stringify(log);
    if (typeof CompressionStream !== 'function') return `${BEGIN} json-----\n${json}\n${END}`;
    const b64 = toBase64(await through(new TextEncoder().encode(json), new CompressionStream('gzip')));
    return `${BEGIN} gzip-----\n${b64.replace(/.{100}/g, '$&\n').trimEnd()}\n${END}`;
  }

  /** `info` = { version, build, when, browser, screen, graphics, query, state, tick, camera, errors, device }. `log` may be null. */
  async function formatReport(info, log) {
    const lines = [
      title,
      'What went wrong (please write it here): ',
      '',
      `Version: ${info.version} (build ${info.build})`,
      `When: ${info.when}`,
      `Browser: ${info.browser}`,
      `Window: ${info.screen} · graphics ${info.graphics}${info.query ? ` · ${info.query}` : ''}`,
      ...(info.device ? deviceLines(info.device) : []),
      `Now: ${info.state}, tick ${info.tick}, camera ${info.camera}`,
      ...describeRun(log, info),
      info.errors && info.errors.length ? `Errors:\n${info.errors.map((e) => `  ${e}`).join('\n')}` : 'Errors: none',
    ].filter((l, i) => l !== '' || i === 2);
    if (log) lines.push('', await packLog(log));
    return lines.join('\n') + '\n';
  }

  /**
   * Read a pasted report (or a bare JSON log). Chat apps and mail wrap and indent lines, so whitespace and quote marks
   * inside the block are ignored. Returns { ok: true, log, build } or { ok: false, error }. Never throws.
   */
  async function parseReport(text) {
    const t = String(text ?? '');
    const build = (/\(build ([^)\s]+)\)/.exec(t) || [])[1] || null;
    const start = t.indexOf(BEGIN);
    if (start < 0) {
      if (t.trim().startsWith('{')) return { ...parseLog(t), build };
      return { ok: false, error: 'no log block found', build };
    }
    const head = new RegExp(`^-----BEGIN ${marker} (gzip|json)-----`).exec(t.slice(start));
    const stop = t.indexOf(END, start);
    if (!head || stop < 0) return { ok: false, error: 'the log block is cut off', build };
    const body = t.slice(start + head[0].length, stop);
    try {
      if (head[1] === 'json') return { ...parseLog(body.trim()), build };
      const bin = atob(body.replace(/[^A-Za-z0-9+/=]/g, ''));
      const bytes = Uint8Array.from(bin, (ch) => ch.charCodeAt(0));
      const json = new TextDecoder().decode(await through(bytes, new DecompressionStream('gzip')));
      return { ...parseLog(json), build };
    } catch { return { ok: false, error: 'the log block is damaged (part of it may be missing)', build }; }
  }

  return { BEGIN, END, formatReport, parseReport };
}
