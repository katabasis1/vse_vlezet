import { describe, expect, test } from "bun:test";
import { NESTUI } from "../../src/config/tuning";
import { aged, life, ring, ringAt, squash, TAP, type TapTuning } from "../../src/systems/tap";
import { DEPTH } from "../../src/view/draw";

/*
 * The tap on a bag (docs/vfx/bag-open «Тап», target_tap-peak.png): the bag squashes and springs back, a cream ring with
 * a warm glow spreads under the finger. Round numbers so the sums read: a ring of 200 ms from 0.2 to 0.6 board cells,
 * a board cell of 100 px, two glow bands each side.
 */
const T: TapTuning = {
  ms: 200,
  from: 0.2,
  to: 0.6,
  line: 0.05,
  glowIn: 0.4,
  glowOut: 0.2,
  glowAlpha: 0.8,
  squash: 0.9,
  squashMs: 40,
  backMs: 100,
  steps: 2,
};
const CELL = 100;

describe("tap: the bag squashes and springs back (row «Сжатие»)", () => {
  test("it starts whole, is squashed in squashMs, whole again backMs later and stays so", () => {
    expect(squash(0, T)).toBe(1);
    expect(squash(40, T)).toBeCloseTo(0.9, 9);
    expect(squash(140, T)).toBeCloseTo(1, 9);
    expect(squash(500, T)).toBeCloseTo(1, 9);
  });

  test("in: sine.out, most of the squash early (anticipation in the frame of the tap)", () => {
    expect(squash(20, T)).toBeCloseTo(1 - 0.1 * Math.sin(Math.PI / 4), 9);
  });

  test("back: cubic.out, most of the way early", () => {
    expect(squash(90, T)).toBeCloseTo(0.9 + 0.1 * (1 - 0.5 ** 3), 9);
  });

  test("the game's own numbers: 0.94 at 50 ms, whole at 150 ms (NESTUI.tapSquash, tapSquashMs, tapBackMs)", () => {
    expect(squash(NESTUI.tapSquashMs)).toBeCloseTo(0.94, 9);
    expect(squash(NESTUI.tapSquashMs + NESTUI.tapBackMs)).toBeCloseTo(1, 9);
    expect(TAP.squash).toBe(NESTUI.tapSquash);
  });
});

describe("tap: the ring (rows «Радиус на пике», «Линия», «Свечение»)", () => {
  test("it grows from `from` to `to` board cells, cubic.out, a line of `line` cells", () => {
    expect(ring(0, CELL, T)?.r).toBeCloseTo(20, 9);
    expect(ring(100, CELL, T)?.r).toBeCloseTo(20 + 40 * (1 - 0.5 ** 3), 9);
    expect(ring(100, CELL, T)?.line).toBeCloseTo(5, 9);
  });

  test("it fades as 1 − k²: whole at the tap, nearly whole early, gone at its end", () => {
    expect(ring(0, CELL, T)?.alpha).toBe(1);
    expect(ring(100, CELL, T)?.alpha).toBeCloseTo(0.75, 9);
    expect(ring(199, CELL, T)?.alpha).toBeCloseTo(1 - 0.995 ** 2, 9);
    expect(ring(200, CELL, T)).toBeUndefined();
    expect(ring(300, CELL, T)).toBeUndefined();
  });

  test("the game's own numbers: at 50 ms, the target's frame, 0.32 cells and 0.96 alpha", () => {
    const r = ring(50, CELL);
    expect(r?.r ?? 0).toBeCloseTo(32, 0);
    expect(r?.alpha).toBeCloseTo(0.96, 9);
    expect(r?.line).toBeCloseTo(NESTUI.tapRingLine * CELL, 9);
  });

  test("the glow: `steps` bands each side, touching, glowIn of the radius inside and glowOut outside", () => {
    const g = ring(0, CELL, T)?.glow ?? [];
    expect(g.map((b) => [b.r, b.w])).toEqual([
      [18, 4],
      [14, 4],
      [21, 2],
      [23, 2],
    ]);
  });

  test("the glow is glowAlpha at the line and falls to 0 at its edges as the square, times the ring's fade", () => {
    expect(ring(0, CELL, T)?.glow.map((b) => b.alpha)).toEqual([0.8, 0.2, 0.8, 0.2]);
    const later = ring(100, CELL, T)?.glow.map((b) => b.alpha) ?? [];
    [0.6, 0.15, 0.6, 0.15].forEach((a, i) => expect(later[i]).toBeCloseTo(a, 9));
  });

  test("the game's own glow: softSteps bands each side, nearly gone at the outer edge", () => {
    const g = ring(0, CELL)?.glow ?? [];
    expect(g).toHaveLength(2 * NESTUI.softSteps);
    expect(g[0]?.alpha).toBe(NESTUI.tapGlowAlpha);
    expect(g[NESTUI.softSteps - 1]?.alpha).toBeLessThan(0.05);
  });
});

describe("tap: the ring where the finger let go", () => {
  test("round the tap's point, as ring() says at the tap's age", () => {
    const tap = { idx: 3, x: 10, y: 20, ms: 100 };
    expect(ringAt(tap, CELL, T)).toEqual({ ...ring(100, CELL, T), x: 10, y: 20 } as never);
  });

  test("none with no tap, none once its ring is over", () => {
    expect(ringAt(undefined, CELL, T)).toBeUndefined();
    expect(ringAt({ idx: 3, x: 10, y: 20, ms: 200 }, CELL, T)).toBeUndefined();
  });
});

describe("tap: how long it lives", () => {
  test("as long as the longer of the ring and the squash", () => {
    expect(life(T)).toBe(200);
    expect(life({ ...T, ms: 100 })).toBe(140);
    expect(life()).toBe(NESTUI.tapRingMs);
  });

  test("aged: the tap later; gone once it is over; none stays none", () => {
    const tap = { idx: 3, x: 10, y: 20, ms: 0 };
    expect(aged(tap, 16, T)).toEqual({ idx: 3, x: 10, y: 20, ms: 16 });
    expect(aged({ ...tap, ms: 150 }, 49, T)?.ms).toBe(199);
    expect(aged({ ...tap, ms: 150 }, 50, T)).toBeUndefined();
    expect(aged(undefined, 16, T)).toBeUndefined();
  });

  test("the ring is drawn over items in hand and under the tutorial hand (row «Где кольцо»)", () => {
    expect(DEPTH.tap).toBeGreaterThan(DEPTH.lifted);
    expect(DEPTH.tap).toBeLessThan(DEPTH.coach);
  });
});
