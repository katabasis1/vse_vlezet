import type { Platform } from "./platform";
import type { YaSdk } from "./yandex";

/** What choosePlatform builds from; index.ts passes the browser's, tests pass stand-ins. */
export interface PlatformMakers {
  readonly target: "web" | "yandex";
  /** YaGames.init() within PLATFORM.sdkInitMs, or undefined. */
  initSdk(): Promise<YaSdk | undefined>;
  yandex(sdk: YaSdk): Platform;
  local(): Platform;
  warn(message: string): void;
}

/**
 * The platform of this build (docs/features/platform.md §2.2). Never fails: the web build, or a Yandex build whose
 * SDK did not start, plays on LocalPlatform.
 */
export async function choosePlatform(m: PlatformMakers): Promise<Platform> {
  if (m.target !== "yandex") return m.local();
  const sdk = await m.initSdk();
  if (sdk) return m.yandex(sdk);
  m.warn("[platform] Yandex SDK did not start: playing without it");
  return m.local();
}
