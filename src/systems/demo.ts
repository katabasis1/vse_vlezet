import { TUTORIAL } from "../config/tuning";
import type { Cell } from "../core/shape";
import type { Pose } from "./pose";

/** Phase lengths of the drag demo, ms (docs/features/tutorial-hand.md §2.3). */
export interface DragTiming {
  readonly appearMs: number;
  readonly pressMs: number;
  readonly moveMs: number;
  readonly holdMs: number;
  readonly releaseMs: number;
  readonly fadeMs: number;
  readonly gapMs: number;
}

/** Phase lengths of the tap demo, ms (§2.3). */
export interface TapTiming {
  readonly appearMs: number;
  readonly pressMs: number;
  readonly releaseMs: number;
  readonly turnMs: number;
  readonly holdMs: number;
  readonly fadeMs: number;
  readonly gapMs: number;
}

export type Demo = ({ readonly kind: "drag" } & DragTiming) | ({ readonly kind: "tap" } & TapTiming);

/** One moment of the demo; the view turns it into positions. */
export interface DemoFrame {
  /** Along the path, 0 over the item in the tray, 1 over its spot (drag only). */
  readonly at: number;
  /** Opacity of the hand, 0–1. */
  readonly hand: number;
  /** The finger is down: the hand is squeezed. */
  readonly pressed: boolean;
  /** Opacity of the copy of the item, 0–1 of TUTORIAL.phantomAlpha. */
  readonly copy: number;
  /** The fit ghost on the spot (drag only). */
  readonly ghost: boolean;
  /** The copy's turn, 0–1 of a quarter clockwise (tap only). */
  readonly turn: number;
}

type Phase = readonly [ms: number, frame: (p: number) => DemoFrame];

const NONE: DemoFrame = { at: 0, hand: 0, pressed: false, copy: 0, ghost: false, turn: 0 };
const frame = (over: Partial<DemoFrame>): DemoFrame => ({ ...NONE, ...over });

/** Slow start, slow stop. */
export function smooth(p: number): number {
  return p * p * (3 - 2 * p);
}

function phases(d: Demo): readonly Phase[] {
  if (d.kind === "drag")
    return [
      [d.appearMs, (p) => frame({ hand: p })],
      [d.pressMs, (p) => frame({ hand: 1, pressed: true, copy: p })],
      [d.moveMs, (p) => frame({ at: smooth(p), hand: 1, pressed: true, copy: 1 })],
      [d.holdMs, () => frame({ at: 1, hand: 1, pressed: true, copy: 1, ghost: true })],
      [d.releaseMs, (p) => frame({ at: 1, hand: 1, copy: 1 - p, ghost: true })],
      [d.fadeMs, (p) => frame({ at: 1, hand: 1 - p })],
      [d.gapMs, () => frame({ at: 1 })],
    ];
  return [
    [d.appearMs, (p) => frame({ hand: p })],
    [d.pressMs, (p) => frame({ hand: 1, pressed: true, copy: p })],
    [d.releaseMs, () => frame({ hand: 1, copy: 1 })],
    [d.turnMs, (p) => frame({ hand: 1, copy: 1, turn: smooth(p) })],
    [d.holdMs, () => frame({ hand: 1, copy: 1, turn: 1 })],
    [d.fadeMs, (p) => frame({ hand: 1 - p, copy: 1 - p, turn: 1 })],
    [d.gapMs, () => frame({ turn: 1 })],
  ];
}

/** Length of one cycle, ms. */
export function cycleMs(d: Demo): number {
  return phases(d).reduce((sum, [ms]) => sum + ms, 0);
}

/** The demo `tMs` after the hand appeared; it loops. */
export function demoFrame(d: Demo, tMs: number): DemoFrame {
  let rest = tMs % cycleMs(d);
  for (const [ms, at] of phases(d)) {
    if (rest < ms) return at(rest / ms);
    rest -= ms;
  }
  return NONE;
}

/** Height of the hand picture, px: `handCells` of a cell within [handMinPx, handMaxPx] (§2.3). */
export function handPx(cellPx: number, t: { readonly handCells: number; readonly handMinPx: number; readonly handMaxPx: number }): number {
  return Math.min(Math.max(cellPx * t.handCells, t.handMinPx), t.handMaxPx);
}

/** The tuned demo of a lesson kind (TUTORIAL.drag, TUTORIAL.tap). */
export function demoFor(kind: "drag" | "tap"): Demo {
  return kind === "drag" ? { kind, ...TUTORIAL.drag } : { kind, ...TUTORIAL.tap };
}

/** Where the fingertip and the copy are: `at` of the way from the item to its spot, plus the copy's quarter turn. */
export function wayAt(from: Pose, to: Pose, f: DemoFrame): Pose {
  const mix = (a: number, b: number) => a + (b - a) * f.at;
  return { x: mix(from.x, to.x), y: mix(from.y, to.y), angle: mix(from.angle, to.angle) + 90 * f.turn };
}

/**
 * The demo's way, recomputed by the scene every shown frame (the item may have turned in the tray since): the item at
 * home as it lies now, the end of the way (its spot, or home again for a tap), its size at home (a share of full
 * size), the fit ghost's cells on the spot (none for a tap).
 */
export interface DemoWay {
  readonly from: Pose;
  readonly to: Pose;
  readonly rest: number;
  readonly ghost: readonly Cell[];
}

/** One frame of the demo as the view draws it, every number ready; the view only applies them. */
export interface DemoLook {
  /** The fingertip (the touch point); alpha 0 hides the hand; scale is a share of its full size. */
  readonly hand: { readonly x: number; readonly y: number; readonly alpha: number; readonly scale: number };
  /** The copy of the item: pose, opacity, size (share of full size), lift (1 under a pressed finger). */
  readonly copy: { readonly pose: Pose; readonly alpha: number; readonly size: number; readonly lift: number };
  /** The fit ghost's cells, or undefined when there is none to show. */
  readonly ghost: readonly Cell[] | undefined;
}

/** Frame `f` of the demo on `way` (§2.3): the fingertip on the copy's middle; the copy alone turns. */
export function demoLook(way: DemoWay, f: DemoFrame, t: { readonly pressScale: number; readonly phantomAlpha: number }): DemoLook {
  const pose = wayAt(way.from, way.to, f);
  return {
    hand: { x: pose.x, y: pose.y, alpha: f.hand, scale: f.pressed ? t.pressScale : 1 },
    copy: { pose, alpha: t.phantomAlpha * f.copy, size: way.rest + (1 - way.rest) * f.at, lift: f.pressed ? 1 : 0 },
    ghost: f.ghost ? way.ghost : undefined,
  };
}
