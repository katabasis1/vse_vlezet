import { describe, expect, test } from "bun:test";
import { Puzzle } from "../../src/core/puzzle";
import { Session } from "../../src/core/session";
import type { LevelData } from "../../src/core/level";
import { EventBus, type EventName, type GameEvents } from "../../src/ecs/events";
import { Hand } from "../../src/systems/hand";
import type { LevelLayout } from "../../src/systems/layout";
import { catalog, level } from "../core/fixtures";

/*
 * A drop on a closed bag (docs/features/nest-ui.md U3, U4, U6, U10). Boot: an L of 3 cells with 1 cell inside.
 * Board 3×2 at the origin, 100 px cells; tray slots under it.
 */
const CELL = 100;
const LAYOUT: LevelLayout = {
  board: { originX: 0, originY: 0, cellPx: CELL },
  slots: [
    { x: 0, y: 2.5, w: 3, h: 3 },
    { x: 3.5, y: 2.5, w: 2, h: 2 },
    { x: 6, y: 2.5, w: 1, h: 1 },
  ],
  tray: "below",
  trayScale: 1,
};
const px = (cells: number) => cells * CELL;
const BOOT_ON_BOARD = { where: "board", x: 0, y: 0, rot: 0 } as const;
const IN_BOOT = { where: "inside", host: 0, x: 0, y: 0, rot: 0 } as const;
/** Middles of the tray slots 1 and 2 (a dot rests there). */
const SLOT1 = { x: px(4.5), y: px(3.5) };
const SLOT2 = { x: px(6.5), y: px(3) };

type Log = [EventName, unknown][];

function setup(over: Partial<LevelData> = {}) {
  const session = new Session(new Puzzle(level({ items: ["boot", "dot", "dot"], ...over }), catalog));
  const bus = new EventBus((e) => {
    throw e;
  });
  const log: Log = [];
  const names: EventName[] = [
    "item:pick",
    "item:hover",
    "item:drop",
    "item:nest",
    "item:return",
    "item:rotate",
    "bag:refuse",
    "bag:open",
    "level:complete",
  ];
  for (const n of names) bus.on(n, (d: GameEvents[typeof n]) => log.push([n, d]));
  const hand = new Hand(session, bus, LAYOUT, () => 0);
  return { session, hand, log, puzzle: session.puzzle };
}

/** Press at `from`, drag to `to` (lift 0, so the held point is the finger), release. */
function dragDrop(hand: Hand, from: { x: number; y: number }, to: { x: number; y: number }): void {
  hand.down(from.x, from.y, 0, 0);
  hand.move(to.x, to.y, 10);
  hand.up(to.x, to.y, 20);
}

describe("hand: drop on a closed bag (nest-ui.md U3)", () => {
  test("over a bag on the board: the ghost frames the bag, the drop puts the item inside", () => {
    const { session, hand, log, puzzle } = setup();
    session.put(0, BOOT_ON_BOARD);
    dragDrop(hand, SLOT1, { x: px(0.5), y: px(1.5) });
    expect(log).toEqual([
      ["item:pick", { idx: 1, from: "tray" }],
      ["item:hover", { idx: 1, x: 0, y: 0, rot: 0, fate: "nest", host: 0 }],
      ["item:nest", { idx: 1, host: 0, x: 0, y: 0, rot: 0 }],
    ]);
    expect(puzzle.get(1).loc).toEqual(IN_BOOT);
    expect(hand.state(1).kind).toBe("idle");
  });

  test("a full bag says full, wobbles and sends the item home with a shake", () => {
    const { session, hand, log, puzzle } = setup();
    session.put(0, BOOT_ON_BOARD);
    session.put(1, IN_BOOT);
    dragDrop(hand, SLOT2, { x: px(1.5), y: px(1.5) });
    expect(log.slice(1)).toEqual([
      ["item:hover", { idx: 2, x: 0, y: 0, rot: 0, fate: "full", host: 0 }],
      ["bag:refuse", { idx: 0, item: 2 }],
      ["item:return", { idx: 2, why: "full" }],
    ]);
    expect(puzzle.get(2).loc.where).toBe("tray");
    expect(hand.state(2).kind).toBe("returning");
  });

  test("a bag in the tray takes items too; they are not packed until the bag is", () => {
    const { hand, log, puzzle } = setup();
    // The boot (2×2 frame) sits in the middle of slot 0: cells (0.5, 3)–(2.5, 5).
    dragDrop(hand, SLOT1, { x: px(1.5), y: px(4) });
    expect(log.at(-1)).toEqual(["item:nest", { idx: 1, host: 0, x: 0, y: 0, rot: 0 }]);
    expect(log[1]).toEqual(["item:hover", { idx: 1, x: 0.5, y: 3, rot: 0, fate: "nest", host: 0 }]);
    expect(puzzle.isPacked(1)).toBe(false);
  });

  test("over its own cells a bag is no target for itself: an ordinary drop on the board", () => {
    const { session, hand, log, puzzle } = setup();
    session.put(0, BOOT_ON_BOARD);
    dragDrop(hand, { x: px(0.5), y: px(0.5) }, { x: px(1.6), y: px(0.6) });
    expect(log.at(-1)).toEqual(["item:drop", { idx: 0, x: 1, y: 0, rot: 0 }]);
    expect(puzzle.get(0).loc).toEqual({ where: "board", x: 1, y: 0, rot: 0 });
  });

  test("over an item that holds nothing: the board decides, as in S1", () => {
    const { session, hand, log } = setup({ items: ["bar2", "dot", "dot"] });
    session.put(0, { where: "board", x: 0, y: 0, rot: 0 });
    dragDrop(hand, SLOT1, { x: px(0.5), y: px(0.5) });
    expect(log[1]).toEqual(["item:hover", { idx: 1, x: 0, y: 1, rot: 0, fate: "fit" }]);
  });

  test("the last item dropped into a bag on the board wins the level", () => {
    const { session, hand, log } = setup({ items: ["boot", "dot"], container: { kind: "box", w: 2, h: 2 } });
    session.put(0, BOOT_ON_BOARD);
    dragDrop(hand, SLOT1, { x: px(0.5), y: px(0.5) });
    expect(log.map(([n]) => n).slice(-2)).toEqual(["item:nest", "level:complete"]);
  });

  test("an item inside rests where its outermost bag is, turned as seen on screen (U6)", () => {
    const { session, hand } = setup();
    session.put(0, { where: "board", x: 1, y: 0, rot: 1 });
    session.put(1, IN_BOOT);
    expect(hand.frameOf(1)).toEqual({ x: 1, y: 0, rot: 1 });
    expect(hand.restScale(1)).toBe(1);
  });

  test("two bags deep it still rests where the outermost bag is", () => {
    const { session, hand } = setup({ items: ["bag", "boot", "dot"] });
    session.put(0, { where: "board", x: 1, y: 0, rot: 0 });
    session.put(1, { where: "inside", host: 0, x: 0, y: 0, rot: 0 });
    session.put(2, { where: "inside", host: 1, x: 0, y: 0, rot: 0 });
    expect(hand.frameOf(2)).toEqual({ x: 1, y: 0, rot: 0 });
  });

  test("an item inside is never under the finger: the press takes its bag", () => {
    const { session, hand, log } = setup();
    session.put(0, BOOT_ON_BOARD);
    session.put(1, IN_BOOT);
    hand.down(px(0.5), px(1.5), 0, 0);
    hand.move(px(1.5), px(1.5), 10);
    expect(log[0]).toEqual(["item:pick", { idx: 0, from: "board" }]);
  });
});

describe("hand: a tap on a bag opens it (D-033, nest-ui.md U1)", () => {
  const tap = (hand: Hand, at: { x: number; y: number }) => {
    hand.down(at.x, at.y, 0, 0);
    hand.up(at.x, at.y, 10);
  };

  test("a tap on a bag on the board says bag:open and leaves the bag as it lies", () => {
    const { session, hand, log, puzzle } = setup();
    session.put(0, BOOT_ON_BOARD);
    tap(hand, { x: px(0.5), y: px(0.5) });
    expect(log).toEqual([["bag:open", { idx: 0, x: px(0.5), y: px(0.5) }]]);
    expect(puzzle.get(0).loc).toEqual(BOOT_ON_BOARD);
    expect(hand.state(0).kind).toBe("idle");
    expect(session.moves).toBe(1);
  });

  test("a bag in the tray opens too; bag:open says where the finger let go (the tap's ring, docs/vfx/bag-open «Тап»)", () => {
    const { hand, log } = setup();
    tap(hand, { x: px(1.5), y: px(4) });
    expect(log).toEqual([["bag:open", { idx: 0, x: px(1.5), y: px(4) }]]);
  });

  test("the right button or the wheel still turn a bag (U1)", () => {
    const { session, hand, log } = setup();
    session.put(0, BOOT_ON_BOARD);
    hand.turnAt(px(0.5), px(0.5));
    expect(log).toEqual([["item:rotate", { idx: 0, rot: 1, ok: true }]]);
  });

  test("a tap on an item that holds nothing turns it, as in S1", () => {
    const { hand, log } = setup();
    tap(hand, SLOT1);
    expect(log).toEqual([["item:rotate", { idx: 1, rot: 1, ok: true }]]);
  });
});
