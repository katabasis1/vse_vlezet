import type { Loc, Puzzle, Spot } from "./puzzle";
import { ROTS, turnBy, type Cell, type Rot } from "./shape";

/*
 * Items inside items (docs/features/nesting.md): questions about the chain of hosts, asked of a snapshot of places.
 * Places come from Puzzle, which never lets a loop of hosts in (N7), so every chain ends on the board or in the tray.
 */

/** The item's place, then its hosts' places, nearest first: the last one is on the board or in the tray. */
function chainOf(locs: readonly Loc[], idx: number): Loc[] {
  const out: Loc[] = [];
  for (let loc = locs[idx]; loc !== undefined; loc = loc.where === "inside" ? locs[loc.host] : undefined) out.push(loc);
  return out;
}

/** The hosts around an item, nearest first. Empty on the board and in the tray. */
export function hostsOf(locs: readonly Loc[], idx: number): number[] {
  return chainOf(locs, idx).flatMap((loc) => (loc.where === "inside" ? [loc.host] : []));
}

/** The turn seen on screen: the item's turn plus its hosts' turns (N8). */
export function worldRot(locs: readonly Loc[], idx: number): Rot {
  return chainOf(locs, idx).reduce<Rot>((rot, loc) => turnBy(rot, loc.rot), 0);
}

/** Containers around an item, the board not counted (N6). */
export function depthOf(locs: readonly Loc[], idx: number): number {
  return hostsOf(locs, idx).length;
}

/** `outer` itself, or one of the hosts around `idx`. */
export function holds(locs: readonly Loc[], outer: number, idx: number): boolean {
  return idx === outer || hostsOf(locs, idx).includes(outer);
}

/** The item and everything inside it at any depth: what moves when it moves (N5). */
export function familyOf(locs: readonly Loc[], idx: number): number[] {
  return locs.flatMap((_, i) => (holds(locs, idx, i) ? [i] : []));
}

/** How many levels of containers lie inside the item: 0 when empty. */
export function heightOf(locs: readonly Loc[], idx: number): number {
  const base = depthOf(locs, idx);
  return Math.max(...familyOf(locs, idx).map((i) => depthOf(locs, i) - base));
}

/** On the board, or inside a host that is packed (N10). */
export function isPacked(locs: readonly Loc[], idx: number): boolean {
  return chainOf(locs, idx).at(-1)?.where === "board";
}

/**
 * Where a drop on a closed bag puts the item (N12): the first spot in reading order, with the turn it was held with on
 * screen (`held`) first, then the other turns clockwise. Undefined when nothing fits or the rules say no.
 */
export function autoSpot(puzzle: Puzzle, idx: number, host: number, held: Rot): Spot | undefined {
  const inner = puzzle.get(host).def.inner;
  if (!inner) return undefined;
  const first = turnBy(held, -puzzle.worldRot(host));
  const frame = Array.from({ length: inner.w * inner.h }, (_, k): Cell => [k % inner.w, Math.floor(k / inner.w)]);
  const spots = ROTS.flatMap((k) => frame.map(([x, y]): Spot => ({ where: "inside", host, x, y, rot: turnBy(first, k) })));
  return spots.find((to) => puzzle.canPut(idx, to));
}
