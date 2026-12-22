import { describe, expect, test } from "bun:test";
import { EMPTY_SAVE, type SaveData } from "../../src/core/save";
import { Progress } from "../../src/systems/progress";

const IDS = ["c1-l01", "c1-l02", "c1-l03"];

describe("progress between sessions (docs/features/platform.md §2.5)", () => {
  test("starts where the save says", () => {
    expect(new Progress({ v: 1, level: "c1-l02", best: {} }, IDS, () => undefined).startIndex()).toBe(1);
    expect(new Progress(EMPTY_SAVE, IDS, () => undefined).startIndex()).toBe(0);
  });

  test("a level asked by the address (?level=N) wins over the save and writes nothing", () => {
    const written: SaveData[] = [];
    const p = new Progress({ v: 1, level: "c1-l02", best: {} }, IDS, (s) => written.push(s));
    expect(p.startIndex(2)).toBe(2);
    expect(p.startIndex(0)).toBe(0);
    expect(p.startIndex(undefined)).toBe(1);
    expect(written).toEqual([]);
  });

  test("a win is written at once, with the next level; after the last level comes the first", () => {
    const written: SaveData[] = [];
    const p = new Progress(EMPTY_SAVE, IDS, (s) => written.push(s));
    p.win(0, 2);
    expect(written).toEqual([{ v: 1, level: "c1-l02", best: { "c1-l01": 2 } }]);
    p.win(2, 3);
    expect(written[1]).toEqual({ v: 1, level: "c1-l01", best: { "c1-l01": 2, "c1-l03": 3 } });
    expect(p.data).toEqual(written[1] as SaveData);
  });

  test("a win on a level that is not in the chapter writes nothing", () => {
    const written: SaveData[] = [];
    new Progress(EMPTY_SAVE, IDS, (s) => written.push(s)).win(7, 3);
    expect(written).toEqual([]);
  });

  test("a level is new until it is won once: only then does the tutorial hand come at once (tutorial-hand.md §2.2)", () => {
    const p = new Progress({ v: 1, level: "c1-l02", best: { "c1-l01": 1 } }, IDS, () => undefined);
    expect([p.isNew(0), p.isNew(1), p.isNew(2)]).toEqual([false, true, true]);
    p.win(1, 2);
    expect(p.isNew(1)).toBe(false);
    expect(p.isNew(7)).toBe(false);
  });
});
