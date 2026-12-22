import { describe, expect, test } from "bun:test";
import { withTimeout } from "../../src/platform/timeout";
import { manualWait } from "./fakes";

describe("waiting for the SDK no longer than a limit (docs/features/platform.md §2.2)", () => {
  test("an answer in time comes through", async () => {
    const timer = manualWait();
    expect(await withTimeout(Promise.resolve(7), 5000, timer.wait)).toBe(7);
    expect(timer.pending.map((p) => p.ms)).toEqual([5000]);
  });

  test("no answer in time is undefined", async () => {
    const timer = manualWait();
    const never = new Promise<number>(() => undefined);
    const got = withTimeout(never, 5000, timer.wait);
    timer.release();
    expect(await got).toBeUndefined();
  });

  test("a failure is undefined, not an error", async () => {
    const timer = manualWait();
    expect(await withTimeout(Promise.reject(new Error("no sdk")), 5000, timer.wait)).toBeUndefined();
  });
});
