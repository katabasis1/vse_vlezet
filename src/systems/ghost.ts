import type { Puzzle } from "../core/puzzle";
import type { Cell, Rot } from "../core/shape";
import type { Size } from "./layout";

/** A line segment x0, y0 → x1, y1; units as each function says. */
export type Seg = readonly [x0: number, y0: number, x1: number, y1: number];

/**
 * Cells the item would take at (x, y) with `rot`, only those inside `within` (docs/vfx/ghost): the board, or an open
 * bag's grid on screen when x, y are its cells (nest-ui.md U8).
 */
export function ghostCells(puzzle: Puzzle, idx: number, x: number, y: number, rot: Rot, within: Size = puzzle.board): Cell[] {
  const { w, h } = within;
  return puzzle
    .cellsAt(idx, rot)
    .map(([cx, cy]) => [cx + x, cy + y] as Cell)
    .filter(([cx, cy]) => cx >= 0 && cy >= 0 && cx < w && cy < h);
}

/** Outer border of a set of cells as unit edges, in cells: edges shared by two cells of the set are skipped. */
export function outline(cells: readonly Cell[]): Seg[] {
  const has = new Set(cells.map(([x, y]) => `${x},${y}`));
  const out = (x: number, y: number) => !has.has(`${x},${y}`);
  const edges: Seg[] = [];
  for (const [x, y] of cells) {
    if (out(x, y - 1)) edges.push([x, y, x + 1, y]);
    if (out(x + 1, y)) edges.push([x + 1, y, x + 1, y + 1]);
    if (out(x, y + 1)) edges.push([x, y + 1, x + 1, y + 1]);
    if (out(x - 1, y)) edges.push([x, y, x, y + 1]);
  }
  return edges;
}

/** A line cut into dashes `dash` long with equal gaps, starting with a dash; the last one stops at the end. */
export function dashes(x0: number, y0: number, x1: number, y1: number, dash: number): Seg[] {
  const len = Math.hypot(x1 - x0, y1 - y0);
  if (dash <= 0) return [];
  const ux = (x1 - x0) / len;
  const uy = (y1 - y0) / len;
  const segs: Seg[] = [];
  for (let s = 0; s < len; s += 2 * dash) {
    const e = Math.min(s + dash, len);
    segs.push([x0 + ux * s, y0 + uy * s, x0 + ux * e, y0 + uy * e]);
  }
  return segs;
}

/** '/' hatching of a square `size` wide, lines `step` apart along the axes (x + y = step, 2·step, ...). */
export function hatch(size: number, step: number): Seg[] {
  const segs: Seg[] = [];
  for (let c = step; c < 2 * size; c += step) {
    segs.push([Math.max(0, c - size), Math.min(c, size), Math.min(c, size), Math.max(0, c - size)]);
  }
  return segs;
}

/** The outer border of the cells cut into dashes `dash` long, in cells ("does not fit" ghost). */
export function dashedOutline(cells: readonly Cell[], dash: number): Seg[] {
  return outline(cells).flatMap(([x0, y0, x1, y1]) => dashes(x0, y0, x1, y1, dash));
}

/** '/' hatching `step` apart inside every cell, in cells ("does not fit" ghost). */
export function hatchCells(cells: readonly Cell[], step: number): Seg[] {
  const lines = hatch(1, step);
  return cells.flatMap(([cx, cy]) => lines.map(([x0, y0, x1, y1]): Seg => [cx + x0, cy + y0, cx + x1, cy + y1]));
}
