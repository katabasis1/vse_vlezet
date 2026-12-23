import { type DragEffect, type DragInput, type DragState, dragStep, IDLE, type TapMeans } from "../components/drag";
import { frameUnderFinger, grabOffset, growGrab, type Point, toCells } from "../components/footprint";
import { autoSpot } from "../core/nest";
import type { Spot } from "../core/puzzle";
import type { Session } from "../core/session";
import { bounds, nextRot, type Rot } from "../core/shape";
import { snap } from "../core/snap";
import { starsFor } from "../core/stars";
import type { EventBus, Fate, ReturnWhy } from "../ecs/events";
import { type LevelLayout, overTray, trayFrame } from "./layout";

/** Where an item is drawn: top-left of its frame in board cells, and its turn. */
export interface Frame extends Point {
  readonly rot: Rot;
}

/** The item in hand: where the finger holds its frame and its turn in hand (not in Session until the drop). */
interface Held {
  readonly idx: number;
  grab: Point;
  rot: Rot;
}

type InsideSpot = Extract<Spot, { readonly where: "inside" }>;

/** What a drop of the item in hand would do: where the ghost goes, and for a bag the bag and the spot inside. */
type Landing = { readonly at: Frame } & (
  | { readonly fate: Exclude<Fate, "nest" | "full"> }
  | { readonly fate: "nest"; readonly host: number; readonly spot: InsideSpot }
  | { readonly fate: "full"; readonly host: number }
);

const HISTORY = { undo: "history:undo", reset: "history:reset" } as const;

/**
 * The player's hand on the level (docs/features/level-scene.md §2): one drag automaton per item, the finger in px,
 * Session for every change, EventBus for everything the view and sound need. No Phaser: the scene feeds pointers in.
 */
export class Hand {
  private readonly states = new Map<number, DragState>();
  private readonly startedAt: number;
  private pressed: number | undefined;
  private held: Held | undefined;
  // finger, pressAt and lift are written by the first finger down, before anything can be in hand and read them.
  private finger!: Point;
  /** Where the current press went down: the grab point is taken there, not where the drag was recognised. */
  private pressAt!: Point;
  private lift!: number;
  private done = false;

  constructor(
    private readonly session: Session,
    private readonly bus: EventBus,
    private layout: LevelLayout,
    private readonly now: () => number,
  ) {
    this.startedAt = now();
  }

  /** The level is won: the hand ignores the player from now on. */
  get won(): boolean {
    return this.done;
  }

  setLayout(layout: LevelLayout): void {
    this.layout = layout;
  }

  state(idx: number): DragState {
    return this.states.get(idx) ?? IDLE;
  }

  /** Where to draw the item now: under the finger while in hand, else at home. */
  frameOf(idx: number): Frame {
    const h = this.held;
    if (h?.idx !== idx) return this.home(idx);
    return { ...frameUnderFinger(this.layout.board, this.finger, h.grab, this.lift), rot: h.rot };
  }

  /** The point the item in hand turns around, px: under the finger, raised by the lift (docs/features/level-scene.md §2). */
  pivot(): Point {
    return { x: this.finger.x, y: this.finger.y - this.lift * this.layout.board.cellPx };
  }

  /** The size the item rests at: the tray's scale in the tray, full on the board (and full in hand, and inside a bag). */
  restScale(idx: number): number {
    return this.session.puzzle.get(idx).loc.where === "tray" ? this.layout.trayScale : 1;
  }

  /** Board cell, or the middle of its tray slot. Inside a bag: where the outermost bag rests, turned as on screen (U6). */
  home(idx: number): Frame {
    const puzzle = this.session.puzzle;
    const loc = puzzle.get(idx).loc;
    if (loc.where === "inside") return { ...this.home(loc.host), rot: puzzle.worldRot(idx) };
    if (loc.where === "board") return { x: loc.x, y: loc.y, rot: loc.rot };
    const slot = this.layout.slots[idx];
    if (!slot) throw new Error(`no tray slot for item ${idx}`);
    return { ...trayFrame(slot, slot, this.size(idx, loc.rot)), rot: loc.rot };
  }

  /** First finger down. `liftCells`: INPUT.touchLiftCells for touch, mouseLiftCells for a mouse. */
  down(x: number, y: number, t: number, liftCells: number): void {
    if (this.done || this.pressed !== undefined) return;
    const idx = this.hit(x, y);
    if (idx < 0) return;
    this.pressed = idx;
    this.finger = { x, y };
    this.pressAt = { x, y };
    this.lift = liftCells;
    this.step(idx, { kind: "press", x, y, t });
  }

  move(x: number, y: number, t: number): void {
    this.withPress((idx) => {
      this.finger = { x, y };
      this.step(idx, { kind: "move", x, y, t });
    });
  }

  up(x: number, y: number, t: number): void {
    this.withPress((idx) => {
      this.finger = { x, y };
      this.step(idx, { kind: "release", x, y, t });
      this.pressed = undefined;
    });
  }

  /** Every frame while a finger is down: a still press turns into a drag after INPUT.tapMaxMs. */
  tick(t: number): void {
    this.withPress((idx) => this.step(idx, { kind: "tick", t }));
  }

  /** pointercancel, blur, hidden tab, resize. */
  cancel(): void {
    this.withPress((idx) => {
      this.step(idx, { kind: "cancel" });
      this.pressed = undefined;
    });
  }

  /** Second finger or R: turn the item in hand. */
  turn(): void {
    if (this.held) this.step(this.held.idx, { kind: "turn" });
  }

  /** Right button or wheel over an item. */
  turnAt(x: number, y: number): void {
    const idx = this.done ? -1 : this.hit(x, y);
    if (idx >= 0) this.step(idx, { kind: "turn" });
  }

  /** The view finished a turn or a flight home of this item. */
  tweenEnd(idx: number): void {
    this.step(idx, { kind: "tweenEnd" });
  }

  undo(): void {
    this.history("undo");
  }

  reset(): void {
    this.history("reset");
  }

  private history(kind: keyof typeof HISTORY): void {
    const busy = [...this.states.values()].some((s) => s.kind !== "idle");
    if (this.done || busy) return;
    if (this.session[kind]() === "changed") this.bus.emit(HISTORY[kind], {});
  }

  private withPress(run: (idx: number) => void): void {
    if (this.pressed !== undefined) run(this.pressed);
  }

  private step(idx: number, input: DragInput, why: ReturnWhy = "cancel"): void {
    const out = dragStep(this.state(idx), input, this.tapOf(idx));
    this.states.set(idx, out.state);
    for (const effect of out.effects) this.apply(idx, effect, out.state, why);
  }

  private apply(idx: number, effect: DragEffect, after: DragState, why: ReturnWhy): void {
    switch (effect) {
      case "pick":
        return this.pick(idx);
      case "hover":
        return this.hover(idx);
      case "drop":
        return this.drop(idx);
      case "rotate":
        return after.kind === "dragging" ? this.turnInHand(idx) : this.turnLying(idx);
      case "return":
        this.held = undefined;
        return this.bus.emit("item:return", { idx, why });
      case "open":
        return this.bus.emit("bag:open", { idx });
    }
  }

  /** A tap opens a bag and turns anything else (D-033). */
  private tapOf(idx: number): TapMeans {
    return this.session.puzzle.get(idx).def.inner ? "open" : "turn";
  }

  private pick(idx: number): void {
    const loc = this.session.puzzle.get(idx).loc;
    const home = this.home(idx);
    const grab = growGrab(grabOffset(this.layout.board, this.pressAt, home), this.size(idx, loc.rot), this.restScale(idx));
    this.held = { idx, grab, rot: loc.rot };
    this.bus.emit("item:pick", { idx, from: loc.where });
  }

  private hover(idx: number): void {
    const l = this.landing(idx, this.frameOf(idx));
    this.bus.emit("item:hover", { idx, ...l.at, fate: l.fate, ...("host" in l ? { host: l.host } : {}) });
  }

  private drop(idx: number): void {
    const l = this.landing(idx, this.frameOf(idx));
    this.held = undefined;
    if (l.fate === "fit") return this.land(idx, { where: "board", ...l.at }, () => this.bus.emit("item:drop", { idx, ...l.at }));
    if (l.fate === "nest") return this.nest(idx, l.host, l.spot);
    if (l.fate === "full") this.bus.emit("bag:refuse", { idx: l.host, item: idx });
    if (l.fate === "tray") this.session.toTray(idx);
    this.step(idx, { kind: "bounce" }, l.fate);
  }

  private nest(idx: number, host: number, spot: InsideSpot): void {
    this.land(idx, spot, () => this.bus.emit("item:nest", { idx, host, x: spot.x, y: spot.y, rot: spot.rot }));
  }

  /** Put the item there, tell the view, then see whether that won the level. */
  private land(idx: number, to: Spot, tell: () => void): void {
    this.session.put(idx, to);
    tell();
    this.checkWin();
  }

  /**
   * What a drop of this frame would do: the ghost and the drop ask the same question. A closed bag under the held point
   * comes first (U3), then the board (snap), then the tray (`overTray`).
   */
  private landing(idx: number, f: Frame): Landing {
    const host = this.bagUnder(idx);
    if (host >= 0) return this.intoBag(idx, host, f.rot);
    const spot = snap(this.session.puzzle, idx, f.rot, f.x, f.y);
    if (spot) return { at: { ...spot, rot: f.rot }, fate: "fit" };
    const s = this.size(idx, f.rot);
    const tray = overTray(this.layout.tray, this.session.puzzle.board, { x: f.x + s.w / 2, y: f.y + s.h / 2 });
    return { at: { x: nearest(f.x), y: nearest(f.y), rot: f.rot }, fate: tray ? "tray" : "miss" };
  }

  /** The ghost frames the bag (U4); autoSpot picks the place inside (N12). */
  private intoBag(idx: number, host: number, held: Rot): Landing {
    const spot = autoSpot(this.session.puzzle, idx, host, held);
    const at = this.home(host);
    return spot?.where === "inside" ? { at, fate: "nest", host, spot } : { at, fate: "full", host };
  }

  /** A closed bag (an item with an inner grid) under the point the item is held by, not the item itself. Else -1. */
  private bagUnder(idx: number): number {
    const p = this.pivot();
    const under = this.itemUnder(p.x, p.y, idx);
    return under >= 0 && this.session.puzzle.get(under).def.inner ? under : -1;
  }

  /** Turn in hand around the finger: the grab point turns with the frame (clockwise, like shape.rotate). */
  private turnInHand(idx: number): void {
    const h = this.held;
    if (!h) return;
    const ok = !this.session.puzzle.get(idx).def.noRotate;
    if (ok) {
      const before = this.size(idx, h.rot);
      h.grab = { x: before.h - h.grab.y, y: h.grab.x };
      h.rot = nextRot(h.rot);
    }
    this.bus.emit("item:rotate", { idx, rot: h.rot, ok });
  }

  private turnLying(idx: number): void {
    const ok = this.session.rotate(idx) === "changed";
    this.bus.emit("item:rotate", { idx, rot: this.session.puzzle.get(idx).loc.rot, ok });
  }

  private checkWin(): void {
    const puzzle = this.session.puzzle;
    if (!puzzle.isSolved()) return;
    this.done = true;
    const gift = puzzle.isGiftPlaced();
    this.bus.emit("level:complete", {
      levelId: puzzle.level.id,
      stars: starsFor(gift, 0).count,
      hintsUsed: 0,
      gift,
      ms: this.now() - this.startedAt,
      moves: this.session.moves,
    });
  }

  private hit(x: number, y: number): number {
    return this.itemUnder(x, y, -1);
  }

  /** Item under a point, px, other than `skip`: the board cell's owner, else the tray item drawn on top there. */
  private itemUnder(x: number, y: number, skip: number): number {
    const c = toCells(this.layout.board, x, y);
    const onBoard = this.session.puzzle.itemAt(Math.floor(c.x), Math.floor(c.y));
    if (onBoard >= 0 && onBoard !== skip) return onBoard;
    const inTray = this.session.puzzle.items.filter((it) => it.idx !== skip && it.loc.where === "tray" && this.covers(it.idx, c));
    return inTray.at(-1)?.idx ?? -1;
  }

  /** Inside the item's picture as drawn: its frame shrunk by restScale around the frame's middle. */
  private covers(idx: number, c: Point): boolean {
    const f = this.home(idx);
    const s = this.size(idx, f.rot);
    const k = this.restScale(idx);
    const dx = c.x - (f.x + s.w / 2);
    const dy = c.y - (f.y + s.h / 2);
    return dx >= (-s.w * k) / 2 && dx < (s.w * k) / 2 && dy >= (-s.h * k) / 2 && dy < (s.h * k) / 2;
  }

  private size(idx: number, rot: Rot): { w: number; h: number } {
    return bounds(this.session.puzzle.cellsAt(idx, rot));
  }
}

/** Nearest whole cell; never -0, so a ghost at the edge compares equal to 0. */
function nearest(v: number): number {
  return Math.floor(v + 0.5);
}
