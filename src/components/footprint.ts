import { defineComponent } from "../ecs/world";

/** A point; in pixels or in board cells, as each function says. */
export interface Point {
  readonly x: number;
  readonly y: number;
}

/** Where the board is on screen: top-left corner of cell (0, 0) and the cell size, px. Layout computes it (S1.4). */
export interface BoardLayout {
  readonly originX: number;
  readonly originY: number;
  readonly cellPx: number;
}

/** Ties an entity to its item instance in the puzzle (GLOSSARY: idx). */
export const Footprint = defineComponent<{ readonly idx: number }>("Footprint");

/** Screen px → board cells, fractional. */
export function toCells(l: BoardLayout, px: number, py: number): Point {
  return { x: (px - l.originX) / l.cellPx, y: (py - l.originY) / l.cellPx };
}

/** Board cells → screen px. */
export function toPx(l: BoardLayout, cx: number, cy: number): Point {
  return { x: l.originX + cx * l.cellPx, y: l.originY + cy * l.cellPx };
}

/** At pick-up: where inside the frame (top-left `frame`, cells) the finger holds it, in cells. */
export function grabOffset(l: BoardLayout, finger: Point, frame: Point): Point {
  return minus(toCells(l, finger.x, finger.y), frame);
}

/**
 * A grab taken on an item drawn at `scale` around its frame's middle (a shrunken tray), moved to the full-size frame:
 * the same point of the picture, so the item grows around the finger.
 */
export function growGrab(grab: Point, size: { readonly w: number; readonly h: number }, scale: number): Point {
  return { x: size.w / 2 + (grab.x - size.w / 2) / scale, y: size.h / 2 + (grab.y - size.h / 2) / scale };
}

/**
 * While dragging: top-left of the frame in board cells, fractional; this is what snap() takes (docs/features/snap.md).
 * The frame keeps the grab offset and rises `liftCells` above the finger (INPUT.touchLiftCells / mouseLiftCells).
 */
export function frameUnderFinger(l: BoardLayout, finger: Point, grab: Point, liftCells: number): Point {
  return minus(toCells(l, finger.x, finger.y), { x: grab.x, y: grab.y + liftCells });
}

function minus(a: Point, b: Point): Point {
  return { x: a.x - b.x, y: a.y - b.y };
}
