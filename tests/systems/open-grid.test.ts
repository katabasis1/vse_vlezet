import { describe, expect, test } from "bun:test";
import type { BoardLayout } from "../../src/components/footprint";
import { Puzzle } from "../../src/core/puzzle";
import { ROTS, type Cell } from "../../src/core/shape";
import { boardFrame, gridScale, innerCell, innerFrame, type OpenGridTuning, openGrid, openGridOf, screenCell, screenFrame } from "../../src/systems/open-grid";
import { catalog, level } from "../core/fixtures";

/*
 * Where an open bag's inner grid is drawn (docs/features/nest-ui.md U7): over the board, as big as fits in a share of
 * it, in the bag's turn on screen. A board of 6×4 cells of 50 px = 300×200 px, its top-left at (10, 20).
 */
const T: OpenGridTuning = { viewShare: 0.6, maxCellScale: 2, minCellPx: 44 };
const BOARD: BoardLayout = { originX: 10, originY: 20, cellPx: 50 };
const SIZE = { w: 6, h: 4 };
/** Middle of the board, px. */
const MID = { x: 160, y: 120 };

describe("open grid: size and place (U7)", () => {
  test("as big as fits in viewShare of the board, in the middle of it", () => {
    // 2×1: 0.6 × 300 / 2 = 90 px wide, 0.6 × 200 / 1 = 120 px tall → 90.
    const g = openGrid(BOARD, SIZE, { w: 2, h: 1 }, 0, T);
    expect(g.layout).toEqual({ originX: MID.x - 90, originY: MID.y - 45, cellPx: 90 });
    expect(g.size).toEqual({ w: 2, h: 1 });
  });

  test("the tighter side decides", () => {
    // 1×3: 0.6 × 300 / 1 = 180 wide, 0.6 × 200 / 3 = 40 tall → 40, under the floor → 44.
    expect(openGrid(BOARD, SIZE, { w: 1, h: 3 }, 0, { ...T, minCellPx: 30 }).layout.cellPx).toBeCloseTo(40);
  });

  test("a small bag is not blown up past maxCellScale board cells", () => {
    expect(openGrid(BOARD, SIZE, { w: 1, h: 1 }, 0, T).layout.cellPx).toBe(100);
  });

  test("a big grid on a small board keeps a cell a finger can hit", () => {
    expect(openGrid(BOARD, SIZE, { w: 1, h: 3 }, 0, T).layout.cellPx).toBe(44);
  });

  test("a bag turned a quarter shows its grid turned: 3×1 inside is 1×3 on screen", () => {
    const g = openGrid(BOARD, SIZE, { w: 3, h: 1 }, 1, { ...T, minCellPx: 1 });
    expect(g.size).toEqual({ w: 1, h: 3 });
    expect(g.layout.cellPx).toBeCloseTo(40);
    expect(openGrid(BOARD, SIZE, { w: 3, h: 1 }, 2, T).size).toEqual({ w: 3, h: 1 });
  });
});

describe("open grid: screen cells and inner cells", () => {
  // Inside 3×2; a quarter turn shows it 2×3.
  const quarter = openGrid(BOARD, SIZE, { w: 3, h: 2 }, 1, T);
  const half = openGrid(BOARD, SIZE, { w: 3, h: 2 }, 2, T);

  test("a quarter turn clockwise: the top-left inner cell is top-right on screen", () => {
    expect(screenCell(quarter, [0, 0])).toEqual([1, 0]);
    expect(screenCell(quarter, [2, 1])).toEqual([0, 2]);
    expect(screenCell(half, [0, 0])).toEqual([2, 1]);
  });

  test("there and back gives the same cell, at every turn", () => {
    for (const rot of ROTS) {
      const g = openGrid(BOARD, SIZE, { w: 3, h: 2 }, rot, T);
      const all: Cell[] = [0, 1, 2].flatMap((x) => [0, 1].map((y): Cell => [x, y]));
      expect(all.map((c) => innerCell(g, screenCell(g, c)))).toEqual(all);
    }
  });

  test("a frame on screen is the frame of its cells inside: its top-left inner cell", () => {
    // Screen column 0, rows 1–2 = inner row 1, columns 1–2.
    expect(innerFrame(quarter, { x: 0, y: 1, w: 1, h: 2 })).toEqual({ x: 1, y: 1 });
    // Screen row 0, columns 0–1 = inner row 1, columns 1–2.
    expect(innerFrame(half, { x: 0, y: 0, w: 2, h: 1 })).toEqual({ x: 1, y: 1 });
  });

  test("and back: a frame inside is drawn at the top-left screen cell of its cells", () => {
    // Inner row 1, columns 1–2 (2×1) = screen column 0, rows 1–2 (a quarter) or screen row 0, columns 0–1 (a half).
    expect(screenFrame(quarter, { x: 1, y: 1, w: 2, h: 1 })).toEqual({ x: 0, y: 1 });
    expect(screenFrame(half, { x: 1, y: 1, w: 2, h: 1 })).toEqual({ x: 0, y: 0 });
  });
});

describe("open grid: a frame on it as the board sees it", () => {
  // Inside 2×1 at rot 0: 90 px cells, top-left at px (70, 75) (see "as big as fits").
  const g = openGrid(BOARD, SIZE, { w: 2, h: 1 }, 0, T);

  test("the grid draws an item at its cell over the board's", () => {
    expect(gridScale(g, BOARD)).toBeCloseTo(1.8);
  });

  test("a board frame of the same size with the same middle on screen", () => {
    // Screen cell (1, 0), 1×1: px 160…250 × 75…165, middle (205, 120) = board cells (3.9, 2); its frame from (3.4, 1.5).
    const f = boardFrame(g, BOARD, { x: 1, y: 0 }, { w: 1, h: 1 });
    expect(f.x).toBeCloseTo(3.4);
    expect(f.y).toBeCloseTo(1.5);
    // A 2×1 frame over the whole grid: middle (160, 120) = board (3, 2); from (2, 1.5).
    const whole = boardFrame(g, BOARD, { x: 0, y: 0 }, { w: 2, h: 1 });
    expect(whole.x).toBeCloseTo(2);
    expect(whole.y).toBeCloseTo(1.5);
  });
});

describe("open grid of a bag in the puzzle", () => {
  test("its inner grid, in its turn on screen, over the level's board", () => {
    const puzzle = new Puzzle(level({ items: ["hook", "dot"], container: { kind: "box", w: 6, h: 4 } }), catalog);
    puzzle.setLoc(0, { where: "board", x: 0, y: 0, rot: 1 });
    const g = openGridOf(puzzle, 0, BOARD, T);
    // The hook's inside is 3×2 (walls trimmed: "X..", "XXX"); turned a quarter, 2×3 on screen.
    expect(g?.size).toEqual({ w: 2, h: 3 });
    expect(g?.inner).toEqual({ w: 3, h: 2 });
    expect(g?.rot).toBe(1);
    expect(openGridOf(puzzle, 1, BOARD, T)).toBeUndefined();
  });
});
