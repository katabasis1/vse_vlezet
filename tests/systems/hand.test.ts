import { describe, expect, test } from "bun:test";
import { Puzzle } from "../../src/core/puzzle";
import { Session } from "../../src/core/session";
import type { LevelData } from "../../src/core/level";
import { EventBus, type EventName, type GameEvents } from "../../src/ecs/events";
import { Hand } from "../../src/systems/hand";
import type { LevelLayout } from "../../src/systems/layout";
import { INPUT } from "../../src/config/tuning";
import { catalog, level } from "../core/fixtures";
import { bounds } from "../../src/core/shape";
import { poseOf, turnAround } from "../../src/systems/pose";

const CELL = 100;
/** Board at the screen origin, 100 px cells; tray slots under it (rows at y = 2.5 cells). */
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

type Log = [EventName, unknown][];

function setup(over: Partial<LevelData> = {}, clock = { t: 1000 }) {
  const session = new Session(new Puzzle(level(over), catalog));
  const bus = new EventBus((e) => {
    throw e;
  });
  const log: Log = [];
  const names: EventName[] = ["item:pick", "item:hover", "item:drop", "item:return", "item:rotate", "level:complete", "history:undo", "history:reset"];
  for (const n of names) bus.on(n, (d: GameEvents[typeof n]) => log.push([n, d]));
  const hand = new Hand(session, bus, LAYOUT, () => clock.t);
  return { session, hand, log, clock, puzzle: session.puzzle };
}

/** bar3 (idx 0) lies in the tray at cells (0, 3.5)–(3, 4.5); press its middle. */
const BAR3_IN_TRAY = { x: px(1.5), y: px(4) };

describe("hand: drag and drop", () => {
  test("drag a tray item onto the board: pick, hover says it fits, drop, placed", () => {
    const { hand, log, puzzle } = setup();
    hand.down(BAR3_IN_TRAY.x, BAR3_IN_TRAY.y, 0, 0);
    hand.move(px(1.5), px(0.5), 10);
    hand.up(px(1.5), px(0.5), 20);
    expect(log).toEqual([
      ["item:pick", { idx: 0, from: "tray" }],
      ["item:hover", { idx: 0, x: 0, y: 0, rot: 0, fate: "fit" }],
      ["item:drop", { idx: 0, x: 0, y: 0, rot: 0 }],
    ]);
    expect(puzzle.get(0).loc).toEqual({ where: "board", x: 0, y: 0, rot: 0 });
    expect(hand.state(0).kind).toBe("idle");
  });

  test("the item keeps the grab point and rises by the lift", () => {
    const { hand } = setup();
    hand.down(BAR3_IN_TRAY.x, BAR3_IN_TRAY.y, 0, 1);
    hand.move(px(2.5), px(2), 10);
    expect(hand.frameOf(0)).toEqual({ x: 1, y: 0.5, rot: 0 });
  });

  test("the ghost of a miss over the board sits at the nearest cells and says miss", () => {
    const { hand, log } = setup({ items: ["bar3", "bar2", "dot"], container: { kind: "box", w: 2, h: 2 } });
    hand.down(BAR3_IN_TRAY.x, BAR3_IN_TRAY.y, 0, 0);
    hand.move(px(1.4), px(0.6), 10);
    expect(log.at(-1)).toEqual(["item:hover", { idx: 0, x: 0, y: 0, rot: 0, fate: "miss" }]);
  });

  test("a drop where it does not fit flies home with a shake; the press waits until it lands", () => {
    const { hand, log, puzzle } = setup();
    hand.down(BAR3_IN_TRAY.x, BAR3_IN_TRAY.y, 0, 0);
    hand.move(px(9), px(-3), 10);
    hand.up(px(9), px(-3), 20);
    expect(log.at(-1)).toEqual(["item:return", { idx: 0, why: "miss" }]);
    expect(puzzle.get(0).loc.where).toBe("tray");
    expect(hand.state(0).kind).toBe("returning");
    hand.tweenEnd(0);
    expect(hand.state(0).kind).toBe("idle");
  });

  test("a board item dropped over the tray goes back to the tray without a shake", () => {
    const { hand, log, puzzle, session } = setup();
    session.put(0, { where: "board", x: 0, y: 0, rot: 0 });
    hand.down(px(0.5), px(0.5), 0, 0);
    hand.move(px(0.5), px(4), 10);
    hand.up(px(0.5), px(4), 20);
    expect(log[0]).toEqual(["item:pick", { idx: 0, from: "board" }]);
    expect(log.at(-1)).toEqual(["item:return", { idx: 0, why: "tray" }]);
    expect(puzzle.get(0).loc.where).toBe("tray");
  });

  test("a tray item dropped over the tray just goes home", () => {
    const { hand, log, session } = setup();
    hand.down(BAR3_IN_TRAY.x, BAR3_IN_TRAY.y, 0, 0);
    hand.move(px(1.5), px(5), 10);
    hand.up(px(1.5), px(5), 20);
    expect(log.at(-1)).toEqual(["item:return", { idx: 0, why: "tray" }]);
    expect(session.moves).toBe(0);
  });

  test("over the tray means the frame's centre is below the board's bottom edge", () => {
    const drop = (frameY: number) => {
      const { hand, log } = setup();
      hand.down(BAR3_IN_TRAY.x, BAR3_IN_TRAY.y, 0, 0);
      hand.move(px(6.5), px(frameY + 0.5), 10);
      hand.up(px(6.5), px(frameY + 0.5), 20);
      return log.at(-1);
    };
    expect(drop(1.5)).toEqual(["item:return", { idx: 0, why: "miss" }]);
    expect(drop(1.6)).toEqual(["item:return", { idx: 0, why: "tray" }]);
  });

  test("the ghost tells the drop's fate with the same tray edge: over the tray there is no ghost", () => {
    const hover = (frameY: number) => {
      const { hand, log } = setup();
      hand.down(BAR3_IN_TRAY.x, BAR3_IN_TRAY.y, 0, 0);
      hand.move(px(6.5), px(frameY + 0.5), 10);
      return log.at(-1);
    };
    expect(hover(1.5)).toEqual(["item:hover", { idx: 0, x: 5, y: 2, rot: 0, fate: "miss" }]);
    expect(hover(1.6)).toEqual(["item:hover", { idx: 0, x: 5, y: 2, rot: 0, fate: "tray" }]);
  });

  test("S1.4 landscape: the tray is right of the board, so right of the board is over the tray and below it is a miss", () => {
    /** Same board, tray slots in a column right of it: bar3 lies at cells (3.5, 1)–(6.5, 2). */
    const right: LevelLayout = {
      board: LAYOUT.board,
      slots: [
        { x: 3.5, y: 0, w: 3, h: 3 },
        { x: 7, y: 0, w: 2, h: 2 },
        { x: 9.5, y: 0, w: 1, h: 1 },
      ],
      tray: "right",
      trayScale: 1,
    };
    const drop = (cx: number, cy: number) => {
      const session = new Session(new Puzzle(level(), catalog));
      const bus = new EventBus();
      const log: Log = [];
      bus.on("item:hover", (d) => log.push(["item:hover", d]));
      bus.on("item:return", (d) => log.push(["item:return", d]));
      const hand = new Hand(session, bus, right, () => 0);
      hand.down(px(5), px(1.5), 0, 0);
      hand.move(px(cx), px(cy), 10);
      hand.up(px(cx), px(cy), 20);
      return log.map(([n, d]) => [n, (d as { fate?: string; why?: string }).fate ?? (d as { why?: string }).why]);
    };
    expect(drop(3.6, 0.5)).toEqual([["item:hover", "tray"], ["item:return", "tray"]]);
    expect(drop(1.5, 3.5)).toEqual([["item:hover", "miss"], ["item:return", "miss"]]);
  });

  test("an interruption sends the item home", () => {
    const { hand, log } = setup();
    hand.down(BAR3_IN_TRAY.x, BAR3_IN_TRAY.y, 0, 0);
    hand.move(px(1.5), px(1), 10);
    hand.cancel();
    expect(log.at(-1)).toEqual(["item:return", { idx: 0, why: "cancel" }]);
    hand.move(px(1.5), px(2), 20);
    expect(log.filter(([n]) => n === "item:hover").length).toBe(1);
  });

  test("while not dragging, an item is drawn at home: board cell or the middle of its tray slot", () => {
    const { hand, session } = setup();
    session.put(1, { where: "board", x: 1, y: 1, rot: 0 });
    expect(hand.frameOf(0)).toEqual({ x: 0, y: 3.5, rot: 0 });
    expect(hand.frameOf(1)).toEqual({ x: 1, y: 1, rot: 0 });
    expect(hand.frameOf(2)).toEqual({ x: 6, y: 2.5, rot: 0 });
  });
});

describe("hand: what is under the finger", () => {
  test("an item without a tray slot is a layout bug", () => {
    const session = new Session(new Puzzle(level({ items: ["bar3", "bar2", "dot", "dot"] }), catalog));
    const hand = new Hand(session, new EventBus(), LAYOUT, () => 0);
    expect(() => hand.home(3)).toThrow(/no tray slot for item 3/);
  });

  test("empty board cells, empty slots and the space around do nothing", () => {
    const { hand, log, session } = setup();
    session.put(2, { where: "board", x: 2, y: 1, rot: 0 });
    for (const [x, y] of [[0.5, 0.5], [6.5, 3], [0.5, 3], [-1, -1], [5.9, 3.4]] as const) {
      hand.down(px(x), px(y), 0, 0);
      hand.up(px(x), px(y), 1);
    }
    expect(log).toEqual([]);
  });

  test("a tray frame owns its top and left edges, not its bottom and right ones", () => {
    const { hand, log } = setup();
    hand.turnAt(px(3), px(4));
    hand.turnAt(px(1.5), px(4.5));
    expect(log).toEqual([]);
    hand.turnAt(px(0), px(4));
    expect(log).toEqual([["item:rotate", { idx: 0, rot: 1, ok: true }]]);
  });

  test("where tray frames overlap, the later item (drawn on top) is taken", () => {
    const session = new Session(new Puzzle(level(), catalog));
    const bus = new EventBus();
    const picked: number[] = [];
    bus.on("item:pick", (d) => picked.push(d.idx));
    const slot = { x: 0, y: 2.5, w: 3, h: 3 };
    const hand = new Hand(session, bus, { ...LAYOUT, slots: [slot, slot, slot] }, () => 0);
    hand.down(px(1.5), px(3.7), 0, 0);
    hand.move(px(1.5), px(1), 1);
    expect(picked).toEqual([2]);
  });

  test("a board item is found by any of its cells", () => {
    const { hand, log, session } = setup();
    session.put(0, { where: "board", x: 0, y: 1, rot: 0 });
    hand.down(px(2.9), px(1.9), 0, 0);
    hand.up(px(2.9), px(1.9), 1);
    expect(log[0]?.[0]).toBe("item:rotate");
  });

  test("a second finger does not grab another item; it turns the one in hand", () => {
    const { hand, log } = setup({ container: { kind: "box", w: 3, h: 3 } });
    hand.down(BAR3_IN_TRAY.x, BAR3_IN_TRAY.y, 0, 0);
    hand.move(px(1.5), px(1), 10);
    hand.down(px(6.5), px(3), 12, 0);
    hand.turn();
    expect(log.slice(-1)).toEqual([["item:rotate", { idx: 0, rot: 1, ok: true }]]);
    expect(log.some(([n, d]) => n === "item:pick" && (d as { idx: number }).idx === 2)).toBe(false);
  });
});

describe("hand: the point the item turns around in hand", () => {
  test("is the finger raised by the lift", () => {
    const { hand } = setup({ container: { kind: "box", w: 3, h: 3 } });
    hand.down(BAR3_IN_TRAY.x, BAR3_IN_TRAY.y, 0, 1.2);
    hand.move(px(1.5), px(2.5), 10);
    expect(hand.pivot()).toEqual({ x: px(1.5), y: px(2.5) - px(1.2) });
  });

  test("a turn in hand is a quarter turn around it: turned back, the new pose is the old one", () => {
    const { hand, puzzle } = setup({ container: { kind: "box", w: 3, h: 3 } });
    const pose = () => {
      const f = hand.frameOf(0);
      return poseOf(LAYOUT.board, f, bounds(puzzle.cellsAt(0, f.rot)));
    };
    hand.down(px(0.7), px(4.2), 0, 1.2);
    hand.move(px(1.3), px(2.9), 10);
    const before = pose();
    const pivot = hand.pivot();
    hand.turn();
    expect(hand.pivot()).toEqual(pivot);
    const back = turnAround(pivot, pose(), 0);
    expect(back.x).toBeCloseTo(before.x, 9);
    expect(back.y).toBeCloseTo(before.y, 9);
    expect(back.angle).toBe(before.angle);
  });
});

describe("hand: turning", () => {
  test("a tap turns a tray item through Session; the next tap waits for the animation", () => {
    const { hand, log, puzzle } = setup();
    const tap = (t: number) => {
      hand.down(BAR3_IN_TRAY.x, BAR3_IN_TRAY.y, t, 0);
      hand.up(BAR3_IN_TRAY.x, BAR3_IN_TRAY.y, t + 1);
    };
    tap(0);
    expect(log).toEqual([["item:rotate", { idx: 0, rot: 1, ok: true }]]);
    expect(hand.state(0).kind).toBe("rotating");
    hand.down(px(1.5), px(4), 10, 0);
    hand.up(px(1.5), px(4), 11);
    expect(log.length).toBe(1);
    hand.tweenEnd(0);
    hand.tweenEnd(0);
    expect(log.at(-1)).toEqual(["item:rotate", { idx: 0, rot: 2, ok: true }]);
    expect(puzzle.get(0).loc.rot).toBe(2);
    expect(hand.state(0).kind).toBe("idle");
  });

  test("an item that cannot turn says so", () => {
    const { hand, log } = setup({ items: ["jar", "bar2", "dot"] });
    hand.down(px(1.5), px(3), 0, 0);
    hand.up(px(1.5), px(3), 1);
    expect(log).toEqual([["item:rotate", { idx: 0, rot: 0, ok: false }]]);
  });

  test("a turn in hand is one move with the drop", () => {
    const { hand, log, puzzle, session } = setup({ container: { kind: "box", w: 3, h: 3 } });
    hand.down(BAR3_IN_TRAY.x, BAR3_IN_TRAY.y, 0, 0);
    hand.move(px(1.5), px(1), 10);
    hand.turn();
    expect(puzzle.get(0).loc.rot).toBe(0);
    expect(hand.frameOf(0)).toEqual({ x: 1, y: -0.5, rot: 1 });
    hand.move(px(0.5), px(1.5), 20);
    expect(log.at(-1)).toEqual(["item:hover", { idx: 0, x: 0, y: 0, rot: 1, fate: "fit" }]);
    hand.up(px(0.5), px(1.5), 30);
    expect(puzzle.get(0).loc).toEqual({ where: "board", x: 0, y: 0, rot: 1 });
    expect(session.moves).toBe(1);
  });

  test("a turn in hand is forgotten when the item flies home", () => {
    const { hand, puzzle } = setup();
    hand.down(BAR3_IN_TRAY.x, BAR3_IN_TRAY.y, 0, 0);
    hand.move(px(1.5), px(1), 10);
    hand.turn();
    hand.cancel();
    expect(puzzle.get(0).loc.rot).toBe(0);
    expect(hand.frameOf(0).rot).toBe(0);
  });

  test("a no-turn item in hand refuses", () => {
    const { hand, log } = setup({ items: ["jar", "bar2", "dot"] });
    hand.down(px(1.5), px(3), 0, 0);
    hand.move(px(1.5), px(1), 10);
    hand.turn();
    expect(log.at(-1)).toEqual(["item:rotate", { idx: 0, rot: 0, ok: false }]);
  });

  test("right click or wheel turns the item under the pointer; turn() without an item in hand does nothing", () => {
    const { hand, log } = setup();
    hand.turn();
    hand.turnAt(px(0.5), px(0.5));
    expect(log).toEqual([]);
    hand.turnAt(BAR3_IN_TRAY.x, BAR3_IN_TRAY.y);
    expect(log).toEqual([["item:rotate", { idx: 0, rot: 1, ok: true }]]);
  });
});

describe("hand: win, undo, reset", () => {
  const BAR3: [number, number][] = [[1.5, 4], [1.5, 0.5]];
  const BAR2: [number, number][] = [[4.5, 3], [1, 1.5]];
  const DOT: [number, number][] = [[6.5, 3], [2.5, 1.5]];

  function pack(hand: Hand, ...moves: [number, number][][]) {
    for (const [from, to] of moves) {
      if (!from || !to) continue;
      hand.down(px(from[0]), px(from[1]), 0, 0);
      hand.move(px(to[0]), px(to[1]), 1);
      hand.up(px(to[0]), px(to[1]), 2);
    }
  }
  const packAll = (hand: Hand) => pack(hand, BAR3, BAR2, DOT);

  test("the last fitting drop wins: stars, time and moves, then the hand lets go", () => {
    const clock = { t: 1000 };
    const { hand, log } = setup({}, clock);
    clock.t = 43000;
    packAll(hand);
    expect(log.at(-1)).toEqual([
      "level:complete",
      { levelId: "t", stars: 2, hintsUsed: 0, gift: false, ms: 42000, moves: 3 },
    ]);
    const before = log.length;
    hand.down(px(0.5), px(0.5), 5, 0);
    hand.up(px(0.5), px(0.5), 6);
    hand.turnAt(px(0.5), px(0.5));
    hand.undo();
    hand.reset();
    expect(log.length).toBe(before);
    expect(hand.won).toBe(true);
  });

  test("the gift star counts only if the gift went in before the last required item", () => {
    const withGift = setup({ items: ["bar3", "bar2"], gift: "dot" });
    pack(withGift.hand, DOT, BAR3, BAR2);
    expect(withGift.log.at(-1)?.[1]).toMatchObject({ stars: 3, gift: true });
    const late = setup({ items: ["bar3", "bar2"], gift: "dot" });
    pack(late.hand, BAR3, BAR2);
    expect(late.log.at(-1)?.[1]).toMatchObject({ stars: 2, gift: false });
  });

  test("undo and reset go through Session and are announced", () => {
    const { hand, log, puzzle } = setup();
    hand.undo();
    expect(log).toEqual([]);
    hand.down(BAR3_IN_TRAY.x, BAR3_IN_TRAY.y, 0, 0);
    hand.move(px(1.5), px(0.5), 1);
    hand.up(px(1.5), px(0.5), 2);
    hand.undo();
    expect(log.at(-1)).toEqual(["history:undo", {}]);
    expect(puzzle.get(0).loc.where).toBe("tray");
    hand.reset();
    expect(log.at(-1)).toEqual(["history:undo", {}]);
    hand.down(BAR3_IN_TRAY.x, BAR3_IN_TRAY.y, 3, 0);
    hand.move(px(1.5), px(0.5), 4);
    hand.up(px(1.5), px(0.5), 5);
    hand.reset();
    expect(log.at(-1)).toEqual(["history:reset", {}]);
  });

  test("undo waits while an item is in the hand or still moving", () => {
    const { hand, log, session } = setup();
    session.put(1, { where: "board", x: 0, y: 1, rot: 0 });
    hand.down(BAR3_IN_TRAY.x, BAR3_IN_TRAY.y, 0, 0);
    hand.undo();
    hand.up(BAR3_IN_TRAY.x, BAR3_IN_TRAY.y, 1);
    hand.undo();
    expect(log.some(([n]) => n === "history:undo")).toBe(false);
    hand.tweenEnd(0);
    hand.undo();
    expect(log.at(-1)).toEqual(["history:undo", {}]);
  });
});

describe("hand: holding still", () => {
  test("a still press held for tapMaxMs picks the item up", () => {
    const { hand, log } = setup();
    hand.down(BAR3_IN_TRAY.x, BAR3_IN_TRAY.y, 0, 0);
    hand.tick(INPUT.tapMaxMs - 1);
    expect(log).toEqual([]);
    hand.tick(INPUT.tapMaxMs);
    expect(log[0]).toEqual(["item:pick", { idx: 0, from: "tray" }]);
    hand.tick(INPUT.tapMaxMs + 1);
    hand.up(BAR3_IN_TRAY.x, BAR3_IN_TRAY.y, INPUT.tapMaxMs + 2);
    expect(log.at(-1)).toEqual(["item:return", { idx: 0, why: "tray" }]);
  });

  test("ticks, moves and releases without a press do nothing", () => {
    const { hand, log } = setup();
    hand.tick(5000);
    hand.move(1, 1, 1);
    hand.up(1, 1, 2);
    hand.cancel();
    expect(log).toEqual([]);
  });
});

describe("hand: a shrunken tray (LevelLayout.trayScale)", () => {
  /** bar3 (idx 0) at half size: drawn at cells (0.75, 3.75)–(2.25, 4.25) around its slot's middle (1.5, 4). */
  function half() {
    const session = new Session(new Puzzle(level(), catalog));
    const bus = new EventBus();
    const log: Log = [];
    bus.on("item:pick", (d) => log.push(["item:pick", d]));
    const hand = new Hand(session, bus, { ...LAYOUT, trayScale: 0.5 }, () => 0);
    return { hand, log, session };
  }
  test("an item is hit where it is drawn: inside the half-size picture yes, inside the full-size frame only no", () => {
    const miss = half();
    miss.hand.down(px(0.6), px(4), 0, 0);
    miss.hand.move(px(3), px(1), 10);
    expect(miss.log).toEqual([]);
    const hit = half();
    hit.hand.down(px(0.8), px(4.2), 0, 0);
    hit.hand.move(px(3), px(1), 10);
    expect(hit.log).toEqual([["item:pick", { idx: 0, from: "tray" }]]);
  });
  test("just outside the half-size picture, on each side, is a miss", () => {
    for (const [x, y] of [[2.4, 4], [1.5, 3.6], [1.5, 4.4]] as const) {
      const { hand, log } = half();
      hand.down(px(x), px(y), 0, 0);
      hand.move(px(3), px(1), 10);
      expect(log).toEqual([]);
    }
  });
  test("taken near a corner, the same corner point stays under the finger: 5/6 along, 1/10 down", () => {
    const { hand } = half();
    hand.down(px(2), px(3.8), 0, 0);
    hand.move(px(5), px(1), 10);
    const f = hand.frameOf(0);
    expect(f.x).toBeCloseTo(5 - 2.5);
    expect(f.y).toBeCloseTo(1 - 0.1);
  });
  test("picked up, it grows to full size around the point the finger holds: 1/6 along, halfway down", () => {
    const { hand } = half();
    hand.down(px(1), px(4), 0, 0);
    hand.move(px(5), px(1), 10);
    expect(hand.frameOf(0)).toEqual({ x: 5 - 0.5, y: 1 - 0.5, rot: 0 });
  });
  test("the size it rests at: the tray's scale in the tray, full size on the board", () => {
    const { hand, session } = half();
    expect(hand.restScale(0)).toBe(0.5);
    session.put(0, { where: "board", x: 0, y: 0, rot: 0 });
    expect(hand.restScale(0)).toBe(1);
  });
});
