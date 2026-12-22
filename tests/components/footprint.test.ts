import { describe, expect, test } from "bun:test";
import { type BoardLayout, frameUnderFinger, grabOffset, toCells, toPx } from "../../src/components/footprint";

const L: BoardLayout = { originX: 40, originY: 100, cellPx: 64 };

describe("footprint: pixels and board cells", () => {
  test("the board origin is cell (0, 0); one cell is cellPx pixels", () => {
    expect(toCells(L, 40, 100)).toEqual({ x: 0, y: 0 });
    expect(toCells(L, 40 + 64 * 2.5, 100 + 64)).toEqual({ x: 2.5, y: 1 });
    expect(toCells(L, 8, 68)).toEqual({ x: -0.5, y: -0.5 });
  });

  test("toPx is the inverse of toCells", () => {
    expect(toPx(L, 3, 2)).toEqual({ x: 40 + 192, y: 100 + 128 });
    expect(toCells(L, toPx(L, 1.25, 4.5).x, toPx(L, 1.25, 4.5).y)).toEqual({ x: 1.25, y: 4.5 });
  });
});

describe("footprint: where the dragged frame is", () => {
  test("the grab offset is where the finger holds the frame, in cells", () => {
    expect(grabOffset(L, { x: 40 + 64 * 1.5, y: 100 + 64 * 0.25 }, { x: 1, y: 0 })).toEqual({ x: 0.5, y: 0.25 });
  });

  test("without lift the frame keeps the grab offset under the finger", () => {
    const grab = { x: 0.5, y: 0.25 };
    expect(frameUnderFinger(L, { x: 40 + 64 * 3, y: 100 + 64 * 2 }, grab, 0)).toEqual({ x: 2.5, y: 1.75 });
  });

  test("lift raises the frame above the finger by that many cells", () => {
    const grab = { x: 0.5, y: 0.25 };
    expect(frameUnderFinger(L, { x: 40 + 64 * 3, y: 100 + 64 * 2 }, grab, 1.5)).toEqual({ x: 2.5, y: 0.25 });
  });

  test("picking up and dropping in place gives back the same frame", () => {
    const frame = { x: 2, y: 3 };
    const finger = { x: 40 + 64 * 2.7, y: 100 + 64 * 3.4 };
    expect(frameUnderFinger(L, finger, grabOffset(L, finger, frame), 0)).toEqual(frame);
  });
});
