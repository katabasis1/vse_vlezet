/**
 * Saved progress, schema 1 (docs/features/platform.md §2.5). Parsed once by parseSave() where it comes in;
 * inside the game it is trusted.
 */
export interface SaveData {
  readonly v: 1;
  /** The level to start from next time, by id; null = the first. */
  readonly level: string | null;
  /** Best stars per level id, whole 1–3. */
  readonly best: Readonly<Record<string, number>>;
}

export const EMPTY_SAVE: SaveData = Object.freeze({ v: 1, level: null, best: Object.freeze({}) });

type Obj = Record<string, unknown>;

function isObj(raw: unknown): raw is Obj {
  return typeof raw === "object" && raw !== null && !Array.isArray(raw);
}

function isStars(n: unknown): n is number {
  return typeof n === "number" && Number.isInteger(n) && n >= 1 && n <= 3;
}

function readBest(raw: unknown): Record<string, number> {
  if (!isObj(raw)) return {};
  return Object.fromEntries(Object.entries(raw).filter((e): e is [string, number] => isStars(e[1])));
}

/** The boundary: anything in (localStorage, cloud), a save out. Never throws: a stranger's or broken save is empty. */
export function parseSave(raw: unknown): SaveData {
  if (!isObj(raw) || raw.v !== 1) return EMPTY_SAVE;
  return { v: 1, level: typeof raw.level === "string" ? raw.level : null, best: readBest(raw.best) };
}

/** A win: the best stars stay, the next start is `nextId`. */
export function recordWin(save: SaveData, levelId: string, stars: number, nextId: string): SaveData {
  const best = Math.max(save.best[levelId] ?? stars, stars);
  return { v: 1, level: nextId, best: { ...save.best, [levelId]: best } };
}

/** Index of the saved level in `ids`; the first level when there is none or it is gone. */
export function startIndex(save: SaveData, ids: readonly string[]): number {
  return save.level === null ? 0 : Math.max(0, ids.indexOf(save.level));
}
