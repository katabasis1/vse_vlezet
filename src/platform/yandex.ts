import type { SaveData } from "../core/save";
import { type Lang, pickLang } from "../i18n";
import { GameplayGate } from "./gate";
import { once } from "./once";
import type { AdResult, Platform, PlatformHooks, RewardResult } from "./platform";
import type { JsonStore } from "./store";

/**
 * The part of the Yandex Games SDK the game uses (yandex.ru/dev/games/doc/ru/sdk). Everything is optional:
 * the SDK is outside data, and an older or test SDK may lack a part; a missing part is skipped, never a crash.
 */
export type YaEvent = "game_api_pause" | "game_api_resume";

export interface FullscreenCallbacks {
  onOpen?: () => void;
  onClose?: (wasShown: boolean) => void;
  onError?: (error: unknown) => void;
}

export interface RewardedCallbacks extends FullscreenCallbacks {
  onRewarded?: () => void;
}

export interface YaSdk {
  readonly environment?: { readonly i18n?: { readonly lang?: string } };
  readonly features?: {
    readonly LoadingAPI?: { ready(): void };
    readonly GameplayAPI?: { start(): void; stop(): void };
  };
  readonly adv?: {
    showFullscreenAdv(options: { callbacks?: FullscreenCallbacks }): void;
    showRewardedVideo(options: { callbacks?: RewardedCallbacks }): void;
  };
  on?(event: YaEvent, fn: () => void): void;
}

declare global {
  interface Window {
    YaGames?: { init(): Promise<YaSdk> };
  }
}

/**
 * Yandex Games, S1.6 stub (docs/features/platform.md §2.1, §2.4): language, Game Ready, gameplay markup without
 * repeats, the platform's pauses, ads. Saves stay in localStorage until cloud saves (S6.1).
 */
export class YandexPlatform implements Platform {
  readonly kind = "yandex";
  readonly lang: Lang;
  readonly ready: () => void;
  private readonly gate: GameplayGate;
  private adOn = false;

  constructor(
    private readonly sdk: YaSdk,
    private readonly hooks: PlatformHooks,
    private readonly store: JsonStore,
  ) {
    this.lang = pickLang([sdk.environment?.i18n?.lang ?? ""]);
    this.ready = once(() => sdk.features?.LoadingAPI?.ready());
    this.gate = new GameplayGate({ start: () => sdk.features?.GameplayAPI?.start(), stop: () => sdk.features?.GameplayAPI?.stop() });
    sdk.on?.("game_api_pause", () => {
      this.gate.sdkPaused();
      hooks.pause("platform");
    });
    sdk.on?.("game_api_resume", () => {
      this.gate.sdkResumed();
      hooks.resume("platform");
    });
  }

  gameplay(on: boolean): void {
    this.gate.set(on);
  }

  async load(): Promise<unknown> {
    return this.store.read();
  }

  async save(data: SaveData): Promise<void> {
    this.store.write(data);
  }

  interstitial(): Promise<AdResult> {
    return this.ad<AdResult>((end) => {
      this.sdk.adv?.showFullscreenAdv({ callbacks: { onClose: (shown) => end(shown ? "shown" : "skipped"), onError: () => end("skipped") } });
    }, "skipped");
  }

  rewarded(): Promise<RewardResult> {
    let earned = false;
    const result = (): RewardResult => (earned ? "rewarded" : "skipped");
    return this.ad<RewardResult>((end) => {
      const callbacks = { onRewarded: () => void (earned = true), onClose: () => end(result()), onError: () => end(result()) };
      this.sdk.adv?.showRewardedVideo({ callbacks });
    }, "skipped");
  }

  /**
   * One ad: pause "ad", show, resume once when the SDK answers. No adv, an ad already on, or a throw → `none`
   * without waiting (the SDK refuses too-frequent calls the same way).
   */
  private ad<R>(show: (end: (r: R) => void) => void, none: R): Promise<R> {
    if (this.adOn || !this.sdk.adv) return Promise.resolve(none);
    this.adOn = true;
    this.hooks.pause("ad");
    return new Promise<R>((done) => {
      const end = once((r: R) => {
        this.adOn = false;
        this.hooks.resume("ad");
        done(r);
      });
      try {
        show(end);
      } catch {
        end(none);
      }
    });
  }
}
