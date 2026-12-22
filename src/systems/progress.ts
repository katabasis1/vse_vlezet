import { recordWin, type SaveData, startIndex } from "../core/save";
import { nextLevel } from "./flow";

/** The player's progress through one chapter (docs/features/platform.md §2.5): the only writer of the save. */
export class Progress {
  constructor(
    private save: SaveData,
    private readonly ids: readonly string[],
    private readonly write: (save: SaveData) => void,
  ) {}

  get data(): SaveData {
    return this.save;
  }

  /** Where this session starts: the level asked by the address (`?level=N`, web build) if any, else the save's. */
  startIndex(asked?: number): number {
    return asked ?? startIndex(this.save, this.ids);
  }

  /** Level `index` has never been won: the tutorial hand comes at once (docs/features/tutorial-hand.md §2.2). */
  isNew(index: number): boolean {
    const id = this.ids[index];
    return id !== undefined && this.save.best[id] === undefined;
  }

  /** Level `index` is packed with `stars`: remember it and write at once (before the result screen). */
  win(index: number, stars: number): void {
    const id = this.ids[index];
    if (id === undefined) return;
    this.save = recordWin(this.save, id, stars, this.ids[nextLevel(index, this.ids.length)] ?? id);
    this.write(this.save);
  }
}
