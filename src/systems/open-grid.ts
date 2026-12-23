import type { BoardLayout, Point } from "../components/footprint";
import { INPUT, NESTUI } from "../config/tuning";
import type { Puzzle } from "../core/puzzle";
import type { Cell, Rot } from "../core/shape";
import type { Rect, Size } from "./layout";

/**
 * Where an open bag's inner grid is drawn (docs/features/nest-ui.md U7): over the board, in the bag's turn on screen
 * (worldRot). Screen cells count right and down on screen; inner cells count in the bag's own frame, as Loc does.
 */
export interface OpenGrid {
  /** Top-left of screen cell (0, 0) and the cell size, px: toCells / toPx work on it as on the board. */
  readonly layout: BoardLayout;
  /** Size in screen cells: the inner frame, swapped by a quarter turn. */
  readonly size: Size;
  /** The inner grid's frame in the bag's own frame. */
  readonly inner: Size;
  /** The bag's turn on screen. */
  readonly rot: Rot;
}

export interface OpenGridTuning {
  readonly viewShare: number;
  readonly maxCellScale: number;
  readonly minCellPx: number;
}

export const OPEN_GRID: OpenGridTuning = {
  viewShare: NESTUI.viewShare,
  maxCellScale: NESTUI.maxCellScale,
  minCellPx: INPUT.minCellCssPx,
};

/**
 * The grid in the middle of the board (`board` px, `boardSize` cells). Its cell is the largest that fits the grid in
 * viewShare of the board, at most maxCellScale board cells, at least minCellPx: a finger beats the fit.
 */
export function openGrid(board: BoardLayout, boardSize: Size, frame: Size, rot: Rot, tuning: OpenGridTuning = OPEN_GRID): OpenGrid {
  const inner = { w: frame.w, h: frame.h };
  const size = rot % 2 === 0 ? inner : { w: inner.h, h: inner.w };
  const fit = Math.min((boardSize.w * board.cellPx) / size.w, (boardSize.h * board.cellPx) / size.h) * tuning.viewShare;
  const cellPx = Math.max(tuning.minCellPx, Math.min(fit, board.cellPx * tuning.maxCellScale));
  const midX = board.originX + (boardSize.w * board.cellPx) / 2;
  const midY = board.originY + (boardSize.h * board.cellPx) / 2;
  return { layout: { originX: midX - (size.w * cellPx) / 2, originY: midY - (size.h * cellPx) / 2, cellPx }, size, inner, rot };
}

/** The open grid of item `idx` over the level's board, or undefined when it holds nothing. */
export function openGridOf(puzzle: Puzzle, idx: number, board: BoardLayout, tuning: OpenGridTuning = OPEN_GRID): OpenGrid | undefined {
  const inner = puzzle.get(idx).def.inner;
  return inner && openGrid(board, puzzle.board, inner, puzzle.worldRot(idx), tuning);
}

/** Inner cell → screen cell. */
export function screenCell(g: OpenGrid, cell: Cell): Cell {
  return turnIn(g.inner, g.rot, cell);
}

/** Screen cell → inner cell. */
export function innerCell(g: OpenGrid, cell: Cell): Cell {
  return turnIn(g.size, (4 - g.rot) % 4, cell);
}

/** Top-left inner cell of a frame drawn on screen (screen cells): where its item lies inside (Loc x, y). */
export function innerFrame(g: OpenGrid, frame: Rect): Point {
  const [ax, ay] = innerCell(g, [frame.x, frame.y]);
  const [bx, by] = innerCell(g, [frame.x + frame.w - 1, frame.y + frame.h - 1]);
  return { x: Math.min(ax, bx), y: Math.min(ay, by) };
}

/** A cell of a frame `size`, turned with the frame `turns` quarters clockwise. */
function turnIn(size: Size, turns: number, cell: Cell): Cell {
  let [x, y] = cell;
  let h = size.h;
  let w = size.w;
  for (let i = 0; i < turns; i++) {
    [x, y] = [h - 1 - y, x];
    [w, h] = [h, w];
  }
  return [x, y];
}
