import { describe, expect, test } from "bun:test";
import { BUDGET, HUD, INPUT, JUICE } from "../src/config/tuning";

describe("tuning sanity", () => {
  test("budgets are positive and consistent", () => {
    expect(BUDGET.jsGzipKB).toBeGreaterThan(0);
    expect(BUDGET.startupGzipKB).toBeGreaterThanOrEqual(BUDGET.jsGzipKB);
  });
  test("touch target follows Apple HIG minimum", () => {
    expect(INPUT.minCellCssPx).toBeGreaterThanOrEqual(44);
  });
  test("the lid waits for the last squash and the win reaches the result in 1.2 s", () => {
    expect(JUICE.lidDelayMs).toBeGreaterThanOrEqual(JUICE.dropMs);
    expect(JUICE.lidDelayMs + JUICE.lidCloseMs + JUICE.lidThumpMs + JUICE.resultDelayMs).toBeLessThanOrEqual(1200);
  });
  test("a lifted shadow is further than a lying one", () => {
    expect(JUICE.shadowLiftCells).toBeGreaterThan(JUICE.shadowRestCells);
  });
  test("a button's shadow shows but takes at most half the margin, so the gap to the board and the edge still reads", () => {
    const offset = (HUD.buttonShadowR * HUD.buttonCssPx) / 2;
    expect(offset).toBeGreaterThan(0);
    expect(offset).toBeLessThanOrEqual(HUD.marginCssPx / 2);
  });
});
