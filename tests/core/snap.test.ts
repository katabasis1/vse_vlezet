import { describe, expect, test } from "bun:test";
import type { LevelData } from "../../src/core/level";
import { Puzzle } from "../../src/core/puzzle";
import { snap, snapWith } from "../../src/core/snap";
import { catalog } from "./fixtures";

const puzzle = (w: number, h: number, items: string[], over: Partial<LevelData> = {}) =>
  new Puzzle({ id: "t", container: { kind: "box", w, h }, items, ...over }, catalog);
const put = (p: Puzzle, idx: number, x: number, y: number) => p.setLoc(idx, { where: "board", x, y, rot: 0 });
/** 3×3 box, a dot already standing in the centre; item 1 is the dragged dot. */
function centreTaken(extra: string[] = []): Puzzle {
  const p = puzzle(3, 3, ["dot", "dot", ...extra]);
  put(p, 0, 1, 1);
  return p;
}

describe("snap: the nearest position", () => {
  test("a drop right on a free spot lands there", () => {
    expect(snap(puzzle(3, 3, ["dot"]), 0, 0, 1, 2)).toEqual({ x: 1, y: 2 });
  });
  test("a drop between cells goes to the nearest position, a half rounds up", () => {
    const p = puzzle(3, 3, ["dot"]);
    expect(snap(p, 0, 0, 0.4, 1.6)).toEqual({ x: 0, y: 2 });
    expect(snap(p, 0, 0, 0.5, 1.5)).toEqual({ x: 1, y: 2 });
  });
  test("a drop just past the top-left edge still lands on the edge", () => {
    expect(snap(puzzle(3, 3, ["dot"]), 0, 0, -0.4, -0.3)).toEqual({ x: 0, y: 0 });
  });
  test("the nearest spot counts even in the corner of its zone, with no magnet at all", () => {
    expect(snap(puzzle(3, 3, ["dot"]), 0, 0, 0.45, 0.45, 0)).toEqual({ x: 0, y: 0 });
  });
  test("a placed piece moved a little stays: its own cells count as free", () => {
    const p = puzzle(2, 2, ["sq"]);
    put(p, 0, 0, 0);
    expect(snap(p, 0, 0, 0.3, 0.2)).toEqual({ x: 0, y: 0 });
  });
  test("the piece's rotation decides what fits", () => {
    const p = puzzle(3, 3, ["dot", "bar3"]);
    put(p, 0, 1, 0);
    expect(snap(p, 1, 1, 0, 0)).toEqual({ x: 0, y: 0 });
    expect(snap(p, 1, 0, 0, 0)).toEqual({ x: 0, y: 1 });
  });
});

describe("snap: the magnet (nearest spot taken)", () => {
  test("pulls to a free neighbour within half a cell plus the magnet", () => {
    expect(snap(centreTaken(), 1, 0, 1.1, 1)).toEqual({ x: 2, y: 1 });
  });
  test("the reach is half a cell plus the magnet", () => {
    expect(snap(centreTaken(), 1, 0, 1.15, 1, 0.4)).toEqual({ x: 2, y: 1 });
    expect(snap(centreTaken(), 1, 0, 1.15, 1, 0.3)).toBeUndefined();
  });
  test("the closest of several free spots wins", () => {
    expect(snap(centreTaken(), 1, 0, 1.2, 1.3)).toEqual({ x: 1, y: 2 });
  });
  test("equal distance: reading order, so up, left, right, then down", () => {
    const p = centreTaken(["dot", "dot", "dot"]);
    const order = [2, 3, 4].map((blocker) => {
      const spot = snap(p, 1, 0, 1, 1);
      if (spot) put(p, blocker, spot.x, spot.y);
      return spot;
    });
    expect([...order, snap(p, 1, 0, 1, 1)]).toEqual([{ x: 1, y: 0 }, { x: 0, y: 1 }, { x: 2, y: 1 }, { x: 1, y: 2 }]);
  });
  test("the reach is a circle: a diagonal spot just outside it does not count", () => {
    const p = puzzle(2, 2, ["dot", "dot", "dot", "dot"]);
    put(p, 0, 0, 0);
    put(p, 1, 1, 0);
    put(p, 2, 0, 1);
    expect(snap(p, 3, 0, 0.45, 0.45, 0.1)).toBeUndefined();
    expect(snap(p, 3, 0, 0.45, 0.45, 0.3)).toEqual({ x: 1, y: 1 });
  });
});

describe("snap: no spot, the piece goes back", () => {
  test("nothing free within reach", () => {
    expect(snap(centreTaken(), 1, 0, 1.1, 1, 0)).toBeUndefined();
  });
  test("far off the board", () => {
    expect(snap(puzzle(3, 3, ["dot"]), 0, 0, 10, -7)).toBeUndefined();
  });
  test("a this-side-up piece cannot land turned", () => {
    expect(snap(puzzle(2, 2, ["jar"]), 0, 1, 0, 0)).toBeUndefined();
  });
});

describe("snap on any grid (the open bag, docs/features/nest-ui.md U8)", () => {
  /** A 2×2 grid where only (1, 0) is free. */
  const fits = (x: number, y: number) => x === 1 && y === 0;

  test("the nearest position, then the magnet, on the grid's own cells", () => {
    expect(snapWith(fits, 0.6, 0.2)).toEqual({ x: 1, y: 0 });
    expect(snapWith(fits, 0.4, 0, 0.5)).toEqual({ x: 1, y: 0 });
    expect(snapWith(fits, 0.4, 0, 0)).toBeUndefined();
  });
});
