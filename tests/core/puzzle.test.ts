import { describe, expect, test } from "bun:test";
import { Puzzle, sameLoc, type Loc } from "../../src/core/puzzle";
import { catalog, level } from "./fixtures";

const at = (x: number, y: number, rot: 0 | 1 | 2 | 3 = 0): Loc => ({ where: "board", x, y, rot });
const tray = (rot: 0 | 1 | 2 | 3 = 0): Loc => ({ where: "tray", rot });

describe("Puzzle setup", () => {
  test("all items start in the tray with the level's tray rotation; the gift comes last", () => {
    const p = new Puzzle(level({ trayRot: [1, 0, 1], gift: "dot" }), catalog);
    expect(p.items.map((it) => it.def.id)).toEqual(["bar3", "bar2", "dot", "dot"]);
    expect(p.items.map((it) => it.loc)).toEqual([tray(1), tray(0), tray(1), tray(0)]);
    expect(p.items.map((it) => it.isGift)).toEqual([false, false, false, true]);
    expect(p.initial).toEqual(p.snapshot());
  });
  test("obstacles and blocked cells are not free", () => {
    const p = new Puzzle(level({ container: { kind: "box", w: 3, h: 3, blocked: [[0, 0]], obstacles: [{ def: "cat", x: 1, y: 2, rot: 0 }] } }), catalog);
    expect(p.board.toString()).toBe("#..\n...\n.##");
    expect(p.obstacles[0]?.cells).toEqual([[1, 2], [2, 2]]);
    expect(p.freeCount()).toBe(6);
  });
  test("an obstacle without rot lies unrotated", () => {
    const p = new Puzzle(level({ container: { kind: "box", w: 2, h: 2, obstacles: [{ def: "cat", x: 0, y: 1 }] } }), catalog);
    expect(p.board.toString()).toBe("..\n##");
  });
  test("a rotated obstacle blocks its rotated cells", () => {
    const p = new Puzzle(level({ container: { kind: "box", w: 2, h: 2, obstacles: [{ def: "cat", x: 1, y: 0, rot: 1 }] } }), catalog);
    expect(p.board.toString()).toBe(".#\n.#");
  });
  test("unknown item ids fail at construction", () => {
    expect(() => new Puzzle(level({ items: ["piano"] }), catalog)).toThrow("Unknown item id");
  });
});

describe("placing items", () => {
  test("place, move over its own cells, and send back to the tray", () => {
    const p = new Puzzle(level(), catalog);
    p.setLoc(1, at(0, 1));
    expect(p.board.toString()).toBe("...\nbb.");
    expect(p.canPlace(1, 1, 1, 0)).toBe(true);
    p.setLoc(1, at(1, 1));
    expect(p.board.toString()).toBe("...\n.bb");
    expect(p.itemAt(2, 1)).toBe(1);
    p.setLoc(0, at(0, 0));
    expect(p.itemAt(0, 0)).toBe(0);
    expect(p.itemAt(0, 1)).toBe(-1);
    p.setLoc(1, tray(1));
    expect(p.board.toString()).toBe("aaa\n...");
    expect(p.get(1).loc).toEqual(tray(1));
  });
  test("rotation changes the footprint", () => {
    const p = new Puzzle(level({ container: { kind: "box", w: 2, h: 3 } }), catalog);
    expect(p.canPlace(0, 0, 0, 0)).toBe(false);
    expect(p.canPlace(0, 0, 0, 1)).toBe(true);
    p.setLoc(0, at(1, 0, 1));
    expect(p.board.toString()).toBe(".a\n.a\n.a");
  });
  test("an illegal position throws and leaves the board unchanged", () => {
    const p = new Puzzle(level(), catalog);
    p.setLoc(0, at(0, 0));
    expect(() => p.setLoc(1, at(1, 0))).toThrow("cannot stand at 1,0");
    expect(p.board.toString()).toBe("aaa\n...");
    expect(p.get(1).loc).toEqual(tray(0));
  });
  test("a this-side-up item cannot be rotated on the board", () => {
    const p = new Puzzle(level({ items: ["jar"] }), catalog);
    expect(p.canPlace(0, 0, 0, 0)).toBe(true);
    expect(p.canPlace(0, 0, 0, 2)).toBe(false);
  });
  test("asking for a missing item is a programming error", () => {
    const p = new Puzzle(level(), catalog);
    expect(() => p.get(9)).toThrow("No item 9");
  });
});

describe("winning", () => {
  test("solved when every required item is on the board; the gift is optional", () => {
    const p = new Puzzle(level({ container: { kind: "box", w: 3, h: 3 }, gift: "dot" }), catalog);
    expect(p.requiredArea()).toBe(6);
    p.setLoc(0, at(0, 0));
    p.setLoc(1, at(0, 1));
    expect(p.isSolved()).toBe(false);
    p.setLoc(2, at(2, 1));
    expect(p.isSolved()).toBe(true);
    expect(p.isGiftPlaced()).toBe(false);
    p.setLoc(3, at(0, 2));
    expect(p.isGiftPlaced()).toBe(true);
  });
});

describe("snapshot / restore", () => {
  test("restores a layout where two items swapped places", () => {
    const p = new Puzzle(level({ items: ["bar2", "bar2", "dot"] }), catalog);
    p.setLoc(0, at(0, 0));
    p.setLoc(1, at(0, 1));
    const before = p.snapshot();
    p.setLoc(0, tray());
    p.setLoc(1, at(0, 0));
    p.setLoc(0, at(0, 1));
    expect(p.board.toString()).toBe("bb.\naa.");
    p.restore(before);
    expect(p.board.toString()).toBe("aa.\nbb.");
    expect(p.snapshot()).toEqual(before);
  });
  test("restore keeps tray rotations and rejects a snapshot of the wrong size", () => {
    const p = new Puzzle(level(), catalog);
    p.restore([tray(2), at(0, 1), tray(3)]);
    expect(p.snapshot()).toEqual([tray(2), at(0, 1), tray(3)]);
    expect(() => p.restore([tray()])).toThrow("size mismatch");
  });
});

describe("sameLoc", () => {
  test("compares place and rotation", () => {
    expect(sameLoc(tray(1), tray(1))).toBe(true);
    expect(sameLoc(tray(1), tray(2))).toBe(false);
    expect(sameLoc(at(1, 2, 0), at(1, 2, 0))).toBe(true);
    expect(sameLoc(at(1, 2, 0), at(2, 2, 0))).toBe(false);
    expect(sameLoc(at(1, 2, 0), at(1, 1, 0))).toBe(false);
    expect(sameLoc(at(1, 2, 0), at(1, 2, 1))).toBe(false);
    expect(sameLoc(tray(0), at(0, 0, 0))).toBe(false);
    expect(sameLoc(at(0, 0, 0), tray(0))).toBe(false);
  });
});
