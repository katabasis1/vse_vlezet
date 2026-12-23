import { type DragEffect, type DragInput, type DragState, dragStep, IDLE, pastTap, type Press, type TapMeans } from "../components/drag";
import { type BoardLayout, frameUnderFinger, grabOffset, growGrab, type Point, toCells } from "../components/footprint";
import type { Board } from "../core/board";
import { autoSpot } from "../core/nest";
import type { Loc, Spot } from "../core/puzzle";
import type { Session } from "../core/session";
import { bounds, nextRot, type Rot, turnBy } from "../core/shape";
import { snap, snapWith } from "../core/snap";
import { starsFor } from "../core/stars";
import type { EventBus, ReturnWhy } from "../ecs/events";
import { NESTUI } from "../config/tuning";
import { type LevelLayout, overTray, trayFrame } from "./layout";
import { boardFrame, gridScale, innerCell, innerFrame, type OpenGrid, openGridOf, screenFrame } from "./open-grid";
import { Opened } from "./opened";

/** Where an item is drawn: top-left of its frame in board cells, and its turn. */
export interface Frame extends Point {
  readonly rot: Rot;
}

/**
 * The item in hand: where the finger holds its frame and its turn in hand (not in Session until the drop). `dimSince`:
 * since when it is held over the dim (U8), ms.
 */
interface Held {
  readonly idx: number;
  grab: Point;
  rot: Rot;
  dimSince?: number | undefined;
}

type InsideSpot = Extract<Spot, { readonly where: "inside" }>;

/** The top open bag (nest-ui.md U7, U8): its grid on screen and its cells. The hand looks there and not at the board. */
interface Top {
  readonly host: number;
  readonly grid: OpenGrid;
  readonly cells: Board;
}

/** Where and how big an item rests: its frame and restScale. */
interface Rest {
  readonly frame: Frame;
  readonly scale: number;
}

/**
 * What a drop of the item in hand would do: where the ghost goes (`open`: in cells of that bag's open grid, else board
 * cells), the spot it would take, and for a closed bag the bag.
 */
type Landing = { readonly at: Frame; readonly open?: number } & (
  | { readonly fate: "miss" | "tray" }
  | { readonly fate: "fit"; readonly spot: Spot }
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
  /** A press on the dim (U12): a tap there closes the top bag. */
  private dim: Press | undefined;
  private done = false;

  /** `opened`: the open bags (systems/opened); the scene shares it with the view. */
  constructor(
    private readonly session: Session,
    private readonly bus: EventBus,
    private layout: LevelLayout,
    private readonly now: () => number,
    private readonly opened: Opened = new Opened(session.puzzle),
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

  /** Where to draw the item now: under the finger while in hand (at handScale), else at home. */
  frameOf(idx: number): Frame {
    const h = this.held;
    if (h?.idx !== idx) return this.home(idx);
    const top = this.top();
    const f = this.inHand(h, top);
    return top ? { ...boardFrame(top.grid, this.layout.board, f, this.size(idx, f.rot)), rot: f.rot } : f;
  }

  /** The size the item in hand is drawn at: full over the board, the grid's over an open bag (U8), so it fits the ghost. */
  handScale(): number {
    const top = this.top();
    return top ? gridScale(top.grid, this.layout.board) : 1;
  }

  /** The point the item in hand turns around, px: under the finger, raised by the lift (docs/features/level-scene.md §2). */
  pivot(): Point {
    return { x: this.finger.x, y: this.finger.y - this.lift * this.layout.board.cellPx * this.handScale() };
  }

  /**
   * The size the item rests at: the tray's scale in the tray, full on the board (and full in hand). Inside an open bag
   * the grid's scale (U7); inside a closed one its bag's.
   */
  restScale(idx: number): number {
    const loc = this.session.puzzle.get(idx).loc;
    if (loc.where === "inside") return this.onOpenGrid(idx, loc)?.scale ?? this.restScale(loc.host);
    return loc.where === "tray" ? this.layout.trayScale : 1;
  }

  /**
   * Board cell, or the middle of its tray slot. Inside an open bag: on its grid (U7). Inside a closed bag: where that bag
   * rests, turned as on screen (U6).
   */
  home(idx: number): Frame {
    const puzzle = this.session.puzzle;
    const loc = puzzle.get(idx).loc;
    if (loc.where === "inside") return this.onOpenGrid(idx, loc)?.frame ?? { ...this.home(loc.host), rot: puzzle.worldRot(idx) };
    if (loc.where === "board") return { x: loc.x, y: loc.y, rot: loc.rot };
    const slot = this.layout.slots[idx];
    if (!slot) throw new Error(`no tray slot for item ${idx}`);
    return { ...trayFrame(slot, slot, this.size(idx, loc.rot)), rot: loc.rot };
  }

  /** First finger down. `liftCells`: INPUT.touchLiftCells for touch, mouseLiftCells for a mouse. */
  down(x: number, y: number, t: number, liftCells: number): void {
    if (this.done || this.pressed !== undefined) return;
    const idx = this.hit(x, y);
    if (idx < 0) return this.pressDim({ x, y, t });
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
    this.withHeld((h) => this.leave(h, t));
  }

  up(x: number, y: number, t: number): void {
    this.tapDim({ x, y, t });
    this.withPress((idx) => {
      this.finger = { x, y };
      this.step(idx, { kind: "release", x, y, t });
      this.pressed = undefined;
    });
  }

  /** Every frame while a finger is down: a still press turns into a drag after INPUT.tapMaxMs. */
  tick(t: number): void {
    this.withPress((idx) => this.step(idx, { kind: "tick", t }));
    this.withHeld((h) => this.leave(h, t));
  }

  /** pointercancel, blur, hidden tab, resize. */
  cancel(): void {
    this.dim = undefined;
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

  /** The "turn" button under the open grid (U11): the top open bag turns as a right click on it would turn it. */
  turnOpen(): void {
    const top = this.opened.top;
    if (top !== undefined) this.step(top, { kind: "turn" });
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
        return this.withHeld((h) => this.hover(h));
      case "drop":
        return this.withHeld((h) => this.drop(h));
      case "rotate":
        return after.kind === "dragging" ? this.turnInHand(idx) : this.turnLying(idx);
      case "return":
        this.held = undefined;
        return this.bus.emit("item:return", { idx, why });
      case "open":
        return this.bus.emit("bag:open", { idx, ...this.finger });
    }
  }

  /** A tap opens a bag and turns anything else (D-033). */
  private tapOf(idx: number): TapMeans {
    return this.session.puzzle.get(idx).def.inner ? "open" : "turn";
  }

  /** Taken as it is drawn: from an open bag turned as on screen (worldRot), at the size it rests at. */
  private pick(idx: number): void {
    const loc = this.session.puzzle.get(idx).loc;
    const home = this.home(idx);
    const grab = growGrab(grabOffset(this.layout.board, this.pressAt, home), this.size(idx, home.rot), this.restScale(idx));
    this.held = { idx, grab, rot: home.rot };
    this.bus.emit("item:pick", { idx, from: loc.where });
  }

  private withHeld(run: (h: Held) => void): void {
    if (this.held) run(this.held);
  }

  private hover(h: Held): void {
    const l = this.landing(h);
    const open = l.open === undefined ? {} : { open: l.open };
    this.bus.emit("item:hover", { idx: h.idx, ...l.at, fate: l.fate, ...("host" in l ? { host: l.host } : {}), ...open });
  }

  private drop(h: Held): void {
    const idx = h.idx;
    const l = this.landing(h);
    this.held = undefined;
    if ("spot" in l) return this.put(idx, l.spot);
    if (l.fate === "full") this.bus.emit("bag:refuse", { idx: l.host, item: idx });
    if (l.fate === "tray") this.session.toTray(idx);
    this.step(idx, { kind: "bounce" }, l.fate);
  }

  /** Put the item there, tell the view (onto the board, or a gulp into a bag: docs/vfx/gulp), see whether that won. */
  private put(idx: number, to: Spot): void {
    this.session.put(idx, to);
    if (to.where === "inside") this.bus.emit("item:nest", { idx, host: to.host, x: to.x, y: to.y, rot: to.rot });
    else this.bus.emit("item:drop", { idx, x: to.x, y: to.y, rot: to.rot });
    this.checkWin();
  }

  /** Where the item in hand is under the finger: board cells, or cells of the top open grid (drawn at handScale). */
  private inHand(h: Held, top: Top | undefined): Frame {
    const l: BoardLayout = top?.grid.layout ?? this.layout.board;
    return { ...frameUnderFinger(l, this.finger, h.grab, this.lift), rot: h.rot };
  }

  /**
   * What a drop now would do: the ghost and the drop ask the same question. A closed bag under the held point comes
   * first (U3), then the open bag's grid or the board (snap), then the tray (`overTray`).
   */
  private landing(h: Held): Landing {
    const host = this.bagUnder(h.idx);
    if (host >= 0) return this.intoBag(h.idx, host, h.rot);
    const top = this.top();
    const f = this.inHand(h, top);
    return top ? this.onGrid(h.idx, f, top) : this.onBoard(h.idx, f);
  }

  private onBoard(idx: number, f: Frame): Landing {
    const at = snap(this.session.puzzle, idx, f.rot, f.x, f.y);
    if (at) return { at: { ...at, rot: f.rot }, fate: "fit", spot: { where: "board", ...at, rot: f.rot } };
    return this.loose(f, f, this.size(idx, f.rot));
  }

  /**
   * Over an open bag (U8): the same snap on its grid, in screen cells; a spot there is the frame's cells inside, the item
   * turned back by the bag's turn. Off the grid the dim: a miss, unless over the tray.
   */
  private onGrid(idx: number, f: Frame, top: Top): Landing {
    const s = this.size(idx, f.rot);
    const rot = turnBy(f.rot, -top.grid.rot);
    const inside = (x: number, y: number): InsideSpot => ({ where: "inside", host: top.host, ...innerFrame(top.grid, { x, y, ...s }), rot });
    const at = snapWith((x, y) => this.session.puzzle.canPut(idx, inside(x, y)), f.x, f.y);
    if (at) return { at: { ...at, rot: f.rot }, open: top.host, fate: "fit", spot: inside(at.x, at.y) };
    return { ...this.loose(f, boardFrame(top.grid, this.layout.board, f, s), s), open: top.host };
  }

  /** No spot: the ghost at the nearest cells; over the tray (by the frame's middle, `board` in board cells) or a miss. */
  private loose(f: Frame, board: Point, s: { readonly w: number; readonly h: number }): Landing {
    const tray = overTray(this.layout.tray, this.session.puzzle.board, { x: board.x + s.w / 2, y: board.y + s.h / 2 });
    return { at: { x: nearest(f.x), y: nearest(f.y), rot: f.rot }, fate: tray ? "tray" : "miss" };
  }

  /**
   * The ghost frames the bag (U4): where it rests, or on the top open grid in its cells (U8); autoSpot picks the place
   * inside (N12).
   */
  private intoBag(idx: number, host: number, held: Rot): Landing {
    const spot = autoSpot(this.session.puzzle, idx, host, held);
    const on = this.onTop(host);
    const at = { at: on?.at ?? this.home(host), ...(on && { open: on.open }) };
    return spot?.where === "inside" ? { ...at, fate: "nest", host, spot } : { ...at, fate: "full", host };
  }

  /**
   * A bag under the point that lies inside a bag lies on the top open grid (itemUnder): its frame there, in the grid's
   * cells, turned as drawn. A bag in the tray or on the board: undefined.
   */
  private onTop(idx: number): { readonly at: Frame; readonly open: number } | undefined {
    const loc = this.session.puzzle.get(idx).loc;
    const top = this.top();
    if (!top || loc.where !== "inside") return undefined;
    return { at: this.gridFrame(idx, loc, top.grid), open: top.host };
  }

  /** Where an item inside a bag lies on that bag's open grid: screen cells, turned as on screen (worldRot). */
  private gridFrame(idx: number, loc: Extract<Loc, { readonly where: "inside" }>, grid: OpenGrid): Frame {
    return { ...screenFrame(grid, { x: loc.x, y: loc.y, ...this.size(idx, loc.rot) }), rot: this.session.puzzle.worldRot(idx) };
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

  /**
   * Carried out (U8): the held point over the dim past the open grid's edge for NESTUI.leaveMs closes the top bag; the
   * item stays in hand, the ghost is asked again (the next bag's grid, or the board). The wait for the next bag starts
   * then; off the dim it starts again.
   */
  private leave(h: Held, t: number): void {
    const p = this.pivot();
    h.dimSince = this.overDim(p.x, p.y) ? (h.dimSince ?? t) : undefined;
    if (h.dimSince === undefined || t - h.dimSince < NESTUI.leaveMs) return;
    h.dimSince = t;
    this.opened.closeTop();
    this.hover(h);
  }

  /** A press on nothing: on the dim it may be a tap that closes the top bag. */
  private pressDim(at: Press): void {
    this.dim = this.overDim(at.x, at.y) ? at : undefined;
  }

  /** A release after a press on the dim: a tap closes the top bag, the one under it stays open (U12, U13). */
  private tapDim(at: Press): void {
    if (this.dim && !pastTap(this.dim, at)) this.opened.closeTop();
    this.dim = undefined;
  }

  /** A bag is open and the point, px, is on neither its grid nor the tray: the dimmed board (U7). */
  private overDim(x: number, y: number): boolean {
    const top = this.top();
    const c = toCells(this.layout.board, x, y);
    return top !== undefined && !top.cells.inBounds(...this.innerAt(top, x, y)) && !overTray(this.layout.tray, this.session.puzzle.board, c);
  }

  /** The top open bag, or undefined when nothing is open. */
  private top(): Top | undefined {
    const host = this.opened.top;
    if (host === undefined) return undefined;
    const grid = openGridOf(this.session.puzzle, host, this.layout.board);
    const cells = this.session.puzzle.innerGrid(host);
    return grid && cells && { host, grid, cells };
  }

  /** The inner cell of the top bag under a point, px; off its grid when the point is. */
  private innerAt(top: Top, x: number, y: number): readonly [number, number] {
    const c = toCells(top.grid.layout, x, y);
    return innerCell(top.grid, [Math.floor(c.x), Math.floor(c.y)]);
  }

  /** An item lying right in an open bag rests on its grid (U7): a board frame with the same middle, the grid's scale. */
  private onOpenGrid(idx: number, loc: Extract<Loc, { readonly where: "inside" }>): Rest | undefined {
    const puzzle = this.session.puzzle;
    const board = this.layout.board;
    const grid = this.opened.has(loc.host) ? openGridOf(puzzle, loc.host, board) : undefined;
    if (!grid) return undefined;
    const at = this.gridFrame(idx, loc, grid);
    return { frame: { ...boardFrame(grid, board, at, this.size(idx, at.rot)), rot: at.rot }, scale: gridScale(grid, board) };
  }

  private hit(x: number, y: number): number {
    return this.itemUnder(x, y, -1);
  }

  /**
   * Item under a point, px, other than `skip`: the owner of the cell under it, else the tray item drawn on top there.
   * The cell is on the top open bag's grid when a bag is open (the board lies under the dim, U7), else on the board.
   */
  private itemUnder(x: number, y: number, skip: number): number {
    const c = toCells(this.layout.board, x, y);
    const top = this.top();
    const onGrid = top ? top.cells.get(...this.innerAt(top, x, y)) : this.session.puzzle.itemAt(Math.floor(c.x), Math.floor(c.y));
    if (onGrid >= 0 && onGrid !== skip) return onGrid;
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
