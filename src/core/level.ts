import { LEVEL } from "../config/tuning";
import type { Catalog } from "./catalog";
import { locKey, Puzzle, type Spot } from "./puzzle";
import { NO_TURN, type Cell, type Rot } from "./shape";

/** Level file format, schema 1. See docs/GDD.md §5. Parsed once by parseChapter(); inside the game it is trusted. */
export interface LevelPlacement {
  /** Instance index: items in order, then the gift (if any). */
  i: number;
  x: number;
  y: number;
  rot: Rot;
  /** Instance index of the host it lies in, on the host's inner grid (docs/features/nesting.md N13); absent: board. */
  in?: number;
}

/** Where a solution placement puts its item. */
export function spotOf(p: LevelPlacement): Spot {
  return p.in === undefined ? { where: "board", x: p.x, y: p.y, rot: p.rot } : { where: "inside", host: p.in, x: p.x, y: p.y, rot: p.rot };
}

export interface ObstacleData {
  def: string;
  x: number;
  y: number;
  rot?: Rot;
}

export const CONTAINER_KINDS = ["box", "suitcase"] as const;
export type ContainerKind = (typeof CONTAINER_KINDS)[number];

export interface ContainerData {
  kind: ContainerKind;
  w: number;
  h: number;
  blocked?: readonly Cell[];
  obstacles?: readonly ObstacleData[];
}

export interface LevelMeta {
  teaches?: string;
  story?: string;
}

export interface LevelData {
  id: string;
  container: ContainerData;
  items: readonly string[];
  trayRot?: readonly Rot[];
  gift?: string | null;
  solution?: readonly LevelPlacement[];
  meta?: LevelMeta;
}

export interface ChapterData {
  schema: 1;
  id: string;
  client: string;
  levels: readonly LevelData[];
}

/** Every problem found in a chapter file, with a JSON path. Thrown by parseChapter(). */
export class LevelDataError extends Error {
  readonly problems: string[];
  constructor(problems: string[]) {
    super(`Level data: ${problems.length} problem(s)\n- ${problems.join("\n- ")}`);
    this.name = "LevelDataError";
    this.problems = problems;
  }
}

/** The boundary: untrusted JSON in, typed chapter out, or LevelDataError listing every problem. */
export function parseChapter(raw: unknown, catalog: Catalog): ChapterData {
  const out: string[] = [];
  const chapter = readChapter(raw, { catalog, out });
  if (out.length > 0 || chapter === undefined) throw new LevelDataError(out);
  return chapter;
}

/* ---------- readers: each returns a typed value and reports into ctx.out. Invalid parts become undefined/NaN; nothing invalid escapes, parseChapter throws. ---------- */

interface Ctx {
  readonly catalog: Catalog;
  /** The only writer of problems. */
  readonly out: string[];
}
type Obj = Record<string, unknown>;

const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const isInt = (v: unknown): v is number => Number.isInteger(v);
const isRot = (v: unknown): v is Rot => isInt(v) && v >= 0 && v <= 3;
const isKind = (v: unknown): v is ContainerKind => CONTAINER_KINDS.some((k) => k === v);
const isCellPair = (v: unknown): v is [number, number] => Array.isArray(v) && v.length === 2 && v.every(isInt);

function report(ctx: Ctx, at: string, what: string): void {
  ctx.out.push(`${at}: ${what}`);
}

function readString(v: unknown, at: string, ctx: Ctx): string {
  if (typeof v === "string" && v.length > 0) return v;
  report(ctx, at, "expected a non-empty string");
  return "";
}

function readInt(v: unknown, at: string, ctx: Ctx): number {
  if (isInt(v)) return v;
  report(ctx, at, "expected an integer");
  return Number.NaN;
}

function readRot(v: unknown, at: string, ctx: Ctx): Rot {
  if (isRot(v)) return v;
  report(ctx, at, "expected 0..3");
  return NO_TURN;
}

function readChapter(raw: unknown, ctx: Ctx): ChapterData | undefined {
  if (!isObj(raw)) {
    report(ctx, "chapter", "expected an object");
    return undefined;
  }
  const id = readString(raw.id, "chapter.id", ctx);
  const at = id || "chapter";
  if (raw.schema !== 1) report(ctx, `${at}.schema`, "expected 1");
  const client = readString(raw.client, `${at}.client`, ctx);
  return { schema: 1, id, client, levels: readLevels(raw.levels, `${at}.levels`, ctx) };
}

function readLevels(v: unknown, at: string, ctx: Ctx): LevelData[] {
  if (!Array.isArray(v) || v.length === 0) {
    report(ctx, at, "expected a non-empty array");
    return [];
  }
  const seen = new Set<string>();
  return v.flatMap((raw: unknown, k) => {
    const level = readLevel(raw, `${at}[${k}]`, ctx);
    if (level === undefined) return [];
    if (seen.has(level.id)) report(ctx, `${at}[${k}].id`, `duplicate "${level.id}"`);
    if (level.id) seen.add(level.id);
    return [level];
  });
}

function readLevel(raw: unknown, at: string, ctx: Ctx): LevelData | undefined {
  if (!isObj(raw)) {
    report(ctx, at, "expected an object");
    return undefined;
  }
  const before = ctx.out.length;
  const id = readString(raw.id, `${at}.id`, ctx);
  const container = readContainer(raw.container, `${at}.container`, ctx);
  const items = readItemIds(raw.items, `${at}.items`, ctx);
  const gift = readGift(raw.gift, `${at}.gift`, ctx);
  const count = items.length + (gift ? 1 : 0);
  if (container === undefined) return undefined;
  const level: LevelData = {
    id,
    container,
    items,
    trayRot: readTrayRot(raw.trayRot, `${at}.trayRot`, [...items, ...(gift ? [gift] : [])], ctx),
    gift,
    solution: readSolution(raw.solution, `${at}.solution`, count, ctx),
    meta: readMeta(raw.meta, `${at}.meta`, ctx),
  };
  // Board checks need a well-formed level; on shallow problems they would only add noise.
  if (ctx.out.length === before) checkOnBoard(level, at, ctx);
  return level;
}

/* ---------- container ---------- */

interface Area {
  readonly w: number;
  readonly h: number;
  readonly taken: Set<string>;
}

function readContainer(raw: unknown, at: string, ctx: Ctx): ContainerData | undefined {
  if (!isObj(raw)) {
    report(ctx, at, "expected an object");
    return undefined;
  }
  if (!isKind(raw.kind)) report(ctx, `${at}.kind`, `expected ${CONTAINER_KINDS.join(" | ")}`);
  const area: Area = { w: readSide(raw.w, `${at}.w`, ctx), h: readSide(raw.h, `${at}.h`, ctx), taken: new Set() };
  return {
    kind: isKind(raw.kind) ? raw.kind : "box",
    w: area.w,
    h: area.h,
    blocked: readBlocked(raw.blocked, `${at}.blocked`, area, ctx),
    obstacles: readObstacles(raw.obstacles, `${at}.obstacles`, area, ctx),
  };
}

function readSide(v: unknown, at: string, ctx: Ctx): number {
  if (isInt(v) && v >= 1 && v <= LEVEL.maxSide) return v;
  report(ctx, at, `expected an integer 1..${LEVEL.maxSide}`);
  return Number.NaN;
}

/** Marks a cell as used by a blocked cell or an obstacle; reports cells outside or used twice. */
function claim([x, y]: Cell, at: string, area: Area, ctx: Ctx): void {
  const key = `${x},${y}`;
  if (x < 0 || y < 0 || x >= area.w || y >= area.h) report(ctx, at, `cell ${key} is outside ${area.w}×${area.h}`);
  else if (area.taken.has(key)) report(ctx, at, `cell ${key} is already taken`);
  area.taken.add(key);
}

function readBlocked(v: unknown, at: string, area: Area, ctx: Ctx): Cell[] | undefined {
  if (v === undefined) return undefined;
  if (!Array.isArray(v)) {
    report(ctx, at, "expected an array of [x, y]");
    return [];
  }
  return v.flatMap((c: unknown, k): Cell[] => {
    if (!isCellPair(c)) {
      report(ctx, `${at}[${k}]`, "expected [x, y] integers");
      return [];
    }
    const cell: Cell = [c[0], c[1]];
    claim(cell, `${at}[${k}]`, area, ctx);
    return [cell];
  });
}

function readObstacles(v: unknown, at: string, area: Area, ctx: Ctx): ObstacleData[] | undefined {
  if (v === undefined) return undefined;
  if (!Array.isArray(v)) {
    report(ctx, at, "expected an array");
    return [];
  }
  return v.flatMap((raw: unknown, k) => readObstacle(raw, `${at}[${k}]`, area, ctx));
}

function readObstacle(raw: unknown, at: string, area: Area, ctx: Ctx): ObstacleData[] {
  if (!isObj(raw)) {
    report(ctx, at, "expected an object");
    return [];
  }
  const before = ctx.out.length;
  const def = readItemId(raw.def, `${at}.def`, ctx);
  const o = { def, x: readInt(raw.x, `${at}.x`, ctx), y: readInt(raw.y, `${at}.y`, ctx), rot: readRot(raw.rot ?? NO_TURN, `${at}.rot`, ctx) };
  if (ctx.out.length > before) return [];
  for (const [cx, cy] of rotatedCells(ctx.catalog, def, o.rot)) claim([cx + o.x, cy + o.y], at, area, ctx);
  return [o];
}

function rotatedCells(catalog: Catalog, id: string, rot: Rot): readonly Cell[] {
  return new Puzzle({ id: "", container: { kind: "box", w: 1, h: 1 }, items: [id] }, catalog).cellsAt(0, rot);
}

/* ---------- items ---------- */

function readItemId(v: unknown, at: string, ctx: Ctx): string {
  if (typeof v === "string" && ctx.catalog.has(v)) return v;
  report(ctx, at, `unknown item ${JSON.stringify(v)}`);
  return "";
}

function readItemIds(v: unknown, at: string, ctx: Ctx): string[] {
  if (!Array.isArray(v) || v.length === 0) {
    report(ctx, at, "expected a non-empty array of item ids");
    return [];
  }
  return v.map((id: unknown, k) => readItemId(id, `${at}[${k}]`, ctx));
}

function readGift(v: unknown, at: string, ctx: Ctx): string | null {
  return v === undefined || v === null ? null : readItemId(v, at, ctx) || null;
}

/** Tray rotations, one per instance (items, then the gift). A this-side-up item cannot start rotated. */
function readTrayRot(v: unknown, at: string, ids: readonly string[], ctx: Ctx): Rot[] | undefined {
  if (v === undefined) return undefined;
  if (!Array.isArray(v)) {
    report(ctx, at, "expected an array");
    return [];
  }
  if (v.length > ids.length) report(ctx, at, `${v.length} values for ${ids.length} items`);
  return v.map((r: unknown, k) => {
    const rot = readRot(r, `${at}[${k}]`, ctx);
    const id = ids[k];
    if (rot !== 0 && id && ctx.catalog.has(id) && ctx.catalog.get(id).noRotate) report(ctx, `${at}[${k}]`, `"${id}" cannot be rotated`);
    return rot;
  });
}

/* ---------- solution ---------- */

function readSolution(v: unknown, at: string, count: number, ctx: Ctx): LevelPlacement[] {
  if (!Array.isArray(v)) {
    report(ctx, at, "expected an array of placements");
    return [];
  }
  const placed = new Set<number>();
  const solution = v.flatMap((raw: unknown, k) => {
    const p = readPlacement(raw, `${at}[${k}]`, count, ctx);
    if (p && placed.has(p.i)) report(ctx, `${at}[${k}]`, `item ${p.i} is placed twice`);
    if (p) placed.add(p.i);
    return p ? [p] : [];
  });
  Array.from({ length: count }, (_, i) => i)
    .filter((i) => !placed.has(i))
    .forEach((i) => report(ctx, at, `item ${i} is not placed`));
  return solution;
}

function readPlacement(raw: unknown, at: string, count: number, ctx: Ctx): LevelPlacement | undefined {
  if (!isObj(raw)) {
    report(ctx, at, "expected an object");
    return undefined;
  }
  const before = ctx.out.length;
  const p: LevelPlacement = { i: readIndex(raw.i, `${at}.i`, count, ctx), x: readInt(raw.x, `${at}.x`, ctx), y: readInt(raw.y, `${at}.y`, ctx), rot: readRot(raw.rot, `${at}.rot`, ctx) };
  if (raw.in !== undefined) p.in = readIndex(raw.in, `${at}.in`, count, ctx);
  return ctx.out.length === before ? p : undefined;
}

/** An item number: an integer 0..count-1. */
function readIndex(v: unknown, at: string, count: number, ctx: Ctx): number {
  const i = readInt(v, at, ctx);
  if (i < 0 || i >= count) report(ctx, at, `no item ${i}`);
  return i;
}

/* ---------- meta ---------- */

function readMeta(v: unknown, at: string, ctx: Ctx): LevelMeta | undefined {
  if (v === undefined) return undefined;
  if (!isObj(v)) {
    report(ctx, at, "expected an object");
    return undefined;
  }
  return { teaches: readOptString(v.teaches, `${at}.teaches`, ctx), story: readOptString(v.story, `${at}.story`, ctx) };
}

function readOptString(v: unknown, at: string, ctx: Ctx): string | undefined {
  if (v === undefined || typeof v === "string") return v;
  report(ctx, at, "expected a string");
  return undefined;
}

/* ---------- board checks (only on a well-formed level) ---------- */

function checkOnBoard(level: LevelData, at: string, ctx: Ctx): void {
  const puzzle = new Puzzle(level, ctx.catalog);
  const solution = level.solution ?? [];
  const slack = puzzle.board.usableCount() - boardArea(puzzle, solution);
  if (slack < 0 || slack > LEVEL.maxSlackCells) report(ctx, at, `${slack} free cells left without the gift, allowed 0..${LEVEL.maxSlackCells}`);
  hostsFirst(solution, `${at}.solution`, ctx).forEach(({ p, k }) => {
    const to = spotOf(p);
    if (puzzle.canPut(p.i, to)) puzzle.setLoc(p.i, to);
    else report(ctx, `${at}.solution[${k}]`, `"${puzzle.get(p.i).def.id}" cannot stand at ${locKey(to)}`);
  });
}

/** Board cells the required items take in the solution: what lies inside a host takes none (nesting.md N13). */
function boardArea(puzzle: Puzzle, solution: readonly LevelPlacement[]): number {
  const inside = new Set(solution.flatMap((p) => (p.in === undefined ? [] : [p.i])));
  return puzzle.items.reduce((sum, it) => sum + (it.isGift || inside.has(it.idx) ? 0 : it.def.area), 0);
}

/** Placements with every host before what lies in it; placements in a loop of hosts are reported and left out. */
function hostsFirst(solution: readonly LevelPlacement[], at: string, ctx: Ctx): { p: LevelPlacement; k: number }[] {
  const order: { p: LevelPlacement; k: number }[] = [];
  let left = solution.map((p, k) => ({ p, k }));
  for (;;) {
    const ready = left.filter(({ p }) => p.in === undefined || order.some((o) => o.p.i === p.in));
    if (ready.length === 0) break;
    order.push(...ready);
    left = left.filter((e) => !ready.includes(e));
  }
  for (const { k } of left) report(ctx, `${at}[${k}]`, "lies in a loop of hosts");
  return order;
}
