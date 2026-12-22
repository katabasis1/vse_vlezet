import { describe, expect, test } from "bun:test";
import { PLATFORM } from "../../src/config/tuning";
import { adAtStart, LocalPlatform } from "../../src/platform/local";
import { JsonStore } from "../../src/platform/store";
import { flush, hooksLog, manualWait, memoryStorage } from "./fakes";

function rig(langs: readonly string[] = ["ru-RU"]) {
  const hooks = hooksLog();
  const timer = manualWait();
  const covers: boolean[] = [];
  const logs: string[] = [];
  const mem = memoryStorage();
  const store = new JsonStore(() => mem, () => undefined);
  const p = new LocalPlatform(hooks, { langs, store, wait: timer.wait, cover: (on) => covers.push(on), log: (m) => logs.push(m) });
  return { p, hooks, timer, covers, logs, mem };
}

describe("LocalPlatform (docs/features/platform.md §2.1, §2.6)", () => {
  test("kind local, language from the browser", () => {
    expect(rig().p.kind).toBe("local");
    expect(rig(["ru-RU"]).p.lang).toBe("ru");
    expect(rig(["de-DE", "ru"]).p.lang).toBe("en");
  });

  test("ready is said once; gameplay changes go to the console", () => {
    const { p, logs } = rig();
    p.ready();
    p.ready();
    p.gameplay(true);
    p.gameplay(false);
    expect(logs).toEqual(["[platform] ready", "[platform] gameplay on", "[platform] gameplay off"]);
  });

  test("save and load go through localStorage", async () => {
    const { p } = rig();
    expect(await p.load()).toBeUndefined();
    await p.save({ v: 1, level: "c1-l03", best: { "c1-l02": 2 } });
    expect(await p.load()).toEqual({ v: 1, level: "c1-l03", best: { "c1-l02": 2 } });
  });

  test("an imitated ad pauses for fakeAdMs under a cover, then resumes and answers 'shown'", async () => {
    const { p, hooks, timer, covers } = rig();
    let result: string | undefined;
    void p.interstitial().then((r) => (result = r));
    expect(hooks.log).toEqual(["pause:ad"]);
    expect(covers).toEqual([true]);
    expect(timer.pending.map((x) => x.ms)).toEqual([PLATFORM.fakeAdMs]);
    timer.release();
    await flush();
    expect(hooks.log).toEqual(["pause:ad", "resume:ad"]);
    expect(covers).toEqual([true, false]);
    expect(result).toBe("shown");
  });

  test("an imitated rewarded ad always rewards", async () => {
    const { p, timer } = rig();
    const answer = p.rewarded();
    timer.release();
    expect(await answer).toBe("rewarded");
  });

  test("an ad asked for while one is on is skipped at once (the real SDK refuses too)", async () => {
    const { p, hooks, timer } = rig();
    const first = p.interstitial();
    expect(await p.interstitial()).toBe("skipped");
    expect(await p.rewarded()).toBe("skipped");
    expect(hooks.log).toEqual(["pause:ad"]);
    timer.release();
    expect(await first).toBe("shown");
    const again = p.interstitial();
    timer.release();
    expect(await again).toBe("shown");
  });
});

describe("?ad=start (docs/features/platform.md §2.6)", () => {
  test("only ad=start asks for a start-up ad", () => {
    expect(adAtStart("?ad=start")).toBe(true);
    expect(adAtStart("?x=1&ad=start")).toBe(true);
    expect(adAtStart("")).toBe(false);
    expect(adAtStart("?ad=end")).toBe(false);
    expect(adAtStart("?start")).toBe(false);
  });
});
