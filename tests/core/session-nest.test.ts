import { describe, expect, test } from "bun:test";
import { Puzzle, type Loc, type Spot } from "../../src/core/puzzle";
import { Session } from "../../src/core/session";
import type { Rot } from "../../src/core/shape";
import { catalog, level } from "./fixtures";

const at = (x: number, y: number, rot: Rot = 0): Spot => ({ where: "board", x, y, rot });
const tray = (rot: Rot = 0): Loc => ({ where: "tray", rot });
const inn = (host: number, x: number, y: number, rot: Rot = 0): Spot => ({ where: "inside", host, x, y, rot });
const session = (items: string[], w = 4, h = 4) => new Session(new Puzzle(level({ container: { kind: "box", w, h }, items }), catalog));
const loc = (s: Session, idx: number) => s.puzzle.get(idx).loc;

describe("Session: putting items inside (docs/features/nesting.md N3, N11)", () => {
  test("put places an item on a host's inner grid and counts a move; an illegal spot is refused without a trace", () => {
    const s = session(["bag", "bar3"]);
    expect(s.put(1, inn(0, 0, 0, 0))).toBe("refused");
    expect(s.canUndo).toBe(false);
    expect(s.put(1, inn(0, 0, 0, 1))).toBe("refused");
    const t = session(["bag", "bar2"]);
    expect(t.put(1, inn(0, 0, 1, 0))).toBe("changed");
    expect(loc(t, 1)).toEqual(inn(0, 0, 1));
    expect(t.moves).toBe(1);
    expect(t.put(1, inn(0, 0, 1, 0))).toBe("unchanged");
  });
  test("moving a host carries its contents; one undo puts the host back, contents untouched", () => {
    const s = session(["bag", "bar2"]);
    s.put(0, at(0, 0, 0));
    s.put(1, inn(0, 0, 1, 0));
    expect(s.put(0, at(2, 2, 1))).toBe("changed");
    expect(loc(s, 1)).toEqual(inn(0, 0, 1));
    s.undo();
    expect(s.puzzle.snapshot()).toEqual([at(0, 0), inn(0, 0, 1)]);
    s.undo();
    expect(s.puzzle.snapshot()).toEqual([at(0, 0), tray()]);
    s.redo();
    s.redo();
    expect(s.puzzle.snapshot()).toEqual([at(2, 2, 1), inn(0, 0, 1)]);
  });
  test("a host goes to the tray with everything in it (N5)", () => {
    const s = session(["bag", "bar2"]);
    s.put(0, at(0, 0, 1));
    s.put(1, inn(0, 0, 0, 0));
    expect(s.toTray(0)).toBe("changed");
    expect(s.puzzle.snapshot()).toEqual([tray(1), inn(0, 0, 0)]);
  });
  test("taken out to the tray, an item keeps the turn it had on screen (N11)", () => {
    const s = session(["bag", "bar2"]);
    s.put(0, at(0, 0, 3));
    s.put(1, inn(0, 0, 0, 2));
    expect(s.toTray(1)).toBe("changed");
    expect(loc(s, 1)).toEqual(tray(1));
  });
  test("taken out onto the board, an item takes the turn it is dropped with", () => {
    const s = session(["bag", "bar2"]);
    s.put(0, at(0, 0, 1));
    s.put(1, inn(0, 0, 0, 0));
    expect(s.put(1, at(2, 0, 0))).toBe("changed");
    expect(s.puzzle.innerGrid(0)?.toString()).toBe("..\n..");
  });
  test("reset takes everything out of the hosts, as the level started", () => {
    const s = session(["bag", "bar2"]);
    s.put(0, at(0, 0, 0));
    s.put(1, inn(0, 0, 0, 0));
    expect(s.reset()).toBe("changed");
    expect(s.puzzle.snapshot()).toEqual(s.puzzle.initial);
    expect(s.puzzle.innerGrid(0)?.toString()).toBe("..\n..");
  });
});

describe("Session: turning inside and turning hosts (N8, N9)", () => {
  test("inside a host an item turns around the centre of its frame, as on the board", () => {
    const s = session(["bag", "bar2"]);
    s.put(1, inn(0, 0, 1, 0));
    expect(s.rotate(1)).toBe("changed");
    expect(loc(s, 1)).toEqual(inn(0, 0, 0, 1));
    expect(s.rotate(1)).toBe("changed");
    expect(loc(s, 1)).toEqual(inn(0, 0, 1, 2));
  });
  test("inside, kicks stay on the host's grid: a turn that leaves the frame moves over or is refused", () => {
    const s = session(["bag", "bar2", "dot"]);
    s.put(1, inn(0, 0, 0, 0));
    s.put(2, inn(0, 0, 1, 0));
    expect(s.rotate(1)).toBe("changed");
    expect(loc(s, 1)).toEqual(inn(0, 1, 0, 1));
    const t = session(["hook", "bar2", "dot"]);
    t.put(2, inn(0, 0, 0, 0));
    t.put(1, inn(0, 1, 1, 0));
    expect(t.rotate(1)).toBe("refused");
    expect(loc(t, 1)).toEqual(inn(0, 1, 1));
  });
  test("turning a host keeps its contents where they lie in it", () => {
    const s = session(["bag", "bar2"]);
    s.put(0, at(1, 1, 0));
    s.put(1, inn(0, 0, 1, 0));
    expect(s.rotate(0)).toBe("changed");
    expect(s.puzzle.snapshot()).toEqual([at(1, 1, 1), inn(0, 0, 1)]);
    expect(s.puzzle.worldRot(1)).toBe(1);
  });
  test("a host with a this-side-up item inside does not turn, in the tray or on the board", () => {
    const s = session(["bag", "jar"]);
    s.put(1, inn(0, 0, 0, 0));
    expect(s.rotate(0)).toBe("refused");
    s.put(0, at(0, 0, 0));
    expect(s.rotate(0)).toBe("refused");
    expect(s.put(0, at(2, 2, 1))).toBe("refused");
    expect(s.moves).toBe(2);
  });
  test("a this-side-up item goes into a turned host only turned back to 0 in the world", () => {
    const s = session(["bag", "jar"]);
    s.put(0, at(0, 0, 1));
    expect(s.put(1, inn(0, 0, 0, 0))).toBe("refused");
    expect(s.put(1, inn(0, 0, 0, 3))).toBe("changed");
    expect(s.toTray(1)).toBe("changed");
    expect(loc(s, 1)).toEqual(tray(0));
  });
});
