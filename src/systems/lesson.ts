import type { DragState } from "../components/drag";
import type { LevelPlacement } from "../core/level";
import type { Puzzle } from "../core/puzzle";
import type { Rot } from "../core/shape";

/** Where the copy of a dragged item goes: top-left cell and turn, as in the level's solution. */
export interface Spot {
  readonly x: number;
  readonly y: number;
  readonly rot: Rot;
}

/** What the player must do for the hand to stop: put anything on the board, turn anything, put the gift on the board. */
export type LearnedBy = "drop" | "rotate" | "gift";

/** What the hand shows on a level (docs/features/tutorial-hand.md §2.1). */
export type Lesson =
  | { readonly kind: "drag"; readonly idx: number; readonly to: Spot; readonly by: "drop" | "gift" }
  | { readonly kind: "tap"; readonly idx: number; readonly by: "rotate" };

/** The player's actions a lesson listens to: `item:drop` and `item:rotate`. */
export type Deed = { readonly type: "drop"; readonly idx: number } | { readonly type: "rotate"; readonly idx: number; readonly ok: boolean };

/** The lesson of a level from its `meta.teaches` and its board placements; undefined when there is nothing to show. */
export function lessonFor(puzzle: Puzzle): Lesson | undefined {
  const level = puzzle.level;
  const solution = (level.solution ?? []).filter((p) => p.in === undefined);
  const trayRot = (i: number) => puzzle.initial[i]?.rot;
  switch (level.meta?.teaches) {
    case "drag":
      return dragOf(solution.find((p) => !puzzle.get(p.i).isGift && p.rot === trayRot(p.i)), "drop");
    case "rotate":
      return tapOf(puzzle.items.find((it) => solution.some((p) => p.i === it.idx && p.rot !== trayRot(it.idx)))?.idx);
    case "gift":
      return dragOf(solution.find((p) => puzzle.get(p.i).isGift), "gift");
    default:
      return undefined;
  }
}

function dragOf(p: LevelPlacement | undefined, by: "drop" | "gift"): Lesson | undefined {
  return p && { kind: "drag", idx: p.i, to: { x: p.x, y: p.y, rot: p.rot }, by };
}

function tapOf(idx: number | undefined): Lesson | undefined {
  return idx === undefined ? undefined : { kind: "tap", idx, by: "rotate" };
}

/** Did this action of the player teach the lesson (§2.1, last column)? */
export function isLearned(lesson: Lesson, deed: Deed): boolean {
  switch (lesson.by) {
    case "drop":
      return deed.type === "drop";
    case "gift":
      return deed.type === "drop" && deed.idx === lesson.idx;
    case "rotate":
      return deed.type === "rotate" && deed.ok;
  }
}

/** The hand may show: the lesson item lies in the tray and no item is pressed, carried, turning or flying (§2.2). */
export function readyFor(lesson: Lesson, puzzle: Puzzle, stateOf: (idx: number) => DragState): boolean {
  return puzzle.get(lesson.idx).loc.where === "tray" && puzzle.items.every((it) => stateOf(it.idx).kind === "idle");
}

/** Where the demo ends (§2.1): a drag on its spot from the solution, a tap on the item where it lies now. */
export function demoSpot(lesson: Lesson, home: Spot): Spot {
  return lesson.kind === "drag" ? lesson.to : home;
}
