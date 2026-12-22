import { describe, expect, test } from "bun:test";
import { EMPTY_SAVE, parseSave, recordWin, startIndex } from "../../src/core/save";

const IDS = ["c1-l01", "c1-l02", "c1-l03"];

describe("save data (docs/features/platform.md §2.5)", () => {
  test("a good save reads back as it was", () => {
    const save = { v: 1, level: "c1-l02", best: { "c1-l01": 3 } };
    expect(parseSave(save)).toEqual(save);
  });

  test("the empty save: version 1, no level, no stars", () => {
    expect(EMPTY_SAVE).toEqual({ v: 1, level: null, best: {} });
  });

  test("nothing, garbage or another version is an empty save, never an error", () => {
    for (const raw of [undefined, null, 7, "x", [], {}, { v: 2, level: "c1-l02", best: {} }, { v: "1", level: "c1-l02", best: {} }]) {
      expect(parseSave(raw)).toEqual(EMPTY_SAVE);
    }
  });

  test("only whole stars 1–3 survive; a bad level is no level; extra fields are dropped", () => {
    const raw = { v: 1, level: 5, best: { a: 1, b: 3, c: 0, d: 4, e: 2.5, f: "2", g: -1 }, cheat: true };
    expect(parseSave(raw)).toEqual({ v: 1, level: null, best: { a: 1, b: 3 } });
    expect(parseSave({ v: 1, level: "c1-l03", best: "lots" })).toEqual({ v: 1, level: "c1-l03", best: {} });
  });

  test("a win keeps the best stars and moves on to the next level", () => {
    const once = recordWin(EMPTY_SAVE, "c1-l01", 2, "c1-l02");
    expect(once).toEqual({ v: 1, level: "c1-l02", best: { "c1-l01": 2 } });
    expect(recordWin(once, "c1-l01", 1, "c1-l02").best["c1-l01"]).toBe(2);
    expect(recordWin(once, "c1-l01", 3, "c1-l02").best["c1-l01"]).toBe(3);
    expect(EMPTY_SAVE.best).toEqual({});
  });

  test("start at the saved level; no level or a level that is gone starts at the first", () => {
    expect(startIndex({ v: 1, level: "c1-l03", best: {} }, IDS)).toBe(2);
    expect(startIndex({ v: 1, level: "c1-l01", best: {} }, IDS)).toBe(0);
    expect(startIndex(EMPTY_SAVE, IDS)).toBe(0);
    expect(startIndex({ v: 1, level: "c9-l99", best: {} }, IDS)).toBe(0);
  });
});
