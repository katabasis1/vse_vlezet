import { describe, expect, test } from "bun:test";
import type { Cell } from "../../src/core/shape";
import { blobPx, blobRects } from "../../src/systems/blob";
import type { Rect } from "../../src/systems/layout";

const r9 = (n: number) => Math.round(n * 1e9) / 1e9;
const round = (rs: readonly Rect[]) => rs.map((r) => ({ x: r9(r.x), y: r9(r.y), w: r9(r.w), h: r9(r.h) }));

describe("blob: one soft shape per item, not separate tiles", () => {
  test("a lone cell is one rect inset on every side, no bridges", () => {
    expect(blobRects([[2, 3]], 0.1, 0)).toEqual({ cells: [{ x: 2.1, y: 3.1, w: 0.8, h: 0.8 }], bridges: [] });
  });

  test("two cells side by side get a bridge over their shared edge", () => {
    const b = blobRects([[0, 0], [1, 0]], 0.1, 0);
    expect(b.cells.length).toBe(2);
    expect(b.bridges).toEqual([{ x: 0.9, y: 0.1, w: 0.2, h: 0.8 }]);
  });

  test("the bridge reaches into both cells, so their rounded corners leave no notch", () => {
    expect(round(blobRects([[0, 0], [1, 0]], 0.1, 0.2).bridges)).toEqual([{ x: 0.7, y: 0.1, w: 0.6, h: 0.8 }]);
    expect(round(blobRects([[0, 0], [0, 1]], 0.1, 0.2).bridges)).toEqual([{ x: 0.1, y: 0.7, w: 0.8, h: 0.6 }]);
  });

  test("two cells one above the other get a vertical bridge", () => {
    expect(blobRects([[0, 0], [0, 1]], 0.1, 0).bridges).toEqual([{ x: 0.1, y: 0.9, w: 0.8, h: 0.2 }]);
  });

  test("cells that only touch at a corner get no bridge", () => {
    expect(blobRects([[0, 0], [1, 1]], 0.1, 0).bridges).toEqual([]);
  });

  test("an L of three cells: three cells and two bridges", () => {
    const b = blobRects([[0, 0], [0, 1], [1, 1]], 0.05, 0.1);
    expect([b.cells.length, b.bridges.length]).toEqual([3, 2]);
  });
});

describe("blob in pixels (what fillBlob draws)", () => {
  test("every rectangle scaled by the cell and moved to the origin", () => {
    const cells: Cell[] = [[0, 0], [1, 0]];
    const b = blobPx(cells, { x: 10, y: 20 }, 40, 0.25, 0.1);
    const r = blobRects(cells, 0.25, 0.1);
    const px = ({ x, y, w, h }: { x: number; y: number; w: number; h: number }) => ({ x: 10 + x * 40, y: 20 + y * 40, w: w * 40, h: h * 40 });
    expect(b.cells).toEqual(r.cells.map(px));
    expect(b.bridges).toEqual(r.bridges.map(px));
    expect(b.cells[1]).toEqual({ x: 10 + 1.25 * 40, y: 20 + 0.25 * 40, w: 0.5 * 40, h: 0.5 * 40 });
  });
});
