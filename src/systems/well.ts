import { COLORS, NESTUI, type WellLook, WELLS } from "../config/tuning";
import type { Rect } from "./layout";

/**
 * The well of an open bag (docs/features/nest-ui.md U7, docs/vfx/bag-open «Разбор на числа»): walls of the bag's
 * material around its open grid, a trim band on top, a dark rim along the cells, the shade of the top and left walls on
 * the cells and the well's soft shadow down-right. No Phaser: OpenView draws these rectangles. Walls are in board cells,
 * the cells' shade in grid cells.
 */
export interface WellTuning {
  readonly side: number;
  readonly bottom: number;
  readonly top: number;
  readonly trim: number;
  readonly rim: number;
  readonly rimAlpha: number;
  readonly corner: number;
  readonly cellShade: number;
  readonly cellShadeAlpha: number;
  readonly shadowDx: number;
  readonly shadowDy: number;
  readonly shadowBlur: number;
  readonly shadowAlpha: number;
  readonly steps: number;
}

export const WELL: WellTuning = {
  side: NESTUI.wellSide,
  bottom: NESTUI.wellBottom,
  top: NESTUI.wellTop,
  trim: NESTUI.wellTrim,
  rim: NESTUI.wellRim,
  rimAlpha: NESTUI.wellRimAlpha,
  corner: NESTUI.wellCorner,
  cellShade: NESTUI.cellShade,
  cellShadeAlpha: NESTUI.cellShadeAlpha,
  shadowDx: NESTUI.shadowDx,
  shadowDy: NESTUI.shadowDy,
  shadowBlur: NESTUI.shadowBlur,
  shadowAlpha: NESTUI.shadowAlpha,
  steps: NESTUI.softSteps,
};

/** A well in px: its outside (walls and trim), the trim band on top, the cells it holds, its corner radius. */
export interface Well {
  readonly outer: Rect;
  readonly trim: Rect;
  readonly cavity: Rect;
  readonly corner: number;
}

/** One see-through rectangle of a soft edge. */
export interface Shade {
  readonly rect: Rect;
  readonly alpha: number;
}

/** The well around the open grid `cavity` (px), walls at the board's cell `cellPx`. */
export function wellOf(cavity: Rect, cellPx: number, t: WellTuning = WELL): Well {
  const side = t.side * cellPx;
  const top = (t.top + t.trim) * cellPx;
  const outer = { x: cavity.x - side, y: cavity.y - top, w: cavity.w + 2 * side, h: cavity.h + top + t.bottom * cellPx };
  return { outer, trim: { ...outer, h: t.trim * cellPx }, cavity, corner: t.corner * cellPx };
}

/**
 * A soft-edged rectangle: `steps` rectangles from `spread`/2 inside the edge of `r` to `spread`/2 outside it, each so
 * see-through that where all of them lie it is `alpha` dark. One sharp rectangle when there is no spread.
 */
export function soft(r: Rect, spread: number, alpha: number, steps: number): Shade[] {
  if (spread <= 0) return [{ rect: r, alpha }];
  const each = layerAlpha(alpha, steps);
  return Array.from({ length: steps }, (_, i) => ({ rect: grow(r, spread * (i / (steps - 1) - 0.5)), alpha: each }));
}

/** The well's shadow: its outside moved down-right, blurred. */
export function wellShadow(w: Well, cellPx: number, t: WellTuning = WELL): Shade[] {
  const o = w.outer;
  const moved = { ...o, x: o.x + t.shadowDx * cellPx, y: o.y + t.shadowDy * cellPx };
  return soft(moved, t.shadowBlur * cellPx, t.shadowAlpha, t.steps);
}

/** `alpha` dark over `r` and a little past it, fading out, gone `width` px out: the walls' rim, the dim's edge. */
export function fadeOut(r: Rect, width: number, alpha: number, steps: number): Shade[] {
  const each = layerAlpha(alpha, steps);
  return Array.from({ length: steps }, (_, i) => ({ rect: grow(r, ((i + 1) * width) / steps), alpha: each }));
}

/** The shade of the top and left walls on the cells `r`: `alpha` dark at the walls, gone `depth` px in. */
export function edgeShade(r: Rect, depth: number, alpha: number, steps: number): Shade[] {
  const each = layerAlpha(alpha, steps);
  return Array.from({ length: steps }, (_, i) => (i + 1) * (depth / steps)).flatMap((d) => [
    { rect: { ...r, h: d }, alpha: each },
    { rect: { ...r, w: d }, alpha: each },
  ]);
}

/** The colours of a bag's well: its material, or the box's cardboard until it has its own. */
export function wellLook(id: string): WellLook {
  return WELLS[id] ?? { wall: COLORS.box, deep: COLORS.outline, trim: COLORS.box };
}

/** Each of `steps` layers, so all of them on top of each other are `alpha` dark. */
function layerAlpha(alpha: number, steps: number): number {
  return 1 - (1 - alpha) ** (1 / steps);
}

/** `r` grown by `d` on every side (shrunk when `d` < 0). */
function grow(r: Rect, d: number): Rect {
  return { x: r.x - d, y: r.y - d, w: r.w + 2 * d, h: r.h + 2 * d };
}
