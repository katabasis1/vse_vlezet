import { describe, expect, test } from "bun:test";
import { Puzzle } from "../../src/core/puzzle";
import { Session } from "../../src/core/session";
import { EventBus } from "../../src/ecs/events";
import { Opened, type OpenTuning } from "../../src/systems/opened";
import { catalog, level } from "../core/fixtures";

/*
 * The stack of open bags (docs/features/nest-ui.md §4, U7, U12–U14). A bag (2×2 inside) on the board with a pencil
 * case in it, a boot beside them. Round numbers, so every step is exact.
 */
const T: OpenTuning = { openMs: 200, closeMs: 100, maxDepth: 2 };
const BAG = 0;
const CASE = 1;
const BOOT = 2;

function setup(tuning: OpenTuning = T) {
  const session = new Session(new Puzzle(level({ items: ["bag", "case", "boot"], container: { kind: "box", w: 4, h: 2 } }), catalog));
  session.put(BAG, { where: "board", x: 0, y: 0, rot: 0 });
  session.put(CASE, { where: "inside", host: BAG, x: 0, y: 0, rot: 0 });
  session.put(BOOT, { where: "board", x: 2, y: 0, rot: 0 });
  return new Opened(session.puzzle, tuning);
}

/** What the scene draws, bottom first: bag, phase, how far open. */
const drawn = (o: Opened) => o.bags().map((b) => [b.idx, b.phase, b.t]);

describe("open bags: one bag (nest-ui.md §4)", () => {
  test("at the start nothing is open: the board is the scene", () => {
    const o = setup();
    expect(o.empty).toBe(true);
    expect(o.top).toBeUndefined();
    expect(drawn(o)).toEqual([]);
    expect(o.phase(BAG)).toBe("closed");
  });

  test("a tap opens the bag at once: it grows for openMs, then stays open", () => {
    const o = setup();
    o.open(BAG);
    expect(drawn(o)).toEqual([[BAG, "opening", 0]]);
    expect(o.top).toBe(BAG);
    o.tick(100);
    expect(drawn(o)).toEqual([[BAG, "opening", 0.5]]);
    o.tick(150);
    expect(drawn(o)).toEqual([[BAG, "open", 1]]);
    expect(o.phase(BAG)).toBe("open");
  });

  test("closed, it shrinks for closeMs and is gone; a drop no longer aims at it", () => {
    const o = setup();
    o.open(BAG);
    o.tick(200);
    o.closeTop();
    expect(o.top).toBeUndefined();
    expect(drawn(o)).toEqual([[BAG, "closing", 1]]);
    o.tick(50);
    expect(drawn(o)).toEqual([[BAG, "closing", 0.5]]);
    expect(o.empty).toBe(false);
    o.tick(50);
    expect(drawn(o)).toEqual([]);
    expect(o.empty).toBe(true);
    expect(o.phase(BAG)).toBe("closed");
  });

  test("spam: closed while opening, opened while closing, it turns back from where it is", () => {
    const o = setup();
    o.open(BAG);
    o.tick(100);
    o.closeTop();
    o.tick(25);
    expect(drawn(o)).toEqual([[BAG, "closing", 0.25]]);
    o.open(BAG);
    expect(drawn(o)).toEqual([[BAG, "opening", 0.25]]);
    o.tick(50);
    expect(drawn(o)).toEqual([[BAG, "opening", 0.5]]);
  });

  test("a closing bag keeps how far open it was when its closing began: its turn button leaves from there (U11)", () => {
    const o = setup();
    o.open(BAG);
    o.tick(120);
    o.closeTop();
    o.tick(25);
    expect(o.bags()).toEqual([{ idx: BAG, t: 0.35, phase: "closing", from: 0.6 }]);
  });

  test("opening an open bag again changes nothing", () => {
    const o = setup();
    o.open(BAG);
    o.tick(100);
    o.open(BAG);
    expect(drawn(o)).toEqual([[BAG, "opening", 0.5]]);
  });

  test("closing with nothing open does nothing", () => {
    const o = setup();
    o.closeTop();
    o.closeAll();
    expect(o.empty).toBe(true);
  });
});

describe("open bags: a stack (nest-ui.md U13, U14)", () => {
  test("a bag inside the open bag opens over it; closing the top leaves the one under it open", () => {
    const o = setup();
    o.open(BAG);
    o.tick(200);
    o.open(CASE);
    expect(drawn(o)).toEqual([
      [BAG, "open", 1],
      [CASE, "opening", 0],
    ]);
    expect(o.top).toBe(CASE);
    o.closeTop();
    expect(o.top).toBe(BAG);
    expect(drawn(o)).toEqual([
      [BAG, "open", 1],
      [CASE, "closing", 0],
    ]);
  });

  test("no deeper than maxDepth: the bag in the top bag stays closed", () => {
    const o = setup({ ...T, maxDepth: 1 });
    o.open(BAG);
    o.open(CASE);
    expect(drawn(o)).toEqual([[BAG, "opening", 0]]);
  });

  test("a bag that is not in the top one: the open ones close and it opens alone", () => {
    const o = setup();
    o.open(BAG);
    o.open(CASE);
    o.tick(200);
    o.open(BOOT);
    expect(o.top).toBe(BOOT);
    expect(drawn(o)).toEqual([
      [BOOT, "opening", 0],
      [BAG, "closing", 1],
      [CASE, "closing", 1],
    ]);
  });

  test("both closed, the outer bag tapped again: it comes back alone, the inner one goes on closing", () => {
    const o = setup();
    o.open(BAG);
    o.open(CASE);
    o.closeTop();
    o.closeTop();
    o.open(BAG);
    expect(o.top).toBe(BAG);
    expect(drawn(o)).toEqual([
      [BAG, "opening", 0],
      [CASE, "closing", 0],
    ]);
  });

  test("the bus: a tapped bag opens, the win closes them all (U14)", () => {
    const o = setup();
    const bus = new EventBus((e) => {
      throw e;
    });
    o.listen(bus);
    bus.emit("bag:open", { idx: BAG, x: 0, y: 0 });
    bus.emit("bag:open", { idx: CASE, x: 0, y: 0 });
    o.tick(200);
    bus.emit("level:complete", { levelId: "t", stars: 2, hintsUsed: 0, gift: false, ms: 1, moves: 3 });
    expect(o.top).toBeUndefined();
    expect(drawn(o)).toEqual([
      [BAG, "closing", 1],
      [CASE, "closing", 1],
    ]);
    o.tick(100);
    expect(o.empty).toBe(true);
  });
});

/** Undo and reset reach the stack only through the bus, after Session changed (systems/hand). */
function withSession() {
  const session = new Session(new Puzzle(level({ items: ["bag", "case", "boot"], container: { kind: "box", w: 4, h: 2 } }), catalog));
  session.put(BAG, { where: "board", x: 0, y: 0, rot: 0 });
  session.put(BOOT, { where: "board", x: 2, y: 0, rot: 0 });
  session.put(CASE, { where: "inside", host: BAG, x: 0, y: 0, rot: 0 });
  const bus = new EventBus((e) => {
    throw e;
  });
  const o = new Opened(session.puzzle, T);
  o.listen(bus);
  return { session, bus, o };
}

describe("open bags: undo and reset (U12)", () => {
  test("undo takes the inner open bag out of the outer one: it closes, the outer one stays open with its new contents", () => {
    const { session, bus, o } = withSession();
    o.open(BAG);
    o.open(CASE);
    o.tick(200);
    session.undo();
    bus.emit("history:undo", {});
    expect(o.top).toBe(BAG);
    expect(drawn(o)).toEqual([
      [BAG, "open", 1],
      [CASE, "closing", 1],
    ]);
  });

  test("an undo that leaves every bag in the one before it closes nothing", () => {
    const { session, bus, o } = withSession();
    session.toTray(BOOT);
    o.open(BAG);
    o.open(CASE);
    session.undo();
    bus.emit("history:undo", {});
    expect(drawn(o)).toEqual([
      [BAG, "opening", 0],
      [CASE, "opening", 0],
    ]);
  });

  test("reset: everything goes to the tray; the first bag stays open, empty, the ones that were in it close", () => {
    const { session, bus, o } = withSession();
    o.open(BAG);
    o.open(CASE);
    session.reset();
    bus.emit("history:reset", {});
    expect(session.puzzle.get(BAG).loc.where).toBe("tray");
    expect(drawn(o)).toEqual([
      [BAG, "opening", 0],
      [CASE, "closing", 0],
    ]);
  });

  test("the first bag stays open wherever undo takes it, even back into a closed bag: it is the same item", () => {
    const { session, bus, o } = withSession();
    session.toTray(CASE);
    o.open(CASE);
    session.undo();
    bus.emit("history:undo", {});
    expect(session.puzzle.get(CASE).loc.where).toBe("inside");
    expect(o.top).toBe(CASE);
  });
});
