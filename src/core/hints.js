// v9.0, pure: hints that name keys on a laptop and name touches on a phone. `dual` makes markup holding both; CSS shows one
// (body.touch-only shows .ph and hides .kb), so a hint never needs to know the device when it is written.
export const dual = (keyboard, phone) => `<span class="kb">${keyboard}</span><span class="ph">${phone}</span>`;

/** Plain text for a canvas: the phone wording when `touch`. */
export const pick = (touch, keyboard, phone) => (touch ? phone : keyboard);

/** Words that mean a keyboard; phone wording must not contain them (tested). */
export const KEY_WORDS = /\b(Space|Esc|Escape|Enter|Shift|Click|keys?|press|[QEWASDFRGNHPTMZX])\b|<kbd>/;
