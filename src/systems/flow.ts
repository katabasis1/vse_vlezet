/** The level after `index` in a chapter of `count`; after the last one, the first (menu and map come in S4). */
export function nextLevel(index: number, count: number): number {
  return (index + 1) % count;
}
