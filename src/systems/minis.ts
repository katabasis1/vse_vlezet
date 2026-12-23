import type { Point } from "../components/footprint";
import type { Loc } from "../core/puzzle";
import { bounds, type Cell } from "../core/shape";
import type { Size } from "./layout";

/*
 * Mini icons on a closed container (docs/features/nest-ui.md U5): which items it shows, and where. No Phaser: the
 * scene draws them in ItemView, upright, so a turned bag never turns its icons.
 */

/** One icon: an item lying right in the container, or the dots that stand for the rest. */
export type Mini = { readonly kind: "item"; readonly idx: number } | { readonly kind: "more" };

/**
 * What lies right in `host` (not in the containers inside it), in reading order of the places in the host's own
 * frame: turning the bag never reorders its icons. Over `max`, the last icon becomes the dots.
 */
export function minisOf(locs: readonly Loc[], host: number, max: number): Mini[] {
  const inside = locs
    .flatMap((loc, idx) => (loc.where === "inside" && loc.host === host ? [{ idx, x: loc.x, y: loc.y }] : []))
    .sort((a, b) => a.y - b.y || a.x - b.x)
    .map((p): Mini => ({ kind: "item", idx: p.idx }));
  return inside.length > max ? [...inside.slice(0, max - 1), { kind: "more" }] : inside;
}

/** An icon and its centre from the centre of the frame on screen, px. */
export type PlacedMini = Mini & Point;

/**
 * Icons of `side` cells in a row that ends at the bottom-right corner of the container's last cell in reading order
 * on screen (`cells` at the turn it shows), the first icon leftmost. Not the frame's corner: on an L that corner is
 * empty, and the icons would lie over whatever the player puts there.
 */
export function miniRow(minis: readonly Mini[], cells: readonly Cell[], cellPx: number, side: number): PlacedMini[] {
  const { w, h } = bounds(cells);
  const ay = Math.max(...cells.map(([, y]) => y));
  const ax = Math.max(...cells.filter(([, y]) => y === ay).map(([x]) => x));
  const s = side * cellPx;
  const right = (ax + 1 - w / 2) * cellPx;
  const y = (ay + 1 - h / 2) * cellPx - s / 2;
  return minis.map((m, k) => ({ ...m, x: right - (minis.length - k - 0.5) * s, y }));
}

/** Cell size that fits an item of `size` cells into an icon of `iconPx` by its longer side. */
export function miniCell(iconPx: number, size: Size): number {
  return iconPx / Math.max(size.w, size.h);
}
