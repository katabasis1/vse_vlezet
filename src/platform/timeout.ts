/** The answer of `work`, or undefined if it fails or `wait(ms)` ends first (YaGames.init, docs/features/platform.md §2.2). */
export function withTimeout<T>(work: Promise<T>, ms: number, wait: (ms: number) => Promise<void>): Promise<T | undefined> {
  const late = wait(ms).then(() => undefined);
  return Promise.race([work.catch(() => undefined), late]);
}
