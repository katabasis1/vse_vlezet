import type { BoardLayout, Point } from "../components/footprint";
import { INPUT, TRAY } from "../config/tuning";
import type { Puzzle } from "../core/puzzle";
import { bounds } from "../core/shape";

/** Width and height in cells. */
export interface Size {
  readonly w: number;
  readonly h: number;
}

/** Top-left and size; in cells or in px, as each function says. */
export interface Rect extends Point, Size {}

/** Where the tray goes: under the board (portrait) or right of it (landscape). docs/features/adaptive-layout.md §2. */
export type TraySide = "below" | "right";

export interface LevelLayout {
  readonly board: BoardLayout;
  /** Top-left of each item's tray slot, board cells (below or right of the board). Fixed while the screen is: the tray never reshuffles. */
  readonly slots: readonly Rect[];
  readonly tray: TraySide;
  /**
   * Tray items are drawn at this share of the board's size, TRAY.minScale…1: 1 unless a full-size tray would make the
   * cell smaller than INPUT.minCellCssPx (adaptive-layout §2). Slots are already this size; a lifted item grows to 1.
   */
  readonly trayScale: number;
}

/** Wider than tall = landscape, the tray goes right; tall or square = portrait, below. */
export function traySideOf(play: Size): TraySide {
  return play.w > play.h ? "right" : "below";
}

/** Over the tray = the frame's centre (board cells) past the board's edge on the tray side. The drop and the ghost both ask this. */
export function overTray(side: TraySide, board: Size, centre: Point): boolean {
  return side === "below" ? centre.y > board.h : centre.x > board.w;
}

/** A rotatable item gets a square slot, so turning it in the tray moves nothing around it. */
export function slotSize(bounds: Size, noRotate: boolean): Size {
  if (noRotate) return bounds;
  const side = Math.max(bounds.w, bounds.h);
  return { w: side, h: side };
}

/** Where the item frame sits in its slot: in the middle. */
export function trayFrame(slot: Point, slotSz: Size, frame: Size): Point {
  return { x: slot.x + (slotSz.w - frame.w) / 2, y: slot.y + (slotSz.h - frame.h) / 2 };
}

/**
 * Below: slots in rows under the board, left to right, a row no wider than `rowMax` (unless one slot is), rows centred
 * on the board. Right: the same turned on its side, columns right of the board, top to bottom. `rowMax` defaults to the
 * board's side the tray lines up with; levelLayout tries wider ones. At `scale` < 1 the slots and the gaps between them
 * shrink; the gap to the board does not.
 */
export function traySlots(
  sizes: readonly Size[],
  boardW: number,
  boardH: number,
  side: TraySide,
  rowMax = side === "below" ? boardW : boardH,
  scale = 1,
): Rect[] {
  const scaled = sizes.map((s) => atScale(s, scale));
  const gap = slotGap(scale);
  if (side === "right") return traySlotsBelow(scaled.map(flip), boardH, boardW, rowMax, gap).map((r) => ({ x: r.y, y: r.x, ...flip(r) }));
  return traySlotsBelow(scaled, boardW, boardH, rowMax, gap);
}

/** w ↔ h (and x ↔ y for a slot): the landscape tray is the portrait one on its side. */
function flip(s: Size): Size {
  return { w: s.h, h: s.w };
}

function traySlotsBelow(sizes: readonly Size[], boardW: number, boardH: number, rowMax: number, gap: number): Rect[] {
  const rows = toRows(sizes, rowMax, gap);
  const out: Rect[] = [];
  let y = boardH + TRAY.gapCells;
  for (const row of rows) {
    let x = (boardW - rowWidth(row, gap)) / 2;
    for (const s of row) {
      out.push({ x, y, w: s.w, h: s.h });
      x += s.w + gap;
    }
    y += Math.max(...row.map((s) => s.h)) + gap;
  }
  return out;
}

function toRows(sizes: readonly Size[], maxW: number, gap: number): Size[][] {
  const rows: Size[][] = [];
  for (const s of sizes) {
    const last = rows.at(-1);
    if (last && rowWidth([...last, s], gap) <= maxW) last.push(s);
    else rows.push([s]);
  }
  return rows;
}

function rowWidth(row: readonly Size[], gap: number): number {
  return runLength(row.map((s) => s.w), gap);
}

/** Slot lengths one after another, gaps between them. */
function runLength(lengths: readonly number[], gap: number): number {
  return lengths.reduce((sum, n) => sum + n, 0) + gap * (lengths.length - 1);
}

/** Every row limit that can change where the rows break: the length of each run of slots one after another. */
function runLengths(lengths: readonly number[], gap: number): number[] {
  return lengths.flatMap((_, i) => lengths.slice(i).map((_, k) => runLength(lengths.slice(i, i + k + 1), gap)));
}

/**
 * Largest cell that fits board + tray with margins into `view` (screen px, e.g. the play area between the buttons);
 * the whole picture centred in it, so the board is centred across the tray's direction. The tray's rows may be wider
 * than the board when that gives a larger cell (docs/features/adaptive-layout.md §2); on a tie the narrower tray wins.
 * The tray is full size if that gives a cell of INPUT.minCellCssPx, else the largest of trayScales() that does, else
 * the smallest one.
 */
export function levelLayout(view: Rect, board: Size, slotSizes: readonly Size[], side: TraySide): LevelLayout {
  const tries = trayScales().map((scale) => bestRows(view, board, slotSizes, side, scale));
  const fits = tries.find((l) => l.board.cellPx >= INPUT.minCellCssPx);
  if (fits) return fits;
  const smallest = tries.at(-1);
  if (!smallest) throw new Error("no tray scale to try");
  return smallest;
}

/** 1, then down by TRAY.scaleStep to TRAY.minScale; rounded to hundredths, so 0.75 is 0.75. */
export function trayScales(): number[] {
  const steps = Math.round((1 - TRAY.minScale) / TRAY.scaleStep);
  return Array.from({ length: steps + 1 }, (_, i) => Math.round((1 - i * TRAY.scaleStep) * 100) / 100);
}

/** A slot in a tray at `scale`. */
function atScale(s: Size, scale: number): Size {
  return { w: s.w * scale, h: s.h * scale };
}

/** Gap between slots in a tray at `scale` (the gap to the board stays TRAY.gapCells). */
function slotGap(scale: number): number {
  return TRAY.gapCells * scale;
}

/** At one tray scale: the row limit with the largest cell. */
function bestRows(view: Rect, board: Size, slotSizes: readonly Size[], side: TraySide, scale: number): LevelLayout {
  const along = side === "below" ? board.w : board.h;
  const lengths = slotSizes.map((s) => atScale(s, scale)).map((s) => (side === "below" ? s.w : s.h));
  return [along, ...runLengths(lengths, slotGap(scale))]
    .map((rowMax) => layoutWith(view, board, traySlots(slotSizes, board.w, board.h, side, rowMax, scale), side, scale))
    .reduce((best, l) => (l.board.cellPx > best.board.cellPx ? l : best));
}

/** Board and these tray slots, centred in `view` with the largest cell that fits. */
function layoutWith(view: Rect, board: Size, slots: readonly Rect[], side: TraySide, trayScale: number): LevelLayout {
  const minX = Math.min(0, ...slots.map((s) => s.x));
  const minY = Math.min(0, ...slots.map((s) => s.y));
  const width = Math.max(board.w, ...slots.map((s) => s.x + s.w)) - minX;
  const height = Math.max(board.h, ...slots.map((s) => s.y + s.h)) - minY;
  const m = 2 * TRAY.marginCells;
  const cellPx = Math.min(view.w / (width + m), view.h / (height + m));
  return {
    board: {
      originX: view.x + (view.w - width * cellPx) / 2 - minX * cellPx,
      originY: view.y + (view.h - height * cellPx) / 2 - minY * cellPx,
      cellPx,
    },
    slots,
    tray: side,
    trayScale,
  };
}

/** A puzzle's layout: one slot per item, square when it can turn. What the scene and the level sheets use. */
export function puzzleLayout(view: Rect, puzzle: Puzzle, side: TraySide): LevelLayout {
  return levelLayout(view, puzzle.board, puzzle.items.map((it) => slotSize(bounds(it.def.cells), it.def.noRotate)), side);
}
