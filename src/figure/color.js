/** Skin tinted toward the hair colour, for stubble. Level 2 is heavier. */
export function stubbleColor(skin, hair, level) {
  const t = level >= 2 ? 0.4 : 0.2;
  const ch = (s, h, sh) => Math.round(((s >> sh) & 255) * (1 - t) + ((h >> sh) & 255) * t);
  return (ch(skin, hair, 16) << 16) | (ch(skin, hair, 8) << 8) | ch(skin, hair, 0);
}
