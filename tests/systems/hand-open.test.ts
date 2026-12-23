import { describe, expect, test } from "bun:test";
import { Puzzle } from "../../src/core/puzzle";
import { Session } from "../../src/core/session";
import type { LevelData } from "../../src/core/level";
import { EventBus, type EventName, type GameEvents } from "../../src/ecs/events";
import { INPUT, NESTUI } from "../../src/config/tuning";
import { Hand } from "../../src/systems/hand";
import type { LevelLayout } from "../../src/systems/layout";
import { Opened } from "../../src/systems/opened";
import { catalog, level } from "../core/fixtures";

/*
 * The hand in the open view (docs/features/nest-ui.md U7, U8, U12, U13). A 4×4 board of 100 px cells at the origin.
 * The bag (2×2 inside) lies at board (2, 2) with a boot in it at (0, 0) (inner cells (0,0), (0,1), (1,1)) and a dot at
 * (1, 0); a bar lies on the board at (2, 0)–(3, 0), a second dot in the tray. Open, the bag's grid has 140 px cells
 * (0.7 × 400 / 2, under 1.5 × 100) and sits in the middle of the board: px 60…340 both ways.
 */
const CELL = 100;
const LAYOUT: LevelLayout = {
  board: { originX: 0, originY: 0, cellPx: CELL },
  slots: [
    { x: 0, y: 4.5, w: 2, h: 2 },
    { x: 2.5, y: 4.5, w: 2, h: 2 },
    { x: 5, y: 4.5, w: 1, h: 1 },
    { x: 6.5, y: 4.5, w: 2, h: 2 },
    { x: 9, y: 4.5, w: 1, h: 1 },
  ],
  tray: "below",
  trayScale: 1,
};
const BAG = 0;
const BOOT = 1;
const DOT = 2;
const BAR = 3;
const DOT2 = 4;
const GRID = { origin: 60, cell: 140 };
/** Middle of a cell of the bag's open grid, px. */
const onGrid = (x: number, y: number) => ({ x: GRID.origin + (x + 0.5) * GRID.cell, y: GRID.origin + (y + 0.5) * GRID.cell });
/** The bar's right cell: outside the open grid, over the board: the dim. */
const DIM = { x: 370, y: 30 };
/** The bar's left cell where it lies under the grid's cell (1, 0). */
const BAR_UNDER_GRID = { x: 270, y: 80 };
/** The middle of the second dot's tray slot. */
const DOT2_IN_TRAY = { x: 950, y: 500 };

type Log = [EventName, unknown][];

function setup(over: Partial<LevelData> = {}, layout: LevelLayout = LAYOUT) {
  const session = new Session(
    new Puzzle(level({ items: ["bag", "boot", "dot", "bar2", "dot"], container: { kind: "box", w: 4, h: 4 }, ...over }), catalog),
  );
  session.put(BAG, { where: "board", x: 2, y: 2, rot: 0 });
  session.put(BOOT, { where: "inside", host: BAG, x: 0, y: 0, rot: 0 });
  session.put(DOT, { where: "inside", host: BAG, x: 1, y: 0, rot: 0 });
  session.put(BAR, { where: "board", x: 2, y: 0, rot: 0 });
  const bus = new EventBus((e) => {
    throw e;
  });
  const log: Log = [];
  const names: EventName[] = ["item:pick", "item:hover", "item:drop", "item:nest", "item:return", "item:rotate", "bag:open", "level:complete"];
  for (const n of names) bus.on(n, (d: GameEvents[typeof n]) => log.push([n, d]));
  const opened = new Opened(session.puzzle);
  opened.listen(bus);
  const hand = new Hand(session, bus, layout, () => 0, opened);
  return { session, hand, log, opened, puzzle: session.puzzle };
}

function tap(hand: Hand, at: { x: number; y: number }, ms = 10): void {
  hand.down(at.x, at.y, 0, 0);
  hand.up(at.x, at.y, ms);
}

/** Press and drag away far enough to pick the item up. */
function lift(hand: Hand, at: { x: number; y: number }): void {
  hand.down(at.x, at.y, 0, 0);
  hand.move(at.x + 20, at.y, 10);
}

describe("hand in the open view: what is under the finger (U7, U8)", () => {
  test("closed, a press on the bar takes the bar", () => {
    const { hand, log } = setup();
    lift(hand, BAR_UNDER_GRID);
    expect(log[0]).toEqual(["item:pick", { idx: BAR, from: "board" }]);
  });

  test("open, the same point is an empty cell of the grid: nothing is taken, the bag stays open", () => {
    const { session, hand, log, opened } = setup();
    session.toTray(DOT);
    opened.open(BAG);
    lift(hand, BAR_UNDER_GRID);
    hand.up(BAR_UNDER_GRID.x + 20, BAR_UNDER_GRID.y, 20);
    tap(hand, BAR_UNDER_GRID);
    expect(log).toEqual([]);
    expect(opened.top).toBe(BAG);
  });

  test("open, a press on an item on the grid takes it out of the bag", () => {
    const { hand, log, opened } = setup();
    opened.open(BAG);
    lift(hand, onGrid(1, 0));
    expect(log[0]).toEqual(["item:pick", { idx: DOT, from: "inside" }]);
  });

  test("the grid follows the bag's turn on screen: a quarter turn puts the dot at the bottom right", () => {
    const { session, hand, log, opened } = setup();
    session.put(BAG, { where: "board", x: 2, y: 2, rot: 1 });
    opened.open(BAG);
    lift(hand, onGrid(1, 1));
    expect(log[0]).toEqual(["item:pick", { idx: DOT, from: "inside" }]);
  });

  test("items under the dim are not taken", () => {
    const { hand, log, opened } = setup();
    opened.open(BAG);
    lift(hand, DIM);
    expect(log).toEqual([]);
  });

  test("the tray works while a bag is open", () => {
    const { hand, log, opened } = setup();
    opened.open(BAG);
    lift(hand, DOT2_IN_TRAY);
    expect(log[0]).toEqual(["item:pick", { idx: DOT2, from: "tray" }]);
  });

  test("a tap on a bag on the grid opens it over the open one (U13)", () => {
    const { hand, log, opened } = setup();
    opened.open(BAG);
    tap(hand, onGrid(0, 1));
    expect(log).toEqual([["bag:open", { idx: BOOT, ...onGrid(0, 1) }]]);
    expect(opened.top).toBe(BOOT);
  });

  test("a tap on an item on the grid turns it inside the bag", () => {
    const { hand, log, opened, puzzle } = setup();
    opened.open(BAG);
    tap(hand, onGrid(1, 0));
    expect(log).toEqual([["item:rotate", { idx: DOT, rot: 1, ok: true }]]);
    expect(puzzle.get(DOT).loc).toEqual({ where: "inside", host: BAG, x: 1, y: 0, rot: 1 });
  });
});

describe("hand in the open view: a tap on the dim closes the top bag (U12, U13)", () => {
  test("a tap on the dim closes the bag", () => {
    const { hand, opened } = setup();
    opened.open(BAG);
    tap(hand, DIM);
    expect(opened.top).toBeUndefined();
    expect(opened.phase(BAG)).toBe("closing");
  });

  test("the dim of the top bag covers the bag under it: a tap there closes only the top one", () => {
    const { hand, opened } = setup();
    opened.open(BAG);
    opened.open(BOOT);
    // The boot's grid: 1 cell of 150 px (1.5 board cells) in the middle, px 125…275. The right of the dot is outside.
    tap(hand, { x: 320, y: 130 });
    expect(opened.top).toBe(BAG);
  });

  test("a press on the dim that moved or lasted too long is not a tap", () => {
    const { hand, opened } = setup();
    opened.open(BAG);
    hand.down(DIM.x, DIM.y, 0, 0);
    hand.up(DIM.x + INPUT.tapMaxMovePx, DIM.y, 10);
    tap(hand, DIM, INPUT.tapMaxMs);
    expect(opened.top).toBe(BAG);
    tap(hand, DIM, INPUT.tapMaxMs - 1);
    expect(opened.top).toBeUndefined();
  });

  test("a tap over the tray where no item lies is not the dim", () => {
    const { hand, opened } = setup();
    opened.open(BAG);
    tap(hand, { x: 50, y: 900 });
    expect(opened.top).toBe(BAG);
  });

  test("with nothing open, a tap on an empty spot does nothing", () => {
    const { session, hand, opened } = setup();
    session.toTray(BAR);
    tap(hand, DIM);
    expect(opened.empty).toBe(true);
  });

  test("a cancelled press on the dim is no tap", () => {
    const { hand, opened } = setup();
    opened.open(BAG);
    hand.down(DIM.x, DIM.y, 0, 0);
    hand.cancel();
    hand.up(DIM.x, DIM.y, 10);
    expect(opened.top).toBe(BAG);
  });
});

describe("hand in the open view: the turn button (U11)", () => {
  test("turns the open bag as a right click would: Session turns it, its contents turn along, the grid follows", () => {
    const { hand, log, opened, puzzle } = setup();
    opened.open(BAG);
    hand.turnOpen();
    expect(log).toEqual([["item:rotate", { idx: BAG, rot: 1, ok: true }]]);
    expect(puzzle.get(BAG).loc).toEqual({ where: "board", x: 2, y: 2, rot: 1 });
    expect(opened.top).toBe(BAG);
    hand.tweenEnd(BAG);
    lift(hand, onGrid(1, 1));
    expect(log[1]).toEqual(["item:pick", { idx: DOT, from: "inside" }]);
  });

  test("two bags open (U13): it turns the top one, inside the bag under it", () => {
    const { session, hand, log, opened, puzzle } = setup();
    session.toTray(DOT);
    opened.open(BAG);
    opened.open(BOOT);
    hand.turnOpen();
    expect(log).toEqual([["item:rotate", { idx: BOOT, rot: 1, ok: true }]]);
    expect(puzzle.get(BOOT).loc.rot).toBe(1);
    expect(puzzle.get(BAG).loc.rot).toBe(0);
  });

  test("no room for the turned bag: refused, the view shakes it (U10), nothing moves, it stays open", () => {
    const { hand, log, opened, puzzle } = setup();
    opened.open(BAG);
    opened.open(BOOT);
    hand.turnOpen();
    expect(log).toEqual([["item:rotate", { idx: BOOT, rot: 0, ok: false }]]);
    expect(puzzle.get(BOOT).loc).toEqual({ where: "inside", host: BAG, x: 0, y: 0, rot: 0 });
    expect(opened.top).toBe(BOOT);
  });

  test("tapped again while it turns: the second turn waits for the first, like taps on an item", () => {
    const { hand, log, opened } = setup();
    opened.open(BAG);
    hand.turnOpen();
    hand.turnOpen();
    expect(log).toHaveLength(1);
    hand.tweenEnd(BAG);
    expect(log[1]).toEqual(["item:rotate", { idx: BAG, rot: 2, ok: true }]);
  });

  test("a move like any turn: counted, and undo puts it back", () => {
    const { session, hand, opened, puzzle } = setup();
    const before = session.moves;
    opened.open(BAG);
    hand.turnOpen();
    hand.tweenEnd(BAG);
    expect(session.moves).toBe(before + 1);
    hand.undo();
    expect(puzzle.get(BAG).loc.rot).toBe(0);
  });

  test("nothing open, or the bag closing: nothing turns", () => {
    const { hand, log, opened, puzzle } = setup();
    hand.turnOpen();
    opened.open(BAG);
    opened.closeTop();
    hand.turnOpen();
    expect(log).toEqual([]);
    expect(puzzle.get(BAG).loc.rot).toBe(0);
  });
});

describe("hand in the open view: where items rest (U7)", () => {
  test("an item in the open bag rests on its grid: the board frame with the same middle, at the grid's scale", () => {
    const { hand, opened } = setup();
    opened.open(BAG);
    // The dot's grid cell: px 200…340 × 60…200, middle (270, 130) = board cells (2.7, 1.3); its 1×1 frame from (2.2, 0.8).
    const f = hand.home(DOT);
    expect(f.x).toBeCloseTo(2.2);
    expect(f.y).toBeCloseTo(0.8);
    expect(f.rot).toBe(0);
    expect(hand.frameOf(DOT)).toEqual(f);
    expect(hand.restScale(DOT)).toBeCloseTo(1.4);
  });

  test("turned with the bag: the boot (2×2) lies turned on screen, its frame from the grid's middle", () => {
    const { session, hand, opened } = setup();
    session.put(BAG, { where: "board", x: 2, y: 2, rot: 1 });
    opened.open(BAG);
    // The whole 2×2 grid: middle (200, 200) = board (2, 2); a 2×2 frame from (1, 1).
    expect(hand.home(BOOT)).toEqual({ x: 1, y: 1, rot: 1 });
  });

  test("a 2×1 item turned a quarter inside: its screen frame is 1×2, the grid's middle column", () => {
    const { session, hand, opened } = setup({ items: ["bag", "dot", "dot", "bar2", "dot"] });
    session.toTray(1);
    session.toTray(2);
    session.put(BAR, { where: "inside", host: BAG, x: 0, y: 1, rot: 0 });
    session.put(BAG, { where: "board", x: 2, y: 2, rot: 1 });
    opened.open(BAG);
    // Inner (0,1)–(1,1), the bottom row; the bag turned a quarter clockwise puts it in the left column: screen (0,0)–(0,1).
    // Middle px (130, 200) = board (1.3, 2); a 1×2 frame from (0.8, 1).
    const f = hand.home(BAR);
    expect(f.x).toBeCloseTo(0.8);
    expect(f.y).toBeCloseTo(1);
    expect(f.rot).toBe(1);
  });

  test("closed, items in the bag rest where the bag is, at the bag's scale", () => {
    const { session, hand } = setup({}, { ...LAYOUT, trayScale: 0.5 });
    expect(hand.home(DOT)).toEqual({ x: 2, y: 2, rot: 0 });
    expect(hand.restScale(DOT)).toBe(1);
    session.toTray(BAG);
    expect(hand.restScale(DOT)).toBe(0.5);
  });

  test("an item in a closed bag on the grid rests where that bag rests on the grid", () => {
    const { session, hand, opened } = setup();
    session.put(DOT2, { where: "inside", host: BOOT, x: 0, y: 0, rot: 0 });
    opened.open(BAG);
    expect(hand.home(DOT2)).toEqual(hand.home(BOOT));
    expect(hand.restScale(DOT2)).toBeCloseTo(1.4);
  });

  test("the items of a bag under the top one still rest on its grid", () => {
    const { hand, opened } = setup();
    opened.open(BAG);
    opened.open(BOOT);
    expect(hand.restScale(DOT)).toBeCloseTo(1.4);
  });

  test("an item taken from the grid keeps the point of its picture under the finger", () => {
    const { hand, opened } = setup();
    opened.open(BAG);
    // A press a quarter cell left of the dot's middle: grab 0.5 − 0.25 = 0.25 of a cell from its left edge.
    const at = onGrid(1, 0);
    hand.down(at.x - 35, at.y, 0, 0);
    hand.move(at.x - 35, at.y + 100, 10);
    // Still at the grid's scale in hand: the picture's middle stays 35 px right of the finger, x 270 = board 2.7.
    expect(hand.frameOf(DOT).x).toBeCloseTo(2.2);
    expect(hand.handScale()).toBeCloseTo(1.4);
  });
});

/** Press at `from`, drag to `to`, release there. */
function drag(hand: Hand, from: { x: number; y: number }, to: { x: number; y: number }, lift = 0): void {
  hand.down(from.x, from.y, 0, lift);
  hand.move(to.x, to.y, 10);
  hand.up(to.x, to.y, 20);
}

describe("hand in the open view: a drop into the open bag (U8)", () => {
  test("from the tray onto a free cell of the grid: the ghost there, the drop puts it inside with a gulp", () => {
    const { session, hand, log, opened, puzzle } = setup();
    session.toTray(DOT);
    opened.open(BAG);
    drag(hand, DOT2_IN_TRAY, onGrid(1, 0));
    expect(log).toEqual([
      ["item:pick", { idx: DOT2, from: "tray" }],
      ["item:hover", { idx: DOT2, x: 1, y: 0, rot: 0, fate: "fit", open: BAG }],
      ["item:nest", { idx: DOT2, host: BAG, x: 1, y: 0, rot: 0 }],
    ]);
    expect(puzzle.get(DOT2).loc).toEqual({ where: "inside", host: BAG, x: 1, y: 0, rot: 0 });
  });

  test("in hand over an open bag the item is drawn at the grid's scale, its frame as the board sees it", () => {
    const { session, hand, opened } = setup();
    session.toTray(DOT);
    expect(hand.handScale()).toBe(1);
    opened.open(BAG);
    hand.down(DOT2_IN_TRAY.x, DOT2_IN_TRAY.y, 0, 0);
    hand.move(270, 130, 10);
    // Grid cell (1, 0), middle (270, 130) = board (2.7, 1.3).
    const f = hand.frameOf(DOT2);
    expect(f.x).toBeCloseTo(2.2);
    expect(f.y).toBeCloseTo(0.8);
    expect(hand.handScale()).toBeCloseTo(1.4);
  });

  test("the lift is in the grid's cells: the held point is a grid cell above the finger", () => {
    const { session, hand, log, opened } = setup();
    session.toTray(DOT);
    opened.open(BAG);
    hand.down(DOT2_IN_TRAY.x, DOT2_IN_TRAY.y, 0, 1);
    hand.move(270, 130 + GRID.cell, 10);
    expect(hand.pivot()).toEqual({ x: 270, y: 130 });
    expect(log[1]).toEqual(["item:hover", { idx: DOT2, x: 1, y: 0, rot: 0, fate: "fit", open: BAG }]);
  });

  test("the magnet works on the grid: a drop nearest to a taken cell goes to the free one beside it", () => {
    const { session, hand, log, opened } = setup();
    session.toTray(BOOT);
    opened.open(BAG);
    // Frame from grid (1.1 − 0.5, 0.8 − 0.5) = (0.6, 0.3): nearest (1, 0) is the dot's; (0, 0) is the closest free one.
    drag(hand, DOT2_IN_TRAY, { x: 214, y: 172 });
    expect(log.at(-1)).toEqual(["item:nest", { idx: DOT2, host: BAG, x: 0, y: 0, rot: 0 }]);
  });

  test("a bag turned a quarter: the item goes in turned back, at the cells under its frame", () => {
    const { session, hand, log, opened, puzzle } = setup();
    session.toTray(BOOT);
    session.toTray(DOT);
    session.toTray(BAR);
    session.put(BAG, { where: "board", x: 2, y: 2, rot: 1 });
    opened.open(BAG);
    // The bar lies 2×1 in its tray slot (6.5, 4.5, 2×2): frame from (6.5, 5), middle px (750, 550), grab (1, 0.5).
    // Dropped on the grid's top row: frame (0, 0)–(1, 0) on screen = inner column 0, the bar turned back a quarter.
    drag(hand, { x: 750, y: 550 }, { x: GRID.origin + GRID.cell, y: GRID.origin + GRID.cell / 2 });
    expect(log.at(-1)).toEqual(["item:nest", { idx: BAR, host: BAG, x: 0, y: 0, rot: 3 }]);
    expect(puzzle.worldRot(BAR)).toBe(0);
    expect(hand.home(BAR).rot).toBe(0);
  });

  test("taken from a turned bag, the item is held as it is drawn: turned with the bag", () => {
    const { session, hand, log, opened } = setup();
    session.toTray(BOOT);
    session.toTray(DOT);
    session.put(BAR, { where: "inside", host: BAG, x: 0, y: 0, rot: 1 });
    session.put(BAG, { where: "board", x: 2, y: 2, rot: 1 });
    opened.open(BAG);
    // Inner column 0 (the bar standing) shows as the top row on screen, lying: rot 1 + 1 = 2.
    const top = { x: GRID.origin + GRID.cell, y: GRID.origin + GRID.cell / 2 };
    hand.down(top.x, top.y, 0, 0);
    hand.move(top.x, top.y + 1, 10);
    hand.move(top.x, top.y + GRID.cell, 20);
    expect(hand.frameOf(BAR).rot).toBe(2);
    expect(log.at(-1)).toEqual(["item:hover", { idx: BAR, x: 0, y: 1, rot: 2, fate: "fit", open: BAG }]);
  });

  test("a closed bag on the grid is a target too: the dot goes into the boot, the ghost frames it in grid cells (U3)", () => {
    const { session, hand, log, opened } = setup();
    session.toTray(DOT);
    opened.open(BAG);
    drag(hand, DOT2_IN_TRAY, onGrid(0, 1));
    expect(log[1]).toEqual(["item:hover", { idx: DOT2, x: 0, y: 0, rot: 0, fate: "nest", host: BOOT, open: BAG }]);
    expect(log.at(-1)).toEqual(["item:nest", { idx: DOT2, host: BOOT, x: 0, y: 0, rot: 0 }]);
  });

  test("a closed bag on a turned grid: the ghost frames it as drawn, turned with the bag", () => {
    const { session, hand, log, opened } = setup();
    session.toTray(DOT);
    session.rotate(BAG);
    opened.open(BAG);
    drag(hand, DOT2_IN_TRAY, onGrid(0, 0));
    expect(log[1]).toEqual(["item:hover", { idx: DOT2, x: 0, y: 0, rot: 1, fate: "nest", host: BOOT, open: BAG }]);
  });

  test("a full closed bag on the grid: dashed around it, still in grid cells", () => {
    const { session, hand, log, opened } = setup();
    session.put(DOT, { where: "inside", host: BOOT, x: 0, y: 0, rot: 0 });
    opened.open(BAG);
    drag(hand, DOT2_IN_TRAY, onGrid(0, 1));
    expect(log[1]).toEqual(["item:hover", { idx: DOT2, x: 0, y: 0, rot: 0, fate: "full", host: BOOT, open: BAG }]);
  });

  test("a closed bag in the tray while a bag is open: the ghost frames it where it rests, in board cells", () => {
    const { session, hand, log, opened } = setup();
    session.toTray(BOOT);
    opened.open(BAG);
    const boot = hand.home(BOOT);
    drag(hand, DOT2_IN_TRAY, { x: 300, y: 600 });
    expect(log[1]).toEqual(["item:hover", { idx: DOT2, ...boot, fate: "nest", host: BOOT }]);
  });

  test("no room on the grid: a miss, the ghost at the nearest grid cells, the item flies home", () => {
    const { hand, log, opened, puzzle } = setup();
    opened.open(BAG);
    drag(hand, DOT2_IN_TRAY, onGrid(1, 0));
    expect(log).toEqual([
      ["item:pick", { idx: DOT2, from: "tray" }],
      ["item:hover", { idx: DOT2, x: 1, y: 0, rot: 0, fate: "miss", open: BAG }],
      ["item:return", { idx: DOT2, why: "miss" }],
    ]);
    expect(puzzle.get(DOT2).loc.where).toBe("tray");
  });

  test("dropped over the dim: a miss, the item goes back into the bag", () => {
    const { hand, log, opened, puzzle } = setup();
    opened.open(BAG);
    drag(hand, onGrid(1, 0), DIM);
    expect(log.at(-1)).toEqual(["item:return", { idx: DOT, why: "miss" }]);
    expect(puzzle.get(DOT).loc).toEqual({ where: "inside", host: BAG, x: 1, y: 0, rot: 0 });
  });

  test("dropped over the tray: out of the bag into the tray", () => {
    const { hand, log, opened, puzzle } = setup();
    opened.open(BAG);
    drag(hand, onGrid(1, 0), { x: 100, y: 900 });
    expect(log.at(-1)).toEqual(["item:return", { idx: DOT, why: "tray" }]);
    expect(puzzle.get(DOT).loc.where).toBe("tray");
  });

  test("the last item dropped into the open bag wins, and the win closes the bag (U14)", () => {
    const { session, hand, log, opened } = setup();
    session.put(DOT2, { where: "inside", host: BOOT, x: 0, y: 0, rot: 0 });
    session.toTray(DOT);
    opened.open(BAG);
    // The dot's tray slot (5, 4.5, 1×1): middle px (550, 500).
    drag(hand, { x: 550, y: 500 }, onGrid(1, 0));
    expect(log.at(-2)).toEqual(["item:nest", { idx: DOT, host: BAG, x: 1, y: 0, rot: 0 }]);
    expect(log.at(-1)?.[0]).toBe("level:complete");
    expect(opened.top).toBeUndefined();
  });
});

/** Left of the open grid, over a free board cell (0, 1): the dim (U7). */
const DIM_FREE = { x: 30, y: 150 };

describe("hand in the open view: carried out past the grid's edge (U8)", () => {
  test("held over the dim for leaveMs: the bag closes, the item stays in hand, the ghost is asked again on the board", () => {
    const { hand, log, opened, puzzle } = setup();
    opened.open(BAG);
    lift(hand, onGrid(1, 0));
    hand.move(DIM_FREE.x, DIM_FREE.y, 20);
    hand.tick(20 + NESTUI.leaveMs - 1);
    expect(opened.top).toBe(BAG);
    hand.tick(20 + NESTUI.leaveMs);
    expect(opened.top).toBeUndefined();
    expect(hand.state(DOT).kind).toBe("dragging");
    expect(hand.handScale()).toBe(1);
    // Grabbed by its middle: frame (0.3 − 0.5, 1.5 − 0.5) on the board, nearest (0, 1) is free.
    expect(log.at(-1)).toEqual(["item:hover", { idx: DOT, x: 0, y: 1, rot: 0, fate: "fit" }]);
    hand.up(DIM_FREE.x, DIM_FREE.y, 400);
    expect(log.at(-1)).toEqual(["item:drop", { idx: DOT, x: 0, y: 1, rot: 0 }]);
    expect(puzzle.get(DOT).loc).toEqual({ where: "board", x: 0, y: 1, rot: 0 });
  });

  test("a move counts as well as a frame: held still over the dim, the move at leaveMs closes the bag", () => {
    const { hand, opened } = setup();
    opened.open(BAG);
    lift(hand, onGrid(1, 0));
    hand.move(DIM_FREE.x, DIM_FREE.y, 20);
    hand.move(DIM_FREE.x + 1, DIM_FREE.y, 20 + NESTUI.leaveMs);
    expect(opened.top).toBeUndefined();
  });

  test("back over the grid before leaveMs: the wait starts again from the next time over the dim", () => {
    const { hand, opened } = setup();
    opened.open(BAG);
    lift(hand, onGrid(1, 0));
    hand.move(DIM_FREE.x, DIM_FREE.y, 20);
    hand.move(onGrid(1, 1).x, onGrid(1, 1).y, 200);
    hand.move(DIM_FREE.x, DIM_FREE.y, 250);
    hand.tick(250 + NESTUI.leaveMs - 1);
    expect(opened.top).toBe(BAG);
    hand.tick(250 + NESTUI.leaveMs);
    expect(opened.top).toBeUndefined();
  });

  test("over the grid or over the tray it is no dim: the bag stays open however long the item is held", () => {
    const { hand, opened } = setup();
    opened.open(BAG);
    lift(hand, onGrid(1, 0));
    hand.tick(10_000);
    hand.move(100, 900, 10_010);
    hand.tick(20_000);
    expect(opened.top).toBe(BAG);
  });

  test("by the held point, not the finger: lifted a grid cell up, the finger on the grid holds the item over the dim", () => {
    const { session, hand, opened } = setup();
    session.toTray(DOT);
    opened.open(BAG);
    hand.down(DOT2_IN_TRAY.x, DOT2_IN_TRAY.y, 0, 1);
    hand.move(onGrid(1, 0).x, onGrid(1, 0).y, 10);
    hand.tick(10 + NESTUI.leaveMs);
    expect(opened.top).toBeUndefined();
  });

  test("two bags open (U13): leaveMs over the dim closes the top one, the next leaveMs the one under it", () => {
    const { session, hand, log, opened } = setup();
    session.toTray(DOT);
    opened.open(BAG);
    opened.open(BOOT);
    hand.down(DOT2_IN_TRAY.x, DOT2_IN_TRAY.y, 0, 0);
    hand.move(DIM_FREE.x, DIM_FREE.y, 20);
    hand.tick(20 + NESTUI.leaveMs);
    expect(opened.top).toBe(BAG);
    // The ghost asked again, now on the bag's grid: still the dim there, a miss.
    expect(log.at(-1)).toEqual(["item:hover", { idx: DOT2, x: -1, y: 0, rot: 0, fate: "miss", open: BAG }]);
    hand.tick(20 + 2 * NESTUI.leaveMs - 1);
    expect(opened.top).toBe(BAG);
    hand.tick(20 + 2 * NESTUI.leaveMs);
    expect(opened.top).toBeUndefined();
  });

  test("a new pick waits the whole leaveMs again: the last drag's time over the dim does not carry over", () => {
    const { hand, opened } = setup();
    opened.open(BAG);
    lift(hand, onGrid(1, 0));
    hand.move(DIM_FREE.x, DIM_FREE.y, 20);
    hand.up(DIM_FREE.x, DIM_FREE.y, 100);
    hand.tweenEnd(DOT);
    hand.down(onGrid(1, 0).x, onGrid(1, 0).y, 200, 0);
    hand.move(DIM_FREE.x, DIM_FREE.y, 210);
    hand.tick(210 + NESTUI.leaveMs - 1);
    expect(opened.top).toBe(BAG);
  });
});

describe("hand in the open view: resize (U15)", () => {
  test("the item in hand flies home, the bag stays open, its grid is laid out anew from the new board", () => {
    const { hand, log, opened } = setup();
    opened.open(BAG);
    lift(hand, onGrid(1, 0));
    hand.cancel();
    expect(log.at(-1)).toEqual(["item:return", { idx: DOT, why: "cancel" }]);
    hand.tweenEnd(DOT);
    // Half the size: 50 px cells, the grid's cells 70 px (0.7 × 200 / 2), from px 30.
    hand.setLayout({ ...LAYOUT, board: { originX: 0, originY: 0, cellPx: 50 } });
    expect(opened.top).toBe(BAG);
    lift(hand, onGrid(1, 0));
    expect(log.at(-1)?.[0]).toBe("item:return");
    lift(hand, { x: 30 + 1.5 * 70, y: 30 + 0.5 * 70 });
    expect(log.at(-2)).toEqual(["item:pick", { idx: DOT, from: "inside" }]);
  });
});
