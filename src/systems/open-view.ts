import { type BoardLayout, type Point, toPx } from "../components/footprint";
import { NESTUI } from "../config/tuning";
import type { Loc } from "../core/puzzle";
import type { Rect, Size } from "./layout";
import type { OpenGrid } from "./open-grid";
import type { OpenBag } from "./opened";

/**
 * How the open view moves (docs/features/nest-ui.md U7, docs/vfx/bag-open "Движение"). No Phaser: the scene draws an
 * open bag's grid, as it is when open, moved to `x`, `y` (its middle, px) and scaled by `scale` (1 = open).
 */
export interface Motion extends Point {
  readonly scale: number;
}

/** An item's picture as it rests: its frame (board cells, `size` at its turn) around the same middle, at `scale`. */
export function restRect(board: BoardLayout, at: Point, size: Size, scale: number): Rect {
  const mid = toPx(board, at.x + size.w / 2, at.y + size.h / 2);
  const w = size.w * board.cellPx * scale;
  const h = size.h * board.cellPx * scale;
  return { x: mid.x - w / 2, y: mid.y - h / 2, w, h };
}

/** The open grid on screen, px. */
export function gridRect(g: OpenGrid): Rect {
  const { originX: x, originY: y, cellPx: c } = g.layout;
  return { x, y, w: g.size.w * c, h: g.size.h * c };
}

/**
 * The grid `k` of the way (openK) from the bag's picture `from` to where it is open, `to`: at 0 shrunk to fit in the
 * picture, on its middle; past 1 it overshoots.
 */
export function motion(from: Rect, to: Rect, k: number): Motion {
  const fit = Math.min(from.w / to.w, from.h / to.h);
  return { x: lerp(from.x + from.w / 2, to.x + to.w / 2, k), y: lerp(from.y + from.h / 2, to.y + to.h / 2, k), scale: lerp(fit, 1, k) };
}

/** A point of the open grid `to`, px, where the grid is drawn now. */
export function moved(m: Motion, to: Rect, p: Point): Point {
  return { x: m.x + (p.x - to.x - to.w / 2) * m.scale, y: m.y + (p.y - to.y - to.h / 2) * m.scale };
}

/** back.out with overshoot `s` (Penner): 0 → 1, over 1 on the way. */
export function backOut(t: number, s: number): number {
  const u = t - 1;
  return 1 + (s + 1) * u ** 3 + s * u ** 2;
}

/** How far a bag is from its picture to its grid: opening back.out (NESTUI.openBack); closing cubic.in in its own time (t falls). */
export function openK(bag: OpenBag): number {
  if (bag.phase === "closing") return 1 - (1 - bag.t) ** 3;
  return backOut(bag.t, NESTUI.openBack);
}

/** The dim's share: sine.out opening; closing, sine.in in its own time is the same curve of t. */
export function dimK(t: number): number {
  return Math.sin((t * Math.PI) / 2);
}

/**
 * How far the dim's soft edge spreads out of the box `box` (px): NESTUI.dimEdge board cells, but never onto the tray
 * `tray` — it stops where the gap to the tray ends; none when the tray touches the box.
 */
export function dimEdge(box: Rect, tray: Rect, cellPx: number, share: number = NESTUI.dimEdge): number {
  const gap = Math.max(tray.x - (box.x + box.w), tray.y - (box.y + box.h), box.x - (tray.x + tray.w), box.y - (tray.y + tray.h));
  return Math.max(0, Math.min(share * cellPx, gap));
}

/** The layer of the open bag an item lies right in (its grid draws it), index in `bags`; -1: not on an open grid. */
export function layerOf(loc: Loc, bags: readonly OpenBag[]): number {
  return loc.where === "inside" ? bags.findIndex((b) => b.idx === loc.host) : -1;
}

function lerp(a: number, b: number, k: number): number {
  return a + (b - a) * k;
}
