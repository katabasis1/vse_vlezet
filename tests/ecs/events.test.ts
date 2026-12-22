import { describe, expect, test } from "bun:test";
import { EventBus, type GameEvents } from "../../src/ecs/events";

type Seen = [keyof GameEvents, unknown][];

function quietBus(errors: unknown[][] = []): EventBus {
  return new EventBus((error, type) => errors.push([error, type]));
}

describe("EventBus", () => {
  test("delivers the data to every handler of that event, in subscription order", () => {
    const bus = quietBus();
    const seen: string[] = [];
    bus.on("item:drop", (d) => seen.push(`a${d.idx}@${d.x},${d.y}r${d.rot}`));
    bus.on("item:drop", (d) => seen.push(`b${d.idx}`));
    bus.emit("item:drop", { idx: 2, x: 1, y: 3, rot: 1 });
    expect(seen).toEqual(["a2@1,3r1", "b2"]);
  });

  test("other events do not reach the handler", () => {
    const bus = quietBus();
    const seen: Seen = [];
    bus.on("item:pick", (d) => seen.push(["item:pick", d]));
    bus.emit("item:return", { idx: 0, why: "miss" });
    bus.emit("history:undo", {});
    expect(seen).toEqual([]);
  });

  test("an emit with no handlers is fine", () => {
    expect(() => quietBus().emit("level:loaded", { levelId: "c1-01" })).not.toThrow();
  });

  test("a failing handler does not stop the others; the error goes to onError with the event name", () => {
    const errors: unknown[][] = [];
    const bus = quietBus(errors);
    const boom = new Error("audio is broken");
    const saved: number[] = [];
    bus.on("level:complete", () => {
      throw boom;
    });
    bus.on("level:complete", (d) => saved.push(d.stars));
    bus.emit("level:complete", { levelId: "c1-01", stars: 3, hintsUsed: 0, gift: true, ms: 41000, moves: 7 });
    expect(saved).toEqual([3]);
    expect(errors).toEqual([[boom, "level:complete"]]);
  });

  test("off stops delivery; calling it twice is harmless", () => {
    const bus = quietBus();
    const seen: number[] = [];
    const off = bus.on("item:return", (d) => seen.push(d.idx));
    const keep = bus.on("item:return", (d) => seen.push(10 + d.idx));
    off();
    off();
    bus.emit("item:return", { idx: 1, why: "tray" });
    expect(seen).toEqual([11]);
    keep();
    bus.emit("item:return", { idx: 1, why: "tray" });
    expect(seen).toEqual([11]);
  });

  test("the same function subscribed twice is two subscriptions; off removes only its own", () => {
    const bus = quietBus();
    const seen: number[] = [];
    const h = (d: GameEvents["item:return"]) => seen.push(d.idx);
    const off1 = bus.on("item:return", h);
    bus.on("item:return", h);
    off1();
    bus.emit("item:return", { idx: 4, why: "cancel" });
    expect(seen).toEqual([4]);
  });

  test("a handler added during emit starts with the next emit", () => {
    const bus = quietBus();
    const seen: string[] = [];
    bus.on("history:reset", () => {
      seen.push("first");
      bus.on("history:reset", () => seen.push("late"));
    });
    bus.emit("history:reset", {});
    expect(seen).toEqual(["first"]);
    bus.emit("history:reset", {});
    expect(seen).toEqual(["first", "first", "late"]);
  });

  test("a handler removed during emit is not called in that emit", () => {
    const bus = quietBus();
    const seen: string[] = [];
    let offSecond = () => {};
    bus.on("item:rotate", () => {
      seen.push("first");
      offSecond();
    });
    offSecond = bus.on("item:rotate", () => seen.push("second"));
    bus.emit("item:rotate", { idx: 0, rot: 1, ok: true });
    expect(seen).toEqual(["first"]);
  });

  test("clear removes every subscription", () => {
    const bus = quietBus();
    const seen: string[] = [];
    bus.on("platform:pause", (d) => seen.push(d.reason));
    bus.on("platform:resume", (d) => seen.push(d.reason));
    bus.clear();
    bus.emit("platform:pause", { reason: "hidden" });
    bus.emit("platform:resume", { reason: "visible" });
    expect(seen).toEqual([]);
  });

  test("clear during an emit lets that emit finish, so a scene change cannot skip the save", () => {
    const bus = quietBus();
    const saved: number[] = [];
    bus.on("level:complete", () => bus.clear());
    bus.on("level:complete", (d) => saved.push(d.stars));
    const done = { levelId: "c1-02", stars: 2, hintsUsed: 1, gift: false, ms: 50000, moves: 9 };
    bus.emit("level:complete", done);
    bus.emit("level:complete", done);
    expect(saved).toEqual([2]);
  });

  test("by default a handler error is logged with console.error and the event name", () => {
    const bus = new EventBus();
    const logged: unknown[][] = [];
    const original = console.error;
    console.error = (...args: unknown[]) => logged.push(args);
    try {
      bus.on("hint:request", () => {
        throw new Error("x");
      });
      bus.emit("hint:request", {});
    } finally {
      console.error = original;
    }
    expect(logged.length).toBe(1);
    expect(String(logged[0]?.[0])).toContain("hint:request");
  });
});
