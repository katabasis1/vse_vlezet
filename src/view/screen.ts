import type Phaser from "phaser";
import { canvasOf, dprOf, parseInsets, type ScreenSpec, sameScreen } from "../systems/screen";

/**
 * The browser edge of the screen (docs/features/adaptive-layout.md §2): window size, device pixel ratio and safe-area
 * insets are read here once per change and parsed on entry; everything inside works with a ScreenSpec in CSS px.
 */

/** game.events: the screen changed (size, ratio or insets); the scene rebuilds. Payload: the new ScreenSpec. */
export const SCREEN_CHANGED = "screen:changed";

let current: ScreenSpec | undefined;

/** Window size in CSS px, the capped ratio (`?dpr=` honoured), insets from the #safe probe in index.html. */
function readScreen(): ScreenSpec {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const probe = document.getElementById("safe");
  const insets = parseInsets(probe ? getComputedStyle(probe) : undefined);
  return { w, h, dpr: canvasOf(w, h, dprOf(location.search, window.devicePixelRatio)).dpr, insets };
}

/** The screen at start; main.ts sizes the canvas with it. */
export function startScreen(): ScreenSpec {
  current = readScreen();
  return current;
}

/** The screen the canvas has now (the scene builds for it). */
export function screenNow(): ScreenSpec {
  return current ?? startScreen();
}

/** Canvas in physical pixels, shown at the CSS size: Phaser Scale.NONE with zoom 1/dpr. setZoom also resets the CSS size. */
function fitCanvas(game: Phaser.Game, spec: ScreenSpec): void {
  const c = canvasOf(spec.w, spec.h, spec.dpr);
  game.scale.resize(c.w, c.h);
  game.scale.setZoom(1 / c.dpr);
}

/** On every window resize or turn: re-read the screen; only a real change resizes the canvas and tells the scene. */
export function watchScreen(game: Phaser.Game): void {
  const check = (): void => {
    const next = readScreen();
    if (sameScreen(current, next)) return;
    current = next;
    fitCanvas(game, next);
    game.events.emit(SCREEN_CHANGED, next);
  };
  window.addEventListener("resize", check);
  window.addEventListener("orientationchange", check);
  window.visualViewport?.addEventListener("resize", check);
}

/** iOS Safari ignores user-scalable=no: its pinch gestures are stopped here (scroll, select and menu: index.html CSS). */
export function lockZoom(): void {
  const stop = (e: Event): void => e.preventDefault();
  document.addEventListener("gesturestart", stop, { passive: false });
  document.addEventListener("gesturechange", stop, { passive: false });
}
