import { describe, expect, test } from "bun:test";
import { INPUT } from "../../src/config/tuning";
import { Pointers, type PointerSink } from "../../src/systems/pointers";

function setup() {
  const calls: unknown[][] = [];
  const sink: PointerSink = {
    down: (...a) => calls.push(["down", ...a]),
    move: (...a) => calls.push(["move", ...a]),
    up: (...a) => calls.push(["up", ...a]),
    cancel: () => calls.push(["cancel"]),
    turn: () => calls.push(["turn"]),
    turnAt: (...a) => calls.push(["turnAt", ...a]),
  };
  return { p: new Pointers(sink), calls };
}

describe("pointers: which finger drives the hand", () => {
  test("the first finger presses, moves and lets go; touch lifts the item, a mouse does not", () => {
    const { p, calls } = setup();
    p.down({ id: 1, x: 10, y: 20, t: 0, touch: true, right: false });
    p.move({ id: 1, x: 11, y: 21, t: 5 });
    p.up({ id: 1, x: 12, y: 22, t: 9 });
    p.down({ id: 2, x: 1, y: 2, t: 20, touch: false, right: false });
    expect(calls).toEqual([
      ["down", 10, 20, 0, INPUT.touchLiftCells],
      ["move", 11, 21, 5],
      ["up", 12, 22, 9],
      ["down", 1, 2, 20, INPUT.mouseLiftCells],
    ]);
  });

  test("a press on a button is the button's: the hand sees neither it nor its release (a tap on Undo keeps a bag open, U12)", () => {
    const { p, calls } = setup();
    p.down({ id: 1, x: 10, y: 20, t: 0, touch: true, right: false, ui: true });
    p.move({ id: 1, x: 11, y: 21, t: 5 });
    p.up({ id: 1, x: 12, y: 22, t: 9 });
    p.down({ id: 2, x: 1, y: 2, t: 20, touch: true, right: false });
    expect(calls).toEqual([["down", 1, 2, 20, INPUT.touchLiftCells]]);
  });

  test("a second finger turns the item in hand; its moves and release do nothing", () => {
    const { p, calls } = setup();
    p.down({ id: 1, x: 0, y: 0, t: 0, touch: true, right: false });
    p.down({ id: 2, x: 50, y: 50, t: 5, touch: true, right: false });
    p.move({ id: 2, x: 60, y: 60, t: 6 });
    p.up({ id: 2, x: 60, y: 60, t: 7 });
    expect(calls.slice(1)).toEqual([["turn"]]);
  });

  test("after the first finger is up, the next press is a first finger again", () => {
    const { p, calls } = setup();
    p.down({ id: 1, x: 0, y: 0, t: 0, touch: true, right: false });
    p.up({ id: 1, x: 0, y: 0, t: 1 });
    p.down({ id: 2, x: 3, y: 4, t: 2, touch: true, right: false });
    expect(calls.at(-1)).toEqual(["down", 3, 4, 2, INPUT.touchLiftCells]);
  });

  test("the right button turns what is under the cursor and presses nothing", () => {
    const { p, calls } = setup();
    p.down({ id: 1, x: 7, y: 8, t: 0, touch: false, right: true });
    p.move({ id: 1, x: 9, y: 9, t: 1 });
    p.up({ id: 1, x: 9, y: 9, t: 2 });
    expect(calls).toEqual([["turnAt", 7, 8]]);
  });

  test("an interruption lets every finger go; a finger that was down before it is ignored afterwards", () => {
    const { p, calls } = setup();
    p.down({ id: 1, x: 0, y: 0, t: 0, touch: true, right: false });
    p.cancel();
    p.move({ id: 1, x: 5, y: 5, t: 1 });
    p.up({ id: 1, x: 5, y: 5, t: 2 });
    expect(calls.slice(1)).toEqual([["cancel"]]);
  });
});
