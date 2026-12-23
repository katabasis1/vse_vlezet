import type Phaser from "phaser";
import type { BoardLayout } from "../components/footprint";
import { COLORS, JUICE } from "../config/tuning";
import type { Cell } from "../core/shape";
import type { Fate } from "../ecs/events";
import { dashedOutline, hatchCells, outline, type Seg } from "../systems/ghost";
import { DEPTH } from "./draw";

type G = Phaser.GameObjects.Graphics;

/** "Fits": solid border. "No": dashes and hatch, so it reads without colour too (docs/vfx/ghost-preview). */
const LOOK: Record<Exclude<Fate, "tray">, { color: number; border: (cells: readonly Cell[]) => Seg[]; inside: (cells: readonly Cell[]) => Seg[] }> = {
  fit: { color: COLORS.ghostOk, border: outline, inside: () => [] },
  miss: { color: COLORS.ghostBad, border: (cells) => dashedOutline(cells, JUICE.ghostDashCells), inside: (cells) => hatchCells(cells, JUICE.ghostHatchCells) },
  /** A closed bag aimed at (docs/vfx/gulp): its own cells framed, solid if it takes the item, dashed if not. */
  nest: { color: COLORS.ghostOk, border: outline, inside: () => [] },
  full: { color: COLORS.ghostBad, border: (cells) => dashedOutline(cells, JUICE.ghostDashCells), inside: () => [] },
};

/**
 * The ghost where a drop would land (src/systems/ghost.ts gives the geometry): on the board, or on an open bag's grid
 * over its dim (nest-ui.md U8).
 */
export class GhostView {
  private readonly g: G;
  private shown = "";

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly board: BoardLayout,
  ) {
    this.g = scene.add.graphics().setDepth(DEPTH.ghost);
  }

  /** `cells` already clipped to the board, in board cells. Over the tray there is no ghost. */
  show(cells: readonly Cell[], fate: Fate): void {
    this.showOn(cells, fate, this.board, DEPTH.ghost);
  }

  /** The same on an open grid (`on`, as it is when open, nest-ui.md U8): `cells` in its cells, at `depth` over its dim. */
  showOn(cells: readonly Cell[], fate: Fate, on: BoardLayout, depth: number): void {
    if (fate === "tray") return this.hide();
    this.g.setDepth(depth);
    this.draw(cells, LOOK[fate], on);
    this.fadeIn(`${on.originX},${on.originY},${on.cellPx}|${fate}:${cells.join(" ")}`);
  }

  hide(): void {
    this.g.clear();
    this.shown = "";
  }

  private draw(cells: readonly Cell[], look: (typeof LOOK)["fit"], on: BoardLayout): void {
    const { originX: x, originY: y, cellPx: c } = on;
    const g = this.g.clear().setPosition(x, y);
    g.fillStyle(look.color, JUICE.ghostFillAlpha);
    cells.forEach(([cx, cy]) => g.fillRect(cx * c, cy * c, c, c));
    g.lineStyle(JUICE.ghostLineCells * c, look.color, JUICE.ghostHatchAlpha);
    stroke(g, look.inside(cells), c);
    g.lineStyle(JUICE.ghostLineCells * c, look.color, 1);
    stroke(g, look.border(cells), c);
  }

  /** A new spot or a new verdict fades in; the same one does not blink every move. */
  private fadeIn(key: string): void {
    if (key === this.shown) return;
    this.shown = key;
    this.g.setAlpha(0);
    this.scene.tweens.add({ targets: this.g, alpha: 1, duration: JUICE.ghostFadeMs });
  }
}

/** Segments in cells, drawn in px from the grid's top-left. */
function stroke(g: G, segs: readonly Seg[], c: number): void {
  segs.forEach(([x0, y0, x1, y1]) => g.lineBetween(x0 * c, y0 * c, x1 * c, y1 * c));
}
