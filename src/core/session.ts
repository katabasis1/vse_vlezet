import { type Loc, type Puzzle, type Spot, sameLoc } from "./puzzle";
import { bounds, type Cell, nextRot } from "./shape";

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
 * Every change is a snapshot pair, so reset and moving a bag with its contents undo the same way.
 */
export class Session {
  readonly puzzle: Puzzle;
  private readonly done: Step[] = [];
  private readonly undone: Step[] = [];
  private moveCount = 0;

  constructor(puzzle: Puzzle) {
    this.puzzle = puzzle;
  }

  /** Player actions that changed the state: put, back to tray, rotate. Undo, redo and reset do not count. */
  get moves(): number {
    return this.moveCount;
  }
  get canUndo(): boolean {
    return this.done.length > 0;
  }
  get canRedo(): boolean {
    return this.undone.length > 0;
  }

  /** Put an item on the board or on a container's inner grid, in the host's frame (docs/features/nesting.md N3). */
  put(idx: number, to: Spot): Outcome {
    return this.move(idx, to);
  }

  /** To the tray with everything inside, keeping the turn it had on screen (N5, N11). */
  toTray(idx: number): Outcome {
    return this.move(idx, { where: "tray", rot: this.puzzle.worldRot(idx) });
  }

  /** A quarter turn clockwise: in the tray in place, on a grid with kicks. Contents turn along (N9). */
  rotate(idx: number): Outcome {
    const loc = this.puzzle.get(idx).loc;
    const tries: Loc[] = loc.where === "tray" ? [{ where: "tray", rot: nextRot(loc.rot) }] : this.turns(idx, loc);
    const to = tries.find((t) => this.puzzle.canPut(idx, t));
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

  private move(idx: number, to: Loc): Outcome {
    return this.puzzle.canPut(idx, to) ? this.act(idx, to) : "refused";
  }

  /**
   * Places to try for a turn on the board or inside a host, in KICKS order, around the centre of the piece's frame.
   * With an odd w−h the centre falls between cells: turns into an odd rotation round down, turns back into an even one
   * round up, so four turns return to the same cells.
   */
  private turns(idx: number, loc: Spot): Spot[] {
    const rot = nextRot(loc.rot);
    const { w, h } = bounds(this.puzzle.cellsAt(idx, loc.rot));
    const half = rot % 2 === 1 ? Math.floor : Math.ceil;
    const x = loc.x + half((w - h) / 2);
    const y = loc.y + half((h - w) / 2);
    return KICKS.map(([dx, dy]) => ({ ...loc, x: x + dx, y: y + dy, rot }));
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
