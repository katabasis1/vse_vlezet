import { parseShape, uniqueRots, type Cell, type Rot } from "./shape";

/** Item definition as written in data files (src/config/items.ts). */
export interface ItemDefData {
  id: string;
  /** Rows of the footprint, "X" = cell. At rot 0. */
  shape: readonly string[];
  tags?: readonly string[];
  /** "This side up": the item can never be rotated. */
  noRotate?: boolean;
}

export interface ItemDef {
  readonly id: string;
  readonly cells: readonly Cell[];
  readonly area: number;
  readonly tags: ReadonlySet<string>;
  readonly noRotate: boolean;
  /** Rotations with distinct footprints (for the solver and hints). */
  readonly rots: readonly Rot[];
}

export class Catalog {
  private readonly defs = new Map<string, ItemDef>();

  constructor(data: readonly ItemDefData[]) {
    for (const d of data) {
      if (this.defs.has(d.id)) throw new Error(`Duplicate item id: ${d.id}`);
      const cells = parseShape(d.shape);
      this.defs.set(d.id, {
        id: d.id,
        cells,
        area: cells.length,
        tags: new Set(d.tags ?? []),
        noRotate: d.noRotate ?? false,
        rots: d.noRotate ? [0] : uniqueRots(cells),
      });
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
