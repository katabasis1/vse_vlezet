import type Phaser from "phaser";
import type { BoardLayout, Point } from "../components/footprint";
import { COLORS, DRAW, NESTUI, type WellLook } from "../config/tuning";
import type { Cell } from "../core/shape";
import { cellRects, liningRects } from "../systems/box";
import type { Rect } from "../systems/layout";
import { type OpenGrid, screenCell } from "../systems/open-grid";
import { dimK, gridRect, type Motion, motion, moved, openK } from "../systems/open-view";
import type { OpenBag } from "../systems/opened";
import { type TurnShown, turnNow } from "../systems/turn-button";
import { edgeShade, fadeOut, type Shade, WELL, type Well, wellOf, wellShadow } from "../systems/well";
import { DEPTH } from "./draw";

/** Where a thing of an open bag is drawn now: its place when open, moved with the grid, and the grid's scale now. */
export interface Placed extends Point {
  readonly scale: number;
}

/**
 * One open bag over the board (docs/features/nest-ui.md U7, docs/vfx/bag-open): the dim over the board and its frame,
 * and the bag's inner grid, lining and seams, grown from the bag's picture (systems/open-view). The items lying in the bag
 * are their own ItemViews: the scene draws them at `depth` and moves them with `place`. The grid sits in a well of the
 * bag's material with its trim and shadow (systems/well), all drawn in one Graphics, so it grows as one piece.
 */
export class OpenView {
  /** The grid this view is drawn for: a new turn of the bag needs a new view. */
  readonly key: string;
  private readonly dim: Phaser.GameObjects.Graphics;
  private readonly grid: Phaser.GameObjects.Graphics;
  /** The open grid on screen, px. */
  private readonly to: Rect;
  private now: Motion;
  /** Board cell, px: the turn button is sized in board cells. */
  private readonly cellPx: number;
  /** The layer's bottom (its dim) this frame: its items lie at depth + LAYER.items + rank. */
  depth: number = DEPTH.open;
  /** "Cannot turn" (U10, U11): the grid with all on it, the turn button too, shakes this far sideways, px; the dim stays. */
  shakeX = 0;
  /** How far through that shake, 0…1 (the scene tweens it). */
  shakeP = 0;

  constructor(scene: Phaser.Scene, board: BoardLayout, dim: Dim, g: OpenGrid, walls: readonly Cell[], look: WellLook) {
    this.key = gridKey(g);
    this.cellPx = board.cellPx;
    this.dim = scene.add.graphics();
    drawDim(this.dim, dim, DRAW.cornerCells * board.cellPx);
    this.to = gridRect(g);
    this.now = { x: this.to.x + this.to.w / 2, y: this.to.y + this.to.h / 2, scale: 1 };
    this.grid = scene.add.graphics().setPosition(this.now.x, this.now.y);
    const local = { originX: -this.to.w / 2, originY: -this.to.h / 2, cellPx: g.layout.cellPx };
    const well = wellOf({ x: local.originX, y: local.originY, w: this.to.w, h: this.to.h }, board.cellPx);
    drawWell(this.grid, well, board.cellPx, look);
    drawGrid(this.grid, local, g, walls);
    drawCavity(this.grid, well, g.layout.cellPx, board.cellPx);
  }

  /** `bag` as Opened says this frame; `from`: the bag's picture, px; `depth`: the layer's bottom (dim). */
  render(bag: OpenBag, from: Rect, depth: number): void {
    this.depth = depth;
    const m = motion(from, this.to, openK(bag));
    this.now = { ...m, x: m.x + this.shakeX };
    this.dim.setAlpha(dimK(bag.t)).setDepth(depth);
    this.grid.setPosition(this.now.x, this.now.y).setScale(this.now.scale).setDepth(depth + LAYER.grid);
  }

  /** A point of the open grid (as it is when open, px) where it is drawn now, with the grid's scale now. */
  place(p: Point): Placed {
    return { ...moved(this.now, this.to, p), scale: this.now.scale };
  }

  /** The turn button of `bag` this frame, moved and scaled with the grid (systems/turn-button). */
  turn(bag: OpenBag): TurnShown {
    return turnNow(bag, this.now, this.to, this.cellPx);
  }

  destroy(): void {
    this.dim.destroy();
    this.grid.destroy();
  }
}

/** What the dim covers: the box (board and frame), px, and how far its soft edge spreads out of it (dimEdge). */
export interface Dim {
  readonly box: Rect;
  readonly edge: number;
}

/** Depths inside a layer, over its dim: the grid, the ghost on it, the turn button, then its items by rank (src/view/draw.ts DEPTH.layer). */
export const LAYER = { grid: 1, ghost: 2, button: 3, items: 10 } as const;

/** The same grid: size and turn on screen, cell and corner px. */
export function gridKey(g: OpenGrid): string {
  const { originX, originY, cellPx } = g.layout;
  return `${g.rot}|${g.size.w}x${g.size.h}|${originX},${originY},${cellPx}`;
}

/** Seams under, the lining of every open cell, walls in the box colour: the board's look (BoardView). */
function drawGrid(gr: Phaser.GameObjects.Graphics, l: BoardLayout, g: OpenGrid, walls: readonly Cell[]): void {
  const c = l.cellPx;
  gr.fillStyle(COLORS.seam, 1).fillRect(l.originX, l.originY, g.size.w * c, g.size.h * c);
  gr.fillStyle(COLORS.lining, 1);
  liningRects(l, g.size).forEach((r) => gr.fillRect(r.x, r.y, r.w, r.h));
  gr.fillStyle(COLORS.box, 1);
  cellRects(l, walls.map((w) => screenCell(g, w))).forEach((r) => gr.fillRect(r.x, r.y, r.w, r.h));
}

/**
 * Under the grid: the well's shadow, the trim (the whole outside, so its round corners stay round), the bag's material
 * below the trim, the dark rim along the cells (docs/vfx/bag-open «Колодец сумки», «Тень колодца»).
 */
function drawWell(gr: Phaser.GameObjects.Graphics, w: Well, cellPx: number, look: WellLook): void {
  const { outer: o, trim: t, corner: r } = w;
  fillShades(gr, wellShadow(w, cellPx), COLORS.outline);
  gr.fillStyle(look.trim, 1).fillRoundedRect(o.x, o.y, o.w, o.h, r);
  gr.fillStyle(look.wall, 1).fillRoundedRect(o.x, t.y + t.h, o.w, o.h - t.h, { tl: 0, tr: 0, bl: r, br: r });
  gr.lineStyle(DRAW.outlineCells * cellPx, COLORS.outline, NESTUI.cellShadeAlpha).lineBetween(o.x, t.y + t.h, o.x + o.w, t.y + t.h);
  fillShades(gr, fadeOut(w.cavity, NESTUI.wellRim * cellPx, NESTUI.wellRimAlpha, WELL.steps), look.deep);
}

/** Over the grid: the shade of the top and left walls on the cells, the outlines of the cells and of the well. */
function drawCavity(gr: Phaser.GameObjects.Graphics, w: Well, gridCellPx: number, cellPx: number): void {
  const { outer: o, cavity: c } = w;
  fillShades(gr, edgeShade(c, NESTUI.cellShade * gridCellPx, NESTUI.cellShadeAlpha, WELL.steps), COLORS.outline);
  gr.lineStyle(DRAW.outlineCells * cellPx, COLORS.outline, 1).strokeRect(c.x, c.y, c.w, c.h);
  gr.strokeRoundedRect(o.x, o.y, o.w, o.h, w.corner);
}

/** The dim at full strength (the view fades it in with dimK): the box, rounded, its edge fading out over the floor. */
function drawDim(gr: Phaser.GameObjects.Graphics, dim: Dim, corner: number): void {
  fadeOut(dim.box, dim.edge, NESTUI.dimAlpha, WELL.steps).forEach((s) => {
    const r = s.rect;
    gr.fillStyle(COLORS.outline, s.alpha).fillRoundedRect(r.x, r.y, r.w, r.h, corner + dim.box.x - r.x);
  });
}

function fillShades(gr: Phaser.GameObjects.Graphics, shades: readonly Shade[], color: number): void {
  shades.forEach((s) => gr.fillStyle(color, s.alpha).fillRect(s.rect.x, s.rect.y, s.rect.w, s.rect.h));
}

/** Depth of an open layer `k` (0 = the bottom bag of the stack, closing ones above): DEPTH.open, a DEPTH.layer apart. */
export function layerDepth(k: number): number {
  return DEPTH.open + k * DEPTH.layer;
}
