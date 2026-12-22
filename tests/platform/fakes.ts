import type { PlatformHooks } from "../../src/platform/platform";

/** Hooks that write what the platform reported. */
export function hooksLog(): PlatformHooks & { log: string[] } {
  const log: string[] = [];
  return { log, pause: (r) => log.push(`pause:${r}`), resume: (r) => log.push(`resume:${r}`) };
}

/** A Storage stand-in: a Map, or one that throws (Safari private mode, quota). */
export function memoryStorage(init: Record<string, string> = {}): Pick<Storage, "getItem" | "setItem"> & { data: Map<string, string> } {
  const data = new Map(Object.entries(init));
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
}

export const brokenStorage: Pick<Storage, "getItem" | "setItem"> = {
  getItem: () => {
    throw new Error("SecurityError");
  },
  setItem: () => {
    throw new Error("QuotaExceededError");
  },
};

/** A timer the test releases by hand. */
export function manualWait() {
  const pending: { ms: number; go: () => void }[] = [];
  const wait = (ms: number) => new Promise<void>((go) => pending.push({ ms, go }));
  return { pending, wait, release: () => pending.splice(0).forEach((p) => p.go()) };
}

/** Let resolved promises run their .then before the next line. */
export const flush = () => new Promise<void>((r) => setTimeout(r, 0));
