import { INPUT } from "../config/tuning";

/** The part of Hand that fingers drive (src/systems/hand.ts). */
export interface PointerSink {
  down(x: number, y: number, t: number, liftCells: number): void;
  move(x: number, y: number, t: number): void;
  up(x: number, y: number, t: number): void;
  cancel(): void;
  turn(): void;
  turnAt(x: number, y: number): void;
}

/** One pointer event as the scene sees it: id, px, ms. */
export interface PointerAt {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly t: number;
}

export interface PointerDown extends PointerAt {
  readonly touch: boolean;
  readonly right: boolean;
  /** On a button: the button takes the press (a tap on Undo is no tap on the dim, nest-ui.md U12). */
  readonly ui?: boolean;
}

/**
 * Routes fingers to the hand (docs/features/level-scene.md §2): the first finger drives it, a second one while the first
 * is down turns the item in hand, other fingers' moves are ignored. Right button = turn what is under the cursor.
 */
export class Pointers {
  private primary: number | undefined;

  constructor(private readonly hand: PointerSink) {}

  down(p: PointerDown): void {
    if (p.ui) return;
    if (p.right) return this.hand.turnAt(p.x, p.y);
    if (this.primary !== undefined) return this.hand.turn();
    this.primary = p.id;
    this.hand.down(p.x, p.y, p.t, p.touch ? INPUT.touchLiftCells : INPUT.mouseLiftCells);
  }

  move(p: PointerAt): void {
    if (p.id === this.primary) this.hand.move(p.x, p.y, p.t);
  }

  up(p: PointerAt): void {
    if (p.id !== this.primary) return;
    this.primary = undefined;
    this.hand.up(p.x, p.y, p.t);
  }

  /** pointercancel, blur, hidden tab, resize: every finger is let go. */
  cancel(): void {
    this.primary = undefined;
    this.hand.cancel();
  }
}
