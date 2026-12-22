import { describe, expect, test } from "bun:test";
import { type Phase, type System, Systems } from "../../src/ecs/systems";

function rec(log: string[], name: string, phase: Phase, extra: Partial<System> = {}): System {
  return {
    name,
    phase,
    update: (dt) => log.push(`${name}:${dt}`),
    dispose: () => log.push(`${name}:bye`),
    ...extra,
  };
}

function quiet(errors: unknown[][] = []): Systems {
  return new Systems((error, name) => errors.push([error, name]));
}

describe("Systems", () => {
  test("a frame runs input, logic, view, audio in that order, whatever the order of add", () => {
    const log: string[] = [];
    const s = quiet();
    s.add(rec(log, "sound", "audio"));
    s.add(rec(log, "juice", "view"));
    s.add(rec(log, "placement", "logic"));
    s.add(rec(log, "drag", "input"));
    s.update(16);
    expect(log).toEqual(["drag:16", "placement:16", "juice:16", "sound:16"]);
  });

  test("inside one phase systems run in the order they were added", () => {
    const log: string[] = [];
    const s = quiet();
    s.add(rec(log, "ghost", "view"));
    s.add(rec(log, "plate", "view"));
    s.add(rec(log, "shadow", "view"));
    s.update(8);
    expect(log).toEqual(["ghost:8", "plate:8", "shadow:8"]);
  });

  test("a system without update is skipped", () => {
    const log: string[] = [];
    const s = quiet();
    s.add({ name: "save", phase: "logic" });
    s.add(rec(log, "juice", "view"));
    s.update(5);
    expect(log).toEqual(["juice:5"]);
  });

  test("a failing system does not stop the frame; the error goes to onError with its name", () => {
    const log: string[] = [];
    const errors: unknown[][] = [];
    const s = quiet(errors);
    const boom = new Error("no audio context");
    s.add(rec(log, "sound", "logic", { update: () => { throw boom; } }));
    s.add(rec(log, "juice", "view"));
    s.update(16);
    expect(log).toEqual(["juice:16"]);
    expect(errors).toEqual([[boom, "sound"]]);
  });

  test("dispose runs once, in reverse frame order; later frames do nothing", () => {
    const log: string[] = [];
    const s = quiet();
    s.add(rec(log, "sound", "audio"));
    s.add(rec(log, "drag", "input"));
    s.add(rec(log, "ghost", "view"));
    s.add(rec(log, "plate", "view"));
    s.dispose();
    s.dispose();
    s.update(16);
    expect(log).toEqual(["sound:bye", "plate:bye", "ghost:bye", "drag:bye"]);
  });

  test("a failing dispose does not stop the others", () => {
    const log: string[] = [];
    const errors: unknown[][] = [];
    const s = quiet(errors);
    s.add(rec(log, "drag", "input"));
    s.add({ name: "save", phase: "logic", dispose: () => { throw new Error("x"); } });
    s.add({ name: "plain", phase: "view" });
    s.dispose();
    expect(log).toEqual(["drag:bye"]);
    expect(errors.map((e) => e[1])).toEqual(["save"]);
  });

  test("adding to disposed systems is a programmer error", () => {
    const s = quiet();
    s.dispose();
    expect(() => s.add({ name: "late", phase: "logic" })).toThrow(/disposed/);
  });

  test("by default a system error is logged with console.error and the system name", () => {
    const s = new Systems();
    const logged: unknown[][] = [];
    const original = console.error;
    console.error = (...args: unknown[]) => logged.push(args);
    try {
      s.add({ name: "sound", phase: "audio", update: () => { throw new Error("x"); } });
      s.update(1);
    } finally {
      console.error = original;
    }
    expect(logged.length).toBe(1);
    expect(String(logged[0]?.[0])).toContain("sound");
  });
});
