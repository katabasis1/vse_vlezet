/** The level after `index` in a chapter of `count`; after the last one, the first (menu and map come in S4). */
export function nextLevel(index: number, count: number): number {
  return (index + 1) % count;
}

/**
 * `?level=<1…count>` in the address: start on that level (index from 0), for checking in the browser
 * (docs/RELEASE.md). Web build only; the save is not touched. Anything else: undefined, the save decides.
 */
export function askedLevel(search: string, target: "web" | "yandex", count: number): number | undefined {
  const raw = new URLSearchParams(search).get("level") ?? "";
  const n = /^\d+$/.test(raw) ? Number(raw) : 0;
  return target === "web" && n >= 1 && n <= count ? n - 1 : undefined;
}
