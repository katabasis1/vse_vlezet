import { describe, expect, test } from "bun:test";
import { bounds } from "../../src/core/shape";
import { Puzzle } from "../../src/core/puzzle";
import { levelLayout, overTray, puzzleLayout, slotSize, trayFrame, trayScales, traySideOf, traySlots } from "../../src/systems/layout";
import { catalog, level } from "../core/fixtures";
import { INPUT, TRAY } from "../../src/config/tuning";

const G = TRAY.gapCells;
const xy = (rects: readonly { x: number; y: number }[]) => rects.map(({ x, y }) => ({ x, y }));

describe("layout v0: tray slots", () => {
  test("a rotatable item gets a square slot, so turning it in the tray moves nothing", () => {
    expect(slotSize({ w: 3, h: 1 }, false)).toEqual({ w: 3, h: 3 });
    expect(slotSize({ w: 1, h: 2 }, false)).toEqual({ w: 2, h: 2 });
    expect(slotSize({ w: 1, h: 2 }, true)).toEqual({ w: 1, h: 2 });
  });

  test("slots go left to right under the board, rows centred, and wrap at the width", () => {
    const slots = xy(traySlots([{ w: 3, h: 1 }, { w: 2, h: 1 }, { w: 1, h: 1 }], 3 + G + 2, 4, "below"));
    const row1 = 3 + G + 2;
    const width = row1;
    expect(slots).toEqual([
      { x: (width - row1) / 2, y: 4 + G },
      { x: (width - row1) / 2 + 3 + G, y: 4 + G },
      { x: (width - 1) / 2, y: 4 + G + 1 + G },
    ]);
  });

  test("a row is as tall as its tallest slot", () => {
    const slots = xy(traySlots([{ w: 2, h: 2 }, { w: 2, h: 1 }, { w: 1, h: 1 }], 4.5, 3, "below"));
    expect(slots[2]).toEqual({ x: (4.5 - 1) / 2, y: 3 + G + 2 + G });
  });

  test("tray order is kept: a small item later never jumps back into an earlier row", () => {
    const slots = xy(traySlots([{ w: 2, h: 1 }, { w: 3, h: 1 }, { w: 1, h: 1 }], 2 + G + 1, 2, "below"));
    expect(slots.map((s) => s.y)).toEqual([2 + G, 2 + G + 1 + G, 2 + G + 2 * (1 + G)]);
  });

  test("an item wider than the row still gets its own row", () => {
    const slots = traySlots([{ w: 5, h: 1 }, { w: 1, h: 1 }], 3, 2, "below");
    expect(slots).toEqual([
      { x: (3 - 5) / 2, y: 2 + G, w: 5, h: 1 },
      { x: (3 - 1) / 2, y: 2 + G + 1 + G, w: 1, h: 1 },
    ]);
  });

  test("an item sits in the middle of its slot", () => {
    expect(trayFrame({ x: 1, y: 5 }, { w: 3, h: 3 }, { w: 1, h: 3 })).toEqual({ x: 2, y: 5 });
    expect(trayFrame({ x: 1, y: 5 }, { w: 3, h: 3 }, { w: 3, h: 1 })).toEqual({ x: 1, y: 6 });
  });
});

describe("layout v0: fit the screen", () => {
  test("the cell is the largest that fits board and tray with margins; everything is centred", () => {
    const M = TRAY.marginCells;
    const l = levelLayout({ x: 0, y: 0, w: 400, h: 800 }, { w: 6, h: 4 }, [{ w: 3, h: 1 }, { w: 2, h: 1 }], "below");
    const width = 6;
    const height = 4 + G + 1;
    const cell = Math.min(400 / (width + 2 * M), 800 / (height + 2 * M));
    expect(l.board.cellPx).toBeCloseTo(cell, 9);
    expect(l.board.originX).toBeCloseTo((400 - 6 * cell) / 2, 9);
    expect(l.board.originY).toBeCloseTo((800 - height * cell) / 2, 9);
    expect(l.slots.length).toBe(2);
  });

  test("a wide screen is limited by height", () => {
    const M = TRAY.marginCells;
    const l = levelLayout({ x: 0, y: 0, w: 2000, h: 300 }, { w: 3, h: 2 }, [{ w: 1, h: 1 }], "below");
    expect(l.board.cellPx).toBeCloseTo(300 / (2 + G + 1 + 2 * M), 9);
  });

  test("the picture fits the given screen rectangle: a band of buttons above shifts and shrinks it", () => {
    const full = levelLayout({ x: 0, y: 0, w: 400, h: 600 }, { w: 3, h: 3 }, [{ w: 1, h: 1 }], "below");
    const below = levelLayout({ x: 10, y: 64, w: 400, h: 536 }, { w: 3, h: 3 }, [{ w: 1, h: 1 }], "below");
    expect(below.board.cellPx).toBeCloseTo(Math.min(full.board.cellPx, 536 / (3 + G + 1 + 2 * TRAY.marginCells)), 9);
    expect(below.board.originX).toBeCloseTo(10 + (400 - 3 * below.board.cellPx) / 2, 9);
    expect(below.board.originY).toBeCloseTo(64 + (536 - (3 + G + 1) * below.board.cellPx) / 2, 9);
  });

  test("the tray can be wider than the board when one item is", () => {
    const M = TRAY.marginCells;
    const l = levelLayout({ x: 0, y: 0, w: 1000, h: 1000 }, { w: 2, h: 2 }, [{ w: 4, h: 1 }], "below");
    expect(l.board.cellPx).toBeCloseTo(1000 / (4 + 2 * M), 9);
    expect(l.slots[0]).toEqual({ x: -1, y: 2 + G, w: 4, h: 1 });
    expect(l.board.originX).toBeCloseTo((1000 - 2 * l.board.cellPx) / 2, 9);
  });
});

describe("S1.4: which side the tray takes", () => {
  test("a play area wider than tall is landscape: the tray goes right; tall or square: below", () => {
    expect(traySideOf({ w: 800, h: 360 })).toBe("right");
    expect(traySideOf({ w: 360, h: 800 })).toBe("below");
    expect(traySideOf({ w: 500, h: 500 })).toBe("below");
  });
});

describe("S1.4: the tray on the right (landscape)", () => {
  test("slots go top to bottom right of the board, columns centred, and wrap at the board's height", () => {
    const slots = xy(traySlots([{ w: 1, h: 3 }, { w: 1, h: 2 }, { w: 1, h: 1 }], 4, 3 + G + 2, "right"));
    const col1 = 3 + G + 2;
    expect(slots).toEqual([
      { x: 4 + G, y: 0 },
      { x: 4 + G, y: 3 + G },
      { x: 4 + G + 1 + G, y: (col1 - 1) / 2 },
    ]);
  });

  test("a column is as wide as its widest slot", () => {
    const slots = xy(traySlots([{ w: 2, h: 2 }, { w: 1, h: 2 }, { w: 1, h: 1 }], 3, 4.5, "right"));
    expect(slots[2]).toEqual({ x: 3 + G + 2 + G, y: (4.5 - 1) / 2 });
  });

  test("it is the portrait tray turned on its side: same slots with x and y swapped", () => {
    const sizes = [{ w: 2, h: 1 }, { w: 3, h: 2 }, { w: 1, h: 1 }, { w: 2, h: 2 }];
    const right = traySlots(sizes, 3, 4, "right");
    const below = traySlots(sizes.map(({ w, h }) => ({ w: h, h: w })), 4, 3, "below");
    expect(right).toEqual(below.map(({ x, y, w, h }) => ({ x: y, y: x, w: h, h: w })));
  });

  test("the cell is the largest that fits board and tray side by side; the picture is centred", () => {
    const M = TRAY.marginCells;
    const l = levelLayout({ x: 0, y: 0, w: 800, h: 360 }, { w: 4, h: 4 }, [{ w: 2, h: 2 }, { w: 1, h: 1 }], "right");
    const width = 4 + G + 2;
    const height = 4;
    const cell = Math.min(800 / (width + 2 * M), 360 / (height + 2 * M));
    expect(l.tray).toBe("right");
    expect(xy(l.slots)).toEqual([{ x: 4 + G, y: (4 - 3.5) / 2 }, { x: 4 + G, y: (4 - 3.5) / 2 + 2 + G }]);
    expect(l.board.cellPx).toBeCloseTo(cell, 9);
    expect(l.board.originX).toBeCloseTo((800 - width * cell) / 2, 9);
    expect(l.board.originY).toBeCloseTo((360 - 4 * cell) / 2, 9);
  });

  test("a column taller than the board sticks out above and below it, still on screen", () => {
    const M = TRAY.marginCells;
    const l = levelLayout({ x: 0, y: 0, w: 1000, h: 1000 }, { w: 2, h: 2 }, [{ w: 1, h: 4 }], "right");
    expect(l.slots[0]).toEqual({ x: 2 + G, y: -1, w: 1, h: 4 });
    expect(l.board.cellPx).toBeCloseTo(1000 / (4 + 2 * M), 9);
    expect(l.board.originY).toBeCloseTo((1000 - 2 * l.board.cellPx) / 2, 9);
    expect(l.board.originY + (l.slots[0]?.y ?? 0) * l.board.cellPx).toBeGreaterThanOrEqual(0);
  });

  test("the portrait layout says its tray is below", () => {
    expect(levelLayout({ x: 0, y: 0, w: 360, h: 800 }, { w: 3, h: 3 }, [{ w: 1, h: 1 }], "below").tray).toBe("below");
  });
});

describe("S1.4: over the tray (the drop and the ghost)", () => {
  const board = { w: 4, h: 3 };
  test("tray below: the frame's centre is below the board's bottom edge", () => {
    expect(overTray("below", board, { x: 2, y: 3.01 })).toBe(true);
    expect(overTray("below", board, { x: 2, y: 3 })).toBe(false);
    expect(overTray("below", board, { x: 9, y: 1 })).toBe(false);
  });
  test("tray right: the frame's centre is right of the board's right edge", () => {
    expect(overTray("right", board, { x: 4.01, y: 1 })).toBe(true);
    expect(overTray("right", board, { x: 4, y: 1 })).toBe(false);
    expect(overTray("right", board, { x: 1, y: 9 })).toBe(false);
  });
});

describe("S1.4: the tray row as wide as gives the largest cell (not only as wide as the box)", () => {
  const sq = (n: number) => ({ w: n, h: n });
  test("traySlots takes a row limit: wider rows hold more slots, still centred on the board", () => {
    expect(xy(traySlots([sq(2), sq(2), sq(2)], 2, 2, "below", 2 + G + 2))).toEqual([
      { x: (2 - (4 + G)) / 2, y: 2 + G },
      { x: (2 - (4 + G)) / 2 + 2 + G, y: 2 + G },
      { x: 0, y: 2 + G + 2 + G },
    ]);
    expect(xy(traySlots([sq(2), sq(2), sq(2)], 2, 2, "right", 2 + G + 2))).toEqual([
      { x: 2 + G, y: (2 - (4 + G)) / 2 },
      { x: 2 + G, y: (2 - (4 + G)) / 2 + 2 + G },
      { x: 2 + G + 2 + G, y: 0 },
    ]);
  });
  test("portrait: two slots a row beat one under the narrow box when the cell gets larger", () => {
    const M = TRAY.marginCells;
    const l = levelLayout({ x: 0, y: 0, w: 360, h: 520 }, sq(2), [sq(2), sq(2), sq(2)], "below");
    const row = 4 + G;
    const height = 2 + G + 2 + G + 2;
    const cell = Math.min(360 / (row + 2 * M), 520 / (height + 2 * M));
    expect(cell).toBeGreaterThan(520 / (2 + 3 * (G + 2) + 2 * M));
    expect(l.board.cellPx).toBeCloseTo(cell, 9);
    expect(xy(l.slots)).toEqual([
      { x: (2 - row) / 2, y: 2 + G },
      { x: (2 - row) / 2 + 2 + G, y: 2 + G },
      { x: 0, y: 2 + G + 2 + G },
    ]);
    expect(l.board.originX).toBeCloseTo((360 - row * cell) / 2 + ((row - 2) / 2) * cell, 9);
    expect(l.board.originY).toBeCloseTo((520 - height * cell) / 2, 9);
  });
  test("all slots in one row when that is best", () => {
    const l = levelLayout({ x: 0, y: 0, w: 500, h: 300 }, sq(1), [sq(1), sq(1), sq(1)], "below");
    const row = 3 + 2 * G;
    expect(xy(l.slots).map((s) => s.y)).toEqual([1 + G, 1 + G, 1 + G]);
    expect(l.board.cellPx).toBeCloseTo(Math.min(500 / (row + 2 * TRAY.marginCells), 300 / (1 + G + 1 + 2 * TRAY.marginCells)), 9);
  });
  test("the best row may start at any slot, not only the first", () => {
    const l = levelLayout({ x: 0, y: 0, w: 350, h: 500 }, sq(1), [{ w: 2, h: 1 }, sq(1), sq(1)], "below");
    expect(xy(l.slots).map((s) => s.y)).toEqual([1 + G, 1 + G + 1 + G, 1 + G + 1 + G]);
    expect(l.board.cellPx).toBeCloseTo(Math.min(350 / (2 + G + 2 * TRAY.marginCells), 500 / (1 + G + 1 + G + 1 + 2 * TRAY.marginCells)), 9);
  });
  test("a tie keeps the narrow tray under the box", () => {
    const l = levelLayout({ x: 0, y: 0, w: 550, h: 800 }, sq(2), [sq(2), sq(2)], "below");
    expect(l.board.cellPx).toBeCloseTo(100, 9);
    expect(xy(l.slots)).toEqual([{ x: 0, y: 2 + G }, { x: 0, y: 2 + G + 2 + G }]);
  });
  test("landscape: the same turned on its side, two slots a column", () => {
    const l = levelLayout({ x: 0, y: 0, w: 520, h: 360 }, sq(2), [sq(2), sq(2), sq(2)], "right");
    const col = 4 + G;
    expect(xy(l.slots)).toEqual([
      { x: 2 + G, y: (2 - col) / 2 },
      { x: 2 + G, y: (2 - col) / 2 + 2 + G },
      { x: 2 + G + 2 + G, y: 0 },
    ]);
    expect(l.board.cellPx).toBeCloseTo(Math.min(520 / (2 + G + 2 + G + 2 + 2 * TRAY.marginCells), 360 / (col + 2 * TRAY.marginCells)), 9);
  });
  test("landscape: a column's limit is measured in slot heights", () => {
    const l = levelLayout({ x: 0, y: 0, w: 350, h: 600 }, sq(1), [{ w: 1, h: 2 }, sq(1)], "right");
    expect(xy(l.slots).map((s) => s.x)).toEqual([1 + G, 1 + G]);
    expect(l.board.cellPx).toBeCloseTo(Math.min(350 / (1 + G + 1 + 2 * TRAY.marginCells), 600 / (2 + G + 1 + 2 * TRAY.marginCells)), 9);
  });
  test("never a smaller cell than the box-wide tray", () => {
    const cases = [
      [{ x: 0, y: 0, w: 320, h: 448 }, { w: 4, h: 4 }, [sq(3), sq(3), sq(2), sq(1), sq(2)], "below"],
      [{ x: 0, y: 0, w: 512, h: 304 }, { w: 4, h: 4 }, [sq(3), sq(3), sq(2), sq(1), sq(2)], "right"],
      [{ x: 0, y: 0, w: 360, h: 520 }, { w: 3, h: 2 }, [sq(3), sq(2), sq(1)], "below"],
    ] as const;
    for (const [view, board, sizes, side] of cases) {
      const v0 = traySlots(sizes, board.w, board.h, side);
      const w = Math.max(board.w, ...v0.map((s) => s.x + s.w)) - Math.min(0, ...v0.map((s) => s.x));
      const h = Math.max(board.h, ...v0.map((s) => s.y + s.h)) - Math.min(0, ...v0.map((s) => s.y));
      const m = 2 * TRAY.marginCells;
      expect(levelLayout(view, board, sizes, side).board.cellPx).toBeGreaterThan(Math.min(view.w / (w + m), view.h / (h + m)));
    }
  });
});

describe("S1.4: a puzzle's layout", () => {
  test("slots from each item's bounds, square when it can turn (what the scene and the level sheets use)", () => {
    const view = { x: 0, y: 64, w: 360, h: 520 };
    const p = new Puzzle(level({ container: { kind: "box", w: 3, h: 2 }, items: ["bar3", "jar", "dot"] }), catalog);
    const sizes = p.items.map((it) => slotSize(bounds(it.def.cells), it.def.noRotate));
    expect(puzzleLayout(view, p, "below")).toEqual(levelLayout(view, p.board, sizes, "below"));
    expect(puzzleLayout(view, p, "right")).toEqual(levelLayout(view, p.board, sizes, "right"));
    expect(sizes).toEqual([{ w: 3, h: 3 }, { w: 1, h: 2 }, { w: 1, h: 1 }]);
  });
});

describe("tray scale: a shrunken tray buys the cell (adaptive-layout §2, user decision on c1-l05, 2026-12-22)", () => {
  test("at scale 0.5 the slots and the gaps between them halve; the gap to the board stays", () => {
    const s = traySlots([{ w: 2, h: 2 }, { w: 2, h: 2 }], 4, 3, "below", 4, 0.5);
    const row = 1 + G / 2 + 1;
    expect(s).toEqual([
      { x: (4 - row) / 2, y: 3 + G, w: 1, h: 1 },
      { x: (4 - row) / 2 + 1 + G / 2, y: 3 + G, w: 1, h: 1 },
    ]);
  });
  test("landscape: the same, on its side", () => {
    const s = traySlots([{ w: 2, h: 2 }], 3, 4, "right", 4, 0.5);
    expect(s).toEqual([{ x: 3 + G, y: 1.5, w: 1, h: 1 }]);
  });
  test("the scales tried: 1 down to TRAY.minScale in TRAY.scaleStep steps, exact decimals", () => {
    const s = trayScales();
    expect(s[0]).toBe(1);
    expect(s.at(-1)).toBe(TRAY.minScale);
    expect(s[1]).toBe(Math.round((1 - TRAY.scaleStep) * 100) / 100);
    for (let i = 1; i < s.length; i++) expect((s[i - 1] ?? 0) - (s[i] ?? 0)).toBeCloseTo(TRAY.scaleStep);
  });
  test("full size while the cell is big enough", () => {
    const l = levelLayout({ x: 0, y: 0, w: 400, h: 800 }, { w: 3, h: 3 }, [{ w: 1, h: 1 }], "below");
    expect(l.trayScale).toBe(1);
  });
  test("cramped: the tray shrinks just enough for a cell of INPUT.minCellCssPx, not more", () => {
    // 2×2 board, two 2×2 slots in 220×220 px: full size gives 40 px; 0.75 is the first step at 44.
    const l = levelLayout({ x: 0, y: 0, w: 220, h: 220 }, { w: 2, h: 2 }, [{ w: 2, h: 2 }, { w: 2, h: 2 }], "below");
    expect(l.trayScale).toBe(0.75);
    expect(l.board.cellPx).toBeCloseTo(INPUT.minCellCssPx);
    expect(l.slots[0]).toEqual({ x: (2 - 3.375) / 2, y: 2 + G, w: 1.5, h: 1.5 });
  });
  test("hopeless: never below TRAY.minScale, and the cell is the largest that scale gives", () => {
    const l = levelLayout({ x: 0, y: 0, w: 100, h: 100 }, { w: 2, h: 2 }, [{ w: 2, h: 2 }, { w: 2, h: 2 }], "below");
    expect(l.trayScale).toBe(TRAY.minScale);
    expect(l.board.cellPx).toBeLessThan(INPUT.minCellCssPx);
  });
});
