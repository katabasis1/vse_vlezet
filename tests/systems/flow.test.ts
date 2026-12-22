import { describe, expect, test } from "bun:test";
import { nextLevel } from "../../src/systems/flow";

describe("flow between levels", () => {
  test("next goes to the following level, and after the last one back to the first (menu and map come in S4)", () => {
    expect(nextLevel(0, 5)).toBe(1);
    expect(nextLevel(3, 5)).toBe(4);
    expect(nextLevel(4, 5)).toBe(0);
  });
});
