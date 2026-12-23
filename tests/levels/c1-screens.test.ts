import { describe, expect, test } from "bun:test";
import c1 from "../../levels/c1.json";
import { INPUT, TRAY } from "../../src/config/tuning";
import { ITEMS } from "../../src/config/items";
import { Catalog } from "../../src/core/catalog";
import { parseChapter } from "../../src/core/level";
import { Puzzle } from "../../src/core/puzzle";
import { screenLayout } from "../../src/systems/hud";
import { type LevelLayout, puzzleLayout } from "../../src/systems/layout";

const catalog = new Catalog(ITEMS);
const chapter = parseChapter(c1, catalog);
/** docs/features/adaptive-layout.md §6: 360×640, 640×360 (small Android), 320×568 (iPhone SE 1), minus a 56-px address bar. */
const BAR = 56;
const SCREENS = [
  [360, 640 - BAR],
  [640, 360 - BAR],
  [320, 568 - BAR],
] as const;
const NO_INSETS = { top: 0, right: 0, bottom: 0, left: 0 };

/** The layout the scene would get: same screenLayout and puzzleLayout as LevelScene. */
function layoutOn(w: number, h: number, levelIdx: number): LevelLayout {
  const level = chapter.levels[levelIdx];
  if (!level) throw new Error(`no level ${levelIdx}`);
  const s = screenLayout({ w, h, dpr: 2, insets: NO_INSETS });
  return puzzleLayout(s.hud.play, new Puzzle(level, catalog), s.side);
}

const sheet = SCREENS.flatMap(([w, h]) =>
  chapter.levels.map((l, i) => {
    const lay = layoutOn(w, h, i);
    return { screen: `${w}×${h}`, level: l.id, cell: lay.board.cellPx, trayScale: lay.trayScale };
  }),
);

describe(`chapter 1 on the reference screens: a cell of at least INPUT.minCellCssPx (${INPUT.minCellCssPx} px)`, () => {
  test("every level on every screen", () => {
    const small = sheet.filter((r) => r.cell < INPUT.minCellCssPx).map((r) => `${r.level} ${r.screen}`);
    expect(small).toEqual([]);
  });
  test("the tray shrinks only where full size would cost the cell: c1-l05 and c1-l06 on the two smallest screens", () => {
    // Was the known gap of 40.5 px (adaptive-layout §7); the user chose the smaller tray on 2026-12-22.
    // c1-l06 (S2.2f): two boots and three sock balls in the tray, same rule.
    const shrunk = sheet.filter((r) => r.trayScale < 1).map((r) => `${r.level} ${r.screen}`);
    expect(shrunk).toEqual(["c1-l05 640×304", "c1-l06 640×304", "c1-l05 320×512", "c1-l06 320×512"]);
    for (const r of sheet) expect(r.trayScale).toBeGreaterThanOrEqual(TRAY.minScale);
  });
  test("the most common phone (360×584 portrait) fits every level at 44 px or more", () => {
    for (const r of sheet.filter((r) => r.screen === "360×584")) expect(r.cell).toBeGreaterThanOrEqual(INPUT.minCellCssPx);
  });
});
