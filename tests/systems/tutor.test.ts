import { describe, expect, test } from "bun:test";
import c1 from "../../levels/c1.json";
import { type DragState, IDLE } from "../../src/components/drag";
import { ITEMS } from "../../src/config/items";
import { TUTORIAL } from "../../src/config/tuning";
import { Catalog } from "../../src/core/catalog";
import { type LevelData, parseChapter } from "../../src/core/level";
import { Puzzle } from "../../src/core/puzzle";
import { EventBus } from "../../src/ecs/events";
import { demoFor, demoFrame } from "../../src/systems/demo";
import type { Lesson } from "../../src/systems/lesson";
import { demoWay, type Tutor, tutorFor } from "../../src/systems/tutor";
import { catalog, level } from "../core/fixtures";

const real = new Catalog(ITEMS);
const chapter = parseChapter(c1, real);
const puzzleOf = (n: number) => new Puzzle(chapter.levels[n - 1] as LevelData, real);
const T = { startDelayMs: 600, idleMs: 5000 };
const idle = (_idx: number): DragState => IDLE;
const held = (idx: number): DragState => (idx === 1 ? { kind: "dragging" } : IDLE);

/** `ms` of the lesson clock in frames of 100 ms. */
function run(t: Tutor, ms: number, stateOf: (idx: number) => DragState = idle): void {
  for (let s = 0; s < ms; s += 100) t.tick(100, stateOf);
}

function tutorOn(n: number, firstVisit = true): Tutor {
  const tutor = tutorFor(puzzleOf(n), firstVisit, T);
  if (!tutor) throw new Error(`no lesson on level ${n}`);
  return tutor;
}

/** A tutor on chapter 1 level `n`, listening to a bus, already showing the hand. */
function showing(n: number): { tutor: Tutor; bus: EventBus } {
  const tutor = tutorOn(n);
  const bus = new EventBus();
  tutor.listen(bus);
  run(tutor, T.startDelayMs);
  return { tutor, bus };
}

describe("the tutor of a level (docs/features/tutorial-hand.md §2)", () => {
  test("levels 1–3 of chapter 1 have one, with their lesson; levels 4 and 5 have none", () => {
    expect([1, 2, 3].map((n) => tutorOn(n).lesson.kind)).toEqual(["drag", "tap", "drag"]);
    expect(tutorFor(puzzleOf(4), true, T)).toBeUndefined();
    expect(tutorFor(puzzleOf(5), true, T)).toBeUndefined();
  });

  test("first visit: the hand after startDelayMs; a level already won: only after idleMs", () => {
    const fresh = tutorOn(1);
    run(fresh, 500);
    expect(fresh.shown).toBe(false);
    run(fresh, 100);
    expect(fresh.shown).toBe(true);
    const again = tutorOn(1, false);
    run(again, 4900);
    expect(again.shown).toBe(false);
    run(again, 100);
    expect(again.shown).toBe(true);
  });

  test("tuned by TUTORIAL unless told otherwise", () => {
    const t = tutorFor(puzzleOf(1), true) as Tutor;
    run(t, TUTORIAL.startDelayMs - 100);
    expect(t.shown).toBe(false);
    run(t, 100);
    expect(t.shown).toBe(true);
  });

  test("an item in hand keeps the hand away, however long it is held", () => {
    const t = tutorOn(1);
    run(t, 60_000, held);
    expect(t.shown).toBe(false);
  });

  test("the hand hides on any press and comes back after idleMs", () => {
    const { tutor } = showing(1);
    tutor.press();
    expect(tutor.shown).toBe(false);
    run(tutor, T.idleMs - 100);
    expect(tutor.shown).toBe(false);
    run(tutor, 100);
    expect(tutor.shown).toBe(true);
  });

  test("an item put on the board teaches the drag: the hand does not come back", () => {
    const { tutor, bus } = showing(1);
    bus.emit("item:drop", { idx: 1, x: 0, y: 1, rot: 0 });
    run(tutor, 60_000);
    expect(tutor.shown).toBe(false);
  });

  test("a turn that worked teaches the tap; one that did not, does not", () => {
    const { tutor, bus } = showing(2);
    bus.emit("item:rotate", { idx: 0, rot: 1, ok: false });
    expect(tutor.shown).toBe(true);
    bus.emit("item:rotate", { idx: 0, rot: 1, ok: true });
    run(tutor, 60_000);
    expect(tutor.shown).toBe(false);
  });

  test("the gift lesson is learned by the gift alone, not by another item", () => {
    const { tutor, bus } = showing(3);
    bus.emit("item:drop", { idx: 0, x: 0, y: 0, rot: 0 });
    expect(tutor.shown).toBe(true);
    bus.emit("item:drop", { idx: 3, x: 1, y: 2, rot: 0 });
    run(tutor, 60_000);
    expect(tutor.shown).toBe(false);
  });

  test("the win ends the lesson even if it was not learned", () => {
    const { tutor, bus } = showing(2);
    bus.emit("level:complete", { levelId: "c1-l02", stars: 1, hintsUsed: 0, gift: false, ms: 1, moves: 1 });
    run(tutor, 60_000);
    expect(tutor.shown).toBe(false);
  });

  test("the frame is the lesson's demo at the time since the hand came; a new screen starts the cycle again", () => {
    const { tutor } = showing(1);
    expect(tutor.frame()).toEqual(demoFrame(demoFor("drag"), 0));
    run(tutor, 1200);
    expect(tutor.frame()).toEqual(demoFrame(demoFor("drag"), 1200));
    tutor.rewind();
    expect(tutor.frame()).toEqual(demoFrame(demoFor("drag"), 0));
    const tap = showing(2).tutor;
    run(tap, 700);
    expect(tap.frame()).toEqual(demoFrame(demoFor("tap"), 700));
  });
});

describe("demoWay: from the item at home to its spot, in px (§2.1, §2.3)", () => {
  // Board 3×2 at (100, 50), 40-px cells; items bar3, bar2, dot.
  const puzzle = new Puzzle(level(), catalog);
  const board = { originX: 100, originY: 50, cellPx: 40 };

  test("drag: from the middle of the item at home to the middle of its spot, the fit ghost on the spot's cells", () => {
    const lesson: Lesson = { kind: "drag", idx: 1, to: { x: 1, y: 1, rot: 0 }, by: "drop" };
    expect(demoWay(lesson, puzzle, board, { x: 5, y: 0.5, rot: 0 }, 0.6)).toEqual({
      from: { x: 340, y: 90, angle: 0 },
      to: { x: 180, y: 110, angle: 0 },
      rest: 0.6,
      ghost: [
        [1, 1],
        [2, 1],
      ],
    });
  });

  test("an item lying turned: its frame is the turned one, and the copy turns on the way clockwise, as the game turns", () => {
    const lesson: Lesson = { kind: "drag", idx: 1, to: { x: 0, y: 1, rot: 0 }, by: "gift" };
    const way = demoWay(lesson, puzzle, board, { x: 5, y: 0, rot: 3 }, 1);
    expect(way.from).toEqual({ x: 320, y: 90, angle: 270 });
    expect(way.to).toEqual({ x: 140, y: 110, angle: 360 });
  });

  test("tap: the way starts and ends on the item at home, with no ghost", () => {
    const lesson: Lesson = { kind: "tap", idx: 0, by: "rotate" };
    const way = demoWay(lesson, puzzle, board, { x: 4, y: 1, rot: 1 }, 0.5);
    expect(way).toEqual({ from: { x: 280, y: 150, angle: 90 }, to: { x: 280, y: 150, angle: 90 }, rest: 0.5, ghost: [] });
  });

  test("the tutor's way is demoWay of its lesson on its puzzle", () => {
    const tutor = tutorOn(1);
    const home = { x: 4, y: 0, rot: 0 as const };
    expect(tutor.way(board, home, 0.7)).toEqual(demoWay(tutor.lesson, puzzleOf(1), board, home, 0.7));
  });
});
