import type Phaser from "phaser";
import type { Point } from "../components/footprint";
import { COLORS } from "../config/tuning";
import type { Ring } from "../systems/tap";
import { DEPTH } from "./draw";

/**
 * The ring of a tap on a bag (docs/vfx/bag-open «Тап», target_tap-ring.png): the warm glow bands, then the cream line on
 * them, round the point where the finger let go. Plain strokes, no filter: Canvas draws it too. Its numbers come from
 * systems/tap; over every item and open bag, under the tutorial hand (DEPTH.tap).
 */
export class TapRing {
  private readonly g: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene) {
    this.g = scene.add.graphics().setDepth(DEPTH.tap);
  }

  /** The ring round its point, px (systems/tap ringAt); nothing when there is no ring now. */
  draw(ring: (Ring & Point) | undefined): void {
    const g = this.g.clear();
    if (!ring) return;
    ring.glow.forEach((b) => g.lineStyle(b.w, COLORS.tapGlow, b.alpha).strokeCircle(ring.x, ring.y, b.r));
    g.lineStyle(ring.line, COLORS.icon, ring.alpha).strokeCircle(ring.x, ring.y, ring.r);
  }
}
