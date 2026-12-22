import { Board, FREE } from "./board";
import type { Catalog, ItemDef } from "./catalog";
import type { LevelData } from "./level";
import { NO_TURN, rotate, type Cell, type Rot } from "./shape";

export type Loc =
  | { readonly where: "tray"; readonly rot: Rot }
  | { readonly where: "board"; readonly x: number; readonly y: number; readonly rot: Rot };

export interface ItemInstance {
  readonly idx: number;
  readonly def: ItemDef;
  readonly isGift: boolean;
  loc: Loc;
}

export interface ObstacleInstance {
  readonly def: ItemDef;
  readonly x: number;
  readonly y: number;
  readonly rot: Rot;
  readonly cells: readonly Cell[];
}

export function sameLoc(a: Loc, b: Loc): boolean {
  if (a.where !== b.where || a.rot !== b.rot) return false;
  return a.where === "tray" || (b.where === "board" && a.x === b.x && a.y === b.y);
}

/**
 * Pure puzzle state: board occupancy + where every item is. No history, no Phaser.
 * Mutations go through setLoc(); Session adds undo on top.
 */
export class Puzzle {
  readonly level: LevelData;
  readonly board: Board;
  readonly items: ItemInstance[];
  readonly obstacles: ObstacleInstance[];
  readonly initial: readonly Loc[];

  constructor(level: LevelData, catalog: Catalog) {
    this.level = level;
    const c = level.container;
    this.obstacles = (c.obstacles ?? []).map((o) => {
      const def = catalog.get(o.def);
      const rot = o.rot ?? NO_TURN;
      const cells = rotate(def.cells, rot).map(([x, y]) => [x + o.x, y + o.y] as Cell);
      return { def, x: o.x, y: o.y, rot, cells };
    });
    this.board = new Board(c.w, c.h, [...(c.blocked ?? []), ...this.obstacles.flatMap((o) => o.cells)]);

    const ids = level.gift ? [...level.items, level.gift] : [...level.items];
    this.items = ids.map((id, idx) => ({
      idx,
      def: catalog.get(id),
      isGift: Boolean(level.gift) && idx === ids.length - 1,
      loc: { where: "tray", rot: level.trayRot?.[idx] ?? NO_TURN },
    }));
    this.initial = this.items.map((it) => it.loc);
  }

  get(idx: number): ItemInstance {
    const it = this.items[idx];
    if (!it) throw new Error(`No item ${idx}`);
    return it;
  }

  cellsAt(idx: number, rot: Rot): Cell[] {
    return rotate(this.get(idx).def.cells, rot);
  }

  /** Can item `idx` stand at (x, y) with `rot`? Its own current cells count as free. */
  canPlace(idx: number, x: number, y: number, rot: Rot): boolean {
    const it = this.get(idx);
    if (it.def.noRotate && rot !== 0) return false;
    return this.board.fits(this.cellsAt(idx, rot), x, y, idx);
  }

  /** Move an item. Throws on an illegal board position (callers check canPlace first). */
  setLoc(idx: number, loc: Loc): void {
    const it = this.get(idx);
    if (loc.where === "board" && !this.canPlace(idx, loc.x, loc.y, loc.rot)) {
      throw new Error(`Item ${idx} (${it.def.id}) cannot stand at ${loc.x},${loc.y} rot ${loc.rot}`);
    }
    this.board.clear(idx);
    if (loc.where === "board") this.board.fill(this.cellsAt(idx, loc.rot), loc.x, loc.y, idx);
    it.loc = loc;
  }

  snapshot(): Loc[] {
    return this.items.map((it) => it.loc);
  }

  /** Restore all locations at once (tray first, so swaps never collide). */
  restore(locs: readonly Loc[]): void {
    if (locs.length !== this.items.length) throw new Error("Snapshot size mismatch");
    for (const it of this.items) {
      this.board.clear(it.idx);
      it.loc = { where: "tray", rot: it.loc.rot };
    }
    locs.forEach((loc, idx) => this.setLoc(idx, loc));
  }

  /** All required (non-gift) items are on the board. */
  isSolved(): boolean {
    return this.items.every((it) => it.isGift || it.loc.where === "board");
  }

  isGiftPlaced(): boolean {
    return this.items.some((it) => it.isGift && it.loc.where === "board");
  }

  requiredArea(): number {
    return this.items.reduce((s, it) => s + (it.isGift ? 0 : it.def.area), 0);
  }

  /** Index of the item covering cell (x, y), or -1. */
  itemAt(x: number, y: number): number {
    const v = this.board.get(x, y);
    return v >= 0 ? v : -1;
  }

  freeCount(): number {
    return this.board.freeCount();
  }
}

export { FREE };
