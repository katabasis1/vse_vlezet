import type { SaveData } from "../core/save";
import type { Lang } from "../i18n";
import type { PauseReason } from "../systems/play";

/** Interstitial: shown, or not (refused, error, too often). */
export type AdResult = "shown" | "skipped";
/** Rewarded: the reward is earned, or not. */
export type RewardResult = "rewarded" | "skipped";

/** Where a platform reports its own pauses (PlayState in the game). */
export interface PlatformHooks {
  pause(reason: PauseReason): void;
  resume(reason: PauseReason): void;
}

/**
 * Everything that depends on where the game runs (PLAN §3.3, docs/features/platform.md §2.1).
 * The game never asks which one it is, except to log. A platform error never stops the game.
 */
export interface Platform {
  readonly kind: "local" | "yandex";
  readonly lang: Lang;
  /** The first interactive frame: the game is ready for the player. Only the first call counts. */
  ready(): void;
  /** The player is playing (true) or not (false): gameplay markup. */
  gameplay(on: boolean): void;
  /** The raw save, or undefined: parse it with parseSave(). */
  load(): Promise<unknown>;
  save(data: SaveData): Promise<void>;
  interstitial(): Promise<AdResult>;
  rewarded(): Promise<RewardResult>;
}
