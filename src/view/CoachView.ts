import type Phaser from "phaser";
import type { BoardLayout } from "../components/footprint";
import { HAND_ART } from "../config/assets";
import { COLORS, PALETTE, TUTORIAL } from "../config/tuning";
import type { Cell } from "../core/shape";
import { type DemoFrame, type DemoLook, type DemoWay, demoLook, handPx } from "../systems/demo";
import { DEPTH } from "./draw";
import { GhostView } from "./GhostView";
import { type ItemLook, ItemView } from "./ItemView";

/** Phaser glue of the tutorial hand (docs/features/tutorial-hand.md §2.3): a copy of the item, the hand, a ghost. */
export class CoachView {
  private readonly copy: ItemView;
  private readonly hand: Phaser.GameObjects.Image | Phaser.GameObjects.Graphics;
  private readonly baseScale: number;
  private readonly ghost: GhostView;

  constructor(
    scene: Phaser.Scene,
    board: BoardLayout,
    idx: number,
    look: ItemLook,
    handTexture: string | undefined,
  ) {
    this.ghost = new GhostView(scene, board);
    this.copy = new ItemView(scene, idx, look, board.cellPx, { x: 0, y: 0, angle: 0 }, 1);
    this.copy.root.setDepth(DEPTH.coach - 1).setVisible(false);
    const h = handPx(board.cellPx, TUTORIAL);
    this.hand = handTexture ? handImage(scene, handTexture, h) : touchCircle(scene, h);
    this.hand.setDepth(DEPTH.coach).setVisible(false);
    this.baseScale = this.hand.scaleX;
  }

  /** `way` is asked for only while the hand is shown. */
  render(shown: boolean, f: DemoFrame, way: () => DemoWay): void {
    if (!shown) return this.hide();
    this.draw(demoLook(way(), f, TUTORIAL));
  }

  private draw({ hand, copy, ghost }: DemoLook): void {
    this.hand.setVisible(hand.alpha > 0).setAlpha(hand.alpha).setPosition(hand.x, hand.y).setScale(this.baseScale * hand.scale);
    this.copy.root.setVisible(copy.alpha > 0).setAlpha(copy.alpha);
    this.copy.anim.size = copy.size;
    this.copy.anim.lift = copy.lift;
    this.copy.render(copy.pose);
    this.ghostOn(ghost);
  }

  private hide(): void {
    this.hand.setVisible(false);
    this.copy.root.setVisible(false);
    this.ghostOn(undefined);
  }

  /** GhostView fades in only a new spot, so showing the same one every frame does not blink. */
  private ghostOn(cells: readonly Cell[] | undefined): void {
    if (cells) this.ghost.show(cells, "fit");
    else this.ghost.hide();
  }
}

function handImage(scene: Phaser.Scene, key: string, h: number): Phaser.GameObjects.Image {
  const img = scene.add.image(0, 0, key).setOrigin(HAND_ART.tip.x, HAND_ART.tip.y);
  return img.setScale(h / img.height);
}

/** No picture: a cream touch circle with the outline, centred on the touch point. */
function touchCircle(scene: Phaser.Scene, h: number): Phaser.GameObjects.Graphics {
  const r = h * 0.2;
  const g = scene.add.graphics();
  g.fillStyle(PALETTE.cream, 0.9).fillCircle(0, 0, r);
  g.lineStyle(Math.max(2, r * 0.18), COLORS.outline, 1).strokeCircle(0, 0, r);
  return g;
}
