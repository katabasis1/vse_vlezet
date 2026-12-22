import { describe, expect, test } from "bun:test";
import { BLOCKED, Board, FREE } from "../../src/core/board";
import { parseShape } from "../../src/core/shape";

const bar2 = parseShape(["XX"]);

describe("Board", () => {
  test("a new board is free except blocked cells; outside reads as blocked", () => {
    const b = new Board(3, 2, [[1, 0]]);
    expect(b.toString()).toBe(".#.\n...");
    expect(b.get(0, 0)).toBe(FREE);
    expect(b.get(1, 0)).toBe(BLOCKED);
    expect(b.get(-1, 0)).toBe(BLOCKED);
    expect(b.get(3, 0)).toBe(BLOCKED);
    expect(b.get(0, 2)).toBe(BLOCKED);
    expect(b.get(0, -1)).toBe(BLOCKED);
  });

  test("the smallest board is 1×1", () => {
    expect(new Board(1, 1).toString()).toBe(".");
  });

  test("item 0 can also move over its own cells", () => {
    const b = new Board(3, 1);
    b.fill(bar2, 0, 0, 0);
    expect(b.fits(bar2, 1, 0, 0)).toBe(true);
  });

  test("rejects bad sizes and blocked cells outside the grid", () => {
    expect(() => new Board(0, 2)).toThrow("Bad board size");
    expect(() => new Board(2, 0)).toThrow("Bad board size");
    expect(() => new Board(1.5, 2)).toThrow("Bad board size");
    expect(() => new Board(2, 1.5)).toThrow("Bad board size");
    expect(() => new Board(2, 2, [[2, 0]])).toThrow("out of bounds");
  });

  test("an item fits on free cells and not over blocked cells, other items or the edge", () => {
    const b = new Board(3, 2, [[2, 1]]);
    expect(b.fits(bar2, 0, 0)).toBe(true);
    expect(b.fits(bar2, 1, 1)).toBe(false);
    expect(b.fits(bar2, 2, 0)).toBe(false);
    b.fill(bar2, 0, 0, 0);
    expect(b.fits(bar2, 1, 0)).toBe(false);
    expect(b.fits(bar2, 0, 1)).toBe(true);
  });

  test("an item's own cells count as free when it moves (self)", () => {
    const b = new Board(3, 1);
    b.fill(bar2, 0, 0, 4);
    expect(b.fits(bar2, 1, 0)).toBe(false);
    expect(b.fits(bar2, 1, 0, 4)).toBe(true);
    expect(b.fits(bar2, 1, 0, 5)).toBe(false);
  });

  test("fill writes the item index and refuses overlaps or a negative index", () => {
    const b = new Board(3, 2);
    b.fill(bar2, 1, 1, 0);
    expect(b.toString()).toBe("...\n.aa");
    expect(() => b.fill(bar2, 0, 1, 1)).toThrow("does not fit");
    expect(() => b.fill(bar2, 0, 0, -1)).toThrow("index");
    b.fill(bar2, 0, 0, 0);
    expect(b.toString()).toBe("aa.\n.aa");
  });

  test("clear frees only that item's cells", () => {
    const b = new Board(3, 2);
    b.fill(bar2, 0, 0, 0);
    b.fill(bar2, 0, 1, 1);
    b.clear(0);
    expect(b.toString()).toBe("...\nbb.");
  });

  test("counts and lists free and usable cells", () => {
    const b = new Board(3, 2, [[0, 0]]);
    b.fill(bar2, 1, 1, 2);
    expect(b.freeCount()).toBe(3);
    expect(b.usableCount()).toBe(5);
    expect(b.freeCells()).toEqual([[1, 0], [2, 0], [0, 1]]);
  });

  test("toString letters wrap after z", () => {
    const b = new Board(2, 1);
    b.fill([[0, 0]], 0, 0, 25);
    b.fill([[0, 0]], 1, 0, 26);
    expect(b.toString()).toBe("za");
  });
});
