import type { Point } from "../components/footprint";
import { INPUT, NESTUI } from "../config/tuning";
import type { Rect } from "./layout";
import { backOut, type Motion, moved } from "./open-view";
import type { OpenBag } from "./opened";
import { type Well, wellOf } from "./well";

/**
 * The "turn" button of an open bag (docs/features/nest-ui.md U11, docs/vfx/bag-open rows «Кнопка «повернуть»» and
 * «Движение»). No Phaser: the scene draws the disc where the open grid is drawn now (OpenView.place), at `turnScale`;
 * a tap on it is Hand.turnOpen. Sizes in board cells, `minHit` in CSS px.
 */
export interface TurnTuning {
  readonly size: number;
  readonly below: number;
  readonly from: number;
  readonly outMs: number;
  readonly closeMs: number;
  readonly minHit: number;
}

export const TURN: TurnTuning = {
  size: NESTUI.turnSize,
  below: NESTUI.turnBelow,
  from: NESTUI.turnFrom,
  outMs: NESTUI.turnOutMs,
  closeMs: NESTUI.closeMs,
  minHit: INPUT.minCellCssPx,
};

/** The disc when its bag is open, px: its middle, the radius it is drawn at, the radius a finger hits it within. */
export interface TurnButton {
  readonly x: number;
  readonly y: number;
  readonly r: number;
  readonly hitR: number;
}

/** Under the middle of the well `w` (px), overlapping its bottom wall; a finger hits it even on a small cell. */
export function turnButton(w: Well, cellPx: number, t: TurnTuning = TURN): TurnButton {
  const r = (t.size * cellPx) / 2;
  const o = w.outer;
  return { x: o.x + o.w / 2, y: o.y + o.h + t.below * cellPx, r, hitR: Math.max(r, t.minHit / 2) };
}

/**
 * How big it is now, 1 = full: none until `from` of the opening, then it pops with the grid's back.out (overshoots, ends
 * at 1). Closing, it leaves first: from the size it had when the closing began, cubic.in to 0 in `outMs`.
 */
export function turnScale(bag: OpenBag, t: TurnTuning = TURN): number {
  if (bag.phase !== "closing") return popped(bag.t, t);
  const left = Math.max(0, 1 - ((bag.from - bag.t) * t.closeMs) / t.outMs);
  return popped(bag.from, t) * (1 - (1 - left) ** 3);
}

/** The size it pops to while opening, at `k` of the way: 0 before `from` (back.out is below 0 there). */
function popped(k: number, t: TurnTuning): number {
  return Math.max(0, backOut((k - t.from) / (1 - t.from), NESTUI.openBack));
}

/**
 * The bag whose button shows: the top one drawn (Opened.bags(): bottom first, closing ones on top). Closing, it leaves
 * first (turnScale); after the win only the topmost of the bags closing shows one.
 */
export function turnHost(bags: readonly OpenBag[]): OpenBag | undefined {
  return bags.at(-1);
}

/** The disc this frame: its middle and how big it is drawn, 1 = full (the hit circle scales with it). */
export interface TurnShown extends Point {
  readonly scale: number;
}

/**
 * Where the disc of `bag` is drawn now: under the well of its open grid `to` (px, as when open), moved and scaled with the
 * grid (`now`, OpenView), at the grid's scale × its own (turnScale).
 */
export function turnNow(bag: OpenBag, now: Motion, to: Rect, cellPx: number, t: TurnTuning = TURN): TurnShown {
  const b = turnButton(wellOf(to, cellPx), cellPx, t);
  return { ...moved(now, to, b), scale: now.scale * turnScale(bag, t) };
}
