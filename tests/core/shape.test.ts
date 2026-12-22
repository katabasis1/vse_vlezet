import { describe, expect, test } from "bun:test";
import { bounds, nextRot, normalize, parseShape, rotate, shapeKey, uniqueRots } from "../../src/core/shape";

describe("parseShape", () => {
  test("reads X cells row by row and shifts them to the origin", () => {
    expect(parseShape(["..", ".X", "XX"])).toEqual([[1, 0], [0, 1], [1, 1]]);
  });
  test("an empty shape is a data error", () => {
    expect(() => parseShape(["..", ".."])).toThrow("Empty shape");
  });
});

describe("normalize", () => {
  test("moves the shape so min x and min y are 0 and sorts row-major", () => {
    expect(normalize([[5, 3], [4, 4], [5, 4]])).toEqual([[1, 0], [0, 1], [1, 1]]);
  });
  test("handles negative coordinates", () => {
    expect(normalize([[-1, -2], [0, -2]])).toEqual([[0, 0], [1, 0]]);
  });
});

describe("rotate (clockwise on screen, y down)", () => {
  const ell = parseShape(["X.", "XX"]);
  test("a horizontal bar becomes vertical", () => {
    expect(rotate(parseShape(["XXX"]), 1)).toEqual([[0, 0], [0, 1], [0, 2]]);
  });
  test("an L turns clockwise: the corner moves from bottom-left to top-left", () => {
    expect(rotate(ell, 1)).toEqual([[0, 0], [1, 0], [0, 1]]);
    expect(rotate(ell, 2)).toEqual([[0, 0], [1, 0], [1, 1]]);
    expect(rotate(ell, 3)).toEqual([[1, 0], [0, 1], [1, 1]]);
  });
  test("rotation 0 returns an equal but separate array", () => {
    const r = rotate(ell, 0);
    expect(r).toEqual(ell);
    expect(r === ell).toBe(false);
  });
});

describe("nextRot", () => {
  test("cycles 0 → 1 → 2 → 3 → 0", () => {
    expect([nextRot(0), nextRot(1), nextRot(2), nextRot(3)]).toEqual([1, 2, 3, 0]);
  });
});

describe("bounds", () => {
  test("width and height of the footprint", () => {
    expect(bounds(parseShape(["XXX", ".X."]))).toEqual({ w: 3, h: 2 });
    expect(bounds(parseShape(["X"]))).toEqual({ w: 1, h: 1 });
  });
});

describe("shapeKey / uniqueRots", () => {
  test("the key ignores where the shape sits", () => {
    expect(shapeKey([[3, 3], [4, 3]])).toBe(shapeKey([[0, 0], [1, 0]]));
    expect(shapeKey([[0, 0], [1, 0]])).not.toBe(shapeKey([[0, 0], [0, 1]]));
  });
  test("distinct footprints: square 1, bar 2, S 2, L 4, T 4", () => {
    expect(uniqueRots(parseShape(["XX", "XX"]))).toEqual([0]);
    expect(uniqueRots(parseShape(["XXX"]))).toEqual([0, 1]);
    expect(uniqueRots(parseShape([".XX", "XX."]))).toEqual([0, 1]);
    expect(uniqueRots(parseShape(["X.", "XX"]))).toEqual([0, 1, 2, 3]);
    expect(uniqueRots(parseShape(["XXX", ".X."]))).toEqual([0, 1, 2, 3]);
  });
});
