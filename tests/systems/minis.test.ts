import { describe, expect, test } from "bun:test";
import type { Loc } from "../../src/core/puzzle";
import { miniCell, miniRow, minisOf } from "../../src/systems/minis";

/*
 * Mini icons on a closed container (docs/features/nest-ui.md U5): which items, in what order, where on the frame.
 * Item 0 is the bag; places inside are in the bag's own frame (nesting.md N3).
 */
const BAG: Loc = { where: "board", x: 0, y: 0, rot: 1 };
const inBag = (host: number, x: number, y: number): Loc => ({ where: "inside", host, x, y, rot: 0 });
const TRAY: Loc = { where: "tray", rot: 0 };

describe("minisOf: what a closed container shows (U5)", () => {
  test("an empty container shows nothing", () => {
    expect(minisOf([BAG, TRAY, { where: "board", x: 2, y: 0, rot: 0 }], 0, 3)).toEqual([]);
  });

  test("only what lies right in it, in reading order of the places: row by row, left to right", () => {
    // 1 at (1,1), 2 at (0,1), 3 at (1,0); 4 lies in item 3, so the bag shows item 3 and not its contents.
    const locs = [BAG, inBag(0, 1, 1), inBag(0, 0, 1), inBag(0, 1, 0), inBag(3, 0, 0), TRAY];
    expect(minisOf(locs, 0, 3)).toEqual([
      { kind: "item", idx: 3 },
      { kind: "item", idx: 2 },
      { kind: "item", idx: 1 },
    ]);
    expect(minisOf(locs, 3, 3)).toEqual([{ kind: "item", idx: 4 }]);
  });

  test("up to the limit every item has its icon; over it the last icon becomes the dots", () => {
    const three = [BAG, inBag(0, 0, 0), inBag(0, 1, 0), inBag(0, 0, 1)];
    expect(minisOf(three, 0, 3).map((m) => m.kind)).toEqual(["item", "item", "item"]);
    const four = [...three, inBag(0, 1, 1)];
    expect(minisOf(four, 0, 3)).toEqual([{ kind: "item", idx: 1 }, { kind: "item", idx: 2 }, { kind: "more" }]);
  });
});

describe("miniRow: icons sit upright in a row at the bottom-right corner of the container's last cell on screen (U5)", () => {
  test("the row ends at the corner, the first icon leftmost; centres from the frame centre, px", () => {
    // Boot standing (2×3 frame, cells of 100 px, icons 0.4 cell = 40 px): its last cell (1, 2) has the frame corner.
    const minis = [{ kind: "item", idx: 4 }, { kind: "more" }] as const;
    expect(miniRow(minis, [[0, 0], [0, 1], [0, 2], [1, 2]], 100, 0.4)).toEqual([
      { kind: "item", idx: 4, x: 40, y: 130 },
      { kind: "more", x: 80, y: 130 },
    ]);
  });

  test("a turned L keeps its icons on its body, not over the empty corner of the frame where a neighbour may lie", () => {
    // Boot on its side: frame 3×2, the bottom row is only (0, 1); cells listed in any order.
    const minis = [{ kind: "item", idx: 1 }] as const;
    expect(miniRow(minis, [[0, 1], [2, 0], [1, 0], [0, 0]], 10, 0.5)).toEqual([{ kind: "item", idx: 1, x: -7.5, y: 7.5 }]);
  });

  test("in the bottom row the rightmost cell has the icons", () => {
    const minis = [{ kind: "item", idx: 1 }] as const;
    expect(miniRow(minis, [[1, 1], [0, 1], [2, 0]], 10, 0.5)).toEqual([{ kind: "item", idx: 1, x: 2.5, y: 7.5 }]);
  });
});

describe("miniCell: the item's picture fits its icon by the longer side, proportions kept (D-023)", () => {
  test("cell size for the picture inside a 40-px icon", () => {
    expect(miniCell(40, { w: 1, h: 1 })).toBe(40);
    expect(miniCell(40, { w: 2, h: 1 })).toBe(20);
    expect(miniCell(40, { w: 1, h: 4 })).toBe(10);
  });
});
