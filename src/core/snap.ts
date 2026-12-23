import { INPUT } from "../config/tuning";
import type { Puzzle } from "./puzzle";
import type { Rot } from "./shape";

/** A board position for the top-left corner of a piece's frame. */
export interface Spot {
  readonly x: number;
  readonly y: number;
}

/** Half a cell: how far a drop point may be from a position and still be nearest to it. */
const OWN_ZONE = 0.5;

/**
 * Where a dragged piece lands (docs/features/snap.md). (fx, fy) is the top-left of the piece's frame in board cells,
 * fractional, as the view sees it under the finger. The nearest position wins if the piece fits there. Otherwise the
 * closest fitting position no farther than half a cell plus the magnet. Otherwise undefined: the piece goes back.
 * Pure: the ghost preview and the drop call the same function, so the ghost never lies.
 */
export function snap(puzzle: Puzzle, idx: number, rot: Rot, fx: number, fy: number, magnet: number = INPUT.snapMagnetCells): Spot | undefined {
  return snapWith((x, y) => puzzle.canPlace(idx, x, y, rot), fx, fy, magnet);
}

/**
 * The same search on any grid: `fits` says whether the piece fits with its frame's top-left at (x, y) of that grid.
 * The open bag's grid uses it (docs/features/nest-ui.md U8): same nearest position, same magnet, in its cells.
 */
export function snapWith(fits: (x: number, y: number) => boolean, fx: number, fy: number, magnet: number = INPUT.snapMagnetCells): Spot | undefined {
  const nearest = { x: roundHalfUp(fx), y: roundHalfUp(fy) };
  if (fits(nearest.x, nearest.y)) return nearest;
  return around(fx, fy, OWN_ZONE + magnet).find((s) => fits(s.x, s.y));
}

/** Math.floor(v + 0.5) rounds a half up and never gives −0 (Math.round(−0.4) does). */
function roundHalfUp(v: number): number {
  return Math.floor(v + OWN_ZONE);
}

/** Positions within `reach` of (fx, fy), closest first; ties keep reading order (the sort is stable). */
function around(fx: number, fy: number, reach: number): Spot[] {
  const out: { spot: Spot; d2: number }[] = [];
  for (let y = Math.floor(fy - reach); y <= fy + reach; y++) {
    for (let x = Math.floor(fx - reach); x <= fx + reach; x++) {
      const d2 = (x - fx) ** 2 + (y - fy) ** 2;
      if (d2 <= reach * reach) out.push({ spot: { x, y }, d2 });
    }
  }
  return out.sort((a, b) => a.d2 - b.d2).map((c) => c.spot);
}
