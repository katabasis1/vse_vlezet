import { PLATFORM } from "../config/tuning";
import type { SaveData } from "../core/save";
import { type Lang, pickLang } from "../i18n";
import { once } from "./once";
import type { AdResult, Platform, PlatformHooks, RewardResult } from "./platform";
import type { JsonStore } from "./store";

/** What LocalPlatform needs from the browser; tests pass stand-ins. */
export interface LocalDeps {
  readonly langs: readonly string[];
  readonly store: JsonStore;
  readonly wait: (ms: number) => Promise<void>;
  /** Show or hide the imitation ad's cover. */
  readonly cover: (on: boolean) => void;
  readonly log: (message: string) => void;
}

/** `?ad=start` in the address: an imitated start-up ad, like Yandex shows before the game (docs/features/platform.md §2.6). */
export function adAtStart(search: string): boolean {
  return new URLSearchParams(search).get("ad") === "start";
}

/** GitHub Pages and local runs (docs/features/platform.md §2.1, §2.6): localStorage, ads imitated. */
export class LocalPlatform implements Platform {
  readonly kind = "local";
  readonly lang: Lang;
  readonly ready: () => void;
  private adOn = false;

  constructor(
    private readonly hooks: PlatformHooks,
    private readonly deps: LocalDeps,
  ) {
    this.lang = pickLang(deps.langs);
    this.ready = once(() => deps.log("[platform] ready"));
  }

  gameplay(on: boolean): void {
    this.deps.log(`[platform] gameplay ${on ? "on" : "off"}`);
  }

  async load(): Promise<unknown> {
    return this.deps.store.read();
  }

  async save(data: SaveData): Promise<void> {
    this.deps.store.write(data);
  }

  async interstitial(): Promise<AdResult> {
    return (await this.fakeAd()) ? "shown" : "skipped";
  }

  async rewarded(): Promise<RewardResult> {
    return (await this.fakeAd()) ? "rewarded" : "skipped";
  }

  /** Pause "ad" under a cover for PLATFORM.fakeAdMs. False at once if an ad is already on. */
  private async fakeAd(): Promise<boolean> {
    if (this.adOn) return false;
    this.adOn = true;
    this.hooks.pause("ad");
    this.deps.cover(true);
    await this.deps.wait(PLATFORM.fakeAdMs);
    this.deps.cover(false);
    this.hooks.resume("ad");
    this.adOn = false;
    return true;
  }
}
