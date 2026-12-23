import Phaser from "phaser";
import { ART, COLORS, DRAW, JUICE, NESTUI } from "../config/tuning";
import { bounds, type Cell } from "../core/shape";
import { defineComponent } from "../ecs/world";
import { miniCell, type PlacedMini } from "../systems/minis";
import type { Pose } from "../systems/pose";
import { fillBlob } from "./draw";

/** Numbers the tweens move (docs/vfx/lift-drop); the render system writes them into the Phaser objects every frame. */
export interface ItemAnim {
  x: number;
  y: number;
  angle: number;
  scaleX: number;
  scaleY: number;
  /** Size it rests at: Hand.restScale, below 1 in a shrunken tray; grows to 1 when lifted. Multiplies scaleX/Y. */
  size: number;
  /** 0 lying … 1 lifted: how far the shadow is. */
  lift: number;
  /** Turn in hand, 1 = done (turnAround in src/systems/pose.ts). */
  turn: number;
  /** "Cannot turn" wiggle, degrees. */
  wiggle: number;
  /** "No" shake: progress 0..1 and the offset it gives, px. */
  shakeP: number;
  shakeX: number;
}

/** What an item looks like: cells at rot 0, its picture if loaded, else a temporary colour (S1.5 brings the art). */
export interface ItemLook {
  readonly cells: readonly Cell[];
  readonly texture: string | undefined;
  readonly color: number;
}

/** A mini icon to draw (nest-ui.md U5): an item's look, or no look for the dots. */
export type MiniIcon = PlacedMini & { readonly look?: ItemLook };

/**
 * One item on screen (docs/features/ecs.md: the Phaser root is data of the View component).
 * root (position, squash) → shadow (offset bottom-right, same turn) + body (turn) → plate + picture,
 * + minis (no turn: a container's mini icons stand upright, nest-ui.md U5).
 */
export class ItemView {
  readonly root: Phaser.GameObjects.Container;
  readonly anim: ItemAnim;
  private readonly body: Phaser.GameObjects.Container;
  private readonly shadow: Phaser.GameObjects.Container;
  private readonly minis: Phaser.GameObjects.Container;
  private minisKey = "";

  constructor(
    private readonly scene: Phaser.Scene,
    readonly idx: number,
    look: ItemLook,
    private readonly cell: number,
    start: Pose,
    size: number,
  ) {
    const { w, h } = bounds(look.cells);
    const ox = (-w * cell) / 2;
    const oy = (-h * cell) / 2;
    const shade = scene.add.graphics();
    fillBlob(shade, look.cells, ox, oy, cell, COLORS.outline, 0);
    shade.setAlpha(JUICE.shadowAlpha);
    this.shadow = scene.add.container(0, 0, [shade]);
    const plate = scene.add.graphics();
    fillBlob(plate, look.cells, ox, oy, cell, COLORS.plate, DRAW.cornerCells);
    this.body = scene.add.container(0, 0, [plate, picture(scene, look, ox, oy, cell)]);
    this.minis = scene.add.container(0, 0);
    this.root = scene.add.container(start.x, start.y, [this.shadow, this.body, this.minis]);
    this.anim = { x: start.x, y: start.y, angle: start.angle, scaleX: 1, scaleY: 1, size, lift: 0, turn: 1, wiggle: 0, shakeP: 0, shakeX: 0 };
    this.render(start);
  }

  /**
   * `grow`: the scale of the open grid it lies on, while that grid grows or shrinks (OpenView.place), times the squash
   * of a tapped bag (systems/tap); else 1.
   */
  render(pose: Pose, grow = 1): void {
    const a = this.anim;
    this.root.setPosition(pose.x + a.shakeX, pose.y).setScale(a.scaleX * a.size * grow, a.scaleY * a.size * grow);
    this.body.setAngle(pose.angle + a.wiggle);
    this.shadow.setAngle(pose.angle + a.wiggle);
    const off = (JUICE.shadowRestCells + (JUICE.shadowLiftCells - JUICE.shadowRestCells) * a.lift) * this.cell;
    this.shadow.setPosition(off, off);
  }

  /** Mini icons of a container, redrawn only when `key` (what they show and where) changes. */
  showMinis(key: string, icons: readonly MiniIcon[]): void {
    if (key === this.minisKey) return;
    this.minisKey = key;
    this.minis.removeAll(true);
    const side = NESTUI.miniScale * this.cell;
    icons.forEach((icon) => this.minis.add(miniIcon(this.scene, icon, side, this.cell)));
  }
}

/** View component: the item on screen of an entity (docs/features/ecs.md). */
export const View = defineComponent<ItemView>("View");

function picture(scene: Phaser.Scene, look: ItemLook, ox: number, oy: number, cell: number): Phaser.GameObjects.GameObject {
  return look.texture ? scene.add.image(0, 0, look.texture).setScale(cell / ART.sourceCellPx) : stub(scene, look, ox, oy, cell);
}

/** Temporary item without a picture: its cells in a palette colour, a little smaller than the plate. */
function stub(scene: Phaser.Scene, look: ItemLook, ox: number, oy: number, cell: number): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics();
  fillBlob(g, look.cells, ox, oy, cell, look.color, DRAW.cornerCells);
  return g.setScale(DRAW.stubScale);
}

/**
 * One mini icon: a small plate with a thin outline (the art's line, ART_BIBLE §2), then the item's picture fitted by its
 * longer side, or three dots for "and more". `side` px; `cell` is the board cell, for the line width.
 */
function miniIcon(scene: Phaser.Scene, icon: MiniIcon, side: number, cell: number): Phaser.GameObjects.Container {
  const plate = scene.add.graphics();
  fillBlob(plate, [[0, 0]], -side / 2, -side / 2, side, COLORS.plate, DRAW.cornerCells);
  const r = DRAW.cornerCells * side;
  const inset = DRAW.insetCells * side;
  plate.lineStyle(DRAW.outlineCells * cell, COLORS.outline, 1).strokeRoundedRect(inset - side / 2, inset - side / 2, side - 2 * inset, side - 2 * inset, r);
  return scene.add.container(icon.x, icon.y, [plate, icon.look ? miniPicture(scene, icon.look, side - 4 * inset) : dots(scene, side)]);
}

function miniPicture(scene: Phaser.Scene, look: ItemLook, px: number): Phaser.GameObjects.GameObject {
  const size = bounds(look.cells);
  const cell = miniCell(px, size);
  return picture(scene, look, (-size.w * cell) / 2, (-size.h * cell) / 2, cell);
}

/** "And more": three dots in the outline colour, drawn by the engine (no text, nest-ui.md U5). */
function dots(scene: Phaser.Scene, side: number): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics().fillStyle(COLORS.outline, 1);
  [-1, 0, 1].forEach((k) => g.fillCircle(k * NESTUI.moreDotStep * side, 0, NESTUI.moreDotR * side));
  return g;
}
