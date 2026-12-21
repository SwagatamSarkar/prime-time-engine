// A save as a text code, to move it to another browser or keep it safe. Pure.
// Format: <prefix>.<base64 of the JSON>.<checksum>. The checksum catches a code that lost or gained characters on the way.
// A game decides what goes in the object and how to read it back; the engine does the encoding and the checking.
export const BROKEN = 'The code is incomplete or changed. Copy all of it again.';

// FNV-1a
export function checksum(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(36);
}

export function encodeSaveCode(prefix, object) {
  const bytes = new TextEncoder().encode(JSON.stringify(object));
  const body = btoa(String.fromCharCode(...bytes));
  return `${prefix}.${body}.${checksum(body)}`;
}

/** { ok: true, raw } with the parsed JSON, or { ok: false, error }. Never throws. */
export function decodeSaveCode(prefix, text) {
  const parts = String(text || '').replace(/\s+/g, '').split('.'); // mail and chat programs wrap long lines
  const broken = { ok: false, error: BROKEN };
  if (parts[0] !== prefix) return { ok: false, error: 'This is not a save code.' };
  if (parts.length !== 3) return broken; // cut short: the checksum is missing
  const [, body, sum] = parts;
  if (checksum(body) !== sum) return broken;
  try { return { ok: true, raw: JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(body), (c) => c.charCodeAt(0)))) }; } catch { return broken; }
}
