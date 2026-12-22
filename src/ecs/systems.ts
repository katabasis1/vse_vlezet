/** Frame phases in run order: read input, change state, draw, play sound. */
export const PHASES = ["input", "logic", "view", "audio"] as const;
export type Phase = (typeof PHASES)[number];

/** Behaviour over all entities with the components it needs. Talks to others only through the EventBus. */
export interface System {
  readonly name: string;
  readonly phase: Phase;
  update?(dtMs: number): void;
  /** Unsubscribe, free Phaser objects. Called once when the scene closes. */
  dispose?(): void;
}

export type OnSystemError = (error: unknown, system: string) => void;

const logError: OnSystemError = (error, system) => console.error(`[system] ${system}`, error);

/**
 * The systems of one scene. The frame order comes from PHASES, not from the order the scene created them.
 * A failing system is reported and skipped for that call; the rest of the frame still runs.
 */
export class Systems {
  private readonly byPhase = new Map<Phase, System[]>(PHASES.map((p) => [p, []]));
  private disposed = false;

  constructor(private readonly onError: OnSystemError = logError) {}

  add(system: System): void {
    if (this.disposed) throw new Error(`add ${system.name} to disposed systems`);
    this.byPhase.get(system.phase)?.push(system);
  }

  update(dtMs: number): void {
    for (const s of this.ordered()) this.guard(s, () => s.update?.(dtMs));
  }

  /** Dispose every system in reverse frame order, once. */
  dispose(): void {
    if (this.disposed) return;
    for (const s of this.ordered().reverse()) this.guard(s, () => s.dispose?.());
    this.byPhase.clear();
    this.disposed = true;
  }

  private ordered(): System[] {
    return PHASES.flatMap((p) => this.byPhase.get(p) ?? []);
  }

  private guard(s: System, run: () => void): void {
    try {
      run();
    } catch (error) {
      this.onError(error, s.name);
    }
  }
}
