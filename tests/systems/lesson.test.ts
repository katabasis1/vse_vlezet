import { describe, expect, test } from "bun:test";
import c1 from "../../levels/c1.json";
import { Catalog } from "../../src/core/catalog";
import { type LevelData, parseChapter } from "../../src/core/level";
import { Puzzle } from "../../src/core/puzzle";
import { ITEMS } from "../../src/config/items";
import { demoSpot, isLearned, type Lesson, lessonFor, readyFor } from "../../src/systems/lesson";
import { catalog, level } from "../core/fixtures";

const real = new Catalog(ITEMS);
const chapter = parseChapter(c1, real);
const lessonOf = (n: number) => lessonFor(new Puzzle(chapter.levels[n - 1] as LevelData, real));
const lessonIn = (over: Partial<LevelData>) => lessonFor(new Puzzle(level(over), catalog));

describe("the lesson of a level (docs/features/tutorial-hand.md §2.1)", () => {
  test("chapter 1: drag a mitten on level 1, tap the scarf on level 2, the gift on level 3, no hand on 4 and 5", () => {
    expect(lessonOf(1)).toEqual({ kind: "drag", idx: 0, to: { x: 0, y: 0, rot: 0 }, by: "drop" });
    expect(lessonOf(2)).toEqual({ kind: "tap", idx: 0, by: "rotate" });
    expect(lessonOf(3)).toEqual({ kind: "drag", idx: 3, to: { x: 1, y: 2, rot: 0 }, by: "gift" });
    expect(lessonOf(4)).toBeUndefined();
    expect(lessonOf(5)).toBeUndefined();
  });

  test("drag shows the first required item whose tray turn is the one it needs: the copy must not turn by itself", () => {
    const solution = [
      { i: 0, x: 0, y: 0, rot: 0 as const },
      { i: 1, x: 0, y: 1, rot: 0 as const },
      { i: 2, x: 2, y: 1, rot: 0 as const },
    ];
    expect(lessonIn({ trayRot: [1, 0, 0], solution, meta: { teaches: "drag" } })).toEqual({ kind: "drag", idx: 1, to: { x: 0, y: 1, rot: 0 }, by: "drop" });
  });

  test("lessons point only at the board: a solution placement inside a host is never shown", () => {
    const inBag = (rot: 0 | 1) => [{ i: 1, x: 0, y: 0, rot, in: 0 }, { i: 0, x: 0, y: 0, rot: 0 as const }];
    const lvl = { container: { kind: "box" as const, w: 2, h: 2 }, items: ["bag", "bar2"] };
    expect(lessonIn({ ...lvl, solution: inBag(0), meta: { teaches: "drag" } })).toEqual({ kind: "drag", idx: 0, to: { x: 0, y: 0, rot: 0 }, by: "drop" });
    expect(lessonIn({ ...lvl, solution: inBag(1), meta: { teaches: "rotate" } })).toBeUndefined();
  });

  test("tap shows the first item lying turned differently from the solution, even when the solution lists it later", () => {
    const solution = [
      { i: 2, x: 2, y: 1, rot: 0 as const },
      { i: 1, x: 0, y: 1, rot: 0 as const },
      { i: 0, x: 0, y: 0, rot: 0 as const },
    ];
    expect(lessonIn({ trayRot: [0, 1, 1], solution, meta: { teaches: "rotate" } })).toEqual({ kind: "tap", idx: 1, by: "rotate" });
  });

  test("tap: an item counts by its own turn in the solution, not by another item's", () => {
    const solution = [
      { i: 0, x: 0, y: 0, rot: 0 as const },
      { i: 1, x: 0, y: 1, rot: 0 as const },
      { i: 2, x: 2, y: 1, rot: 1 as const },
    ];
    expect(lessonIn({ trayRot: [0, 0, 0], solution, meta: { teaches: "rotate" } })).toEqual({ kind: "tap", idx: 2, by: "rotate" });
  });

  test("no hand without a lesson to show: unknown teaches, no teaches, no solution, no fitting item, no gift", () => {
    const solution = [{ i: 0, x: 0, y: 0, rot: 0 as const }];
    expect(lessonIn({ solution, meta: { teaches: "obstacle" } })).toBeUndefined();
    expect(lessonIn({ solution })).toBeUndefined();
    expect(lessonIn({ meta: { teaches: "drag" } })).toBeUndefined();
    expect(lessonIn({ trayRot: [1, 0, 0], solution, meta: { teaches: "drag" } })).toBeUndefined();
    expect(lessonIn({ solution, meta: { teaches: "rotate" } })).toBeUndefined();
    expect(lessonIn({ solution, meta: { teaches: "gift" } })).toBeUndefined();
    expect(lessonIn({ gift: "dot", solution, meta: { teaches: "gift" } })).toBeUndefined();
  });
});

describe("when a lesson is learned (§2.1, last column)", () => {
  const drag: Lesson = { kind: "drag", idx: 0, to: { x: 0, y: 0, rot: 0 }, by: "drop" };
  const tap: Lesson = { kind: "tap", idx: 0, by: "rotate" };
  const gift: Lesson = { kind: "drag", idx: 3, to: { x: 1, y: 2, rot: 0 }, by: "gift" };

  test("drag: any item on the board, not only the shown one", () => {
    expect(isLearned(drag, { type: "drop", idx: 1 })).toBe(true);
    expect(isLearned(drag, { type: "rotate", idx: 0, ok: true })).toBe(false);
  });

  test("tap: any turn that worked; a refused turn teaches nothing", () => {
    expect(isLearned(tap, { type: "rotate", idx: 2, ok: true })).toBe(true);
    expect(isLearned(tap, { type: "rotate", idx: 0, ok: false })).toBe(false);
    expect(isLearned(tap, { type: "drop", idx: 0 })).toBe(false);
  });

  test("gift: only the gift on the board", () => {
    expect(isLearned(gift, { type: "drop", idx: 3 })).toBe(true);
    expect(isLearned(gift, { type: "drop", idx: 0 })).toBe(false);
    expect(isLearned(gift, { type: "rotate", idx: 3, ok: true })).toBe(false);
  });
});

describe("ready for the hand (§2.2): the lesson item lies in the tray and nothing is in hand", () => {
  const lesson: Lesson = { kind: "drag", idx: 0, to: { x: 0, y: 0, rot: 0 }, by: "drop" };
  const idle = () => ({ kind: "idle" as const });

  test("all idle and the item in the tray: ready", () => {
    const p = new Puzzle(level(), catalog);
    expect(readyFor(lesson, p, idle)).toBe(true);
  });

  test("any item pressed, dragged, turning or flying home: not ready", () => {
    const p = new Puzzle(level(), catalog);
    for (const kind of ["dragging", "rotating", "returning"] as const) {
      expect(readyFor(lesson, p, (i) => (i === 2 ? ({ kind, queued: false } as never) : idle()))).toBe(false);
    }
  });

  test("the lesson item on the board: not ready, there is nothing to show", () => {
    const p = new Puzzle(level(), catalog);
    p.get(0).loc = { where: "board", x: 0, y: 0, rot: 0 };
    expect(readyFor(lesson, p, idle)).toBe(false);
  });
});

describe("where the demo ends (§2.1)", () => {
  const home = { x: 7.5, y: 3.25, rot: 1 } as const;

  test("a drag ends on its spot from the solution, a tap on the item where it lies now", () => {
    expect(demoSpot({ kind: "drag", idx: 0, to: { x: 1, y: 2, rot: 0 }, by: "drop" }, home)).toEqual({ x: 1, y: 2, rot: 0 });
    expect(demoSpot({ kind: "tap", idx: 0, by: "rotate" }, home)).toEqual(home);
  });
});
