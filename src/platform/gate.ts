/** The two GameplayAPI calls. */
export interface GameplayApi {
  start(): void;
  stop(): void;
}

/**
 * Keeps GameplayAPI calls free of repeats (docs/features/platform.md §2.4). The SDK stops gameplay by itself on
 * game_api_pause and starts it again on game_api_resume if it was running before; the gate remembers what the SDK
 * believes and sends only real changes.
 */
export class GameplayGate {
  /** What the SDK believes now. */
  private running = false;
  /** Set while the SDK holds its own pause: what was running then, which the SDK restarts on resume. */
  private before: boolean | undefined;

  constructor(private readonly api: GameplayApi) {}

  set(on: boolean): void {
    if (on === this.running) return;
    this.running = on;
    if (on) this.api.start();
    else this.api.stop();
  }

  sdkPaused(): void {
    this.before ??= this.running;
    this.running = false;
  }

  /** A resume without a pause changes nothing. */
  sdkResumed(): void {
    if (this.before === undefined) return;
    this.running = this.before;
    this.before = undefined;
  }
}
