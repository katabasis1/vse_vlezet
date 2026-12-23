import { describe, expect, test } from "bun:test";
import { NESTUI } from "../../src/config/tuning";
import { openGrid } from "../../src/systems/open-grid";
import type { OpenBag } from "../../src/systems/opened";
import { backOut, dimK, gridRect, layerOf, motion, moved, openK, restRect } from "../../src/systems/open-view";

/*
 * How the open view moves (docs/vfx/bag-open: "Движение"). A board of 100 px cells at the origin. The bag's picture:
 * 1×2 cells at board (0, 3), px 0…100 × 300…500. Its open grid: 280×140 px at (60, 60), middle (200, 130).
 */
const BOARD = { originX: 0, originY: 0, cellPx: 100 };
const BAG = { x: 0, y: 300, w: 100, h: 200 };
const GRID = { x: 60, y: 60, w: 280, h: 140 };
/** The grid shrunk into the bag: 100 / 280 of it, the narrower side decides. */
const FIT = 100 / 280;

const bag = (phase: OpenBag["phase"], t: number): OpenBag => ({ idx: 0, t, phase });

describe("open view: where things are drawn", () => {
  test("an item's picture as it rests: its frame's middle, its size at the scale it rests at", () => {
    expect(restRect(BOARD, { x: 2, y: 2 }, { w: 2, h: 2 }, 1)).toEqual({ x: 200, y: 200, w: 200, h: 200 });
    expect(restRect(BOARD, { x: 0, y: 4.5 }, { w: 2, h: 1 }, 0.5)).toEqual({ x: 50, y: 475, w: 100, h: 50 });
  });

  test("the open grid's rectangle, px", () => {
    const g = openGrid(BOARD, { w: 4, h: 4 }, { w: 2, h: 1 }, 0);
    expect(gridRect(g)).toEqual({ x: 60, y: 130, w: 280, h: 140 });
  });

  test("a turned grid: its rectangle is its size on screen", () => {
    const g = openGrid(BOARD, { w: 4, h: 4 }, { w: 2, h: 1 }, 1);
    expect(gridRect(g)).toEqual({ x: 130, y: 60, w: 140, h: 280 });
  });
});

describe("open view: the grid grows from the bag (U7)", () => {
  test("at 0 the grid is shrunk into the bag's picture, its middle on the bag's middle", () => {
    expect(motion(BAG, GRID, 0)).toEqual({ x: 50, y: 400, scale: FIT });
  });

  test("the taller side decides when it is the narrower fit", () => {
    expect(motion({ x: 0, y: 0, w: 280, h: 70 }, GRID, 0).scale).toBeCloseTo(0.5);
  });

  test("at 1 the grid is where it is open, full size", () => {
    expect(motion(BAG, GRID, 1)).toEqual({ x: 200, y: 130, scale: 1 });
  });

  test("halfway: middle and size halfway", () => {
    const m = motion(BAG, GRID, 0.5);
    expect(m.x).toBeCloseTo(125);
    expect(m.y).toBeCloseTo(265);
    expect(m.scale).toBeCloseTo((FIT + 1) / 2);
  });

  test("past 1 it overshoots: bigger than open and past the middle", () => {
    const m = motion(BAG, GRID, 1.05);
    expect(m.scale).toBeGreaterThan(1);
    expect(m.x).toBeGreaterThan(200);
  });

  test("a point of the open grid moves with it: the grid's corner at 0 is on the bag's left edge", () => {
    const p = moved(motion(BAG, GRID, 0), GRID, { x: 60, y: 60 });
    expect(p.x).toBeCloseTo(0);
    expect(p.y).toBeCloseTo(375);
  });

  test("open, a point stays where it is", () => {
    expect(moved(motion(BAG, GRID, 1), GRID, { x: 123, y: 77 })).toEqual({ x: 123, y: 77 });
  });
});

describe("open view: curves (no linear ones)", () => {
  test("back.out: from 0 to 1", () => {
    expect(backOut(0, NESTUI.openBack)).toBeCloseTo(0);
    expect(backOut(1, NESTUI.openBack)).toBeCloseTo(1);
    expect(backOut(0.5, 1)).toBeCloseTo(1 - 2 / 8 + 1 / 4);
  });

  test("opening overshoots to 1.05 and settles at 1", () => {
    const ks = Array.from({ length: 1001 }, (_, i) => openK(bag("opening", i / 1000)));
    expect(Math.max(...ks)).toBeCloseTo(1.05, 3);
    expect(openK(bag("open", 1))).toBe(1);
    expect(openK(bag("opening", 0))).toBeCloseTo(0);
  });

  test("closing is cubic: fast at first from the grid, slow into the bag (t falls)", () => {
    expect(openK(bag("closing", 0.5))).toBeCloseTo(0.875);
    expect(openK(bag("closing", 1))).toBe(1);
    expect(openK(bag("closing", 0))).toBe(0);
  });

  test("the dim: sine, out on the way in and in on the way out", () => {
    expect(dimK(0)).toBe(0);
    expect(dimK(1)).toBe(1);
    expect(dimK(0.5)).toBeCloseTo(Math.SQRT1_2);
    expect(dimK(1 / 3)).toBeCloseTo(0.5);
  });
});

describe("open view: which open bag draws an item (U7)", () => {
  const bags: OpenBag[] = [bag("open", 1), { idx: 3, t: 0.4, phase: "opening" }];

  test("an item right in an open bag is drawn by that bag's layer", () => {
    expect(layerOf({ where: "inside", host: 3, x: 0, y: 0, rot: 0 }, bags)).toBe(1);
    expect(layerOf({ where: "inside", host: 0, x: 0, y: 0, rot: 0 }, bags)).toBe(0);
  });

  test("in a closed bag, on the board or in the tray: no layer", () => {
    expect(layerOf({ where: "inside", host: 5, x: 0, y: 0, rot: 0 }, bags)).toBe(-1);
    expect(layerOf({ where: "board", x: 0, y: 0, rot: 0 }, bags)).toBe(-1);
    expect(layerOf({ where: "tray", rot: 0 }, bags)).toBe(-1);
  });
});
