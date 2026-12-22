import { describe, expect, test } from "bun:test";
import { contrastRatio } from "../../tools/art/contrast";

/** WCAG 2.1 contrast ratio, checked against the numbers W3C publishes (Understanding SC 1.4.11, SC 1.4.3). */
describe("contrastRatio (WCAG 2.1)", () => {
  test("black on white is 21:1, a colour on itself is 1:1", () => {
    expect(contrastRatio(0x000000, 0xffffff)).toBeCloseTo(21, 6);
    expect(contrastRatio(0xc67836, 0xc67836)).toBe(1);
  });
  test("W3C examples: #767676 on white is 4.54:1, #949494 on white is just over 3:1", () => {
    expect(contrastRatio(0x767676, 0xffffff)).toBeCloseTo(4.54, 2);
    expect(contrastRatio(0x949494, 0xffffff)).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(0x949494, 0xffffff)).toBeLessThan(3.05);
  });
  test("order does not matter", () => {
    expect(contrastRatio(0xffffff, 0x767676)).toBe(contrastRatio(0x767676, 0xffffff));
  });
  test("each channel counts with its own weight: pure green is far brighter than pure blue", () => {
    expect(contrastRatio(0x00ff00, 0x000000)).toBeCloseTo(15.3, 1);
    expect(contrastRatio(0xff0000, 0x000000)).toBeCloseTo(5.25, 2);
    expect(contrastRatio(0x0000ff, 0x000000)).toBeCloseTo(2.44, 2);
  });
  test("channels up to 10 use the linear part of the sRGB curve, 11 and up the power part", () => {
    expect(contrastRatio(0x0a0a0a, 0x000000)).toBeCloseTo(1.060705, 5);
    expect(contrastRatio(0x0b0b0b, 0x000000)).toBeCloseTo(1.066931, 5);
  });
});
