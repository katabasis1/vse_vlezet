import { describe, expect, test } from "bun:test";
import { NEST } from "../../src/config/tuning";
import { Puzzle, sameLoc, type Loc } from "../../src/core/puzzle";
import type { Rot } from "../../src/core/shape";
import { catalog, level } from "./fixtures";

const at = (x: number, y: number, rot: Rot = 0): Loc => ({ where: "board", x, y, rot });
const tray = (rot: Rot = 0): Loc => ({ where: "tray", rot });
const inn = (host: number, x: number, y: number, rot: Rot = 0): Loc => ({ where: "inside", host, x, y, rot });
const puzzle = (items: string[], w = 4, h = 4) => new Puzzle(level({ container: { kind: "box", w, h }, items }), catalog);

describe("Puzzle: an item inside another (docs/features/nesting.md N1–N4)", () => {
  test("an item lies on its host's inner grid; the board sees only the host", () => {
    const p = puzzle(["bag", "bar2"]);
    p.setLoc(0, at(0, 0));
    p.setLoc(1, inn(0, 0, 1));
    expect(p.board.toString()).toBe("aa..\naa..\n....\n....");
    expect(p.innerGrid(0)?.toString()).toBe("..\nbb");
    expect(p.get(1).loc).toEqual(inn(0, 0, 1));
  });
  test("only containers have an inner grid", () => {
    const p = puzzle(["bag", "dot", "bar2"]);
    expect(p.innerGrid(1)).toBeUndefined();
    expect(p.canPut(2, inn(1, 0, 0))).toBe(false);
  });
  test("inside, items stay in the frame and do not overlap (N4)", () => {
    const p = puzzle(["bag", "bar2", "bar2"]);
    p.setLoc(1, inn(0, 0, 0));
    expect(p.canPut(2, inn(0, 0, 0))).toBe(false);
    expect(p.canPut(2, inn(0, 1, 1))).toBe(false);
    expect(p.canPut(2, inn(0, 0, -1))).toBe(false);
    expect(p.canPut(2, inn(0, 0, 1))).toBe(true);
    expect(p.canPut(1, inn(0, 0, 1))).toBe(true);
  });
  test("walls of an inner grid hold nothing (N1, N4)", () => {
    const p = puzzle(["hook", "dot", "bar3"]);
    expect(p.innerGrid(0)?.toString()).toBe(".##\n...");
    expect(p.canPut(1, inn(0, 1, 0))).toBe(false);
    expect(p.canPut(1, inn(0, 0, 0))).toBe(true);
    expect(p.canPut(2, inn(0, 0, 1))).toBe(true);
    expect(p.canPut(2, inn(0, 0, 0, 1))).toBe(false);
  });
  test("an item stands only on a grid of its own scale (N2)", () => {
    const p = puzzle(["case", "ring", "dot", "bag"]);
    expect(p.canPut(1, at(0, 0))).toBe(false);
    expect(p.canPut(1, inn(3, 0, 0))).toBe(false);
    expect(p.canPut(1, inn(0, 3, 1))).toBe(true);
    expect(p.canPut(2, inn(0, 0, 0))).toBe(false);
    expect(p.canPut(2, inn(3, 0, 0))).toBe(true);
  });
  test("moving an item from one host to another frees its old cells", () => {
    const p = puzzle(["bag", "bag", "dot"]);
    p.setLoc(2, inn(0, 1, 1));
    p.setLoc(2, inn(1, 0, 0));
    expect(p.innerGrid(0)?.toString()).toBe("..\n..");
    expect(p.innerGrid(1)?.toString()).toBe("c.\n..");
    p.setLoc(2, at(3, 3));
    expect(p.innerGrid(1)?.toString()).toBe("..\n..");
    expect(p.itemAt(3, 3)).toBe(2);
  });
});

describe("Puzzle: contents travel with the host (N3, N5)", () => {
  test("moving, turning or sending the host to the tray keeps what lies in it", () => {
    const p = puzzle(["bag", "bar2"]);
    p.setLoc(1, inn(0, 0, 1));
    p.setLoc(0, at(2, 2));
    p.setLoc(0, at(1, 0, 1));
    p.setLoc(0, tray(3));
    expect(p.get(1).loc).toEqual(inn(0, 0, 1));
    expect(p.innerGrid(0)?.toString()).toBe("..\nbb");
    expect(p.board.toString()).toBe("....\n....\n....\n....");
  });
  test("a turn in the world is the sum of the item's turn and its hosts' turns (N8)", () => {
    const p = puzzle(["bag", "bag", "bar2"]);
    p.setLoc(0, at(0, 0, 3));
    p.setLoc(1, inn(0, 0, 0, 2));
    p.setLoc(2, inn(1, 0, 0, 3));
    expect([p.worldRot(0), p.worldRot(1), p.worldRot(2)]).toEqual([3, 1, 0]);
    p.setLoc(0, tray(1));
    expect(p.worldRot(2)).toBe(2);
  });
});

describe("Puzzle: what cannot go where (N6, N7)", () => {
  test("an item never goes into itself or into what lies in it", () => {
    const p = puzzle(["bag", "bag"]);
    expect(p.canPut(0, inn(0, 0, 0))).toBe(false);
    p.setLoc(1, inn(0, 0, 0));
    expect(p.canPut(0, inn(1, 0, 0))).toBe(false);
    expect(p.canPut(1, at(0, 0))).toBe(true);
  });
  test(`depth: at most ${NEST.maxDepth} containers around an item, the board not counted`, () => {
    expect(NEST.maxDepth).toBe(2);
    const p = puzzle(["bag", "bag", "case", "ring"]);
    p.setLoc(1, inn(0, 0, 0));
    p.setLoc(2, inn(1, 0, 0));
    expect(p.canPut(3, inn(2, 0, 0))).toBe(false);
    p.setLoc(1, at(2, 2));
    expect(p.canPut(3, inn(2, 0, 0))).toBe(true);
  });
  test("depth counts the whole chain that moves: a bag holding a case with a ring cannot go into another bag", () => {
    const p = puzzle(["bag", "bag", "case", "ring"]);
    p.setLoc(2, inn(1, 0, 0));
    p.setLoc(3, inn(2, 0, 0));
    expect(p.canPut(1, inn(0, 0, 0))).toBe(false);
    expect(p.canPut(2, inn(0, 0, 0))).toBe(true);
  });
});

describe("Puzzle: this side up, inside hosts (N8)", () => {
  test("a this-side-up item lies inside only with a world turn of 0", () => {
    const p = puzzle(["bag", "jar"]);
    p.setLoc(0, at(0, 0, 1));
    expect(p.canPut(1, inn(0, 0, 0, 0))).toBe(false);
    expect(p.canPut(1, inn(0, 0, 0, 3))).toBe(true);
  });
  test("a host with such an item inside, at any depth, keeps its turn on the board and in the tray", () => {
    const p = puzzle(["bag", "bag", "jar"]);
    p.setLoc(0, at(0, 0, 1));
    p.setLoc(1, inn(0, 0, 0, 0));
    p.setLoc(2, inn(1, 0, 0, 3));
    expect(p.canPut(0, at(0, 0, 0))).toBe(false);
    expect(p.canPut(0, at(2, 2, 1))).toBe(true);
    expect(p.canPut(0, tray(2))).toBe(false);
    expect(p.canPut(0, tray(1))).toBe(true);
    expect(p.canPut(1, inn(0, 0, 0, 1))).toBe(false);
    expect(p.canPut(1, at(0, 2, 1))).toBe(true);
  });
  test("a this-side-up item alone: rotation 0 everywhere", () => {
    const p = puzzle(["jar"]);
    expect(p.canPut(0, tray(1))).toBe(false);
    expect(p.canPut(0, tray(0))).toBe(true);
  });
});

describe("Puzzle: packed and solved (N10)", () => {
  test("packed: on the board, or inside a packed host; a bag in the tray does not count", () => {
    const p = new Puzzle(level({ container: { kind: "box", w: 2, h: 2 }, items: ["bag", "bar2"], gift: "dot" }), catalog);
    p.setLoc(1, inn(0, 0, 0));
    p.setLoc(2, inn(0, 0, 1));
    expect([p.isPacked(0), p.isPacked(1), p.isPacked(2)]).toEqual([false, false, false]);
    expect(p.isSolved()).toBe(false);
    expect(p.isGiftPlaced()).toBe(false);
    p.setLoc(0, at(0, 0));
    expect([p.isPacked(0), p.isPacked(1), p.isPacked(2)]).toEqual([true, true, true]);
    expect(p.isSolved()).toBe(true);
    expect(p.isGiftPlaced()).toBe(true);
  });
  test("two hosts deep, packed when the outer host is on the board", () => {
    const p = puzzle(["bag", "bag", "dot"]);
    p.setLoc(1, inn(0, 0, 0));
    p.setLoc(2, inn(1, 1, 1));
    expect(p.isPacked(2)).toBe(false);
    p.setLoc(0, at(2, 2));
    expect(p.isPacked(2)).toBe(true);
  });
});

describe("Puzzle: snapshots with nesting", () => {
  test("restore puts hosts, contents and inner grids back, whatever the order of the items", () => {
    const p = puzzle(["jar", "bag", "bag", "dot"]);
    p.setLoc(2, at(0, 0, 1));
    p.setLoc(1, inn(2, 0, 0, 2));
    p.setLoc(0, inn(1, 0, 0, 1));
    p.setLoc(3, inn(1, 0, 1));
    const saved = p.snapshot();
    const grids = [p.board.toString(), p.innerGrid(1)?.toString(), p.innerGrid(2)?.toString()];
    p.restore(p.initial);
    expect(p.board.toString()).toBe("....\n....\n....\n....");
    expect(p.innerGrid(1)?.toString()).toBe("..\n..");
    p.restore(saved);
    expect(p.snapshot()).toEqual(saved);
    expect([p.board.toString(), p.innerGrid(1)?.toString(), p.innerGrid(2)?.toString()]).toEqual(grids);
    expect(grids).toEqual(["cc..\ncc..\n....\n....", "aa\nd.", "bb\nbb"]);
  });
  test("an illegal place inside throws and changes nothing", () => {
    const p = puzzle(["bag", "sq", "dot"]);
    p.setLoc(2, inn(0, 0, 0));
    expect(() => p.setLoc(1, inn(0, 0, 0))).toThrow("cannot stand at 0,0 rot 0 in 0");
    expect(p.get(1).loc).toEqual(tray());
    expect(p.innerGrid(0)?.toString()).toBe("c.\n..");
  });
  test("sameLoc tells hosts apart", () => {
    expect(sameLoc(inn(1, 0, 0), inn(1, 0, 0))).toBe(true);
    expect(sameLoc(inn(1, 0, 0), inn(2, 0, 0))).toBe(false);
    expect(sameLoc(inn(1, 0, 0), at(0, 0))).toBe(false);
    expect(sameLoc(inn(1, 0, 0, 1), inn(1, 0, 0, 0))).toBe(false);
  });
});
