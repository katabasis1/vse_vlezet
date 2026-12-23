import { describe, expect, test } from "bun:test";
import { Puzzle } from "../../src/core/puzzle";
import { dashedOutline, dashes, ghostCells, hatch, hatchCells, outline } from "../../src/systems/ghost";
import { catalog, level } from "../core/fixtures";

describe("ghost: which cells", () => {
  test("the cells the item would take, clipped by the board edge", () => {
    const puzzle = new Puzzle(level({ items: ["bar3"], container: { kind: "box", w: 3, h: 2 } }), catalog);
    expect(ghostCells(puzzle, 0, 1, 1, 0)).toEqual([[1, 1], [2, 1]]);
    expect(ghostCells(puzzle, 0, -1, 0, 1)).toEqual([]);
    expect(ghostCells(puzzle, 0, 0, -1, 1)).toEqual([[0, 0], [0, 1]]);
    expect(ghostCells(puzzle, 0, 2, 0, 1)).toEqual([[2, 0], [2, 1]]);
  });
});

describe("ghost: on an open grid", () => {
  test("clipped by the grid's edge, not the board's: x, y are cells of the grid", () => {
    const puzzle = new Puzzle(level({ items: ["bar3"], container: { kind: "box", w: 3, h: 2 } }), catalog);
    expect(ghostCells(puzzle, 0, 0, 1, 0, { w: 2, h: 2 })).toEqual([[0, 1], [1, 1]]);
    expect(ghostCells(puzzle, 0, 0, 2, 0, { w: 4, h: 3 })).toEqual([[0, 2], [1, 2], [2, 2]]);
  });
});

describe("ghost: outline of the cells", () => {
  test("one cell: four unit edges, clockwise from the top", () => {
    expect(outline([[2, 3]])).toEqual([
      [2, 3, 3, 3],
      [3, 3, 3, 4],
      [2, 4, 3, 4],
      [2, 3, 2, 4],
    ]);
  });

  test("edges between two cells of the shape are not drawn", () => {
    const edges = outline([[0, 0], [1, 0]]);
    expect(edges.length).toBe(6);
    expect(edges).not.toContainEqual([1, 0, 1, 1]);
    const column = outline([[0, 0], [0, 1]]);
    expect(column.length).toBe(6);
    expect(column).not.toContainEqual([0, 1, 1, 1]);
  });
});

describe("ghost: dashed border and hatching (colour is not the only cue, ART_BIBLE §5)", () => {
  test("a line is cut into dashes with equal gaps; the last dash stops at the end", () => {
    expect(dashes(0, 0, 10, 0, 3)).toEqual([
      [0, 0, 3, 0],
      [6, 0, 9, 0],
    ]);
    expect(dashes(0, 0, 0, 7, 2)).toEqual([
      [0, 0, 0, 2],
      [0, 4, 0, 6],
    ]);
    expect(dashes(0, 0, 0, 5, 2)).toEqual([
      [0, 0, 0, 2],
      [0, 4, 0, 5],
    ]);
  });

  test("dashes follow a line that starts anywhere; a gap that ends exactly at the end adds no empty dash", () => {
    expect(dashes(2, 0, 8, 0, 2)).toEqual([
      [2, 0, 4, 0],
      [6, 0, 8, 0],
    ]);
    expect(dashes(0, 2, 0, 8, 2)).toEqual([
      [0, 2, 0, 4],
      [0, 6, 0, 8],
    ]);
    expect(dashes(0, 0, 4, 0, 1)).toEqual([
      [0, 0, 1, 0],
      [2, 0, 3, 0],
    ]);
  });

  test("a dash longer than the line is the whole line; a zero dash draws nothing", () => {
    expect(dashes(1, 1, 2, 1, 5)).toEqual([[1, 1, 2, 1]]);
    expect(dashes(0, 0, 4, 0, 0)).toEqual([]);
  });

  test("hatching: parallel '/' lines across a square, ends on its sides", () => {
    expect(hatch(10, 5)).toEqual([
      [0, 5, 5, 0],
      [0, 10, 10, 0],
      [5, 10, 10, 5],
    ]);
  });
});

describe("ghost: whole shapes in one list, so the view only strokes segments", () => {
  test("dashed outline: every outer edge cut into dashes", () => {
    expect(dashedOutline([[0, 0]], 0.5)).toEqual([
      [0, 0, 0.5, 0],
      [1, 0, 1, 0.5],
      [0, 1, 0.5, 1],
      [0, 0, 0, 0.5],
    ]);
    expect(dashedOutline([[0, 0], [1, 0]], 0.25).length).toBe(6 * 2);
  });

  test("hatching of every cell, moved onto that cell", () => {
    expect(hatchCells([[2, 1]], 0.5)).toEqual([
      [2, 1.5, 2.5, 1],
      [2, 2, 3, 1],
      [2.5, 2, 3, 1.5],
    ]);
    expect(hatchCells([[0, 0], [5, 5]], 0.5).length).toBe(6);
  });
});
