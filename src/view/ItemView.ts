import Phaser from "phaser";
import { ART, COLORS, DRAW, JUICE } from "../config/tuning";
import { bounds, type Cell } from "../core/shape";
import { defineComponent } from "../ecs/world";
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

/**
 * One item on screen (docs/features/ecs.md: the Phaser root is data of the View component).
 * root (position, squash) → shadow (offset bottom-right, same turn) + body (turn) → plate + picture.
 */
export class ItemView {
  readonly root: Phaser.GameObjects.Container;
  readonly anim: ItemAnim;
  private readonly body: Phaser.GameObjects.Container;
  private readonly shadow: Phaser.GameObjects.Container;

  constructor(
    scene: Phaser.Scene,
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
    this.root = scene.add.container(start.x, start.y, [this.shadow, this.body]);
    this.anim = { x: start.x, y: start.y, angle: start.angle, scaleX: 1, scaleY: 1, size, lift: 0, turn: 1, wiggle: 0, shakeP: 0, shakeX: 0 };
    this.render(start);
  }

  render(pose: Pose): void {
    const a = this.anim;
    this.root.setPosition(pose.x + a.shakeX, pose.y).setScale(a.scaleX * a.size, a.scaleY * a.size);
    this.body.setAngle(pose.angle + a.wiggle);
    this.shadow.setAngle(pose.angle + a.wiggle);
    const off = (JUICE.shadowRestCells + (JUICE.shadowLiftCells - JUICE.shadowRestCells) * a.lift) * this.cell;
    this.shadow.setPosition(off, off);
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
