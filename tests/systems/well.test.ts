import { describe, expect, test } from "bun:test";
import c1 from "../../levels/c1.json";
import { ITEMS } from "../../src/config/items";
import { Catalog } from "../../src/core/catalog";
import { parseChapter } from "../../src/core/level";
import { boxRect } from "../../src/systems/box";
import { screenLayout } from "../../src/systems/hud";
import type { Rect } from "../../src/systems/layout";
import { puzzleLayout } from "../../src/systems/layout";
import { openGrid } from "../../src/systems/open-grid";
import { gridRect } from "../../src/systems/open-view";
import { COLORS, WELLS } from "../../src/config/tuning";
import { edgeShade, fadeOut, type Shade, soft, type WellTuning, wellLook, wellOf, wellShadow } from "../../src/systems/well";
import { Puzzle } from "../../src/core/puzzle";

/*
 * The well of an open bag (docs/vfx/bag-open «Разбор на числа», «Колодец сумки», «Клетка в колодце», «Тень колодца»).
 * Round numbers so the sums read: walls 0.4 / 0.3 / 0.5 + trim 0.2 board cells, a board cell of 100 px.
 */
const T: WellTuning = {
  side: 0.4,
  bottom: 0.3,
  top: 0.5,
  trim: 0.2,
  rim: 0.1,
  rimAlpha: 0.6,
  corner: 0.2,
  cellShade: 0.12,
  cellShadeAlpha: 0.3,
  shadowDx: 0.06,
  shadowDy: 0.1,
  shadowBlur: 0.3,
  shadowAlpha: 0.45,
  steps: 4,
};
const GRID: Rect = { x: 100, y: 200, w: 150, h: 150 };

/** How dark a point gets under a stack of shades: each covers what is under it by its alpha. */
function alphaAt(shades: readonly Shade[], x: number, y: number): number {
  const inside = (r: Rect) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
  return 1 - shades.filter((s) => inside(s.rect)).reduce((left, s) => left * (1 - s.alpha), 1);
}

describe("the well: walls around the open grid, board cells (U7)", () => {
  test("its outside: the sides, the bottom, the top with the trim on it", () => {
    const w = wellOf(GRID, 100, T);
    expect(w.outer).toEqual({ x: 60, y: 130, w: 230, h: 250 });
    expect(w.cavity).toEqual(GRID);
  });

  test("the trim is the top band of the outside, the whole width", () => {
    expect(wellOf(GRID, 100, T).trim).toEqual({ x: 60, y: 130, w: 230, h: 20 });
  });

  test("its corner radius and outline in px, at the board's cell", () => {
    const w = wellOf(GRID, 50, T);
    expect(w.corner).toBe(10);
    expect(w.outer).toEqual({ x: 80, y: 165, w: 190, h: 200 });
  });
});

describe("soft edges: a stack of see-through rectangles, no steps, Canvas too", () => {
  const shades = soft({ x: 0, y: 0, w: 100, h: 100 }, 20, 0.45, 4);

  test("as many as the steps, from inside the edge to outside it, half the spread each way", () => {
    expect(shades).toHaveLength(4);
    expect(shades[0]?.rect).toEqual({ x: 10, y: 10, w: 80, h: 80 });
    expect(shades[3]?.rect).toEqual({ x: -10, y: -10, w: 120, h: 120 });
  });

  test("in the middle it is as dark as asked", () => {
    expect(alphaAt(shades, 50, 50)).toBeCloseTo(0.45, 6);
  });

  test("it fades out across the edge: darker inside, lighter outside, nothing past the spread", () => {
    const inner = alphaAt(shades, 5, 50);
    const outer = alphaAt(shades, -5, 50);
    expect(inner).toBeLessThan(0.45);
    expect(outer).toBeLessThan(inner);
    expect(outer).toBeGreaterThan(0);
    expect(alphaAt(shades, -11, 50)).toBe(0);
  });

  test("even a spread under a pixel is soft: all the steps", () => {
    expect(soft({ x: 0, y: 0, w: 10, h: 10 }, 1, 0.3, 4)).toHaveLength(4);
  });

  test("no spread: one sharp rectangle", () => {
    expect(soft({ x: 0, y: 0, w: 10, h: 10 }, 0, 0.3, 4)).toEqual([{ rect: { x: 0, y: 0, w: 10, h: 10 }, alpha: 0.3 }]);
  });
});

describe("the well's shadow: down-right, light from the top left", () => {
  test("its middle is the outside's, moved by the offset, as dark as asked; it spreads by the blur", () => {
    const w = wellOf(GRID, 100, T);
    const s = wellShadow(w, 100, T);
    const o = w.outer;
    expect(alphaAt(s, o.x + o.w / 2 + 6, o.y + o.h / 2 + 10)).toBeCloseTo(0.45, 6);
    expect(s.at(-1)?.rect).toEqual({ x: o.x + 6 - 15, y: o.y + 10 - 15, w: o.w + 30, h: o.h + 30 });
  });
});

describe("fading out past a rectangle: the walls' rim, the dim's edge", () => {
  const CAV: Rect = { x: 0, y: 0, w: 100, h: 100 };
  const shades = fadeOut(CAV, 10, 0.6, 4);

  test("as dark as asked at the cells, lighter on the way out, gone past its width", () => {
    expect(alphaAt(shades, -0.01, 50)).toBeCloseTo(0.6, 6);
    expect(alphaAt(shades, -5, 50)).toBeLessThan(0.6);
    expect(alphaAt(shades, -5, 50)).toBeGreaterThan(0);
    expect(alphaAt(shades, -10.5, 50)).toBe(0);
  });

  test("no width: a sharp edge, as dark as asked inside", () => {
    const sharp = fadeOut(CAV, 0, 0.6, 4);
    expect(alphaAt(sharp, 50, 50)).toBeCloseTo(0.6, 6);
    expect(alphaAt(sharp, -0.01, 50)).toBe(0);
  });
});

describe("the well's colours", () => {
  test("the boot is felt with a coral trim (the targets)", () => {
    expect(wellLook("valenok")).toEqual(WELLS.valenok);
  });

  test("a bag without its own target is the box's cardboard, dark towards the cells", () => {
    expect(wellLook("teapot")).toEqual({ wall: COLORS.box, deep: COLORS.outline, trim: COLORS.box });
  });
});

describe("the shade inside the well: from the top and left walls onto the cells", () => {
  const CAV: Rect = { x: 0, y: 0, w: 200, h: 100 };
  const shades = edgeShade(CAV, 12, 0.3, 4);

  test("darkest at the top and left walls, as asked where they meet the cells", () => {
    expect(alphaAt(shades, 100, 0)).toBeGreaterThan(0.25);
    expect(alphaAt(shades, 0, 50)).toBeGreaterThan(0.25);
    expect(alphaAt(shades, 100, 0)).toBeLessThanOrEqual(0.3 + 1e-9);
  });

  test("it fades inwards and is gone past its depth; the bottom right is clear", () => {
    expect(alphaAt(shades, 100, 6)).toBeLessThan(alphaAt(shades, 100, 1));
    expect(alphaAt(shades, 100, 11)).toBeGreaterThan(0);
    expect(alphaAt(shades, 11, 50)).toBeGreaterThan(0);
    expect(alphaAt(shades, 100, 13)).toBe(0);
    expect(alphaAt(shades, 150, 80)).toBe(0);
  });

  test("it stays inside the cells", () => {
    for (const s of shades) {
      expect(s.rect.x).toBeGreaterThanOrEqual(CAV.x);
      expect(s.rect.y).toBeGreaterThanOrEqual(CAV.y);
      expect(s.rect.x + s.rect.w).toBeLessThanOrEqual(CAV.x + CAV.w);
      expect(s.rect.y + s.rect.h).toBeLessThanOrEqual(CAV.y + CAV.h);
    }
  });
});

describe("the open well with its shadow stays on the box: every container, every turn, every level and reference screen", () => {
  const catalog = new Catalog(ITEMS);
  const chapter = parseChapter(c1, catalog);
  const SCREENS = [[360, 584], [640, 304], [320, 512], [1280, 664]] as const;
  const NO_INSETS = { top: 0, right: 0, bottom: 0, left: 0 };

  test("nothing sticks out of the box frame", () => {
    const out: string[] = [];
    let wells = 0;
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
            const w = wellOf(gridRect(openGrid(board, puzzle.board, inner, rot)), board.cellPx);
            const shadow = wellShadow(w, board.cellPx).at(-1)?.rect ?? w.outer;
            const all = [w.outer, shadow];
            const inBox = all.every((r) => r.x >= box.x && r.y >= box.y && r.x + r.w <= box.x + box.w && r.y + r.h <= box.y + box.h);
            wells++;
            if (!inBox) out.push(`${level.id} ${it.def.id} rot ${rot} on ${sw}×${sh}`);
          }
        }
      }
    }
    expect(out).toEqual([]);
    expect(wells).toBeGreaterThan(0);
  });

});
