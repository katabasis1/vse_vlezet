import Phaser from "phaser";
import { type ButtonId, buttonLook } from "../config/assets";
import { COLORS, HUD, JUICE } from "../config/tuning";
import type { Circle } from "../systems/hud";

type G = Phaser.GameObjects.Graphics;
type Face = Phaser.GameObjects.Image | Phaser.GameObjects.Arc;

/**
 * Engine icon line width and sizes as shares of the button radius (ART_BIBLE §6: cream icon; the engine outlines it).
 * Bulb: glass radius, its centre above the middle, the screw base under it.
 */
const ICON = { line: 0.17, ring: 0.42, head: 0.24, outlinePx: 2, bulb: 0.3, bulbY: -0.12, baseW: 0.34, baseH: 0.26 } as const;

/**
 * Round button (ART_BIBLE §6, docs/features/buttons.md): its picture once loaded, else a disc in `fill` with a cream line
 * icon drawn by the engine. Under it, the engine shadow, down-right like an item's (the art has none, ART_BIBLE §2).
 * Either way only the drawn disc takes taps. Taps also reach the scene, where nothing lies under the band.
 */
export function roundButton(scene: Phaser.Scene, c: Circle, fill: number, id: ButtonId, onTap: () => void): Phaser.GameObjects.Container {
  const key = buttonLook(id, (k) => scene.textures.exists(k));
  const off = HUD.buttonShadowR * c.r;
  const shadow = scene.add.circle(off, off, c.r, COLORS.outline, JUICE.shadowAlpha);
  const [face, ...rest] = key ? [scene.add.image(0, 0, key).setDisplaySize(2 * c.r, 2 * c.r)] : engineButton(scene, c.r, fill, id);
  tappable(face, onTap);
  return scene.add.container(c.x, c.y, [shadow, face, ...rest]);
}

function engineButton(scene: Phaser.Scene, r: number, fill: number, id: ButtonId): [Face, G] {
  const disc = scene.add.circle(0, 0, r, fill).setStrokeStyle(ICON.outlinePx, COLORS.outline);
  const g = scene.add.graphics();
  ICONS[id](g, r);
  return [disc, g];
}

/** The circle inscribed in the face's frame, in its own unscaled coordinates (a picture is scaled to the button). */
function tappable(face: Face, onTap: () => void): void {
  const r = face.width / 2;
  face.setInteractive({ hitArea: new Phaser.Geom.Circle(r, r, r), hitAreaCallback: Phaser.Geom.Circle.Contains, useHandCursor: true });
  face.on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, onTap);
}

const ICONS: Record<ButtonId, (g: G, r: number) => void> = {
  /** ↶ counter-clockwise over the top, arrowhead on the left. */
  undo: (g, r) => arcArrow(g, r, 20, -200, -1),
  /** ↻ almost a full circle clockwise. */
  reset: (g, r) => arcArrow(g, r, -60, 230, 1),
  next: (g, r) => {
    const s = r * ICON.ring;
    const pts = [new Phaser.Math.Vector2(-s * 0.6, -s), new Phaser.Math.Vector2(s, 0), new Phaser.Math.Vector2(-s * 0.6, s)];
    g.fillStyle(COLORS.icon, 1).fillPoints(pts, true);
    g.lineStyle(ICON.outlinePx, COLORS.outline, 1).strokePoints(pts, true, true);
  },
  /** Light bulb: outlines first and twice as wide, then the cream shapes over them, so only the outer edge shows. */
  hint: (g, r) => {
    const [b, y, bw, bh] = [r * ICON.bulb, r * ICON.bulbY, r * ICON.baseW, r * ICON.baseH];
    g.lineStyle(2 * ICON.outlinePx, COLORS.outline, 1).strokeCircle(0, y, b).strokeRect(-bw / 2, y + b * 0.8, bw, bh);
    g.fillStyle(COLORS.icon, 1).fillCircle(0, y, b).fillRect(-bw / 2, y + b * 0.8, bw, bh);
    g.lineStyle(ICON.outlinePx, COLORS.outline, 1).lineBetween(-bw / 2, y + b * 0.8 + bh / 2, bw / 2, y + b * 0.8 + bh / 2);
  },
};

/** Arc from `from`° to `to`° (screen angles, clockwise), `dir` 1 clockwise or −1, arrowhead at the end. */
function arcArrow(g: G, r: number, from: number, to: number, dir: 1 | -1): void {
  const ring = r * ICON.ring;
  const w = r * ICON.line;
  const rad = Phaser.Math.DegToRad;
  for (const [color, width] of [[COLORS.outline, w + 2 * ICON.outlinePx], [COLORS.icon, w]] as const) {
    g.lineStyle(width, color, 1).beginPath().arc(0, 0, ring, rad(from), rad(to), dir < 0).strokePath();
  }
  const a = rad(to);
  const end = { x: ring * Math.cos(a), y: ring * Math.sin(a) };
  const along = { x: -dir * Math.sin(a), y: dir * Math.cos(a) };
  const head = r * ICON.head;
  const pts = [
    new Phaser.Math.Vector2(end.x + along.x * head, end.y + along.y * head),
    new Phaser.Math.Vector2(end.x + Math.cos(a) * head, end.y + Math.sin(a) * head),
    new Phaser.Math.Vector2(end.x - Math.cos(a) * head, end.y - Math.sin(a) * head),
  ];
  g.fillStyle(COLORS.icon, 1).fillPoints(pts, true);
  g.lineStyle(ICON.outlinePx, COLORS.outline, 1).strokePoints(pts, true, true);
}
