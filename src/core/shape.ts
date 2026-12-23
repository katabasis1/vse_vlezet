/** Polyomino shapes on a square grid. x → right, y → down (screen space). */

export type Cell = readonly [x: number, y: number];
/** Quarter turns clockwise: 0, 90°, 180°, 270°. */
export type Rot = 0 | 1 | 2 | 3;

export const ROTS: readonly Rot[] = [0, 1, 2, 3];
/** The default rotation: tray pieces, obstacles and placements without an explicit `rot`. */
export const NO_TURN: Rot = 0;

/** Parse rows like ["X.", "XX"] into normalized cells. */
export function parseShape(rows: readonly string[]): Cell[] {
  const out: Cell[] = [];
  rows.forEach((row, y) => {
    [...row].forEach((ch, x) => {
      if (ch === "X") out.push([x, y]);
    });
  });
  if (out.length === 0) throw new Error(`Empty shape: ${JSON.stringify(rows)}`);
  return normalize(out);
}

/** Shift so that min x = min y = 0, sort row-major (stable key). */
export function normalize(cells: readonly Cell[]): Cell[] {
  const minX = Math.min(...cells.map(([x]) => x));
  const minY = Math.min(...cells.map(([, y]) => y));
  return cells
    .map(([x, y]) => [x - minX, y - minY] as Cell)
    .sort((a, b) => a[1] - b[1] || a[0] - b[0]);
}

/** Rotate clockwise on screen (y down): (x, y) → (−y, x), repeated `rot` times, then normalize. */
export function rotate(cells: readonly Cell[], rot: Rot): Cell[] {
  let cur: Cell[] = cells.map(([x, y]) => [x, y] as Cell);
  for (let i = 0; i < rot; i++) cur = cur.map(([x, y]) => [-y, x] as Cell);
  return normalize(cur);
}

export function nextRot(rot: Rot): Rot {
  return turnBy(rot, 1);
}

/** `rot` turned by `by` quarter turns clockwise (negative: counter-clockwise). */
export function turnBy(rot: Rot, by: number): Rot {
  return ((((rot + by) % 4) + 4) % 4) as Rot;
}

/** Size of a normalized, non-empty shape. */
export function bounds(cells: readonly Cell[]): { w: number; h: number } {
  return { w: Math.max(...cells.map(([x]) => x)) + 1, h: Math.max(...cells.map(([, y]) => y)) + 1 };
}

export function shapeKey(cells: readonly Cell[]): string {
  return normalize(cells)
    .map(([x, y]) => `${x},${y}`)
    .join(";");
}

/** Rotations that produce distinct footprints (a square has 1, a bar has 2, an L has 4). */
export function uniqueRots(cells: readonly Cell[]): Rot[] {
  const seen = new Set<string>();
  const out: Rot[] = [];
  for (const r of ROTS) {
    const key = shapeKey(rotate(cells, r));
    if (!seen.has(key)) {
      seen.add(key);
      out.push(r);
    }
  }
  return out;
}
