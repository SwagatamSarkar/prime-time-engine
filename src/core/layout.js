// v8.34: phone basics. Pure (no DOM): the page reads its window and pointer facts and asks these.

/** Taller than wide. */
export const isPortrait = (w, h) => Number.isFinite(w) && Number.isFinite(h) && h > w;

/**
 * Show the "rotate your device" card? Only on a touch device held upright, and only while playing: the menu stays usable.
 * A narrow desktop window is not a phone, so it never gets the card. `touch` = coarse primary pointer.
 */
export function rotateNeeded({ w, h, touch, inMenu }) {
  return !!touch && !inMenu && isPortrait(w, h);
}

/**
 * Touch with no keyboard to fall back on: the primary pointer is coarse and no fine pointer (mouse, trackpad) exists.
 * Browsers cannot see a keyboard directly, so a missing fine pointer is the nearest signal. An iPad with a trackpad counts as having one.
 */
export const touchOnly = ({ coarse, anyFine, maxTouchPoints }) => !!coarse && !anyFine && (maxTouchPoints ?? 1) > 0;

export const TOUCH_SOON = 'Phone play is Casual: tap to swing, swipe to aim'; // v8.36: the name is kept; the note no longer says "coming soon"
