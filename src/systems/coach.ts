import { isLearned, type Deed, type Lesson } from "./lesson";

export interface CoachTuning {
  /** First visit: the hand comes this long after the start. */
  readonly startDelayMs: number;
  /** After any action: the hand comes back after this long without one. */
  readonly idleMs: number;
}

type State = { readonly kind: "waiting"; readonly idle: number; readonly after: number } | { readonly kind: "shown"; readonly t: number } | { readonly kind: "done" };

const DONE: State = { kind: "done" };

/**
 * When the tutorial hand is shown (docs/features/tutorial-hand.md §2.2, §4). Time is the lesson clock: the scene
 * ticks it only on frames that are not paused, so neither the demo nor the idle count runs during a pause.
 */
export class Coach {
  private state: State;

  constructor(
    private readonly lesson: Lesson | undefined,
    firstVisit: boolean,
    private readonly tuning: CoachTuning,
  ) {
    this.state = lesson ? { kind: "waiting", idle: 0, after: firstVisit ? tuning.startDelayMs : tuning.idleMs } : DONE;
  }

  get shown(): boolean {
    return this.state.kind === "shown";
  }

  /** Time since the hand appeared, ms: where it is in its cycle (src/systems/demo.ts). */
  get demoMs(): number {
    return this.state.kind === "shown" ? this.state.t : 0;
  }

  /** `ready`: the lesson item lies in the tray and nothing is in hand. Only ready time counts as idle. */
  tick(dtMs: number, ready: boolean): void {
    const s = this.state;
    if (s.kind === "shown") this.state = ready ? { kind: "shown", t: s.t + dtMs } : this.waiting();
    else if (s.kind === "waiting" && ready) this.state = this.counted(s, s.idle + dtMs);
  }

  /** Any press, wheel or key: the hand hides in this frame and the idle count starts again. */
  press(): void {
    if (this.state.kind !== "done") this.state = this.waiting();
  }

  /** The player put an item down or turned one: the lesson may be learned. */
  deed(deed: Deed): void {
    if (this.lesson && isLearned(this.lesson, deed)) this.state = DONE;
  }

  /** The level is won: no more hand. */
  end(): void {
    this.state = DONE;
  }

  /** A new screen: the hand takes a new path, from the start of its cycle. */
  rewind(): void {
    if (this.state.kind === "shown") this.state = { kind: "shown", t: 0 };
  }

  private counted(s: Extract<State, { kind: "waiting" }>, idle: number): State {
    return idle >= s.after ? { kind: "shown", t: 0 } : { ...s, idle };
  }

  private waiting(): State {
    return { kind: "waiting", idle: 0, after: this.tuning.idleMs };
  }
}
