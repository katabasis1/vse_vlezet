import { describe, expect, test } from "bun:test";
import { TUTORIAL } from "../../src/config/tuning";
import { cycleMs, type DemoFrame, demoFor, demoFrame, demoLook, type DemoWay, type DragTiming, handPx, smooth, type TapTiming, wayAt } from "../../src/systems/demo";

const DRAG: DragTiming = { appearMs: 100, pressMs: 100, moveMs: 400, holdMs: 100, releaseMs: 100, fadeMs: 100, gapMs: 200 };
const TAP: TapTiming = { appearMs: 100, pressMs: 100, releaseMs: 100, turnMs: 200, holdMs: 100, fadeMs: 100, gapMs: 400 };
const drag = (t: number) => demoFrame({ kind: "drag", ...DRAG }, t);
const tap = (t: number) => demoFrame({ kind: "tap", ...TAP }, t);
const f = (over: Partial<DemoFrame>): DemoFrame => ({ at: 0, hand: 0, pressed: false, copy: 0, ghost: false, turn: 0, ...over });

describe("smooth: the hand speeds up and slows down (docs/features/tutorial-hand.md §2.3)", () => {
  test("starts at 0, ends at 1, half way at the middle, slow at both ends", () => {
    expect([smooth(0), smooth(0.5), smooth(1)]).toEqual([0, 0.5, 1]);
    expect(smooth(0.1)).toBeCloseTo(0.028, 3);
    expect(smooth(0.9)).toBeCloseTo(0.972, 3);
  });
});

describe("the drag demo, one cycle (§2.3)", () => {
  test("a cycle is the sum of its phases", () => {
    expect(cycleMs({ kind: "drag", ...DRAG })).toBe(1100);
    expect(cycleMs({ kind: "tap", ...TAP })).toBe(1100);
  });

  test("appear: the hand fades in over the item", () => {
    expect(drag(0)).toEqual(f({}));
    expect(drag(50)).toEqual(f({ hand: 0.5 }));
  });

  test("press: the hand squeezes and the copy of the item fades in", () => {
    expect(drag(100)).toEqual(f({ hand: 1, pressed: true }));
    expect(drag(150)).toEqual(f({ hand: 1, pressed: true, copy: 0.5 }));
  });

  test("move: hand and copy go from the item to the spot, smoothly", () => {
    expect(drag(200)).toEqual(f({ hand: 1, pressed: true, copy: 1 }));
    expect(drag(300)).toEqual(f({ at: smooth(0.25), hand: 1, pressed: true, copy: 1 }));
    expect(drag(400).at).toBe(0.5);
  });

  test("hold: over the spot, the ghost says it fits", () => {
    expect(drag(600)).toEqual(f({ at: 1, hand: 1, pressed: true, copy: 1, ghost: true }));
  });

  test("release: the finger lifts, the copy fades, the ghost stays", () => {
    expect(drag(700)).toEqual(f({ at: 1, hand: 1, copy: 1, ghost: true }));
    expect(drag(750)).toEqual(f({ at: 1, hand: 1, copy: 0.5, ghost: true }));
  });

  test("fade, then nothing until the next cycle, which starts over", () => {
    expect(drag(850)).toEqual(f({ at: 1, hand: 0.5 }));
    expect(drag(900)).toEqual(f({ at: 1 }));
    expect(drag(1099)).toEqual(f({ at: 1 }));
    expect(drag(1100)).toEqual(drag(0));
    expect(drag(1150)).toEqual(drag(50));
  });
});

describe("the tap demo, one cycle (§2.3)", () => {
  test("appear, then a press that brings the copy over the item", () => {
    expect(tap(50)).toEqual(f({ hand: 0.5 }));
    expect(tap(150)).toEqual(f({ hand: 1, pressed: true, copy: 0.5 }));
  });

  test("release, then the copy makes a quarter turn and holds it", () => {
    expect(tap(250)).toEqual(f({ hand: 1, copy: 1 }));
    expect(tap(400)).toEqual(f({ hand: 1, copy: 1, turn: 0.5 }));
    expect(tap(550)).toEqual(f({ hand: 1, copy: 1, turn: 1 }));
  });

  test("hand and copy fade out together, turned; then nothing", () => {
    expect(tap(650)).toEqual(f({ hand: 0.5, copy: 0.5, turn: 1 }));
    expect(tap(700)).toEqual(f({ turn: 1 }));
    expect(tap(1099)).toEqual(f({ turn: 1 }));
    expect(tap(1100)).toEqual(tap(0));
  });

  test("the hand never travels in the tap demo and never shows a ghost", () => {
    for (let t = 0; t < 1100; t += 25) expect([tap(t).at, tap(t).ghost]).toEqual([0, false]);
  });
});

describe("hand size (§2.3): handCells of a cell, kept between handMinPx and handMaxPx", () => {
  const T = { handCells: 1.2, handMinPx: 56, handMaxPx: 96 };
  test("a 60-px cell gets a 72-px hand; tiny and huge cells are clamped", () => {
    expect(handPx(60, T)).toBe(72);
    expect(handPx(40, T)).toBe(56);
    expect(handPx(100, T)).toBe(96);
  });
});

describe("the tuned demo (TUTORIAL) is the one tutorial-hand.md §2.3 describes", () => {
  test("drag 3000 ms a cycle, tap 2000 ms", () => {
    expect(cycleMs({ kind: "drag", ...TUTORIAL.drag })).toBe(3000);
    expect(cycleMs({ kind: "tap", ...TUTORIAL.tap })).toBe(2000);
  });
});

describe("the demo of a lesson and the copy's way (§2.3)", () => {
  test("drag lessons play the tuned drag demo, tap lessons the tuned tap demo", () => {
    expect(demoFor("drag")).toEqual({ kind: "drag", ...TUTORIAL.drag });
    expect(demoFor("tap")).toEqual({ kind: "tap", ...TUTORIAL.tap });
  });

  test("along the way: position and angle in proportion, then a quarter turn clockwise on top", () => {
    const from = { x: 10, y: 100, angle: 90 };
    const to = { x: 50, y: 20, angle: 90 };
    expect(wayAt(from, to, f({ at: 0 }))).toEqual(from);
    expect(wayAt(from, to, f({ at: 0.25 }))).toEqual({ x: 20, y: 80, angle: 90 });
    expect(wayAt(from, to, f({ at: 1 }))).toEqual(to);
    expect(wayAt(from, { ...from, angle: 180 }, f({ at: 0.5 })).angle).toBe(135);
    expect(wayAt(from, from, f({ turn: 0.5 }))).toEqual({ x: 10, y: 100, angle: 135 });
  });
});

describe("demoLook: one frame as the view draws it (§2.3)", () => {
  const way: DemoWay = { from: { x: 10, y: 100, angle: 0 }, to: { x: 50, y: 20, angle: 0 }, rest: 0.6, ghost: [[1, 2], [2, 2]] };
  const T = { pressScale: 0.8, phantomAlpha: 0.5 };

  test("the fingertip goes along the way with the copy; the hand's opacity is the frame's", () => {
    const look = demoLook(way, f({ at: 0.25, hand: 0.4 }), T);
    expect(look.hand).toEqual({ x: 20, y: 80, alpha: 0.4, scale: 1 });
    expect(look.copy.pose).toEqual({ x: 20, y: 80, angle: 0 });
  });

  test("pressed: the hand squeezes to pressScale and the copy is lifted, as under a real finger", () => {
    expect(demoLook(way, f({ pressed: true }), T).hand.scale).toBe(0.8);
    expect(demoLook(way, f({ pressed: true }), T).copy.lift).toBe(1);
    expect(demoLook(way, f({ pressed: false }), T).copy.lift).toBe(0);
  });

  test("the copy is see-through by phantomAlpha and grows from its tray size to full size on the way", () => {
    expect(demoLook(way, f({ copy: 1 }), T).copy.alpha).toBe(0.5);
    expect(demoLook(way, f({ copy: 0.5 }), T).copy.alpha).toBe(0.25);
    expect(demoLook(way, f({ at: 0 }), T).copy.size).toBe(0.6);
    expect(demoLook(way, f({ at: 0.5 }), T).copy.size).toBeCloseTo(0.8);
    expect(demoLook(way, f({ at: 1 }), T).copy.size).toBe(1);
  });

  test("the copy turns, the finger does not: it stays on the touch point", () => {
    const look = demoLook(way, f({ turn: 1 }), T);
    expect(look.copy.pose).toEqual({ x: 10, y: 100, angle: 90 });
    expect(look.hand).toMatchObject({ x: 10, y: 100 });
  });

  test("the ghost's cells only while the frame shows the ghost", () => {
    expect(demoLook(way, f({ ghost: true }), T).ghost).toEqual(way.ghost);
    expect(demoLook(way, f({ ghost: false }), T).ghost).toBeUndefined();
  });
});
