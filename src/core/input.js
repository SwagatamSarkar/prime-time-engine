// Pure: a key name becomes an action name, so a key handler asks "what was asked for" and never "which key was it". A game
// supplies the table (key -> action); the engine maps keys, slots (1 to 5), and the held-key names the WASD-style handlers use.

/** The action a key stands for, or null. `key` is `KeyboardEvent.key` in any case. */
export function actionOf(key, table) {
  if (typeof key !== 'string') return null;
  const a = table[key.toLowerCase()];
  return a === undefined ? null : a;
}

/** 1 to 5 for the slot actions (menu choices, picking a player), else 0. */
export function slotOf(action) {
  return typeof action === 'string' && /^slot[1-5]$/.test(action) ? Number(action.slice(4)) : 0;
}

const HELD = { up: 'w', down: 's', left: 'a', right: 'd', modifier: 'shift' };
const SWAP = { left: 'right', right: 'left' };

/**
 * The name in the held-key table (`keys.w`, `keys.a`, `keys.d`, `keys.s`, `keys.shift`) an action presses, or null.
 * `mirrored` is true for a camera that looks the other way: left and right swap there.
 */
export function heldKeyOf(action, mirrored = false) {
  if (mirrored && SWAP[action]) action = SWAP[action];
  return HELD[action] || null;
}

/** Line step for a left or right action: -1 (off side) or +1, flipped when mirrored; 0 for other actions. */
export function lineStep(action, mirrored = false) {
  if (action !== 'left' && action !== 'right') return 0;
  const s = action === 'left' ? -1 : 1;
  return mirrored ? -s : s;
}
