import { describe, expect, test } from "bun:test";
import { choosePlatform, type PlatformMakers } from "../../src/platform/choose";
import type { Platform } from "../../src/platform/platform";
import type { YaSdk } from "../../src/platform/yandex";

const local = { kind: "local" } as Platform;
const yandex = { kind: "yandex" } as Platform;
const sdk: YaSdk = {};

function makers(target: "web" | "yandex", started: YaSdk | undefined) {
  const log: string[] = [];
  const m: PlatformMakers = {
    target,
    initSdk: async () => {
      log.push("init");
      return started;
    },
    yandex: (got) => {
      log.push(got === sdk ? "yandex(sdk)" : "yandex(?)");
      return yandex;
    },
    local: () => {
      log.push("local");
      return local;
    },
    warn: (message) => log.push(`warn ${message}`),
  };
  return { m, log };
}

describe("which platform a build plays on (docs/features/platform.md §2.2)", () => {
  test("the web build plays on LocalPlatform and never touches the SDK", async () => {
    const { m, log } = makers("web", sdk);
    expect(await choosePlatform(m)).toBe(local);
    expect(log).toEqual(["local"]);
  });

  test("the Yandex build with a started SDK plays on YandexPlatform", async () => {
    const { m, log } = makers("yandex", sdk);
    expect(await choosePlatform(m)).toBe(yandex);
    expect(log).toEqual(["init", "yandex(sdk)"]);
  });

  test("the Yandex build whose SDK did not start plays on LocalPlatform with a warning: a game without the SDK beats no game", async () => {
    const { m, log } = makers("yandex", undefined);
    expect(await choosePlatform(m)).toBe(local);
    expect(log).toEqual(["init", "warn [platform] Yandex SDK did not start: playing without it", "local"]);
  });
});
