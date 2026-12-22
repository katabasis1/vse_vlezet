import type { Point } from "../components/footprint";
import { HUD, RESULT } from "../config/tuning";
import { type Rect, type TraySide, traySideOf } from "./layout";
import { type ScreenSpec, safeRect } from "./screen";

/** A round button or a star: centre and radius, screen px. */
export interface Circle extends Point {
  readonly r: number;
}

export interface HudLayout {
  readonly undo: Circle;
  readonly reset: Circle;
  /** Where the board and the tray go: below the band (portrait) or between the side columns (landscape). */
  readonly play: Rect;
}

/**
 * Buttons in the top corners of the safe rectangle: undo left, reset right (docs/features/adaptive-layout.md §2).
 * Portrait: the play area is below the band. Landscape: between two side columns as wide as the band (height costs more).
 */
export function hudLayout(safe: Rect, side: TraySide): HudLayout {
  const r = HUD.buttonCssPx / 2;
  const at = HUD.marginCssPx + r;
  const band = HUD.buttonCssPx + 2 * HUD.marginCssPx;
  const play =
    side === "below"
      ? { x: safe.x, y: safe.y + band, w: safe.w, h: Math.max(0, safe.h - band) }
      : { x: safe.x + band, y: safe.y, w: Math.max(0, safe.w - 2 * band), h: safe.h };
  return { undo: { x: safe.x + at, y: safe.y + at, r }, reset: { x: safe.x + safe.w - at, y: safe.y + at, r }, play };
}

/** What one screen gives the scene: the safe rectangle, the side (decided once, for buttons, tray and "over the tray"), the buttons. */
export interface ScreenLayout {
  readonly safe: Rect;
  readonly side: TraySide;
  readonly hud: HudLayout;
}

export function screenLayout(spec: ScreenSpec): ScreenLayout {
  const safe = safeRect(spec.w, spec.h, spec.insets);
  const side = traySideOf(safe);
  return { safe, side, hud: hudLayout(safe, side) };
}

export interface ResultLayout {
  readonly card: Rect;
  /** Centre of the title line. */
  readonly title: Point;
  readonly stars: readonly Circle[];
  readonly again: Circle;
  readonly next: Circle;
}

/** The "all packed" card in the middle of the safe rectangle; narrower or shorter when it is. */
export function resultLayout(safe: Rect): ResultLayout {
  const cw = Math.min(HUD.cardWCssPx, safe.w - 2 * HUD.marginCssPx);
  const ch = Math.min(HUD.cardHCssPx, safe.h - 2 * HUD.marginCssPx);
  const card = { x: safe.x + (safe.w - cw) / 2, y: safe.y + (safe.h - ch) / 2, w: cw, h: ch };
  const mid = safe.x + safe.w / 2;
  const starR = HUD.starCssPx / 2;
  const starY = card.y + ch * RESULT.starsAt;
  const btnR = HUD.buttonCssPx / 2;
  const btnY = card.y + ch * RESULT.buttonsAt;
  const btnDx = (HUD.buttonCssPx * RESULT.buttonGap) / 2;
  return {
    card,
    title: { x: mid, y: card.y + ch * RESULT.titleAt },
    stars: [-1, 0, 1].map((i) => ({ x: mid + i * HUD.starCssPx * RESULT.starGap, y: starY, r: starR })),
    again: { x: mid - btnDx, y: btnY, r: btnR },
    next: { x: mid + btnDx, y: btnY, r: btnR },
  };
}

/** Five-pointed star: ten points, outer and inner radius in turn, the first one straight up. */
export function starPoints(cx: number, cy: number, outer: number, inner: number): Point[] {
  return Array.from({ length: 10 }, (_, i) => {
    const r = i % 2 === 0 ? outer : inner;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
  });
}
