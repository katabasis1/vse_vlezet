import { describe, expect, test } from "bun:test";
import { JsonStore } from "../../src/platform/store";
import { type FullscreenCallbacks, type RewardedCallbacks, type YaEvent, type YaSdk, YandexPlatform } from "../../src/platform/yandex";
import { hooksLog, memoryStorage } from "./fakes";

function fakeSdk(lang = "ru") {
  const calls: string[] = [];
  const handlers = new Map<YaEvent, () => void>();
  const ads: { full?: FullscreenCallbacks; reward?: RewardedCallbacks } = {};
  const sdk: YaSdk = {
    environment: { i18n: { lang } },
    features: {
      LoadingAPI: { ready: () => calls.push("ready") },
      GameplayAPI: { start: () => calls.push("start"), stop: () => calls.push("stop") },
    },
    adv: {
      showFullscreenAdv: (o) => void (ads.full = o.callbacks),
      showRewardedVideo: (o) => void (ads.reward = o.callbacks),
    },
    on: (event, fn) => void handlers.set(event, fn),
  };
  const fire = (event: YaEvent) => handlers.get(event)?.();
  return { sdk, calls, ads, fire };
}

function rig(lang = "ru") {
  const f = fakeSdk(lang);
  const hooks = hooksLog();
  const mem = memoryStorage();
  const p = new YandexPlatform(f.sdk, hooks, new JsonStore(() => mem, () => undefined));
  return { ...f, hooks, p };
}

describe("YandexPlatform stub (docs/features/platform.md §2.1, §2.4)", () => {
  test("kind yandex, language from the SDK (ru → ru, anything else → en)", () => {
    expect(rig().p.kind).toBe("yandex");
    expect(rig("ru").p.lang).toBe("ru");
    expect(rig("tr").p.lang).toBe("en");
  });

  test("LoadingAPI.ready is called once, on the first ready()", () => {
    const { p, calls } = rig();
    p.ready();
    p.ready();
    expect(calls).toEqual(["ready"]);
  });

  test("gameplay goes to GameplayAPI start/stop without repeats", () => {
    const { p, calls } = rig();
    p.gameplay(true);
    p.gameplay(true);
    p.gameplay(false);
    expect(calls).toEqual(["start", "stop"]);
  });

  test("game_api_pause/resume become pause/resume 'platform'; the SDK's own stop/start are not repeated", () => {
    const { p, calls, hooks, fire } = rig();
    p.gameplay(true);
    fire("game_api_pause");
    p.gameplay(false);
    fire("game_api_resume");
    p.gameplay(true);
    expect(hooks.log).toEqual(["pause:platform", "resume:platform"]);
    expect(calls).toEqual(["start"]);
  });

  test("an SDK without features or events still plays (older SDK, test page)", async () => {
    const hooks = hooksLog();
    const p = new YandexPlatform({}, hooks, new JsonStore(() => memoryStorage(), () => undefined));
    p.ready();
    p.gameplay(true);
    expect(p.lang).toBe("en");
    expect(await p.interstitial()).toBe("skipped");
    expect(await p.rewarded()).toBe("skipped");
    expect(hooks.log).toEqual([]);
  });

  test("a fullscreen ad pauses 'ad' until it closes; shown or not decides the answer", async () => {
    const { p, ads, hooks } = rig();
    const shown = p.interstitial();
    expect(hooks.log).toEqual(["pause:ad"]);
    ads.full?.onClose?.(true);
    expect(await shown).toBe("shown");
    const notShown = p.interstitial();
    ads.full?.onClose?.(false);
    expect(await notShown).toBe("skipped");
    expect(hooks.log).toEqual(["pause:ad", "resume:ad", "pause:ad", "resume:ad"]);
  });

  test("an ad error is 'skipped' and resumes once, even if onClose follows", async () => {
    const { p, ads, hooks } = rig();
    const r = p.interstitial();
    ads.full?.onError?.({});
    ads.full?.onClose?.(false);
    expect(await r).toBe("skipped");
    expect(hooks.log).toEqual(["pause:ad", "resume:ad"]);
  });

  test("a rewarded ad rewards only if onRewarded came before the close", async () => {
    const { p, ads } = rig();
    const yes = p.rewarded();
    ads.reward?.onRewarded?.();
    ads.reward?.onClose?.(true);
    expect(await yes).toBe("rewarded");
    const no = p.rewarded();
    ads.reward?.onClose?.(true);
    expect(await no).toBe("skipped");
    const broken = p.rewarded();
    ads.reward?.onError?.({});
    expect(await broken).toBe("skipped");
  });

  test("an SDK that throws on show is 'skipped' and does not leave the game paused", async () => {
    const { sdk } = fakeSdk();
    const throwing: YaSdk = {
      ...sdk,
      adv: {
        showFullscreenAdv: () => {
          throw new Error("adv");
        },
        showRewardedVideo: () => {
          throw new Error("adv");
        },
      },
    };
    const log = hooksLog();
    const p = new YandexPlatform(throwing, log, new JsonStore(() => memoryStorage(), () => undefined));
    expect(await p.interstitial()).toBe("skipped");
    expect(await p.rewarded()).toBe("skipped");
    expect(log.log).toEqual(["pause:ad", "resume:ad", "pause:ad", "resume:ad"]);
  });

  test("an ad asked for while one is on is skipped at once", async () => {
    const { p, ads, hooks } = rig();
    const first = p.interstitial();
    expect(await p.rewarded()).toBe("skipped");
    ads.full?.onClose?.(true);
    expect(await first).toBe("shown");
    expect(hooks.log).toEqual(["pause:ad", "resume:ad"]);
  });

  test("save and load: localStorage until cloud saves (S6.1)", async () => {
    const { p } = rig();
    await p.save({ v: 1, level: "c1-l02", best: {} });
    expect(await p.load()).toEqual({ v: 1, level: "c1-l02", best: {} });
  });
});
