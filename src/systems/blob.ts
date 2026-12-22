import type { Cell } from "../core/shape";
import type { Point } from "../components/footprint";
import type { Rect } from "./layout";

export interface Blob {
  /** Each cell inset by `inset`: drawn with rounded corners. */
  readonly cells: Rect[];
  /** One per edge two cells share, reaching `reach` into both cells: drawn square, it hides the corner notches. */
  readonly bridges: Rect[];
}

/**
 * A shape as one soft blob, in cells (plates, the cat, temporary items; docs/features/level-scene.md §2):
 * neighbour items read apart, one item reads whole.
 */
export function blobRects(cells: readonly Cell[], inset: number, reach: number): Blob {
  const has = new Set(cells.map(([x, y]) => `${x},${y}`));
  const side = 1 - 2 * inset;
  const gap = 2 * (inset + reach);
  const bridges: Rect[] = [];
  for (const [x, y] of cells) {
    if (has.has(`${x + 1},${y}`)) bridges.push({ x: x + 1 - inset - reach, y: y + inset, w: gap, h: side });
    if (has.has(`${x},${y + 1}`)) bridges.push({ x: x + inset, y: y + 1 - inset - reach, w: side, h: gap });
  }
  return { cells: cells.map(([x, y]) => ({ x: x + inset, y: y + inset, w: side, h: side })), bridges };
}

/** The blob in screen px: cell (0, 0) at `origin`, `cell` px per cell. What fillBlob draws. */
export function blobPx(cells: readonly Cell[], origin: Point, cell: number, inset: number, reach: number): Blob {
  const b = blobRects(cells, inset, reach);
  const px = (r: Rect): Rect => ({ x: origin.x + r.x * cell, y: origin.y + r.y * cell, w: r.w * cell, h: r.h * cell });
  return { cells: b.cells.map(px), bridges: b.bridges.map(px) };
}
