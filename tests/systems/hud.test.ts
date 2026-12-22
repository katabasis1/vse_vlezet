import { describe, expect, test } from "bun:test";
import { HUD } from "../../src/config/tuning";
import { type Circle, hudLayout, resultLayout, screenLayout, starPoints } from "../../src/systems/hud";

const D = HUD.buttonCssPx;
const M = HUD.marginCssPx;
const inside = (c: Circle, w: number, h: number) => c.x - c.r >= 0 && c.y - c.r >= 0 && c.x + c.r <= w && c.y + c.r <= h;
const apart = (a: Circle, b: Circle) => Math.hypot(a.x - b.x, a.y - b.y) >= a.r + b.r;

const full = (w: number, h: number) => ({ x: 0, y: 0, w, h });
const BAND = D + 2 * M;
const outside = (c: Circle, r: { x: number; y: number; w: number; h: number }) =>
  c.x + c.r <= r.x || c.x - c.r >= r.x + r.w || c.y + c.r <= r.y || c.y - c.r >= r.y + r.h;

describe("hud: the button band, portrait (docs/features/adaptive-layout.md §2)", () => {
  test("undo top-left, reset top-right, both full size inside the margins", () => {
    const l = hudLayout(full(270, 480), "below");
    expect(l.undo).toEqual({ x: M + D / 2, y: M + D / 2, r: D / 2 });
    expect(l.reset).toEqual({ x: 270 - M - D / 2, y: M + D / 2, r: D / 2 });
    expect(apart(l.undo, l.reset)).toBe(true);
  });
  test("the board and the tray get everything below the band", () => {
    expect(hudLayout(full(270, 480), "below").play).toEqual({ x: 0, y: BAND, w: 270, h: 480 - BAND });
  });
  test("a notch on top and a home bar below: buttons and play area stay in the safe rectangle", () => {
    const safe = { x: 0, y: 47, w: 390, h: 763 };
    const l = hudLayout(safe, "below");
    expect(l.undo).toEqual({ x: M + D / 2, y: 47 + M + D / 2, r: D / 2 });
    expect(l.reset).toEqual({ x: 390 - M - D / 2, y: 47 + M + D / 2, r: D / 2 });
    expect(l.play).toEqual({ x: 0, y: 47 + BAND, w: 390, h: 763 - BAND });
  });
});

describe("hud: the button band, landscape", () => {
  const safe = { x: 47, y: 0, w: 750, h: 369 };
  test("undo and reset in the same top corners of the safe rectangle", () => {
    const l = hudLayout(safe, "right");
    expect(l.undo).toEqual({ x: 47 + M + D / 2, y: M + D / 2, r: D / 2 });
    expect(l.reset).toEqual({ x: 47 + 750 - M - D / 2, y: M + D / 2, r: D / 2 });
  });
  test("the play area sits between two side columns as wide as the band, full height (height costs more)", () => {
    expect(hudLayout(safe, "right").play).toEqual({ x: 47 + BAND, y: 0, w: 750 - 2 * BAND, h: 369 });
  });
});

describe("hud: buttons and play area never overlap", () => {
  for (const [name, safe, side] of [
    ["portrait", { x: 0, y: 47, w: 390, h: 763 }, "below"],
    ["landscape", { x: 47, y: 0, w: 750, h: 369 }, "right"],
  ] as const) {
    test(name, () => {
      const l = hudLayout(safe, side);
      expect(outside(l.undo, l.play)).toBe(true);
      expect(outside(l.reset, l.play)).toBe(true);
      expect(inside({ ...l.undo, x: l.undo.x - safe.x, y: l.undo.y - safe.y }, safe.w, safe.h)).toBe(true);
      expect(inside({ ...l.reset, x: l.reset.x - safe.x, y: l.reset.y - safe.y }, safe.w, safe.h)).toBe(true);
    });
  }
  test("a safe rectangle smaller than the buttons leaves an empty play area, never a negative one", () => {
    expect(hudLayout({ x: 5, y: 6, w: 100, h: 40 }, "below").play).toEqual({ x: 5, y: 6 + BAND, w: 100, h: 0 });
    expect(hudLayout({ x: 5, y: 6, w: 100, h: 40 }, "right").play).toEqual({ x: 5 + BAND, y: 6, w: 0, h: 40 });
  });
});

describe("hud: the screen decides the side once (traySideOf the safe rectangle)", () => {
  test("portrait phone: tray below, buttons on a band", () => {
    const s = screenLayout({ w: 390, h: 844, dpr: 3, insets: { top: 47, right: 0, bottom: 34, left: 0 } });
    expect(s.safe).toEqual({ x: 0, y: 47, w: 390, h: 763 });
    expect(s.side).toBe("below");
    expect(s.hud).toEqual(hudLayout(s.safe, "below"));
  });
  test("landscape phone: tray right, buttons in the side columns", () => {
    const s = screenLayout({ w: 844, h: 390, dpr: 3, insets: { top: 0, right: 47, bottom: 21, left: 47 } });
    expect(s.safe).toEqual({ x: 47, y: 0, w: 750, h: 369 });
    expect(s.side).toBe("right");
    expect(s.hud).toEqual(hudLayout(s.safe, "right"));
  });
  test("the side follows the safe rectangle, not the screen: a square screen with a side notch is portrait", () => {
    expect(screenLayout({ w: 500, h: 480, dpr: 1, insets: { top: 0, right: 0, bottom: 0, left: 40 } }).side).toBe("below");
  });
});

describe("hud: the result card", () => {
  for (const [w, h] of [[270, 480], [430, 932], [1280, 720]] as const) {
    test(`${w}×${h}: card centred and on screen, stars and buttons inside it, nothing overlaps`, () => {
      const r = resultLayout(full(w, h));
      const { card } = r;
      expect(card.x + card.w / 2).toBeCloseTo(w / 2, 9);
      expect(card.y + card.h / 2).toBeCloseTo(h / 2, 9);
      expect(card.x).toBeGreaterThanOrEqual(M);
      expect(card.w).toBeLessThanOrEqual(HUD.cardWCssPx);
      const all = [...r.stars, r.again, r.next];
      for (const c of all) expect(inside({ ...c, x: c.x - card.x, y: c.y - card.y }, card.w, card.h)).toBe(true);
      for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) expect(apart(all[i] as Circle, all[j] as Circle)).toBe(true);
      expect(r.title.y).toBeGreaterThan(card.y);
      expect(r.title.y).toBeLessThan(Math.min(...r.stars.map((s) => s.y - s.r)));
      expect(r.again.r).toBe(D / 2);
      expect(r.next.r).toBe(D / 2);
    });
  }
  test("centred in the safe rectangle, not the screen: a notch on the left pushes it right", () => {
    const r = resultLayout({ x: 47, y: 0, w: 750, h: 369 });
    expect(r.card.x + r.card.w / 2).toBeCloseTo(47 + 375, 9);
    expect(r.card.y + r.card.h / 2).toBeCloseTo(369 / 2, 9);
    expect(r.title.x).toBeCloseTo(47 + 375, 9);
    expect(r.stars[1]?.x).toBeCloseTo(47 + 375, 9);
    expect((r.again.x + r.next.x) / 2).toBeCloseTo(47 + 375, 9);
  });
  test("on a short screen the card gets shorter, keeping the margins", () => {
    const { card } = resultLayout({ x: 0, y: 10, w: 270, h: 200 });
    expect(card.h).toBe(200 - 2 * M);
    expect(card.y).toBe(10 + M);
  });
  test("on a narrow screen the card gets narrower, keeping the margins", () => {
    const { card } = resultLayout({ x: 20, y: 0, w: 250, h: 480 });
    expect(card.w).toBe(250 - 2 * M);
    expect(card.x).toBe(20 + M);
  });
  test("three stars in a row, buttons under them, again on the left", () => {
    const r = resultLayout(full(430, 932));
    expect(r.stars.length).toBe(3);
    expect(new Set(r.stars.map((s) => s.y)).size).toBe(1);
    expect(r.stars.map((s) => s.x)).toEqual([...r.stars.map((s) => s.x)].sort((a, b) => a - b));
    expect(r.again.y).toBeGreaterThan((r.stars[0]?.y ?? 0) + (r.stars[0]?.r ?? 0));
    expect(r.again.x).toBeLessThan(r.next.x);
  });
});

describe("hud: star shape", () => {
  test("ten points, outer and inner radius alternate, the first one straight up", () => {
    const pts = starPoints(50, 60, 20, 8);
    expect(pts.length).toBe(10);
    pts.forEach((p, i) => expect(Math.hypot(p.x - 50, p.y - 60)).toBeCloseTo(i % 2 === 0 ? 20 : 8, 9));
    expect(pts[0]?.x).toBeCloseTo(50, 9);
    expect(pts[0]?.y).toBeCloseTo(40, 9);
  });
  test("the points go clockwise, 36 degrees apart", () => {
    const pts = starPoints(50, 60, 20, 8);
    const deg = (d: number) => (d * Math.PI) / 180;
    expect(pts[1]?.x).toBeCloseTo(50 + 8 * Math.cos(deg(-54)), 9);
    expect(pts[1]?.y).toBeCloseTo(60 + 8 * Math.sin(deg(-54)), 9);
    expect(pts[2]?.x).toBeCloseTo(50 + 20 * Math.cos(deg(-18)), 9);
    expect(pts[2]?.y).toBeCloseTo(60 + 20 * Math.sin(deg(-18)), 9);
  });
});
