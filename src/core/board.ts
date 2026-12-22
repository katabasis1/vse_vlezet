import type { Cell } from "./shape";

export const BLOCKED = -2;
export const FREE = -1;

/** Occupancy grid. Each cell holds FREE, BLOCKED or the index of the item instance in it. */
export class Board {
  readonly w: number;
  readonly h: number;
  private readonly grid: Int32Array;

  constructor(w: number, h: number, blocked: readonly Cell[] = []) {
    if (!Number.isInteger(w) || !Number.isInteger(h) || w <= 0 || h <= 0) throw new Error(`Bad board size ${w}×${h}`);
    this.w = w;
    this.h = h;
    this.grid = new Int32Array(w * h).fill(FREE);
    for (const [x, y] of blocked) {
      if (!this.inBounds(x, y)) throw new Error(`Blocked cell out of bounds: ${x},${y}`);
      this.grid[y * w + x] = BLOCKED;
    }
  }

  inBounds(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.w && y < this.h;
  }

  get(x: number, y: number): number {
    return this.inBounds(x, y) ? this.grid[y * this.w + x]! : BLOCKED;
  }

  /** True if every cell of `cells` shifted by (ox, oy) is on the board and free (or already owned by `self`). */
  fits(cells: readonly Cell[], ox: number, oy: number, self = FREE): boolean {
    for (const [cx, cy] of cells) {
      const v = this.get(cx + ox, cy + oy);
      if (v !== FREE && (self < 0 || v !== self)) return false;
    }
    return true;
  }

  fill(cells: readonly Cell[], ox: number, oy: number, idx: number): void {
    if (idx < 0) throw new Error("fill needs an item index ≥ 0");
    if (!this.fits(cells, ox, oy, idx)) throw new Error(`Item ${idx} does not fit at ${ox},${oy}`);
    for (const [cx, cy] of cells) this.grid[(cy + oy) * this.w + cx + ox] = idx;
  }

  clear(idx: number): void {
    this.grid.forEach((v, i) => {
      if (v === idx) this.grid[i] = FREE;
    });
  }

  freeCount(): number {
    let n = 0;
    for (const v of this.grid) if (v === FREE) n++;
    return n;
  }

  /** Cells not blocked (free or occupied by items). */
  usableCount(): number {
    let n = 0;
    for (const v of this.grid) if (v !== BLOCKED) n++;
    return n;
  }

  freeCells(): Cell[] {
    const out: Cell[] = [];
    this.grid.forEach((v, i) => {
      if (v === FREE) out.push([i % this.w, Math.floor(i / this.w)]);
    });
    return out;
  }

  /** ASCII dump for tests and logs: '#' blocked, '.' free, letters a.. for items. */
  toString(): string {
    const rows: string[] = [];
    for (let y = 0; y < this.h; y++) {
      let row = "";
      for (let x = 0; x < this.w; x++) {
        const v = this.get(x, y);
        row += v === BLOCKED ? "#" : v === FREE ? "." : String.fromCharCode(97 + (v % 26));
      }
      rows.push(row);
    }
    return rows.join("\n");
  }
}
