import { NEST } from "../config/tuning";
import { Board, FREE } from "./board";
import { WHOLE, type Catalog, type ItemDef, type Scale } from "./catalog";
import type { LevelData } from "./level";
import { depthOf, familyOf, heightOf, holds, isPacked, worldRot } from "./nest";
import { NO_TURN, rotate, turnBy, type Cell, type Rot } from "./shape";

/**
 * Where an item is. Inside another item (docs/features/nesting.md N3): `x`, `y`, `rot` on the host's inner grid, in
 * the host's own frame, so moving or turning the host never touches what lies in it.
 */
export type Loc =
  | { readonly where: "tray"; readonly rot: Rot }
  | { readonly where: "board"; readonly x: number; readonly y: number; readonly rot: Rot }
  | { readonly where: "inside"; readonly host: number; readonly x: number; readonly y: number; readonly rot: Rot };

/** A place on a grid: the board or a container's inner grid. */
export type Spot = Exclude<Loc, { readonly where: "tray" }>;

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

/** Occupancy of one grid and the size of its cells (N2). */
interface Grid {
  readonly cells: Board;
  readonly scale: Scale;
}

/** Text form of a place: equal places, equal keys. */
export function locKey(loc: Loc): string {
  if (loc.where === "tray") return `tray rot ${loc.rot}`;
  const on = `${loc.x},${loc.y} rot ${loc.rot}`;
  return loc.where === "board" ? on : `${on} in ${loc.host}`;
}

export function sameLoc(a: Loc, b: Loc): boolean {
  return locKey(a) === locKey(b);
}

/**
 * Pure puzzle state: occupancy of the board and of every container's inner grid, and where every item is.
 * No history, no Phaser. Mutations go through setLoc(); Session adds undo on top.
 */
export class Puzzle {
  readonly level: LevelData;
  readonly board: Board;
  readonly items: ItemInstance[];
  readonly obstacles: ObstacleInstance[];
  readonly initial: readonly Loc[];
  private readonly inners = new Map<number, Grid>();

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
    for (const { idx, def } of this.items) {
      if (def.inner) this.inners.set(idx, { cells: new Board(def.inner.w, def.inner.h, def.inner.walls), scale: def.inner.scale });
    }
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

  /** Occupancy of a container's inner grid (walls blocked); undefined for an item that holds nothing. */
  innerGrid(idx: number): Board | undefined {
    return this.inners.get(idx)?.cells;
  }

  /** Can item `idx` stand at (x, y) with `rot` on the board? */
  canPlace(idx: number, x: number, y: number, rot: Rot): boolean {
    return this.canPut(idx, { where: "board", x, y, rot });
  }

  /** Can item `idx` go to `to`, carrying what lies in it? Its own cells count as free (nesting.md N2–N8). */
  canPut(idx: number, to: Loc): boolean {
    return this.fitsGrid(idx, to) && this.staysUpright(idx, to);
  }

  /** Move an item with everything inside it. Throws on an illegal place (callers check canPut first). */
  setLoc(idx: number, loc: Loc): void {
    const it = this.get(idx);
    if (!this.canPut(idx, loc)) throw new Error(`Item ${idx} (${it.def.id}) cannot stand at ${locKey(loc)}`);
    this.vacate(idx);
    it.loc = loc;
    this.occupy(idx);
  }

  snapshot(): Loc[] {
    return this.items.map((it) => it.loc);
  }

  /** Restore all places at once. Snapshots come from legal states, so the order of the items does not matter. */
  restore(locs: readonly Loc[]): void {
    if (locs.length !== this.items.length) throw new Error("Snapshot size mismatch");
    for (const it of this.items) this.vacate(it.idx);
    this.items.forEach((it, idx) => (it.loc = locs[idx] ?? it.loc));
    for (const it of this.items) this.occupy(it.idx);
  }

  /** The turn of an item as seen on screen (N8). */
  worldRot(idx: number): Rot {
    return worldRot(this.snapshot(), idx);
  }

  /** On the board, or inside a host that is packed (N10). */
  isPacked(idx: number): boolean {
    return isPacked(this.snapshot(), idx);
  }

  /** All required (non-gift) items are packed. */
  isSolved(): boolean {
    return this.items.every((it) => it.isGift || this.isPacked(it.idx));
  }

  isGiftPlaced(): boolean {
    return this.items.some((it) => it.isGift && this.isPacked(it.idx));
  }

  /** Index of the item covering board cell (x, y), or -1. */
  itemAt(x: number, y: number): number {
    const v = this.board.get(x, y);
    return v >= 0 ? v : -1;
  }

  freeCount(): number {
    return this.board.freeCount();
  }

  private gridOf(spot: Spot): Grid | undefined {
    return spot.where === "board" ? { cells: this.board, scale: WHOLE } : this.inners.get(spot.host);
  }

  /** On a grid of its own scale (N2), never into itself or what it holds (N7), not too deep (N6), on free cells (N4). */
  private fitsGrid(idx: number, to: Loc): boolean {
    if (to.where === "tray") return true;
    const grid = this.gridOf(to);
    if (grid?.scale !== this.get(idx).def.scale || !this.mayEnter(idx, to)) return false;
    return grid.cells.fits(this.cellsAt(idx, to.rot), to.x, to.y, idx);
  }

  private mayEnter(idx: number, to: Spot): boolean {
    if (to.where === "board") return true;
    const locs = this.snapshot();
    return !holds(locs, idx, to.host) && depthOf(locs, to.host) + 1 + heightOf(locs, idx) <= NEST.maxDepth;
  }

  /** Every this-side-up item that moves along keeps a world turn of 0 (N8). */
  private staysUpright(idx: number, to: Loc): boolean {
    const locs = this.snapshot();
    const world = to.where === "inside" ? turnBy(to.rot, worldRot(locs, to.host)) : to.rot;
    const by = world - worldRot(locs, idx);
    return familyOf(locs, idx).every((i) => !this.get(i).def.noRotate || turnBy(worldRot(locs, i), by) === 0);
  }

  private vacate(idx: number): void {
    const loc = this.get(idx).loc;
    if (loc.where !== "tray") this.gridOf(loc)?.cells.clear(idx);
  }

  private occupy(idx: number): void {
    const loc = this.get(idx).loc;
    if (loc.where !== "tray") this.gridOf(loc)?.cells.fill(this.cellsAt(idx, loc.rot), loc.x, loc.y, idx);
  }
}

export { FREE };
