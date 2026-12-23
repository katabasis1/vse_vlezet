import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { COLORS, PALETTE } from "../../src/config/tuning";
import { contrastRatio } from "../../tools/art/contrast";

/**
 * docs/ART_BIBLE.md §4. Source: WCAG 2.1 SC 1.4.11 Non-text Contrast — parts of graphics required to understand
 * the content need 3:1 against adjacent colours, not rounded (2.999 fails).
 */
const WCAG_NON_TEXT = 3;

describe("engine colours (ART_BIBLE §4)", () => {
  test("the art outline separates any item from an empty cell, a plate and the tray", () => {
    for (const bg of [COLORS.lining, COLORS.plate, COLORS.tray]) {
      expect(contrastRatio(COLORS.outline, bg)).toBeGreaterThanOrEqual(WCAG_NON_TEXT);
    }
  });
  test("ghost borders, valid and invalid, stand out on an empty cell", () => {
    expect(contrastRatio(COLORS.ghostOk, COLORS.lining)).toBeGreaterThanOrEqual(WCAG_NON_TEXT);
    expect(contrastRatio(COLORS.ghostBad, COLORS.lining)).toBeGreaterThanOrEqual(WCAG_NON_TEXT);
  });
  test("a plate is darker than an empty cell but stays quiet: footprint visible, not a second outline", () => {
    const r = contrastRatio(COLORS.plate, COLORS.lining);
    expect(r).toBeGreaterThan(COLORS.plateContrastMin);
    expect(r).toBeLessThan(WCAG_NON_TEXT);
  });
  test("the box frame is outlined: outline vs cardboard 3:1", () => {
    expect(contrastRatio(COLORS.outline, COLORS.box)).toBeGreaterThanOrEqual(WCAG_NON_TEXT);
  });
  test("cream button icons read on every button colour with the outline around them (engine disc)", () => {
    for (const b of [COLORS.buttonUndo, COLORS.buttonReset, COLORS.buttonNext, COLORS.buttonHint, COLORS.buttonRotate]) {
      expect(contrastRatio(COLORS.outline, b)).toBeGreaterThanOrEqual(WCAG_NON_TEXT);
    }
    expect(contrastRatio(COLORS.outline, COLORS.icon)).toBeGreaterThanOrEqual(WCAG_NON_TEXT);
  });
  test("the turn button of an open bag is coral, unlike undo and reset (docs/vfx/bag-open «Кнопка «повернуть»»)", () => {
    expect(COLORS.buttonRotate).toBe(PALETTE.coral);
    expect([COLORS.buttonUndo, COLORS.buttonReset, COLORS.buttonNext]).not.toContain(COLORS.buttonRotate);
  });
  test("a button stands out on the floor by its outline, whatever its fill (teal on wood is 1.1:1)", () => {
    expect(contrastRatio(COLORS.outline, COLORS.floor)).toBeGreaterThanOrEqual(WCAG_NON_TEXT);
  });
  test("the tap's glow is halfway between the cream icon and sunflower (docs/vfx/bag-open «Свечение»)", () => {
    const channels = (c: number) => [c >> 16, (c >> 8) & 0xff, c & 0xff];
    const [icon, sun, glow] = [COLORS.icon, PALETTE.sunflower, COLORS.tapGlow].map(channels);
    glow?.forEach((g, i) => expect(Math.abs(g - ((icon?.[i] ?? 0) + (sun?.[i] ?? 0)) / 2)).toBeLessThanOrEqual(0.5));
  });
});

describe("palette copy (ART_BIBLE §3)", () => {
  test("PALETTE has exactly the hex codes of the ART_BIBLE table", () => {
    const md = readFileSync("docs/ART_BIBLE.md", "utf8");
    const table = md.slice(md.indexOf("## 3."), md.indexOf("## 4."));
    const hexes = [...table.matchAll(/`#([0-9A-F]{6})`/g)].map((m) => Number.parseInt(m[1] ?? "", 16)).sort();
    expect(Object.values(PALETTE).sort()).toEqual(hexes);
  });
});
