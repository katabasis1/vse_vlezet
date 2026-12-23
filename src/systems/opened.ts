import { NEST, NESTUI } from "../config/tuning";
import type { Puzzle } from "../core/puzzle";
import type { EventBus } from "../ecs/events";

/** Where a bag is on its way (docs/features/nest-ui.md §4). A closed bag is not in the stack. */
export type Phase = "closed" | "opening" | "open" | "closing";

/**
 * A bag to draw open: how far open, `t` 0 = its picture, 1 = its inner grid over the board (U7). The view eases t. A
 * closing bag keeps `from`, how far open it was when its closing began: its turn button leaves from there (U11).
 */
export type OpenBag =
  | { readonly idx: number; readonly t: number; readonly phase: "opening" | "open" }
  | { readonly idx: number; readonly t: number; readonly phase: "closing"; readonly from: number };

export interface OpenTuning {
  readonly openMs: number;
  readonly closeMs: number;
  readonly maxDepth: number;
}

export const OPEN_TUNING: OpenTuning = { openMs: NESTUI.openMs, closeMs: NESTUI.closeMs, maxDepth: NEST.maxDepth };

interface Way {
  readonly idx: number;
  readonly t: number;
}

/** A bag closing: where its closing began. */
interface Leaving extends Way {
  readonly from: number;
}

/**
 * The open bags of a level (nest-ui.md §4, U7, U12–U14). `chain`: bags opening or open, each lying in the one before it;
 * the last is where a drop aims. `leaving`: bags closing. No Phaser: the scene feeds it unpaused time and draws `bags()`.
 */
export class Opened {
  private chain: Way[] = [];
  private leaving: Leaving[] = [];

  constructor(
    private readonly puzzle: Puzzle,
    private readonly tuning: OpenTuning = OPEN_TUNING,
  ) {}

  /**
   * A tapped bag opens (U1); the win closes them all (U14); after undo and reset (U12) a bag no longer in the one before
   * it closes. The scene clears the bus on shutdown.
   */
  listen(bus: EventBus): void {
    bus.on("bag:open", (e) => this.open(e.idx));
    bus.on("level:complete", () => this.closeAll());
    bus.on("history:undo", () => this.prune());
    bus.on("history:reset", () => this.prune());
  }

  /** The bag a drop aims at now (U8): the last one opened, even while it grows. Undefined: the board. */
  get top(): number | undefined {
    return this.chain.at(-1)?.idx;
  }

  /** Nothing open, opening or closing: the board is the scene again, the lid may come (U14). */
  get empty(): boolean {
    return this.bags().length === 0;
  }

  /** What to draw, bottom first: the chain, then the bags closing over it. */
  bags(): OpenBag[] {
    const opening = this.chain.map((w): OpenBag => ({ ...w, phase: w.t < 1 ? "opening" : "open" }));
    return [...opening, ...this.leaving.map((w): OpenBag => ({ ...w, phase: "closing" }))];
  }

  /** Opening or open: in the chain. Its items rest on its grid (U7). */
  has(idx: number): boolean {
    return this.chain.some((w) => w.idx === idx);
  }

  phase(idx: number): Phase {
    return this.bags().find((b) => b.idx === idx)?.phase ?? "closed";
  }

  /**
   * Open a bag (U1, U13): the chain ends at it. The bags past its host close (all of them if its host is not open);
   * a bag closing turns back from where it is (§4). Deeper than maxDepth: nothing happens.
   */
  open(idx: number): void {
    if (this.has(idx)) return;
    const keep = this.chain.findIndex((w) => w.idx === this.hostOf(idx)) + 1;
    if (keep + 1 > this.tuning.maxDepth) return;
    this.closeFrom(keep);
    const t = this.leaving.find((w) => w.idx === idx)?.t ?? 0;
    this.leaving = this.leaving.filter((w) => w.idx !== idx);
    this.chain.push({ idx, t });
  }

  /** A tap on the dim (U12, U13): the top bag closes, the one under it stays open. */
  closeTop(): void {
    this.closeFrom(this.chain.length - 1);
  }

  /** The win (U14). */
  closeAll(): void {
    this.closeFrom(0);
  }

  /** A frame that is not paused (U15: a pause stops the bags where they are). */
  tick(dtMs: number): void {
    this.chain = this.chain.map((w) => ({ idx: w.idx, t: Math.min(1, w.t + dtMs / this.tuning.openMs) }));
    this.leaving = this.leaving.map((w) => ({ ...w, t: w.t - dtMs / this.tuning.closeMs })).filter((w) => w.t > 0);
  }

  /**
   * After undo or reset (U12): the first bag not lying in the one before it closes with all over it. The first bag of
   * the chain stays open wherever it went, the tray or a closed bag: it is the same item.
   */
  private prune(): void {
    const stray = this.chain.findIndex((w, i) => i > 0 && this.hostOf(w.idx) !== this.chain[i - 1]?.idx);
    this.closeFrom(stray === -1 ? this.chain.length : stray);
  }

  private closeFrom(k: number): void {
    this.leaving.push(...this.chain.splice(Math.max(0, k)).map((w) => ({ ...w, from: w.t })));
  }

  private hostOf(idx: number): number | undefined {
    const loc = this.puzzle.get(idx).loc;
    return loc.where === "inside" ? loc.host : undefined;
  }
}
