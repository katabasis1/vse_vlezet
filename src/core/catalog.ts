import { bounds, parseShape, uniqueRots, type Cell, type Rot } from "./shape";

/**
 * Size of an item's cells, or of the cells of an inner grid, in cells of the level's container: whole cells or half
 * cells (small things like a ring, S2.4). An item stands only on a grid of its own scale (docs/features/nesting.md N2).
 */
export type Scale = 1 | 0.5;
/** Whole cells: every item and every inner grid unless the data says otherwise, and the level's container itself. */
export const WHOLE: Scale = 1;

/** The inner grid of a container item, as written in data: rows, "X" = open cell, "." = wall. */
export interface InnerData {
  shape: readonly string[];
  scale?: Scale;
}

/** Item definition as written in data files (src/config/items.ts). */
export interface ItemDefData {
  id: string;
  /** Rows of the footprint, "X" = cell. At rot 0. */
  shape: readonly string[];
  tags?: readonly string[];
  /** "This side up": the item can never be rotated. */
  noRotate?: boolean;
  /** Size of the item's cells. Default: whole cells. */
  scale?: Scale;
  /** The item is a container with this grid inside (docs/features/nesting.md N1). */
  inner?: InnerData;
}

/** A container's inner grid: its frame w×h, open cells, walls (the rest of the frame), cell scale. */
export interface Inner {
  readonly w: number;
  readonly h: number;
  readonly cells: readonly Cell[];
  readonly walls: readonly Cell[];
  readonly scale: Scale;
}

export interface ItemDef {
  readonly id: string;
  readonly cells: readonly Cell[];
  readonly area: number;
  readonly tags: ReadonlySet<string>;
  readonly noRotate: boolean;
  /** Rotations with distinct footprints (for the solver and hints). */
  readonly rots: readonly Rot[];
  readonly scale: Scale;
  /** Only containers have one. */
  readonly inner?: Inner;
}

export class Catalog {
  private readonly defs = new Map<string, ItemDef>();

  constructor(data: readonly ItemDefData[]) {
    for (const d of data) {
      if (this.defs.has(d.id)) throw new Error(`Duplicate item id: ${d.id}`);
      const cells = parseShape(d.shape);
      const def: ItemDef = {
        id: d.id,
        cells,
        area: cells.length,
        tags: new Set(d.tags ?? []),
        noRotate: d.noRotate ?? false,
        rots: d.noRotate ? [0] : uniqueRots(cells),
        scale: d.scale ?? WHOLE,
      };
      this.defs.set(d.id, d.inner ? { ...def, inner: readInner(d.inner) } : def);
    }
  }

  has(id: string): boolean {
    return this.defs.has(id);
  }

  get(id: string): ItemDef {
    const def = this.defs.get(id);
    if (!def) throw new Error(`Unknown item id: ${id}`);
    return def;
  }

  ids(): string[] {
    return [...this.defs.keys()];
  }
}

/** Open cells normalized like a shape (empty edges trimmed); walls are the rest of the frame. */
function readInner(data: InnerData): Inner {
  const cells = parseShape(data.shape);
  const { w, h } = bounds(cells);
  const open = new Set(cells.map(([x, y]) => `${x},${y}`));
  const walls: Cell[] = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!open.has(`${x},${y}`)) walls.push([x, y]);
  return { w, h, cells, walls, scale: data.scale ?? WHOLE };
}
