// v8.14, pure: the rules behind the shared depth polish (no three.js, so they are unit-tested). Look only; nothing here touches the sim.

export const TREE_KINDS = ['broadleaf', 'palm', 'pine', 'none'];

/**
 * The layers of city behind a ground, by the kind of its towers: faint far slabs, a near town just behind the stands, and how tall
 * that town is. Low-rise places get neither, so their mountains, castles and sea are not buried in generic blocks.
 */
export function cityLayers(kind) {
  if (kind === 'lowrise') return { far: 0, town: 0, townScale: 0 };
  if (kind === 'brick-mills') return { far: 0, town: 40, townScale: 0.7 };
  return { far: 26, town: 46, townScale: 1 };
}

/** How far each layer fades toward the haze colour: near stays dark, the far slabs go pale. `r` is the distance from the pitch in metres. */
export function hazeBand(r) {
  if (r < 160) return 0;
  if (r < 260) return 0.04 + 0.1 * Math.min(1, Math.max(0, (r - 170) / 50));
  return 0.42;
}

/** The sunlit edge of a tower: stronger when the sun is low, gone under floodlights. `sunScale` is how much the weather dims the sun (1 = clear). */
export function rimStrength(night, sunScale = 1) {
  if (night >= 0.9) return 0;
  return (0.14 + 0.6 * night) * sunScale * sunScale;
}

/**
 * The shadow the stands on the sun's side throw over the outfield. Longer when the sun is low, none at night.
 * @returns {{dirX:number,dirZ:number,length:number,alpha:number}} the horizontal direction to the sun, how far in from the stands it reaches (m), and its darkness.
 */
export function standShadow({ sunPos, topH, night, sunScale = 1 }) {
  const [x, y, z] = sunPos, flat = Math.hypot(x, z) || 1;
  // + 7 m because it is measured from the front row, and the boards and rope stand that far in: without it little shows on the field
  const length = Math.min(34, Math.max(14, topH * flat / Math.max(1, y) + 7));
  const alpha = night >= 0.9 ? 0 : 0.68 * (1 - 0.3 * night) * sunScale ** 3;
  return { dirX: x / flat, dirZ: z / flat, length, alpha };
}

// Most features share one off-white roof, so those grounds get their own tint, fixed by the ground's id.
export const PLAIN_ROOF = 0xdfe4ea;
export const ROOF_TINTS = [0xdfe4ea, 0xece4d4, 0xc9d6dc, 0xd4ddd0, 0xc7b0a4, 0xb9c0c8, 0xe2d2ac];
export function roofTint(id, roofHex) {
  if (roofHex !== PLAIN_ROOF || !id) return roofHex;
  let h = 2166136261;
  for (const c of String(id)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  return ROOF_TINTS[(h >>> 0) % ROOF_TINTS.length];
}

/** Shade (1 = full light) for a seating row under a single-ring roof: the last three rows darken toward the back. */
export const underRoofShade = (row, rows) => Math.min(1, 1 - 0.14 * (row - (rows - 4)));
