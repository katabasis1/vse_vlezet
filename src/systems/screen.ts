import { SCREEN } from "../config/tuning";
import type { Rect } from "./layout";

/** Safe-area insets, CSS px (env(safe-area-inset-*)). */
export interface Insets {
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly left: number;
}

/** What a layout is built for: CSS size, device pixel ratio, safe-area insets. */
export interface ScreenSpec {
  readonly w: number;
  readonly h: number;
  readonly dpr: number;
  readonly insets: Insets;
}

/** Canvas in device pixels for a CSS size: the ratio capped at SCREEN.maxDpr, never below 1 (or broken). */
export function canvasOf(cssW: number, cssH: number, rawDpr: number): { dpr: number; w: number; h: number } {
  const dpr = Math.min(Math.max(rawDpr, 1) || 1, SCREEN.maxDpr);
  return { dpr, w: Math.floor(cssW * dpr), h: Math.floor(cssH * dpr) };
}

/** `?dpr=<positive number>` in the address overrides the browser's ratio (debug: `?dpr=1` = no dense pixels). */
export function dprOf(search: string, device: number): number {
  const asked = Number(new URLSearchParams(search).get("dpr") || Number.NaN);
  return Number.isFinite(asked) && asked > 0 ? asked : device;
}

/** A CSS inset from getComputedStyle, e.g. "44px". Parsed once at the edge: anything but a px length ≥ 0 is 0. */
export function parseInset(css: string): number {
  const m = /^\s*(\d+(?:\.\d+)?)px\s*$/.exec(css);
  return m ? Number(m[1]) : 0;
}

/** The computed padding of the #safe probe in index.html (it is the four `env(safe-area-inset-*)`). */
export interface InsetCss {
  readonly paddingTop: string;
  readonly paddingRight: string;
  readonly paddingBottom: string;
  readonly paddingLeft: string;
}

/** The four insets, each parsed on its own; no probe on the page = no insets. */
export function parseInsets(css: InsetCss | undefined): Insets {
  if (!css) return { top: 0, right: 0, bottom: 0, left: 0 };
  return { top: parseInset(css.paddingTop), right: parseInset(css.paddingRight), bottom: parseInset(css.paddingBottom), left: parseInset(css.paddingLeft) };
}

/** The screen minus the insets; empty, not negative, when the insets eat it all. */
export function safeRect(w: number, h: number, i: Insets): Rect {
  return { x: i.left, y: i.top, w: Math.max(0, w - i.left - i.right), h: Math.max(0, h - i.top - i.bottom) };
}

/** A resize event that changes nothing must not rebuild the scene (it would drop the finger). */
export function sameScreen(a: ScreenSpec | undefined, b: ScreenSpec): boolean {
  if (!a) return false;
  const i = a.insets;
  const j = b.insets;
  return a.w === b.w && a.h === b.h && a.dpr === b.dpr && i.top === j.top && i.right === j.right && i.bottom === j.bottom && i.left === j.left;
}
