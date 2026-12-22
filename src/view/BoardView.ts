import type Phaser from "phaser";
import type { FrameLook } from "../config/assets";
import { ART, COLORS, DRAW, PALETTE } from "../config/tuning";
import type { Puzzle } from "../core/puzzle";
import { boxRect, cellRects, floorPose, framePose, liningRects, trayPanel } from "../systems/box";
import type { LevelLayout, Rect, Size } from "../systems/layout";
import { obstaclePose } from "../systems/pose";
import { DEPTH, fillBlob } from "./draw";

/** The loaded texture key of a catalog item's picture, or undefined while it has none (art/ASSETS.md). */
export type TextureOf = (id: string) => string | undefined;

/**
 * Tray, box frame, lining with stitched seams, blocked corners (ART_BIBLE §6: the engine draws these), the frame picture
 * over the engine frame and the lining edge (docs/features/container-frames.md), and the obstacles: an obstacle with a
 * picture (the sleeping cat) lies on its cells like a placed item, one without is a brown blob.
 * Geometry: src/systems/box.ts, src/systems/pose.ts.
 */
export function drawBoard(
  scene: Phaser.Scene,
  l: LevelLayout,
  puzzle: Puzzle,
  textureOf: TextureOf,
  frame: FrameLook | undefined,
): Phaser.GameObjects.GameObject[] {
  const g = scene.add.graphics().setDepth(DEPTH.board);
  const b = l.board;
  const c = b.cellPx;
  const tray = trayPanel(l);
  const box = boxRect(b, puzzle.board);
  g.fillStyle(COLORS.tray, 1).fillRoundedRect(tray.x, tray.y, tray.w, tray.h, DRAW.cornerCells * 2 * c);
  g.fillStyle(COLORS.box, 1).fillRoundedRect(box.x, box.y, box.w, box.h, DRAW.cornerCells * c);
  g.fillStyle(COLORS.seam, 1).fillRect(b.originX, b.originY, puzzle.board.w * c, puzzle.board.h * c);
  fillRects(g, liningRects(b, puzzle.board), COLORS.lining);
  fillRects(g, cellRects(b, puzzle.level.container.blocked ?? []), COLORS.box);
  const art = frameArt(scene, l, puzzle, frame);
  const pictures = puzzle.obstacles.flatMap((o) => {
    const key = textureOf(o.def.id);
    if (!key) {
      fillBlob(g, o.cells, b.originX, b.originY, c, PALETTE.brown, DRAW.cornerCells);
      return [];
    }
    const p = obstaclePose(b, o);
    return [scene.add.image(p.x, p.y, key).setAngle(p.angle).setScale(c / ART.sourceCellPx).setDepth(DEPTH.board)];
  });
  return [g, ...art, ...pictures];
}

/**
 * NineSlice whose sides repeat (Phaser 4.2.1 tileX / tileY), or nothing when the kind has no loaded picture.
 * WebGL only: on Canvas it draws nothing and the engine frame shows.
 */
function frameArt(scene: Phaser.Scene, l: LevelLayout, puzzle: Puzzle, frame: FrameLook | undefined): Phaser.GameObjects.NineSlice[] {
  if (!frame) return [];
  const p = framePose(l.board, puzzle.board);
  const s = frame.slices;
  return [
    scene.add
      .nineslice(p.x, p.y, frame.key, undefined, p.w, p.h, s.left, s.right, s.top, s.bottom, s.tileX, s.tileY)
      .setScale(p.scale)
      .setDepth(DEPTH.board),
  ];
}

/**
 * The wooden floor under everything (docs/features/floor.md): the tile repeats at the item scale, a tile corner on the
 * board corner. Nothing until the picture loads: the camera colour COLORS.floor shows.
 */
export function drawFloor(scene: Phaser.Scene, screen: Size, l: LevelLayout, key: string | undefined): Phaser.GameObjects.TileSprite[] {
  if (!key) return [];
  const src = scene.textures.get(key).getSourceImage();
  const p = floorPose(screen, l.board, { w: src.width, h: src.height });
  return [scene.add.tileSprite(p.x, p.y, p.w, p.h, key).setOrigin(0, 0).setTileScale(p.scale).setDepth(DEPTH.floor)];
}

function fillRects(g: Phaser.GameObjects.Graphics, rects: readonly Rect[], color: number): void {
  g.fillStyle(color, 1);
  rects.forEach((r) => g.fillRect(r.x, r.y, r.w, r.h));
}
