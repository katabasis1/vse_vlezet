import type { Point } from "../components/footprint";
import { NESTUI } from "../config/tuning";

/**
 * The tap on a bag (docs/features/nest-ui.md U1, docs/vfx/bag-open «Тап»): in the frame of the tap the bag squashes and
 * springs back, a cream ring with a warm glow spreads under the finger, while the grid already grows (systems/opened).
 * No Phaser: the scene keeps the tap's clock, squashes the bag's ItemView and TapRing draws these circles. Ring sizes in
 * board cells, the glow's spread in shares of the ring's radius.
 */
export interface TapTuning {
  /** The ring's life, ms. */
  readonly ms: number;
  readonly from: number;
  readonly to: number;
  readonly line: number;
  readonly glowIn: number;
  readonly glowOut: number;
  readonly glowAlpha: number;
  /** The bag's scale at the deepest of the squash, reached in squashMs; back to 1 backMs later. */
  readonly squash: number;
  readonly squashMs: number;
  readonly backMs: number;
  /** Glow bands on each side of the line. */
  readonly steps: number;
}

export const TAP: TapTuning = {
  ms: NESTUI.tapRingMs,
  from: NESTUI.tapRingFrom,
  to: NESTUI.tapRingTo,
  line: NESTUI.tapRingLine,
  glowIn: NESTUI.tapGlowIn,
  glowOut: NESTUI.tapGlowOut,
  glowAlpha: NESTUI.tapGlowAlpha,
  squash: NESTUI.tapSquash,
  squashMs: NESTUI.tapSquashMs,
  backMs: NESTUI.tapBackMs,
  steps: NESTUI.softSteps,
};

/** A tap being played: the bag tapped, where the finger let go (px), ms since. */
export interface Tapped extends Point {
  readonly idx: number;
  readonly ms: number;
}

/** One circle of the glow, px: its middle radius, its width and how opaque it is. */
export interface Band {
  readonly r: number;
  readonly w: number;
  readonly alpha: number;
}

/** The ring now, px: radius and width of its line, the line's alpha, and the glow bands under it, inside then outside. */
export interface Ring {
  readonly r: number;
  readonly line: number;
  readonly alpha: number;
  readonly glow: readonly Band[];
}

/** How long a tap plays, ms: the longer of the ring and the squash. */
export function life(t: TapTuning = TAP): number {
  return Math.max(t.ms, t.squashMs + t.backMs);
}

/** The tap `dtMs` later; none once it has played out. */
export function aged(tap: Tapped | undefined, dtMs: number, t: TapTuning = TAP): Tapped | undefined {
  if (!tap) return undefined;
  const ms = tap.ms + dtMs;
  return ms < life(t) ? { ...tap, ms } : undefined;
}

/** The bag's scale `ms` after the tap: down to `squash` with sine.out, then back to 1 with cubic.out. */
export function squash(ms: number, t: TapTuning = TAP): number {
  const down = Math.sin((share(ms, t.squashMs) * Math.PI) / 2);
  const back = cubicOut(share(ms - t.squashMs, t.backMs));
  return 1 - (1 - t.squash) * down * (1 - back);
}

/** The ring `ms` after the tap on a board of `cellPx`: grows with cubic.out and fades as 1 − k²; none once over. */
export function ring(ms: number, cellPx: number, t: TapTuning = TAP): Ring | undefined {
  if (ms >= t.ms) return undefined;
  const k = ms / t.ms;
  const r = (t.from + (t.to - t.from) * cubicOut(k)) * cellPx;
  const alpha = 1 - k * k;
  const glow = [...bands(r, -t.glowIn * r, t), ...bands(r, t.glowOut * r, t)];
  return { r, line: t.line * cellPx, alpha, glow: glow.map((b) => ({ ...b, alpha: b.alpha * alpha })) };
}

/** The ring of the tap playing, round the point where the finger let go; none with no tap or once its ring is over. */
export function ringAt(tap: Tapped | undefined, cellPx: number, t: TapTuning = TAP): (Ring & Point) | undefined {
  if (!tap) return undefined;
  const now = ring(tap.ms, cellPx, t);
  return now && { ...now, x: tap.x, y: tap.y };
}

/** `steps` touching bands from the line `span` px out (inward when negative), glowAlpha at the line, 0 at the end as the square. */
function bands(r: number, span: number, t: TapTuning): Band[] {
  const w = Math.abs(span) / t.steps;
  return Array.from({ length: t.steps }, (_, i) => ({ r: r + (span * (i + 0.5)) / t.steps, w, alpha: t.glowAlpha * (1 - i / t.steps) ** 2 }));
}

/** How far `ms` is into `of` ms, 0…1. */
function share(ms: number, of: number): number {
  return Math.min(1, Math.max(0, ms / of));
}

function cubicOut(k: number): number {
  return 1 - (1 - k) ** 3;
}
