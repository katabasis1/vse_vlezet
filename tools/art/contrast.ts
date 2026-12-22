/**
 * WCAG 2.1 contrast ratio between two 0xRRGGBB colours (definitions "relative luminance" and "contrast ratio").
 * Used by tests to keep engine colours readable (docs/ART_BIBLE.md §4). Pure, no Bun or Node APIs.
 */

/** sRGB → linear. The curve turns at 0.04045 = 10.3/255, so 8-bit channels 0…10 are on the linear part. */
function channel(c8: number): number {
  const c = c8 / 255;
  return c8 <= 10 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** Relative luminance, 0 (black) … 1 (white). */
export function luminance(rgb: number): number {
  return 0.2126 * channel((rgb >> 16) & 0xff) + 0.7152 * channel((rgb >> 8) & 0xff) + 0.0722 * channel(rgb & 0xff);
}

/** (L1 + 0.05) / (L2 + 0.05), lighter over darker: 1 … 21. */
export function contrastRatio(a: number, b: number): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}
