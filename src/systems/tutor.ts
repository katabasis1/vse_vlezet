import type { DragState } from "../components/drag";
import type { BoardLayout } from "../components/footprint";
import { TUTORIAL } from "../config/tuning";
import { bounds, type Rot } from "../core/shape";
import type { Puzzle } from "../core/puzzle";
import type { EventBus } from "../ecs/events";
import { Coach, type CoachTuning } from "./coach";
import { type Demo, type DemoFrame, type DemoWay, demoFor, demoFrame } from "./demo";
import { ghostCells } from "./ghost";
import type { Frame } from "./hand";
import { demoSpot, type Lesson, lessonFor, readyFor } from "./lesson";
import { cwAngle, poseOf } from "./pose";

/**
 * The tutorial hand on one level (docs/features/tutorial-hand.md): its lesson, the clock that says when the hand is
 * shown, the demo it plays. No Phaser: the scene feeds it unpaused time, presses and the bus, and draws what it says.
 */
export class Tutor {
  private readonly coach: Coach;
  private readonly demo: Demo;

  constructor(
    readonly lesson: Lesson,
    private readonly puzzle: Puzzle,
    firstVisit: boolean,
    tuning: CoachTuning,
  ) {
    this.coach = new Coach(lesson, firstVisit, tuning);
    this.demo = demoFor(lesson.kind);
  }

  get shown(): boolean {
    return this.coach.shown;
  }

  /** Drops and turns may teach the lesson; the win ends it. The scene clears the bus on shutdown. */
  listen(bus: EventBus): void {
    bus.on("item:drop", (e) => this.coach.deed({ type: "drop", idx: e.idx }));
    bus.on("item:rotate", (e) => this.coach.deed({ type: "rotate", idx: e.idx, ok: e.ok }));
    bus.on("level:complete", () => this.coach.end());
  }

  /** A frame that is not paused; `stateOf` is the drag state of each item (Hand.state). */
  tick(dtMs: number, stateOf: (idx: number) => DragState): void {
    this.coach.tick(dtMs, readyFor(this.lesson, this.puzzle, stateOf));
  }

  /** Any press, wheel or key. */
  press(): void {
    this.coach.press();
  }

  /** A new screen: the cycle starts over on the new layout. */
  rewind(): void {
    this.coach.rewind();
  }

  /** The demo's moment now. */
  frame(): DemoFrame {
    return demoFrame(this.demo, this.coach.demoMs);
  }

  /** The demo's way on this layout; `home` and `rest` are where and how big the item lies now (Hand.home, restScale). */
  way(board: BoardLayout, home: Frame, rest: number): DemoWay {
    return demoWay(this.lesson, this.puzzle, board, home, rest);
  }
}

/** The tutor of a level, or undefined when it teaches nothing by hand (§2.1). */
export function tutorFor(puzzle: Puzzle, firstVisit: boolean, tuning: CoachTuning = TUTORIAL): Tutor | undefined {
  const lesson = lessonFor(puzzle);
  return lesson && new Tutor(lesson, puzzle, firstVisit, tuning);
}

/**
 * The way of the demo in px (§2.1, §2.3): from the middle of the item at home to the middle of its spot (a tap ends
 * where it starts), turning clockwise on the way as the game turns; the fit ghost on the spot's cells for a drag.
 */
export function demoWay(lesson: Lesson, puzzle: Puzzle, board: BoardLayout, home: Frame, rest: number): DemoWay {
  const size = (rot: Rot) => bounds(puzzle.cellsAt(lesson.idx, rot));
  const spot = demoSpot(lesson, home);
  const from = poseOf(board, home, size(home.rot));
  const to = { ...poseOf(board, spot, size(spot.rot)), angle: cwAngle(from.angle, spot.rot) };
  const ghost = lesson.kind === "drag" ? ghostCells(puzzle, lesson.idx, spot.x, spot.y, spot.rot) : [];
  return { from, to, rest, ghost };
}
