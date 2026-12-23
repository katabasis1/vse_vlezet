import Phaser from "phaser";
import { type ButtonId, buttonLook } from "../config/assets";
import { COLORS, HUD, JUICE } from "../config/tuning";
import type { Circle } from "../systems/hud";

type G = Phaser.GameObjects.Graphics;
type Face = Phaser.GameObjects.Image | Phaser.GameObjects.Arc;

/**
 * Engine icon line width and sizes as shares of the button radius (ART_BIBLE §6: cream icon; the engine outlines it).
 * Bulb: glass radius, its centre above the middle, the screw base under it. Square: half its side (rotate).
 */
const ICON = { line: 0.17, ring: 0.42, head: 0.24, outlinePx: 2, bulb: 0.3, bulbY: -0.12, baseW: 0.34, baseH: 0.26, square: 0.34 } as const;

/**
 * Round button (ART_BIBLE §6, docs/features/buttons.md): its picture once loaded, else a disc in `fill` with a cream line
 * icon drawn by the engine. Under it, the engine shadow, down-right like an item's (the art has none, ART_BIBLE §2).
 * Either way only a circle takes taps: the drawn disc, or `hitR` px round its middle when a finger needs more (the turn
 * button on a small cell, U11). A tap is a press and a release both on it: an item dropped over it does not press it.
 * Taps also reach the scene, where nothing lies under the band.
 */
export function roundButton(scene: Phaser.Scene, c: Circle, fill: number, id: ButtonId, onTap: () => void, hitR = c.r): Phaser.GameObjects.Container {
  const off = HUD.buttonShadowR * c.r;
  const shadow = scene.add.circle(off, off, c.r, COLORS.outline, JUICE.shadowAlpha);
  const [face, ...rest] = faceOf(scene, c.r, fill, id);
  tappable(face, onTap, hitR / c.r);
  return scene.add.container(c.x, c.y, [shadow, face, ...rest]);
}

/** Its picture once loaded, else the engine's disc and icon. */
function faceOf(scene: Phaser.Scene, r: number, fill: number, id: ButtonId): [Face, ...G[]] {
  const key = buttonLook(id, (k) => scene.textures.exists(k));
  return key ? [scene.add.image(0, 0, key).setDisplaySize(2 * r, 2 * r)] : engineButton(scene, r, fill, id);
}

function engineButton(scene: Phaser.Scene, r: number, fill: number, id: ButtonId): [Face, G] {
  const disc = scene.add.circle(0, 0, r, fill).setStrokeStyle(ICON.outlinePx, COLORS.outline);
  const g = scene.add.graphics();
  ICONS[id](g, r);
  return [disc, g];
}

/**
 * The circle inscribed in the face's frame, `reach` times as wide, in its own unscaled coordinates (a picture is scaled
 * to the button). Pressed on it, then released on it: a tap.
 */
function tappable(face: Face, onTap: () => void, reach: number): void {
  const r = face.width / 2;
  face.setInteractive({ hitArea: new Phaser.Geom.Circle(r, r, r * reach), hitAreaCallback: Phaser.Geom.Circle.Contains, useHandCursor: true });
  let pressed = false;
  face.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => (pressed = true));
  face.on(Phaser.Input.Events.GAMEOBJECT_POINTER_OUT, () => (pressed = false));
  face.on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, () => {
    if (pressed) onTap();
    pressed = false;
  });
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
  /** A rounded square with an arrowhead pointing down its right side: turn clockwise (nest-ui.md U11). */
  rotate: (g, r) => {
    const s = r * ICON.square;
    for (const [color, width] of [[COLORS.outline, r * ICON.line + 2 * ICON.outlinePx], [COLORS.icon, r * ICON.line]] as const) {
      g.lineStyle(width, color, 1).strokeRoundedRect(-s, -s, 2 * s, 2 * s, s / 3);
    }
    arrowHead(g, r, { x: s, y: 0 }, 0, 1);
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
  arrowHead(g, r, { x: ring * Math.cos(a), y: ring * Math.sin(a) }, a, dir);
}

/** Arrowhead at `end` of a line that runs along a circle at screen angle `a` (radians), `dir` 1 clockwise or −1. */
function arrowHead(g: G, r: number, end: { x: number; y: number }, a: number, dir: 1 | -1): void {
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
