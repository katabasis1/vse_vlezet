import { type BoardLayout, type Point, toPx } from "../components/footprint";
import type { ObstacleInstance } from "../core/puzzle";
import type { Frame } from "./hand";
import type { Size } from "./layout";

/** How an item body is drawn: centre of its frame in px, turn in degrees clockwise (the body is drawn at rot 0). */
export interface Pose extends Point {
  readonly angle: number;
}

/** Frame (top-left in cells, rot) → pose. `size` is the frame size at that rot. */
export function poseOf(l: BoardLayout, f: Frame, size: Size): Pose {
  const c = toPx(l, f.x + size.w / 2, f.y + size.h / 2);
  return { x: c.x, y: c.y, angle: f.rot * 90 };
}

/** An obstacle's picture lies on its cells like a placed item: the pose of its frame. `cells` are on the board, at its rot. */
export function obstaclePose(l: BoardLayout, o: Pick<ObstacleInstance, "x" | "y" | "rot" | "cells">): Pose {
  const w = Math.max(...o.cells.map(([x]) => x)) - o.x + 1;
  const h = Math.max(...o.cells.map(([, y]) => y)) - o.y + 1;
  return poseOf(l, o, { w, h });
}

/**
 * A quarter turn in hand around the point under the finger (docs/features/level-scene.md §2), `p` from 0 to 1:
 * the end pose turned back by (1 − p)·90° around `pivot`.
 */
export function turnAround(pivot: Point, end: Pose, p: number): Pose {
  const back = (p - 1) * 90;
  const a = (back * Math.PI) / 180;
  const dx = end.x - pivot.x;
  const dy = end.y - pivot.y;
  return {
    x: pivot.x + dx * Math.cos(a) - dy * Math.sin(a),
    y: pivot.y + dx * Math.sin(a) + dy * Math.cos(a),
    angle: end.angle + back,
  };
}

/** The nearest angle at or after `current` (clockwise) that shows `rot`: 270 → rot 0 is 360, not 0. */
export function cwAngle(current: number, rot: Frame["rot"]): number {
  return current + ((((rot * 90 - current) % 360) + 360) % 360);
}

/** "No" shake, share of the amplitude at progress `p` (0..1): `swings` swings that fade out, at rest at both ends. */
export function shake(p: number, swings: number): number {
  return Math.sin(2 * Math.PI * swings * p) * (1 - p);
}
