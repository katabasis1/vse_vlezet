import { PLATFORM } from "../config/tuning";
import { coverGame } from "../view/cover";
import { choosePlatform } from "./choose";
import { adAtStart, LocalPlatform } from "./local";
import type { Platform, PlatformHooks } from "./platform";
import { JsonStore } from "./store";
import { withTimeout } from "./timeout";
import { YandexPlatform } from "./yandex";

export type { Platform, PlatformHooks } from "./platform";

const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));
const store = () => new JsonStore(() => window.localStorage, (m) => console.warn(m));

/** The platform of this build: browser glue only, the choice is choosePlatform (docs/features/platform.md §2.2). */
export function createPlatform(hooks: PlatformHooks): Promise<Platform> {
  return choosePlatform({
    target: __TARGET__,
    initSdk: () => withTimeout(Promise.resolve().then(() => window.YaGames?.init()), PLATFORM.sdkInitMs, wait),
    yandex: (sdk) => new YandexPlatform(sdk, hooks, store()),
    local: () => localPlatform(hooks),
    warn: (m) => console.warn(m),
  });
}

function localPlatform(hooks: PlatformHooks): Platform {
  const log = (m: string) => console.info(m);
  const platform = new LocalPlatform(hooks, { langs: navigator.languages, store: store(), wait, cover: coverGame, log });
  if (adAtStart(location.search)) void platform.interstitial();
  return platform;
}
