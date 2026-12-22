import { describe, expect, test } from "bun:test";
import { JsonStore, SAVE_KEY } from "../../src/platform/store";
import { brokenStorage, memoryStorage } from "./fakes";

describe("JSON in localStorage (docs/features/platform.md §2.1, §2.5)", () => {
  test("writes JSON under the save key and reads it back", () => {
    const mem = memoryStorage();
    const store = new JsonStore(() => mem, () => undefined);
    store.write({ v: 1, level: "c1-l02", best: { "c1-l01": 3 } });
    expect(SAVE_KEY).toBe("vse-vlezet/save");
    expect(JSON.parse(mem.data.get(SAVE_KEY) ?? "")).toEqual({ v: 1, level: "c1-l02", best: { "c1-l01": 3 } });
    expect(store.read()).toEqual({ v: 1, level: "c1-l02", best: { "c1-l01": 3 } });
  });

  test("nothing saved reads as undefined; broken JSON too, with a warning", () => {
    const warns: string[] = [];
    expect(new JsonStore(() => memoryStorage(), (m) => warns.push(m)).read()).toBeUndefined();
    expect(warns).toEqual([]);
    expect(new JsonStore(() => memoryStorage({ [SAVE_KEY]: "{oops" }), (m) => warns.push(m)).read()).toBeUndefined();
    expect(warns.length).toBe(1);
  });

  test("storage that throws (private mode, quota, no localStorage at all) never stops the game", () => {
    const warns: string[] = [];
    const store = new JsonStore(() => brokenStorage, (m) => warns.push(m));
    expect(store.read()).toBeUndefined();
    store.write({ v: 1, level: null, best: {} });
    const none = new JsonStore(() => {
      throw new Error("no localStorage");
    }, (m) => warns.push(m));
    expect(none.read()).toBeUndefined();
    expect(warns.length).toBe(3);
  });
});
