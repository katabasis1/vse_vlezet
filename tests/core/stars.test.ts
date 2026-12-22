import { describe, expect, test } from "bun:test";
import { starsFor } from "../../src/core/stars";

describe("stars (GDD §1)", () => {
  test("a win without hints and with the gift is all three", () => {
    expect(starsFor(true, 0)).toEqual({ won: true, noHints: true, gift: true, count: 3 });
  });
  test("each star is earned on its own", () => {
    expect(starsFor(false, 0)).toEqual({ won: true, noHints: true, gift: false, count: 2 });
    expect(starsFor(true, 1)).toEqual({ won: true, noHints: false, gift: true, count: 2 });
    expect(starsFor(false, 2)).toEqual({ won: true, noHints: false, gift: false, count: 1 });
  });
});
