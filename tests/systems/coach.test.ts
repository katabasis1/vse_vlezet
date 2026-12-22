import { describe, expect, test } from "bun:test";
import { Coach } from "../../src/systems/coach";
import type { Lesson } from "../../src/systems/lesson";

const T = { startDelayMs: 600, idleMs: 5000 };
const drag: Lesson = { kind: "drag", idx: 0, to: { x: 0, y: 0, rot: 0 }, by: "drop" };
const tap: Lesson = { kind: "tap", idx: 0, by: "rotate" };

/** `ms` of the lesson clock in frames of 100 ms; `ready`: the item is in the tray and nothing is in hand. */
function run(c: Coach, ms: number, ready = true): void {
  for (let t = 0; t < ms; t += 100) c.tick(100, ready);
}

describe("when the hand is shown (docs/features/tutorial-hand.md §2.2, §4)", () => {
  test("a level without a lesson never shows the hand", () => {
    const c = new Coach(undefined, true, T);
    run(c, 60_000);
    expect(c.shown).toBe(false);
  });

  test("the first visit shows the hand startDelayMs after the start, and the demo time runs from there", () => {
    const c = new Coach(drag, true, T);
    run(c, 500);
    expect(c.shown).toBe(false);
    run(c, 100);
    expect(c.shown).toBe(true);
    expect(c.demoMs).toBe(0);
    run(c, 300);
    expect(c.demoMs).toBe(300);
  });

  test("a level played before waits idleMs, as after any action", () => {
    const c = new Coach(drag, false, T);
    run(c, 4900);
    expect(c.shown).toBe(false);
    run(c, 100);
    expect(c.shown).toBe(true);
  });

  test("a press hides the hand in the same frame; it comes back after idleMs, not after startDelayMs", () => {
    const c = new Coach(tap, true, T);
    run(c, 600);
    c.press();
    expect(c.shown).toBe(false);
    run(c, 4900);
    expect(c.shown).toBe(false);
    run(c, 100);
    expect(c.shown).toBe(true);
    expect(c.demoMs).toBe(0);
  });

  test("both delays count from zero, to the millisecond: one ms short is still waiting", () => {
    const c = new Coach(drag, true, T);
    c.tick(599, true);
    expect(c.shown).toBe(false);
    c.tick(1, true);
    expect(c.shown).toBe(true);
    c.press();
    c.tick(4999, true);
    expect(c.shown).toBe(false);
    c.tick(1, true);
    expect(c.shown).toBe(true);
  });

  test("a press while waiting starts the idle count again", () => {
    const c = new Coach(drag, false, T);
    run(c, 4000);
    c.press();
    run(c, 4000);
    expect(c.shown).toBe(false);
    run(c, 1000);
    expect(c.shown).toBe(true);
  });

  test("time with an item in hand (or the lesson item away from the tray) does not count as idle", () => {
    const c = new Coach(drag, false, T);
    run(c, 3000);
    run(c, 10_000, false);
    expect(c.shown).toBe(false);
    run(c, 2000);
    expect(c.shown).toBe(true);
  });

  test("not ready while shown (the lesson item left the tray) hides the hand until idleMs of ready time", () => {
    const c = new Coach(drag, true, T);
    run(c, 600);
    c.tick(100, false);
    expect(c.shown).toBe(false);
    run(c, 4900);
    expect(c.shown).toBe(false);
    run(c, 100);
    expect(c.shown).toBe(true);
  });

  test("the lesson learned hides the hand for good; other actions do not", () => {
    const c = new Coach(tap, true, T);
    run(c, 600);
    c.deed({ type: "drop", idx: 1 });
    expect(c.shown).toBe(true);
    c.deed({ type: "rotate", idx: 1, ok: true });
    expect(c.shown).toBe(false);
    run(c, 60_000);
    expect(c.shown).toBe(false);
  });

  test("the win ends the lesson: the hand hides and never comes back", () => {
    const c = new Coach(drag, true, T);
    run(c, 600);
    c.end();
    expect(c.shown).toBe(false);
    run(c, 60_000);
    expect(c.shown).toBe(false);
  });

  test("a new screen starts the demo from the beginning of the cycle", () => {
    const c = new Coach(drag, true, T);
    run(c, 1500);
    expect(c.demoMs).toBe(900);
    c.rewind();
    expect(c.shown).toBe(true);
    expect(c.demoMs).toBe(0);
  });
});
