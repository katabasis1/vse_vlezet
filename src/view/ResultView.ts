import Phaser from "phaser";
import { COLORS, DRAW, HUD, JUICE, PALETTE } from "../config/tuning";
import type { Stars } from "../core/stars";
import { type Lang, t } from "../i18n";
import { type Circle, resultLayout, starPoints } from "../systems/hud";
import { type ScreenSpec, safeRect } from "../systems/screen";
import { roundButton } from "./Buttons";
import { cssColor, DEPTH } from "./draw";

/** Inner radius of a star as a share of the outer one. */
const STAR_INNER = 0.45;

/**
 * "Готово!" card (docs/features/level-scene.md §2): dim, card, title, ★ win · ★ no hints · ★ gift, again / next.
 * The dim swallows taps, so nothing behind it moves. Dim on the whole screen, card in the safe rectangle; text drawn at
 * the device ratio (the camera magnifies the world by it, docs/features/adaptive-layout.md §2).
 */
export function showResult(scene: Phaser.Scene, screen: ScreenSpec, lang: Lang, stars: Stars, onAgain: () => void, onNext: () => void): Phaser.GameObjects.Container {
  const { w, h } = screen;
  const l = resultLayout(safeRect(w, h, screen.insets));
  const dim = scene.add.rectangle(0, 0, w, h, COLORS.outline, COLORS.dimAlpha).setOrigin(0, 0).setInteractive();
  const g = scene.add.graphics();
  const corner = HUD.buttonCssPx * DRAW.cornerCells * 2;
  g.fillStyle(PALETTE.cream, 1).fillRoundedRect(l.card.x, l.card.y, l.card.w, l.card.h, corner);
  g.lineStyle(2, COLORS.outline, 1).strokeRoundedRect(l.card.x, l.card.y, l.card.w, l.card.h, corner);
  const earned = [stars.won, stars.noHints, stars.gift];
  l.stars.forEach((c, i) => drawStar(g, c, earned[i] === true));
  const title = scene.add
    .text(l.title.x, l.title.y, t(lang, "result.title"), { fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif", fontSize: `${HUD.titleCssPx}px`, fontStyle: "bold", color: cssColor(COLORS.outline), resolution: screen.dpr })
    .setOrigin(0.5);
  const again = roundButton(scene, l.again, COLORS.buttonReset, "reset", onAgain);
  const next = roundButton(scene, l.next, COLORS.buttonNext, "next", onNext);
  const card = scene.add.container(0, 0, [dim, g, title, again, next]).setDepth(DEPTH.result).setAlpha(0);
  scene.tweens.add({ targets: card, alpha: 1, duration: JUICE.resultDelayMs });
  return card;
}

/** A star earned is filled; one not earned is only an outline, so it reads without colour too. */
function drawStar(g: Phaser.GameObjects.Graphics, c: Circle, lit: boolean): void {
  const pts = starPoints(c.x, c.y, c.r, c.r * STAR_INNER).map((p) => new Phaser.Math.Vector2(p.x, p.y));
  g.fillStyle(COLORS.star, lit ? 1 : 0).fillPoints(pts, true);
  g.lineStyle(2, COLORS.outline, 1).strokePoints(pts, true, true);
}
