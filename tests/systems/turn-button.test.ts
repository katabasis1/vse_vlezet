import { describe, expect, test } from "bun:test";
import c1 from "../../levels/c1.json";
import { ITEMS } from "../../src/config/items";
import { Catalog } from "../../src/core/catalog";
import { parseChapter } from "../../src/core/level";
import { Puzzle } from "../../src/core/puzzle";
import { boxRect } from "../../src/systems/box";
import { screenLayout } from "../../src/systems/hud";
import { puzzleLayout } from "../../src/systems/layout";
import { openGrid } from "../../src/systems/open-grid";
import { gridRect, motion } from "../../src/systems/open-view";
import type { OpenBag } from "../../src/systems/opened";
import { type TurnTuning, turnButton, turnHost, turnNow, turnScale } from "../../src/systems/turn-button";
import { type Well, wellOf } from "../../src/systems/well";

/*
 * The "turn" button of an open bag (docs/features/nest-ui.md U11, docs/vfx/bag-open, row «Кнопка «повернуть»» and
 * «Движение»). Round numbers so the sums read: a 0.8-cell disc, its middle 0.3 cells under the well, a board cell of 100 px.
 */
const T: TurnTuning = { size: 0.8, below: 0.3, from: 0.7, outMs: 80, closeMs: 160, minHit: 44 };
const WELL: Well = { outer: { x: 60, y: 20, w: 200, h: 300 }, trim: { x: 60, y: 20, w: 200, h: 20 }, cavity: { x: 100, y: 80, w: 120, h: 200 }, corner: 20 };

const opening = (t: number): OpenBag => ({ idx: 0, t, phase: t < 1 ? "opening" : "open" });
/** Closing, `t` now; `from`: how far open it was when the closing began. */
const closing = (t: number, from = 1): OpenBag => ({ idx: 0, t, phase: "closing", from });

describe("the turn button: where it is (row «Кнопка «повернуть»»)", () => {
  test("under the middle of the well, `below` board cells under its bottom edge, `size` board cells across", () => {
    expect(turnButton(WELL, 100, T)).toEqual({ x: 160, y: 350, r: 40, hitR: 40 });
  });

  test("on a small cell it is drawn small, but a finger still hits it: at least minHit across", () => {
    expect(turnButton(WELL, 40, T)).toEqual({ x: 160, y: 332, r: 16, hitR: 22 });
  });
});

describe("the turn button: how big it is as the bag opens and closes (row «Движение»)", () => {
  test("not there before `from` of the opening", () => {
    for (const t of [0, 0.5, 0.7]) expect(turnScale(opening(t), T)).toBe(0);
  });

  test("then it pops with the grid's back.out: small at first, past 1 on the way, 1 when open", () => {
    // k = (t − 0.7) / 0.3; back.out(k, s 1.1653) = 1 + 2.1653 (k − 1)³ + 1.1653 (k − 1)²
    expect(turnScale(opening(0.73), T)).toBeCloseTo(0.3654, 3); // k 0.1
    expect(turnScale(opening(0.85), T)).toBeCloseTo(1.0207, 3); // k 0.5: over 1
    expect(turnScale(opening(1), T)).toBe(1);
  });

  test("closing, it leaves first: cubic.in from 1 to 0 in outMs of the closeMs the grid takes", () => {
    expect(turnScale(closing(1), T)).toBe(1);
    expect(turnScale(closing(0.75), T)).toBeCloseTo(0.875, 6); // 40 ms in: half of outMs, 1 − 0.5³
    expect(turnScale(closing(0.5), T)).toBe(0); // 80 ms: gone, the grid is halfway back
    expect(turnScale(closing(0.2), T)).toBe(0);
  });

  test("a bag closed while still opening, before its button came, has none", () => {
    expect(turnScale(closing(0.6, 0.6), T)).toBe(0);
    expect(turnScale(closing(0.5, 0.6), T)).toBe(0);
  });

  test("closed while its button pops, the button leaves from the size it had", () => {
    expect(turnScale(closing(0.85, 0.85), T)).toBeCloseTo(1.0207, 3);
    expect(turnScale(closing(0.6, 0.85), T)).toBeCloseTo(1.0207 * 0.875, 3); // 40 ms in
    expect(turnScale(closing(0.35, 0.85), T)).toBe(0); // 80 ms in
  });
});

describe("the turn button stays on the box: every container, every turn, every level and reference screen", () => {
  const catalog = new Catalog(ITEMS);
  const chapter = parseChapter(c1, catalog);
  const SCREENS = [[360, 584], [640, 304], [320, 512], [1280, 664]] as const;
  const NO_INSETS = { top: 0, right: 0, bottom: 0, left: 0 };

  test("the whole disc is on the box frame", () => {
    const out: string[] = [];
    let buttons = 0;
    for (const [sw, sh] of SCREENS) {
      for (const level of chapter.levels) {
        const puzzle = new Puzzle(level, catalog);
        const s = screenLayout({ w: sw, h: sh, dpr: 2, insets: NO_INSETS });
        const board = puzzleLayout(s.hud.play, puzzle, s.side).board;
        const box = boxRect(board, puzzle.board);
        for (const it of puzzle.items) {
          const inner = it.def.inner;
          if (!inner) continue;
          for (const rot of [0, 1, 2, 3] as const) {
            const b = turnButton(wellOf(gridRect(openGrid(board, puzzle.board, inner, rot)), board.cellPx), board.cellPx);
            const inBox = b.x - b.r >= box.x && b.y - b.r >= box.y && b.x + b.r <= box.x + box.w && b.y + b.r <= box.y + box.h;
            buttons++;
            if (!inBox) out.push(`${level.id} ${it.def.id} rot ${rot} on ${sw}×${sh}`);
          }
        }
      }
    }
    expect(out).toEqual([]);
    expect(buttons).toBeGreaterThan(0);
  });
});

describe("the turn button in the scene: whose it is and where it is drawn this frame (S2.2h2c3)", () => {
  test("only the top bag drawn has it: the last of Opened.bags(), closing ones on top; none when nothing is open", () => {
    expect(turnHost([])).toBeUndefined();
    expect(turnHost([{ idx: 3, t: 1, phase: "open" }, { idx: 5, t: 0.4, phase: "opening" }])?.idx).toBe(5);
    expect(turnHost([{ idx: 3, t: 1, phase: "open" }, { idx: 5, t: 0.5, phase: "closing", from: 1 }])?.idx).toBe(5);
  });

  const TO = { x: 100, y: 200, w: 300, h: 400 };
  const OPEN = { x: 250, y: 400, scale: 1 };

  test("open: where turnButton puts it under the well of the open grid, full size", () => {
    const b = turnButton(wellOf(TO, 100), 100, T);
    expect(turnNow(opening(1), OPEN, TO, 100, T)).toEqual({ x: b.x, y: b.y, scale: 1 });
  });

  test("it moves and scales with the grid: half size grid → half way to its middle, scale of the grid × its own", () => {
    const b = turnButton(wellOf(TO, 100), 100, T);
    const half = { x: 50, y: 60, scale: 0.5 };
    const shown = turnNow(opening(1), half, TO, 100, T);
    expect(shown.x).toBeCloseTo(50 + (b.x - 250) * 0.5);
    expect(shown.y).toBeCloseTo(60 + (b.y - 400) * 0.5);
    expect(shown.scale).toBeCloseTo(0.5);
  });

  test("not there while the grid is still small, early in the opening", () => {
    expect(turnNow(opening(0.5), motion({ x: 0, y: 0, w: 30, h: 40 }, TO, 0.5), TO, 100, T).scale).toBe(0);
  });
});
