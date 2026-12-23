import { describe, expect, test } from "bun:test";
import { autoSpot } from "../../src/core/nest";
import { Puzzle, type Spot } from "../../src/core/puzzle";
import type { Rot } from "../../src/core/shape";
import { catalog, level } from "./fixtures";

const at = (x: number, y: number, rot: Rot = 0): Spot => ({ where: "board", x, y, rot });
const inn = (host: number, x: number, y: number, rot: Rot = 0): Spot => ({ where: "inside", host, x, y, rot });
const puzzle = (items: string[]) => new Puzzle(level({ container: { kind: "box", w: 4, h: 4 }, items }), catalog);

describe("autoSpot: a drop on a closed bag (docs/features/nesting.md N12)", () => {
  test("the first free spot in reading order, top to bottom, left to right", () => {
    const p = puzzle(["bag", "bar2", "dot"]);
    expect(autoSpot(p, 2, 0, 0)).toEqual(inn(0, 0, 0));
    p.setLoc(1, inn(0, 0, 0));
    expect(autoSpot(p, 2, 0, 0)).toEqual(inn(0, 0, 1));
    p.setLoc(1, inn(0, 0, 1));
    p.setLoc(2, inn(0, 0, 0));
    expect(autoSpot(p, 2, 0, 0)).toEqual(inn(0, 0, 0));
  });
  test("the turn the item was held with comes first", () => {
    const p = puzzle(["hook", "bar2"]);
    expect(autoSpot(p, 1, 0, 0)).toEqual(inn(0, 0, 1, 0));
    expect(autoSpot(p, 1, 0, 1)).toEqual(inn(0, 0, 0, 1));
    expect(autoSpot(p, 1, 0, 2)).toEqual(inn(0, 0, 1, 2));
  });
  test("when that turn does not fit, the other turns follow clockwise", () => {
    const p = puzzle(["hook", "bar3"]);
    expect(autoSpot(p, 1, 0, 1)).toEqual(inn(0, 0, 1, 2));
    expect(autoSpot(p, 1, 0, 3)).toEqual(inn(0, 0, 1, 0));
  });
  test("in a turned host the item keeps the turn it had on screen", () => {
    const p = puzzle(["bag", "bar2", "jar"]);
    p.setLoc(0, at(0, 0, 1));
    expect(autoSpot(p, 1, 0, 1)).toEqual(inn(0, 0, 0, 0));
    expect(autoSpot(p, 2, 0, 0)).toEqual(inn(0, 0, 0, 3));
  });
  test("nothing when the host is full, holds nothing, or the rules say no", () => {
    const p = puzzle(["bag", "sq", "dot", "ring"]);
    expect(autoSpot(p, 2, 1, 0)).toBeUndefined();
    expect(autoSpot(p, 3, 0, 0)).toBeUndefined();
    expect(autoSpot(p, 0, 0, 0)).toBeUndefined();
    p.setLoc(1, inn(0, 0, 0));
    expect(autoSpot(p, 2, 0, 0)).toBeUndefined();
  });
});
