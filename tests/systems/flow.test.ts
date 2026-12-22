import { describe, expect, test } from "bun:test";
import { askedLevel, nextLevel } from "../../src/systems/flow";

describe("flow between levels", () => {
  test("next goes to the following level, and after the last one back to the first (menu and map come in S4)", () => {
    expect(nextLevel(0, 5)).toBe(1);
    expect(nextLevel(3, 5)).toBe(4);
    expect(nextLevel(4, 5)).toBe(0);
  });
});

describe("?level=N jumps to a level on the web build (docs/RELEASE.md, browser check)", () => {
  test("level 1–N by its number, as the player counts: index from 0", () => {
    expect(askedLevel("?level=1", "web", 5)).toBe(0);
    expect(askedLevel("?level=3", "web", 5)).toBe(2);
    expect(askedLevel("?level=5", "web", 5)).toBe(4);
  });

  test("works next to other debug parameters", () => {
    expect(askedLevel("?dpr=1&level=4&ad=start", "web", 5)).toBe(3);
  });

  test("the Yandex build ignores it: players there never skip levels by the address", () => {
    expect(askedLevel("?level=3", "yandex", 5)).toBeUndefined();
  });

  test("no parameter, or one that is not a level of this chapter: the save decides", () => {
    for (const search of ["", "?dpr=1", "?level=", "?level=0", "?level=6", "?level=-1", "?level=2.5", "?level=abc", "?level=1e0"]) {
      expect(askedLevel(search, "web", 5)).toBeUndefined();
    }
  });
});
