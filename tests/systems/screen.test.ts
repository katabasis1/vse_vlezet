import { describe, expect, test } from "bun:test";
import { SCREEN } from "../../src/config/tuning";
import { canvasOf, dprOf, parseInset, parseInsets, safeRect, sameScreen } from "../../src/systems/screen";

describe("screen: physical pixels (docs/features/adaptive-layout.md §2)", () => {
  test("the canvas is the CSS size times the device pixel ratio, whole pixels", () => {
    expect(canvasOf(360, 640, 2)).toEqual({ dpr: 2, w: 720, h: 1280 });
    expect(canvasOf(393.5, 851, 2)).toEqual({ dpr: 2, w: 787, h: 1702 });
  });
  test(`the ratio is capped at SCREEN.maxDpr (${SCREEN.maxDpr}) and never below 1`, () => {
    expect(canvasOf(400, 800, 3).dpr).toBe(SCREEN.maxDpr);
    expect(canvasOf(400, 800, 0.5).dpr).toBe(1);
    expect(canvasOf(400, 800, 1.5).dpr).toBe(1.5);
  });
  test("a missing or broken ratio from the browser counts as 1", () => {
    expect(canvasOf(400, 800, Number.NaN).dpr).toBe(1);
    expect(canvasOf(400, 800, 0).dpr).toBe(1);
  });
});

describe("screen: ?dpr= in the address (debug: compare before and after on one phone)", () => {
  test("no parameter: the browser's ratio", () => {
    expect(dprOf("", 3)).toBe(3);
    expect(dprOf("?lang=en", 2.75)).toBe(2.75);
  });
  test("?dpr=1 turns dense pixels off; any positive number is taken as is (canvasOf still caps it)", () => {
    expect(dprOf("?dpr=1", 3)).toBe(1);
    expect(dprOf("?lang=en&dpr=1.5", 3)).toBe(1.5);
    expect(dprOf("?dpr=4", 2)).toBe(4);
  });
  test("a broken value is ignored: the browser's ratio", () => {
    for (const q of ["?dpr=", "?dpr=abc", "?dpr=0", "?dpr=-2", "?dpr=Infinity"]) expect(dprOf(q, 2)).toBe(2);
  });
});

describe("screen: safe area", () => {
  test("all four insets are parsed at once from the probe's computed padding, each on its own", () => {
    const pad = (t: string, r: string, b: string, l: string) => ({ paddingTop: t, paddingRight: r, paddingBottom: b, paddingLeft: l });
    expect(parseInsets(pad("47px", "0px", "34px", ""))).toEqual({ top: 47, right: 0, bottom: 34, left: 0 });
    expect(parseInsets(pad("1px", "2px", "3px", "4px"))).toEqual({ top: 1, right: 2, bottom: 3, left: 4 });
  });
  test("no probe on the page: no insets", () => {
    expect(parseInsets(undefined)).toEqual({ top: 0, right: 0, bottom: 0, left: 0 });
  });
  test("CSS insets are read once at the edge: px number, anything else is 0", () => {
    expect(parseInset("44px")).toBe(44);
    expect(parseInset(" 20.5px ")).toBe(20.5);
    expect(parseInset("0px")).toBe(0);
    expect(parseInset("")).toBe(0);
    expect(parseInset("env(safe-area-inset-top)")).toBe(0);
    expect(parseInset("-3px")).toBe(0);
  });
  test("the safe rectangle is the screen minus the insets", () => {
    expect(safeRect(844, 390, { top: 0, right: 47, bottom: 21, left: 47 })).toEqual({ x: 47, y: 0, w: 750, h: 369 });
    expect(safeRect(390, 844, { top: 47, right: 0, bottom: 34, left: 0 })).toEqual({ x: 0, y: 47, w: 390, h: 763 });
  });
  test("insets larger than the screen leave an empty rectangle, never a negative one", () => {
    expect(safeRect(100, 50, { top: 40, right: 70, bottom: 40, left: 70 })).toEqual({ x: 70, y: 40, w: 0, h: 0 });
  });
});

describe("screen: rebuild only when something changed", () => {
  const a = { w: 390, h: 844, dpr: 2, insets: { top: 47, right: 0, bottom: 34, left: 0 } };
  test("the same size, ratio and insets is the same screen", () => {
    expect(sameScreen(a, { ...a, insets: { ...a.insets } })).toBe(true);
  });
  test("any change in size, ratio or an inset is a new screen", () => {
    expect(sameScreen(a, { ...a, w: 391 })).toBe(false);
    expect(sameScreen(a, { ...a, h: 843 })).toBe(false);
    expect(sameScreen(a, { ...a, dpr: 3 })).toBe(false);
    for (const side of ["top", "right", "bottom", "left"] as const) expect(sameScreen(a, { ...a, insets: { ...a.insets, [side]: 1 } })).toBe(false);
  });
  test("nothing built yet: always build", () => {
    expect(sameScreen(undefined, a)).toBe(false);
  });
});
