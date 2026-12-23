import type Phaser from "phaser";
import { DRAW } from "../config/tuning";
import type { Cell } from "../core/shape";
import { blobPx } from "../systems/blob";

/**
 * Draw order: board under the ghost under the items lying, by rank (the last picked on top). Open bags over them
 * (nest-ui.md U7): layer k from `open` + k·`layer`, its dim, grid, ghost and items (OpenView LAYER). An item in hand
 * or flying home over all of them (`lifted` + rank). The ring of a tap on a bag (`tap`, docs/vfx/bag-open «Тап») over
 * every item and open bag. The tutorial hand (`coach`, its copy of the item one below) over the ring; the lid and the
 * result card over everything.
 */
export const DEPTH = {
  floor: -1,
  board: 0,
  ghost: 1,
  items: 10,
  open: 1_000,
  layer: 100,
  lifted: 50_000,
  tap: 80_000,
  coach: 90_000,
  lid: 100_000,
  result: 100_001,
} as const;

/** 0xRRGGBB → "#rrggbb" for Phaser Text. */
export const cssColor = (c: number): string => `#${c.toString(16).padStart(6, "0")}`;

/**
 * A shape as one soft blob (src/systems/blob.ts); cell (0, 0) at (ox, oy) px. `reach` 0 = bridges do not overlap the
 * cells, for see-through fills (the shadow); DRAW.cornerCells hides the corner notches of an opaque fill.
 */
export function fillBlob(g: Phaser.GameObjects.Graphics, cells: readonly Cell[], ox: number, oy: number, cell: number, color: number, reach: number): void {
  const b = blobPx(cells, { x: ox, y: oy }, cell, DRAW.insetCells, reach);
  const corner = DRAW.cornerCells * cell;
  g.fillStyle(color, 1);
  b.cells.forEach((r) => g.fillRoundedRect(r.x, r.y, r.w, r.h, corner));
  b.bridges.forEach((r) => g.fillRect(r.x, r.y, r.w, r.h));
}
