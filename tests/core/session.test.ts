import { describe, expect, test } from "bun:test";
import { Puzzle, type Loc, type Spot } from "../../src/core/puzzle";
import { KICKS, Session } from "../../src/core/session";
import type { Rot } from "../../src/core/shape";
import { catalog, level } from "./fixtures";
import type { LevelData } from "../../src/core/level";

const at = (x: number, y: number, rot: Rot = 0): Spot => ({ where: "board", x, y, rot });
const tray = (rot: Rot = 0): Loc => ({ where: "tray", rot });
const session = (over: Partial<LevelData> = {}) => new Session(new Puzzle(level(over), catalog));
const locs = (s: Session) => s.puzzle.snapshot();
const box = (w: number, h: number, items: string[]): Partial<LevelData> => ({ container: { kind: "box", w, h }, items });

describe("Session: moving pieces", () => {
  test("placing a tray piece on a legal spot changes the state and counts a move", () => {
    const s = session();
    expect(s.put(0, at(0, 0, 0))).toBe("changed");
    expect(s.puzzle.get(0).loc).toEqual(at(0, 0));
    expect(s.moves).toBe(1);
    expect(s.canUndo).toBe(true);
  });
  test("an illegal spot is refused and leaves no trace", () => {
    const s = session();
    expect(s.put(0, at(1, 0, 0))).toBe("refused");
    expect(locs(s)).toEqual(s.puzzle.initial);
    expect(s.moves).toBe(0);
    expect(s.canUndo).toBe(false);
  });
  test("dropping a piece where it already stands changes nothing", () => {
    const s = session();
    s.put(0, at(0, 0, 0));
    expect(s.put(0, at(0, 0, 0))).toBe("unchanged");
    expect(s.moves).toBe(1);
  });
  test("a board piece goes back to the tray keeping its rotation; a tray piece cannot go to the tray again", () => {
    const s = session(box(3, 3, ["bar3"]));
    s.put(0, at(1, 0, 1));
    expect(s.toTray(0)).toBe("changed");
    expect(s.puzzle.get(0).loc).toEqual(tray(1));
    expect(s.toTray(0)).toBe("unchanged");
    expect(s.moves).toBe(2);
  });
  test("solved when every required piece is on the board", () => {
    const s = session();
    s.put(0, at(0, 0, 0));
    s.put(1, at(0, 1, 0));
    expect(s.puzzle.isSolved()).toBe(false);
    s.put(2, at(2, 1, 0));
    expect(s.puzzle.isSolved()).toBe(true);
  });
});

describe("Session: rotation (GDD R9)", () => {
  test("in the tray a piece turns a quarter clockwise each time", () => {
    const s = session();
    expect(s.rotate(0)).toBe("changed");
    expect(s.rotate(0)).toBe("changed");
    expect(s.puzzle.get(0).loc).toEqual(tray(2));
    expect(s.moves).toBe(2);
  });
  test("a this-side-up piece refuses to turn, in the tray and on the board", () => {
    const s = session(box(2, 2, ["jar"]));
    expect(s.rotate(0)).toBe("refused");
    s.put(0, at(0, 0, 0));
    expect(s.rotate(0)).toBe("refused");
    expect(s.moves).toBe(1);
  });
  test("on the board a piece turns around the centre of its frame", () => {
    const s = session(box(3, 3, ["bar3"]));
    s.put(0, at(0, 1, 0));
    expect(s.rotate(0)).toBe("changed");
    expect(s.puzzle.get(0).loc).toEqual(at(1, 0, 1));
  });
  test("four turns bring an uneven piece back to the same cells (no drift)", () => {
    for (const id of ["bar2", "tee"]) {
      const s = session(box(5, 5, [id]));
      s.put(0, at(1, 1, 0));
      const trail = [1, 2, 3, 4].map(() => (s.rotate(0), s.puzzle.get(0).loc));
      expect(trail[3]).toEqual(at(1, 1, 0));
      expect(trail[1]).toEqual(at(1, 1, 2));
    }
  });
  test("odd turns of a 2-wide piece go up from the centre, even turns come back down", () => {
    const s = session(box(4, 4, ["bar2"]));
    s.put(0, at(1, 1, 0));
    s.rotate(0);
    expect(s.puzzle.get(0).loc).toEqual(at(1, 0, 1));
  });
  test("kick order: in place, right, left, up, down, then the diagonals", () => {
    expect(KICKS).toEqual([[0, 0], [1, 0], [-1, 0], [0, -1], [0, 1], [1, -1], [-1, -1], [1, 1], [-1, 1]]);
  });
  test("when the turned piece does not fit in place, the first fitting kick wins", () => {
    const s = session(box(3, 3, ["bar3"]));
    s.put(0, at(0, 0, 0));
    expect(s.rotate(0)).toBe("changed");
    expect(s.puzzle.get(0).loc).toEqual(at(1, 0, 1));
    const t = session(box(4, 3, ["bar2", "dot"]));
    t.put(0, at(1, 1, 0));
    t.put(1, at(1, 0, 0));
    t.rotate(0);
    expect(t.puzzle.get(0).loc).toEqual(at(2, 0, 1));
    const u = session(box(4, 3, ["bar2", "dot", "dot"]));
    u.put(0, at(1, 1, 0));
    u.put(1, at(1, 0, 0));
    u.put(2, at(2, 0, 0));
    u.rotate(0);
    expect(u.puzzle.get(0).loc).toEqual(at(0, 0, 1));
  });
  test("kicks go up before down", () => {
    const s = session(box(3, 5, ["bar3", "dot"]));
    s.put(0, at(1, 1, 1));
    s.put(1, at(0, 2));
    expect(s.rotate(0)).toBe("changed");
    expect(s.puzzle.get(0).loc).toEqual(at(0, 1, 2));
  });
  test("no room anywhere: the turn is refused and nothing changes", () => {
    const s = session(box(3, 1, ["bar3"]));
    s.put(0, at(0, 0, 0));
    expect(s.rotate(0)).toBe("refused");
    expect(s.puzzle.get(0).loc).toEqual(at(0, 0, 0));
    expect(s.canUndo).toBe(true);
    s.undo();
    expect(s.canUndo).toBe(false);
  });
});

describe("Session: undo, redo, reset (GDD R8)", () => {
  test("undo steps back one action at a time, redo steps forward", () => {
    const s = session();
    s.put(0, at(0, 0, 0));
    s.rotate(2);
    expect(s.undo()).toBe("changed");
    expect(locs(s)).toEqual([at(0, 0), tray(), tray()]);
    expect(s.canRedo).toBe(true);
    expect(s.undo()).toBe("changed");
    expect(locs(s)).toEqual(s.puzzle.initial);
    expect(s.canUndo).toBe(false);
    expect(s.canRedo).toBe(true);
    expect(s.redo()).toBe("changed");
    expect(s.redo()).toBe("changed");
    expect(locs(s)).toEqual([at(0, 0), tray(), tray(1)]);
    expect(s.canRedo).toBe(false);
  });
  test("with nothing to undo or redo, both say unchanged", () => {
    const s = session();
    expect(s.undo()).toBe("unchanged");
    expect(s.redo()).toBe("unchanged");
  });
  test("a new action after undo throws away the whole redo branch", () => {
    const s = session();
    s.put(0, at(0, 0, 0));
    s.put(1, at(0, 1, 0));
    s.undo();
    s.undo();
    s.put(2, at(2, 1, 0));
    expect(s.canRedo).toBe(false);
    expect(s.redo()).toBe("unchanged");
  });
  test("reset puts everything back as the level started, tray rotations included, and can be undone", () => {
    const s = session({ trayRot: [1, 0, 0] });
    s.put(0, at(0, 0, 0));
    s.rotate(1);
    expect(s.reset()).toBe("changed");
    expect(locs(s)).toEqual([tray(1), tray(), tray()]);
    expect(s.undo()).toBe("changed");
    expect(locs(s)).toEqual([at(0, 0), tray(1), tray()]);
  });
  test("reset at the starting position changes nothing and adds no history", () => {
    const s = session();
    expect(s.reset()).toBe("unchanged");
    expect(s.canUndo).toBe(false);
  });
  test("undo, redo and reset are not moves", () => {
    const s = session();
    s.put(0, at(0, 0, 0));
    s.undo();
    s.redo();
    s.reset();
    expect(s.moves).toBe(1);
  });
});
