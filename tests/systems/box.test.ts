import { describe, expect, test } from "bun:test";
import { ART, DRAW } from "../../src/config/tuning";
import { boxRect, cellRects, floorPose, framePose, liningRects, trayPanel } from "../../src/systems/box";

const board = { originX: 100, originY: 50, cellPx: 10 };

describe("box: what the engine draws for the box and the tray, px (ART_BIBLE §6)", () => {
  test("the box is the board plus the cardboard frame on every side; the lid covers exactly this", () => {
    const f = DRAW.frameCells * 10;
    expect(boxRect(board, { w: 3, h: 2 })).toEqual({ x: 100 - f, y: 50 - f, w: 30 + 2 * f, h: 20 + 2 * f });
  });

  test("frame art: centred on the box, as big as the box, at the item scale (docs/features/container-frames.md)", () => {
    const pose = framePose(board, { w: 3, h: 2 });
    const box = boxRect(board, { w: 3, h: 2 });
    expect(pose.scale).toBe(10 / ART.sourceCellPx);
    expect(pose.x).toBeCloseTo(box.x + box.w / 2);
    expect(pose.y).toBeCloseTo(box.y + box.h / 2);
    expect(pose.w * pose.scale).toBeCloseTo(box.w);
    expect(pose.h * pose.scale).toBeCloseTo(box.h);
  });

  test("frame art: its size in texture px does not depend on the cell, so the corners keep their drawn size", () => {
    const small = framePose(board, { w: 7, h: 5 });
    const big = framePose({ originX: 0, originY: 0, cellPx: 70 }, { w: 7, h: 5 });
    const f = DRAW.frameCells * ART.sourceCellPx;
    expect(small.w).toBeCloseTo(7 * ART.sourceCellPx + 2 * f);
    expect(small.h).toBeCloseTo(5 * ART.sourceCellPx + 2 * f);
    expect([big.w, big.h].map((v) => v.toFixed(6))).toEqual([small.w, small.h].map((v) => v.toFixed(6)));
  });

  test("floor: covers the whole screen from a point at or left/above of its corner, at the item scale (docs/features/floor.md)", () => {
    const tile = { w: 640, h: 512 };
    const p = floorPose({ w: 360, h: 640 }, board, tile);
    expect(p.scale).toBe(10 / ART.sourceCellPx);
    expect(p.x).toBeLessThanOrEqual(0);
    expect(p.y).toBeLessThanOrEqual(0);
    expect(p.x + p.w).toBeGreaterThanOrEqual(360);
    expect(p.y + p.h).toBeGreaterThanOrEqual(640);
  });

  test("floor: the tile corner lands on the board corner, so the planks do not slide against the box on a new screen", () => {
    const tile = { w: 640, h: 512 };
    for (const b of [board, { originX: 7, originY: 300, cellPx: 44 }, { originX: 0, originY: 0, cellPx: 70 }]) {
      const p = floorPose({ w: 800, h: 600 }, b, tile);
      const period = { w: tile.w * p.scale, h: tile.h * p.scale };
      const dx = (b.originX - p.x) / period.w;
      const dy = (b.originY - p.y) / period.h;
      expect(dx - Math.round(dx)).toBeCloseTo(0);
      expect(dy - Math.round(dy)).toBeCloseTo(0);
      expect(p.x).toBeGreaterThan(-period.w);
      expect(p.y).toBeGreaterThan(-period.h);
      expect(p.x + p.w).toBeGreaterThanOrEqual(800);
      expect(p.y + p.h).toBeGreaterThanOrEqual(600);
    }
  });

  test("lining: one square per board cell, row by row, half a seam in from each side", () => {
    const s = DRAW.seamCells * 10;
    const rects = liningRects(board, { w: 2, h: 2 });
    expect(rects.map((r) => [r.x, r.y])).toEqual([
      [100 + s / 2, 50 + s / 2],
      [110 + s / 2, 50 + s / 2],
      [100 + s / 2, 60 + s / 2],
      [110 + s / 2, 60 + s / 2],
    ]);
    for (const r of rects) expect([r.w, r.h]).toEqual([10 - s, 10 - s]);
  });

  test("whole cells (blocked corners) in px", () => {
    expect(cellRects(board, [[1, 0], [0, 2]])).toEqual([
      { x: 110, y: 50, w: 10, h: 10 },
      { x: 100, y: 70, w: 10, h: 10 },
    ]);
  });

  test("the tray panel wraps every slot with padding, from the leftmost to the rightmost and the top to the bottom", () => {
    const p = DRAW.trayPadCells;
    const slots = [
      { x: 0.5, y: 3, w: 2, h: 2 },
      { x: 3, y: 3, w: 1, h: 1 },
      { x: -1, y: 5.5, w: 3, h: 1 },
    ];
    const r = trayPanel({ board, slots, tray: "below", trayScale: 1 });
    expect(r.x).toBeCloseTo(100 + (-1 - p) * 10);
    expect(r.y).toBeCloseTo(50 + (3 - p) * 10);
    expect(r.w).toBeCloseTo((4 - -1 + 2 * p) * 10);
    expect(r.h).toBeCloseTo((6.5 - 3 + 2 * p) * 10);
  });
});
