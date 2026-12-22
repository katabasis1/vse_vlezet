import { describe, expect, test } from "bun:test";
import { GameplayGate } from "../../src/platform/gate";

function rig() {
  const calls: string[] = [];
  const gate = new GameplayGate({ start: () => calls.push("start"), stop: () => calls.push("stop") });
  return { gate, calls };
}

describe("GameplayGate: no repeated GameplayAPI calls (docs/features/platform.md §2.4)", () => {
  test("start and stop go out only on a change", () => {
    const { gate, calls } = rig();
    gate.set(false);
    gate.set(true);
    gate.set(true);
    gate.set(false);
    gate.set(false);
    expect(calls).toEqual(["start", "stop"]);
  });

  test("the platform's own pause already stopped it: our stop is not sent again", () => {
    const { gate, calls } = rig();
    gate.set(true);
    gate.sdkPaused();
    gate.set(false);
    expect(calls).toEqual(["start"]);
  });

  test("the platform restarts what was running before its pause: our start is not sent again", () => {
    const { gate, calls } = rig();
    gate.set(true);
    gate.sdkPaused();
    gate.set(false);
    gate.sdkResumed();
    gate.set(true);
    expect(calls).toEqual(["start"]);
  });

  test("stopped before the platform's pause: the platform does not restart it, so our start goes out", () => {
    const { gate, calls } = rig();
    gate.set(true);
    gate.set(false);
    gate.sdkPaused();
    gate.sdkResumed();
    gate.set(true);
    expect(calls).toEqual(["start", "stop", "start"]);
  });

  test("two platform pauses in a row: the resume brings back what ran before the first", () => {
    const { gate, calls } = rig();
    gate.set(true);
    gate.sdkPaused();
    gate.sdkPaused();
    gate.sdkResumed();
    gate.set(true);
    gate.set(false);
    expect(calls).toEqual(["start", "stop"]);
  });

  test("a resume without a pause changes nothing", () => {
    const { gate, calls } = rig();
    gate.sdkResumed();
    gate.set(true);
    gate.sdkResumed();
    gate.set(false);
    expect(calls).toEqual(["start", "stop"]);
  });
});
