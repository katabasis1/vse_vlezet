import { describe, expect, test } from "bun:test";
import { type DragEffect, type DragInput, type DragState, dragStep, IDLE, type TapMeans } from "../../src/components/drag";
import { INPUT } from "../../src/config/tuning";

const PX = INPUT.tapMaxMovePx;
const MS = INPUT.tapMaxMs;

const press = (x = 0, y = 0, t = 0): DragInput => ({ kind: "press", x, y, t });
const move = (x: number, y: number, t: number): DragInput => ({ kind: "move", x, y, t });
const release = (x = 0, y = 0, t = 0): DragInput => ({ kind: "release", x, y, t });
const tick = (t: number): DragInput => ({ kind: "tick", t });
const turn: DragInput = { kind: "turn" };
const cancel: DragInput = { kind: "cancel" };
const bounce: DragInput = { kind: "bounce" };
const tweenEnd: DragInput = { kind: "tweenEnd" };

/** Feed inputs one by one; return the final state kind and the effects of each step. */
function play(inputs: DragInput[], from: DragState = IDLE, tap?: TapMeans): { kind: DragState["kind"]; steps: DragEffect[][] } {
  let state = from;
  const steps: DragEffect[][] = [];
  for (const input of inputs) {
    const out = dragStep(state, input, tap);
    state = out.state;
    steps.push([...out.effects]);
  }
  return { kind: state.kind, steps };
}

describe("drag automaton: tap or drag", () => {
  test("a short still press is a tap: the item turns, then rests", () => {
    expect(play([press(), release(3, 4, MS - 1), tweenEnd])).toEqual({ kind: "idle", steps: [[], ["rotate"], []] });
  });

  test("moving the threshold distance starts a drag: pick, then hover on every move, drop on release", () => {
    expect(play([press(5, 5), move(5 + PX, 5, 10), move(40, 40, 20), release(40, 40, 30)])).toEqual({
      kind: "idle",
      steps: [[], ["pick", "hover"], ["hover"], ["drop"]],
    });
  });

  test("distance is a straight line and the threshold is inclusive", () => {
    const leg = PX / Math.SQRT2;
    expect(play([press(), move(PX - 0.01, 0, 10)]).kind).toBe("pressed");
    expect(play([press(), move(leg, leg, 10)]).kind).toBe("dragging");
    expect(play([press(), move(0, -PX, 10)]).kind).toBe("dragging");
  });

  test("distance counts from where the finger went down, not from the corner of the screen", () => {
    expect(play([press(100, 200, 0), move(105, 196, 5), release(103, 203, 10)])).toEqual({
      kind: "rotating",
      steps: [[], [], ["rotate"]],
    });
  });

  test("holding still for tapMaxMs starts a drag", () => {
    expect(play([press(0, 0, 100), tick(100 + MS - 1)]).kind).toBe("pressed");
    expect(play([press(0, 0, 100), tick(100 + MS)])).toEqual({ kind: "dragging", steps: [[], ["pick", "hover"]] });
  });

  test("a release that is too long or too far is a throw, not a turn", () => {
    expect(play([press(), release(0, 0, MS)])).toEqual({ kind: "idle", steps: [[], ["pick", "drop"]] });
    expect(play([press(), release(PX, 0, 1)])).toEqual({ kind: "idle", steps: [[], ["pick", "drop"]] });
  });

  test("a cancelled press leaves no trace", () => {
    expect(play([press(), cancel])).toEqual({ kind: "idle", steps: [[], []] });
  });

  test("a second press, a turn or a tween end while pressed are ignored", () => {
    expect(play([press(), press(50, 50, 5), turn, tweenEnd, bounce, release(1, 1, 10)])).toEqual({
      kind: "rotating",
      steps: [[], [], [], [], [], ["rotate"]],
    });
  });
});

describe("drag automaton: while dragging", () => {
  const drag = [press(), move(PX, 0, 1)];

  test("a second finger (or R, wheel, right button) turns the item in hand", () => {
    expect(play([...drag, turn, turn])).toEqual({ kind: "dragging", steps: [[], ["pick", "hover"], ["rotate"], ["rotate"]] });
  });

  test("an interruption sends the item back; presses wait until it has landed", () => {
    expect(play([...drag, cancel, press(), cancel, tweenEnd, press()])).toEqual({
      kind: "pressed",
      steps: [[], ["pick", "hover"], ["return"], [], [], [], []],
    });
  });

  test("ticks, presses, bounces and tween ends do not disturb a drag", () => {
    expect(play([...drag, tick(5000), press(9, 9, 9), bounce, tweenEnd])).toEqual({
      kind: "dragging",
      steps: [[], ["pick", "hover"], [], [], [], []],
    });
  });

  test("a drop with no spot (snap said no) bounces back", () => {
    expect(play([...drag, release(PX, 0, 2), bounce, tweenEnd])).toEqual({
      kind: "idle",
      steps: [[], ["pick", "hover"], ["drop"], ["return"], []],
    });
  });
});

describe("drag automaton: turning", () => {
  test("taps during a turn queue one more turn; extra taps are dropped", () => {
    const tap = (t: number) => [press(0, 0, t), release(0, 0, t + 1)];
    expect(play([...tap(0), ...tap(10), ...tap(20), tweenEnd, tweenEnd])).toEqual({
      kind: "idle",
      steps: [[], ["rotate"], [], [], [], [], ["rotate"], []],
    });
  });

  test("R or a right click turns a resting item, and queues like a tap", () => {
    expect(play([turn, turn, turn, tweenEnd, tweenEnd])).toEqual({
      kind: "idle",
      steps: [["rotate"], [], [], ["rotate"], []],
    });
  });

  test("dragging can start in the middle of a turn", () => {
    expect(play([turn, press(), move(0, PX, 5)])).toEqual({ kind: "dragging", steps: [["rotate"], [], ["pick", "hover"]] });
    expect(play([turn, press(), tick(MS)])).toEqual({ kind: "dragging", steps: [["rotate"], [], ["pick", "hover"]] });
    expect(play([turn, press(), move(1, 1, 5), release(PX, 0, 6)])).toEqual({
      kind: "idle",
      steps: [["rotate"], [], [], ["pick", "drop"]],
    });
  });

  test("a press held past the end of a turn goes on as a normal press, timed from its start", () => {
    expect(play([turn, press(0, 0, 0), tweenEnd, release(0, 0, MS - 1)])).toEqual({
      kind: "rotating",
      steps: [["rotate"], [], [], ["rotate"]],
    });
    expect(play([turn, press(0, 0, 0), tweenEnd, tick(MS)]).kind).toBe("dragging");
  });

  test("a turn with a queued tap and a held press: the queue turns first, the press stays", () => {
    expect(play([turn, turn, press(), tweenEnd, tweenEnd, move(PX, 0, 1)])).toEqual({
      kind: "dragging",
      steps: [["rotate"], [], [], ["rotate"], [], ["pick", "hover"]],
    });
  });

  test("a cancelled press during a turn keeps the queued turn", () => {
    expect(play([turn, turn, press(), cancel, tweenEnd, tweenEnd])).toEqual({
      kind: "idle",
      steps: [["rotate"], [], [], [], ["rotate"], []],
    });
  });

  test("a second press during a turn does not restart the timing", () => {
    expect(play([turn, press(0, 0, 0), press(0, 0, MS), release(0, 0, MS + 1), tweenEnd])).toEqual({
      kind: "idle",
      steps: [["rotate"], [], [], ["pick", "drop"], []],
    });
  });

  test("moves, ticks, releases and bounces without a press do nothing during a turn", () => {
    expect(play([turn, move(50, 50, 1), tick(MS * 2), release(1, 1, 3), bounce, cancel])).toEqual({
      kind: "rotating",
      steps: [["rotate"], [], [], [], [], []],
    });
  });
});

describe("drag automaton: resting", () => {
  test("only a press, a turn or a bounce wake a resting item", () => {
    expect(play([move(1, 1, 1), tick(9999), release(), cancel, tweenEnd])).toEqual({ kind: "idle", steps: [[], [], [], [], []] });
    expect(play([bounce]).kind).toBe("returning");
  });

  test("a returning item ignores everything but the end of its flight", () => {
    const from: DragState = { kind: "returning" };
    expect(play([press(), move(PX, PX, 1), tick(MS), release(), turn, cancel, bounce], from)).toEqual({
      kind: "returning",
      steps: [[], [], [], [], [], [], []],
    });
  });
});

describe("drag automaton: a tap on a container opens it (D-033, nest-ui.md U1)", () => {
  const bag = (inputs: DragInput[]) => play(inputs, IDLE, "open");

  test("a short still press opens the bag at once: no turn, nothing to wait for", () => {
    expect(bag([press(), release(3, 4, MS - 1)])).toEqual({ kind: "idle", steps: [[], ["open"]] });
  });

  test("a bag is dragged, thrown and cancelled like any item", () => {
    expect(bag([press(5, 5), move(5 + PX, 5, 10), release(40, 40, 30)]).steps).toEqual([[], ["pick", "hover"], ["drop"]]);
    expect(bag([press(), release(0, 0, MS)]).steps).toEqual([[], ["pick", "drop"]]);
    expect(bag([press(), cancel])).toEqual({ kind: "idle", steps: [[], []] });
  });

  test("R, the wheel or the right button still turn a bag (U1)", () => {
    expect(bag([turn, tweenEnd])).toEqual({ kind: "idle", steps: [["rotate"], []] });
  });

  test("a tap during a turn opens at once and lets the turn finish", () => {
    expect(bag([turn, press(), release(0, 0, 1), tweenEnd])).toEqual({ kind: "idle", steps: [["rotate"], [], ["open"], []] });
  });

  test("a tap during a turn keeps the turn already queued", () => {
    expect(bag([turn, turn, press(), release(0, 0, 1), tweenEnd, tweenEnd])).toEqual({
      kind: "idle",
      steps: [["rotate"], [], [], ["open"], ["rotate"], []],
    });
  });

  test("a press held past the end of a turn and let go quickly opens", () => {
    expect(bag([turn, press(0, 0, 0), tweenEnd, release(0, 0, MS - 1)])).toEqual({
      kind: "idle",
      steps: [["rotate"], [], [], ["open"]],
    });
  });
});
