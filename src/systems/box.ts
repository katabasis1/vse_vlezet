import type { BoardLayout } from "../components/footprint";
import { ART, DRAW } from "../config/tuning";
import type { Cell } from "../core/shape";
import type { LevelLayout, Rect, Size } from "./layout";

/** The box in px: the board plus its cardboard frame. The lid covers exactly this. */
export function boxRect(b: BoardLayout, size: Size): Rect {
  const f = DRAW.frameCells * b.cellPx;
  return { x: b.originX - f, y: b.originY - f, w: size.w * b.cellPx + 2 * f, h: size.h * b.cellPx + 2 * f };
}

/** Where the frame art goes (a NineSlice): centre in px, size in texture px, scale = the item scale. It covers boxRect. */
export function framePose(b: BoardLayout, size: Size): Rect & { readonly scale: number } {
  const r = boxRect(b, size);
  const scale = b.cellPx / ART.sourceCellPx;
  return { x: r.x + r.w / 2, y: r.y + r.h / 2, w: r.w / scale, h: r.h / scale, scale };
}

/**
 * Where the floor tile goes (a TileSprite, docs/features/floor.md): from at or above-left of the screen corner to past
 * the far one, the tile at the item scale, and a tile corner on the board corner so the planks stay put against the box
 * on any screen. Size in px; `tile` = the texture in texture px.
 */
export function floorPose(screen: Size, b: BoardLayout, tile: Size): Rect & { readonly scale: number } {
  const scale = b.cellPx / ART.sourceCellPx;
  const x = b.originX - Math.ceil(b.originX / (tile.w * scale)) * tile.w * scale;
  const y = b.originY - Math.ceil(b.originY / (tile.h * scale)) * tile.h * scale;
  return { x, y, w: screen.w - x, h: screen.h - y, scale };
}

/** Lining squares in px, row by row, each half a seam in from its cell's sides: the stitched seam shows between them. */
export function liningRects(b: BoardLayout, size: Size): Rect[] {
  const c = b.cellPx;
  const s = DRAW.seamCells * c;
  const cells = Array.from({ length: size.w * size.h }, (_, i): Cell => [i % size.w, Math.floor(i / size.w)]);
  return cells.map(([x, y]) => ({ x: b.originX + x * c + s / 2, y: b.originY + y * c + s / 2, w: c - s, h: c - s }));
}

/** Whole board cells in px (blocked corners). */
export function cellRects(b: BoardLayout, cells: readonly Cell[]): Rect[] {
  const c = b.cellPx;
  return cells.map(([x, y]) => ({ x: b.originX + x * c, y: b.originY + y * c, w: c, h: c }));
}

/** One panel behind all the tray slots, px, DRAW.trayPadCells around them. */
export function trayPanel(l: LevelLayout): Rect {
  const { originX, originY, cellPx: c } = l.board;
  const pad = DRAW.trayPadCells;
  const left = Math.min(...l.slots.map((s) => s.x)) - pad;
  const top = Math.min(...l.slots.map((s) => s.y)) - pad;
  const right = Math.max(...l.slots.map((s) => s.x + s.w)) + pad;
  const bottom = Math.max(...l.slots.map((s) => s.y + s.h)) + pad;
  return { x: originX + left * c, y: originY + top * c, w: (right - left) * c, h: (bottom - top) * c };
}
