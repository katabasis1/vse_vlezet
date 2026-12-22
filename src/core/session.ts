import { type Loc, type Puzzle, sameLoc } from "./puzzle";
import { bounds, type Cell, nextRot, type Rot } from "./shape";

/** What a player action did. `refused`: illegal, nothing changed. `unchanged`: legal but a no-op, no history. */
export type Outcome = "changed" | "unchanged" | "refused";

/**
 * Wall kicks for a turn on the board, tried in order (GDD R9): in place, right, left, up, down, then the diagonals.
 * A turn never pushes other pieces; if no kick fits, the turn is refused.
 */
export const KICKS: readonly Cell[] = [[0, 0], [1, 0], [-1, 0], [0, -1], [0, 1], [1, -1], [-1, -1], [1, 1], [-1, 1]];

interface Step {
  readonly before: readonly Loc[];
  readonly after: readonly Loc[];
}

/**
 * One play-through of a level: player actions with unlimited undo/redo (GDD R8).
 * Every change is a snapshot pair, so reset and (later) moving a bag with its contents undo the same way.
 */
export class Session {
  readonly puzzle: Puzzle;
  private readonly done: Step[] = [];
  private readonly undone: Step[] = [];
  private moveCount = 0;

  constructor(puzzle: Puzzle) {
    this.puzzle = puzzle;
  }

  /** Player actions that changed the state: place, back to tray, rotate. Undo, redo and reset do not count. */
  get moves(): number {
    return this.moveCount;
  }
  get canUndo(): boolean {
    return this.done.length > 0;
  }
  get canRedo(): boolean {
    return this.undone.length > 0;
  }

  place(idx: number, x: number, y: number, rot: Rot): Outcome {
    if (!this.puzzle.canPlace(idx, x, y, rot)) return "refused";
    return this.act(idx, { where: "board", x, y, rot });
  }

  toTray(idx: number): Outcome {
    return this.act(idx, { where: "tray", rot: this.puzzle.get(idx).loc.rot });
  }

  rotate(idx: number): Outcome {
    const it = this.puzzle.get(idx);
    if (it.def.noRotate) return "refused";
    const to = it.loc.where === "tray" ? { where: "tray" as const, rot: nextRot(it.loc.rot) } : this.turnOnBoard(idx, it.loc);
    return to ? this.act(idx, to) : "refused";
  }

  reset(): Outcome {
    return this.change(() => this.puzzle.restore(this.puzzle.initial));
  }

  undo(): Outcome {
    return this.travel(this.done, this.undone, "before");
  }

  redo(): Outcome {
    return this.travel(this.undone, this.done, "after");
  }

  /**
   * Turn around the centre of the piece's frame. With an odd w−h the centre falls between cells: turns into an odd
   * rotation round down, turns back into an even one round up, so four turns return to the same cells.
   */
  private turnOnBoard(idx: number, loc: Extract<Loc, { where: "board" }>): Loc | undefined {
    const rot = nextRot(loc.rot);
    const { w, h } = bounds(this.puzzle.cellsAt(idx, loc.rot));
    const half = rot % 2 === 1 ? Math.floor : Math.ceil;
    const x = loc.x + half((w - h) / 2);
    const y = loc.y + half((h - w) / 2);
    const kick = KICKS.find(([dx, dy]) => this.puzzle.canPlace(idx, x + dx, y + dy, rot));
    return kick && { where: "board", x: x + kick[0], y: y + kick[1], rot };
  }

  private act(idx: number, to: Loc): Outcome {
    const outcome = this.change(() => this.puzzle.setLoc(idx, to));
    if (outcome === "changed") this.moveCount += 1;
    return outcome;
  }

  private change(apply: () => void): Outcome {
    const before = this.puzzle.snapshot();
    apply();
    const after = this.puzzle.snapshot();
    if (before.every((loc, i) => sameAt(after, i, loc))) return "unchanged";
    this.done.push({ before, after });
    this.undone.splice(0);
    return "changed";
  }

  private travel(from: Step[], to: Step[], side: keyof Step): Outcome {
    const step = from.pop();
    if (step === undefined) return "unchanged";
    this.puzzle.restore(step[side]);
    to.push(step);
    return "changed";
  }
}

function sameAt(locs: readonly Loc[], i: number, loc: Loc): boolean {
  const other = locs[i];
  return other !== undefined && sameLoc(other, loc);
}
