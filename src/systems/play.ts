/** Why the game stands still: a hidden tab, an ad, or the platform said so (Yandex game_api_pause). */
export type PauseReason = "hidden" | "ad" | "platform";

export type PausedFn = (on: boolean, reason: PauseReason) => void;
export type PlayingFn = (on: boolean) => void;

/** Functions to call on a change; one may unsubscribe while it is called without stopping the others. */
class Listeners<A extends unknown[]> {
  private readonly fns = new Set<(...args: A) => void>();

  add(fn: (...args: A) => void): () => void {
    this.fns.add(fn);
    return () => this.fns.delete(fn);
  }

  tell(...args: A): void {
    for (const fn of [...this.fns]) fn(...args);
  }
}

/**
 * The only writer of two flags (docs/features/platform.md §2.3): paused = any reason holds;
 * playing = a level is on and nothing pauses it. Only changes go out, never repeats.
 */
export class PlayState {
  private readonly reasons = new Set<PauseReason>();
  private level = false;
  private wasPlaying = false;
  private readonly pausedFns = new Listeners<Parameters<PausedFn>>();
  private readonly playingFns = new Listeners<Parameters<PlayingFn>>();

  get paused(): boolean {
    return this.reasons.size > 0;
  }

  get playing(): boolean {
    return this.level && !this.paused;
  }

  /** A level is loaded and waits for the player. */
  levelOn(): void {
    this.level = true;
    this.update();
  }

  /** The level is packed or left. */
  levelOff(): void {
    this.level = false;
    this.update();
  }

  pause(reason: PauseReason): void {
    if (this.reasons.has(reason)) return;
    this.reasons.add(reason);
    if (this.reasons.size === 1) this.tell(true, reason);
    this.update();
  }

  resume(reason: PauseReason): void {
    if (!this.reasons.delete(reason)) return;
    if (!this.paused) this.tell(false, reason);
    this.update();
  }

  /** Hear pause changes (sound in main.ts, the level scene); returns the unsubscribe function. */
  onPaused(fn: PausedFn): () => void {
    return this.pausedFns.add(fn);
  }

  /** Hear "the player is playing" changes (the platform's gameplay markup); returns the unsubscribe function. */
  onPlaying(fn: PlayingFn): () => void {
    return this.playingFns.add(fn);
  }

  private tell(on: boolean, reason: PauseReason): void {
    this.pausedFns.tell(on, reason);
  }

  private update(): void {
    const now = this.playing;
    if (now === this.wasPlaying) return;
    this.wasPlaying = now;
    this.playingFns.tell(now);
  }
}
