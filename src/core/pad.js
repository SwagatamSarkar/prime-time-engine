// Pure: a gamepad (Gamepad API, "standard" mapping) becomes key names. A game gives the button -> key table; the engine reads a
// snapshot into the set of keys held, with a little hysteresis on the left stick, and reports what changed. The game side polls
// `navigator.getGamepads()` and dispatches real key events, so a pad press goes through the keyboard handler and replays like a key.

/** Standard-mapping button index to a key, when a game does not give its own: A confirm, B back, Menu pause, D-pad arrows. */
export const STANDARD_BUTTONS = Object.freeze({ 0: ' ', 1: 'Escape', 9: 'p', 12: 'ArrowUp', 13: 'ArrowDown', 14: 'ArrowLeft', 15: 'ArrowRight' });

export const STICK_DEAD = 0.5; // a stick counts as a direction past this (digital, with a little hysteresis below)
const STICK_OFF = 0.35;

/** Keys held by a pad snapshot `{ buttons: [{pressed,value}], axes: [lx, ly] }`; `prev` is the key set from the last frame (for hysteresis). */
export function padKeys(pad, prev = new Set(), buttons = STANDARD_BUTTONS) {
  const out = new Set();
  if (!pad) return out;
  const b = pad.buttons || [];
  for (const i in buttons) {
    const x = b[i];
    if (x && (x.pressed || x.value > 0.5)) out.add(buttons[i]);
  }
  const ax = pad.axes || [];
  const dir = (v, neg, pos) => {
    const lim = (k) => (prev.has(k) ? STICK_OFF : STICK_DEAD);
    if (v <= -lim(neg)) out.add(neg); else if (v >= lim(pos)) out.add(pos);
  };
  dir(ax[0] || 0, 'ArrowLeft', 'ArrowRight');
  dir(ax[1] || 0, 'ArrowUp', 'ArrowDown');
  return out;
}

/** What changed between two key sets: `{ down: [...], up: [...] }`. */
export function padDiff(prev, next) {
  return { down: [...next].filter((k) => !prev.has(k)), up: [...prev].filter((k) => !next.has(k)) };
}

