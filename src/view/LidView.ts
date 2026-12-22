import type Phaser from "phaser";
import { COLORS, DRAW, JUICE } from "../config/tuning";
import type { Rect } from "../systems/layout";
import { DEPTH } from "./draw";

/**
 * Lid v1 (docs/vfx/lid-v1): a flap grows down from the top edge of the box and speeds up, starts darker and gets
 * light, then the box thumps. `onShut` runs after the thump and JUICE.resultDelayMs.
 */
export function closeLid(scene: Phaser.Scene, box: Rect, cellPx: number, onShut: () => void): Phaser.GameObjects.Container {
  const flap = scene.add.graphics().setPosition(-box.w / 2, -box.h / 2).setScale(1, 0);
  flap.fillStyle(COLORS.box, 1).fillRoundedRect(0, 0, box.w, box.h, DRAW.cornerCells * cellPx);
  flap.lineStyle(DRAW.outlineCells * cellPx, COLORS.outline, 1).strokeRoundedRect(0, 0, box.w, box.h, DRAW.cornerCells * cellPx);
  const shade = scene.add.graphics().setPosition(-box.w / 2, -box.h / 2).setScale(1, 0).setAlpha(JUICE.lidShadeAlpha);
  shade.fillStyle(COLORS.outline, 1).fillRoundedRect(0, 0, box.w, box.h, DRAW.cornerCells * cellPx);
  const lid = scene.add.container(box.x + box.w / 2, box.y + box.h / 2, [flap, shade]).setDepth(DEPTH.lid);
  const thump = () =>
    scene.tweens.add({
      targets: lid,
      scaleX: JUICE.lidThumpScale,
      scaleY: 2 - JUICE.lidThumpScale,
      duration: JUICE.lidThumpMs / 2,
      yoyo: true,
      ease: "Quad.easeOut",
      onComplete: () => scene.time.delayedCall(JUICE.resultDelayMs, onShut),
    });
  scene.tweens.add({ targets: [flap, shade], scaleY: 1, duration: JUICE.lidCloseMs, ease: "Quad.easeIn", onComplete: thump });
  scene.tweens.add({ targets: shade, alpha: 0, duration: JUICE.lidCloseMs, ease: "Quad.easeIn" });
  return lid;
}
