import { INPUT } from "../config/tuning";
import { defineComponent } from "../ecs/world";

/** Where and when the finger went down, px and ms. */
export interface Press {
  readonly x: number;
  readonly y: number;
  readonly t: number;
}

/**
 * Hand state of one item (PLAN §2.4, docs/features/ecs.md §2.4). InTray and Placed are both `idle`: where the item
 * lies is Session's business. A press is remembered only where it can still become a tap or a drag.
 */
export type DragState =
  | { readonly kind: "idle" }
  | { readonly kind: "pressed"; readonly press: Press }
  | { readonly kind: "dragging" }
  | { readonly kind: "rotating"; readonly queued: boolean; readonly press?: Press }
  | { readonly kind: "returning" };

/**
 * `turn`: second finger, right button, wheel or R. `cancel`: pointercancel, blur, hidden tab, resize.
 * `bounce`: the drop found no spot (snap said no). `tweenEnd`: the turn or return animation finished.
 */
export type DragInput =
  | { readonly kind: "press" | "move" | "release"; readonly x: number; readonly y: number; readonly t: number }
  | { readonly kind: "tick"; readonly t: number }
  | { readonly kind: "turn" | "cancel" | "bounce" | "tweenEnd" };

/** What the input system should do; it turns these into Session commands and EventBus events. `open`: open the bag. */
export type DragEffect = "pick" | "hover" | "drop" | "rotate" | "return" | "open";

/** What a tap does to the item (D-033, docs/features/nest-ui.md U1): a container opens, any other item turns. */
export type TapMeans = "turn" | "open";

export interface DragStep {
  readonly state: DragState;
  readonly effects: readonly DragEffect[];
}

export const IDLE: DragState = { kind: "idle" };
const DRAGGING: DragState = { kind: "dragging" };
const RETURNING: DragState = { kind: "returning" };

/** Component of an item the player can move. Rotation goes through the same automaton (tap = turn, on a bag = open). */
export const Draggable = defineComponent<DragState>("Draggable");

/**
 * One input in, the next state and effects out. Pure; an input that means nothing here changes nothing.
 * `tap`: what a tap does to this item. A bag opens at once and rests: the open view is another automaton (systems/opened).
 */
export function dragStep(state: DragState, input: DragInput, tap: TapMeans = "turn"): DragStep {
  return next(state, input, tap) ?? { state, effects: [] };
}

function next(s: DragState, i: DragInput, tap: TapMeans): DragStep | undefined {
  switch (s.kind) {
    case "idle":
      return fromIdle(i);
    case "pressed":
      return afterPress(pressed(tap), judge(s.press, i));
    case "dragging":
      return fromDragging(i);
    case "rotating":
      return fromRotating(s, i, tap);
    case "returning":
      return i.kind === "tweenEnd" ? to(IDLE) : undefined;
  }
}

function fromIdle(i: DragInput): DragStep | undefined {
  if (i.kind === "press") return to({ kind: "pressed", press: pressOf(i) });
  if (i.kind === "turn") return to({ kind: "rotating", queued: false }, "rotate");
  if (i.kind === "bounce") return to(RETURNING, "return");
  return undefined;
}

const DRAG_MOVES: Partial<Record<DragInput["kind"], DragStep>> = {
  move: to(DRAGGING, "hover"),
  turn: to(DRAGGING, "rotate"),
  release: to(IDLE, "drop"),
  cancel: to(RETURNING, "return"),
};

function fromDragging(i: DragInput): DragStep | undefined {
  return DRAG_MOVES[i.kind];
}

type Rotating = Extract<DragState, { kind: "rotating" }>;

function fromRotating(s: Rotating, i: DragInput, tap: TapMeans): DragStep | undefined {
  if (i.kind === "tweenEnd") return endTurn(s);
  if (s.press) return afterPress(duringTurn(s.queued, tap), judge(s.press, i));
  if (i.kind === "press") return to({ kind: "rotating", queued: s.queued, press: pressOf(i) });
  if (i.kind === "turn") return to({ kind: "rotating", queued: true });
  return undefined;
}

/** The queued tap turns first and the held press waits; without a queue the held press goes on as a normal one. */
function endTurn(s: Rotating): DragStep {
  if (s.queued) return to({ kind: "rotating", queued: false, press: s.press }, "rotate");
  return to(s.press ? { kind: "pressed", press: s.press } : IDLE);
}

/** What a held press has become. */
type Verdict = "drag" | "throw" | "tap" | "cancel";

function judge(p: Press, i: DragInput): Verdict | undefined {
  switch (i.kind) {
    case "move":
      return pastTap(p, i) ? "drag" : undefined;
    case "tick":
      return pastTap(p, { x: p.x, y: p.y, t: i.t }) ? "drag" : undefined;
    case "release":
      return pastTap(p, i) ? "throw" : "tap";
    case "cancel":
      return "cancel";
    default:
      return undefined;
  }
}

/**
 * Moved the threshold distance (straight line) or held the threshold time: no longer a tap. Both inclusive. Also how
 * the hand tells a tap on the dim (systems/hand, nest-ui.md U12).
 */
export function pastTap(p: Press, at: Press): boolean {
  return Math.hypot(at.x - p.x, at.y - p.y) >= INPUT.tapMaxMovePx || at.t - p.t >= INPUT.tapMaxMs;
}

const TAPPED: Record<TapMeans, DragStep> = {
  turn: to({ kind: "rotating", queued: false }, "rotate"),
  open: to(IDLE, "open"),
};

function pressed(tap: TapMeans): Record<Verdict, DragStep> {
  return { drag: to(DRAGGING, "pick", "hover"), throw: to(IDLE, "pick", "drop"), tap: TAPPED[tap], cancel: to(IDLE) };
}

/**
 * A press during a turn: a tap that turns takes the one queue slot, a tap that opens opens at once and lets the turn
 * finish; a cancel keeps whatever was queued.
 */
function duringTurn(queued: boolean, tap: TapMeans): Record<Verdict, DragStep> {
  const tapped = tap === "open" ? to({ kind: "rotating", queued }, "open") : to({ kind: "rotating", queued: true });
  return { ...pressed(tap), tap: tapped, cancel: to({ kind: "rotating", queued }) };
}

function afterPress(table: Record<Verdict, DragStep>, verdict: Verdict | undefined): DragStep | undefined {
  return verdict && table[verdict];
}

function pressOf(i: Press): Press {
  return { x: i.x, y: i.y, t: i.t };
}

function to(state: DragState, ...effects: DragEffect[]): DragStep {
  return { state, effects };
}
