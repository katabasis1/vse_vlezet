import type { SaveData } from "../core/save";

/** The localStorage key of the save (docs/features/platform.md §2.5). */
export const SAVE_KEY = "vse-vlezet/save";

export type KeyStorage = Pick<Storage, "getItem" | "setItem">;

/**
 * The save as JSON in localStorage. Every failure (no localStorage, private mode, quota, broken JSON) is a warning
 * and "nothing saved": the game goes on without a save.
 */
export class JsonStore {
  constructor(
    private readonly storage: () => KeyStorage,
    private readonly warn: (message: string) => void,
  ) {}

  read(): unknown {
    try {
      const text = this.storage().getItem(SAVE_KEY);
      return text === null ? undefined : JSON.parse(text);
    } catch (error) {
      this.warn(`[platform] save not read: ${String(error)}`);
      return undefined;
    }
  }

  write(data: SaveData): void {
    try {
      this.storage().setItem(SAVE_KEY, JSON.stringify(data));
    } catch (error) {
      this.warn(`[platform] save not written: ${String(error)}`);
    }
  }
}
