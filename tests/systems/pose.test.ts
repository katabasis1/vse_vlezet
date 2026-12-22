import { describe, expect, test } from "bun:test";
import { bounds, type Cell, ROTS, rotate } from "../../src/core/shape";
import { cwAngle, obstaclePose, poseOf, shake, turnAround } from "../../src/systems/pose";

const BOARD = { originX: 10, originY: 20, cellPx: 50 };
const ELL: Cell[] = [[0, 0], [0, 1], [1, 1], [2, 1]];

/** Turn (dx, dy) by `deg` clockwise on screen (y down). */
function turn(dx: number, dy: number, deg: number): [number, number] {
  const a = (deg * Math.PI) / 180;
  return [dx * Math.cos(a) - dy * Math.sin(a), dx * Math.sin(a) + dy * Math.cos(a)];
}

const key = (x: number, y: number) => `${Math.round(x * 1000)},${Math.round(y * 1000)}`;

describe("pose: where the item body is drawn", () => {
  test("the centre of the frame in px and the turn in degrees", () => {
    expect(poseOf(BOARD, { x: 1, y: 2, rot: 3 }, { w: 2, h: 3 })).toEqual({ x: 10 + 2 * 50, y: 20 + 3.5 * 50, angle: 270 });
  });

  test("the rot-0 body turned by the pose angle covers exactly the cells of cellsAt(rot)", () => {
    const b0 = bounds(ELL);
    for (const rot of ROTS) {
      const cells = rotate(ELL, rot);
      const frame = { x: 2, y: 1, rot };
      const pose = poseOf(BOARD, frame, bounds(cells));
      const drawn = ELL.map(([cx, cy]) => {
        const [dx, dy] = turn((cx + 0.5 - b0.w / 2) * BOARD.cellPx, (cy + 0.5 - b0.h / 2) * BOARD.cellPx, pose.angle);
        return key(pose.x + dx, pose.y + dy);
      });
      const expected = cells.map(([cx, cy]) => key(BOARD.originX + (frame.x + cx + 0.5) * 50, BOARD.originY + (frame.y + cy + 0.5) * 50));
      expect(drawn.sort()).toEqual(expected.sort());
    }
  });
});

describe("pose: turn around the finger", () => {
  const pivot = { x: 100, y: 100 };
  const end = { x: 160, y: 100, angle: 90 };

  test("at the end it is the end pose", () => {
    const p = turnAround(pivot, end, 1);
    expect([p.x, p.y, p.angle]).toEqual([160, 100, 90]);
  });

  test("at the start it is the end pose turned back a quarter around the pivot", () => {
    const p = turnAround(pivot, end, 0);
    expect(p.x).toBeCloseTo(100, 9);
    expect(p.y).toBeCloseTo(40, 9);
    expect(p.angle).toBe(0);
  });

  test("half way it is turned back 45 degrees and stays at the same distance from the pivot", () => {
    const p = turnAround(pivot, end, 0.5);
    expect(p.angle).toBe(45);
    expect(Math.hypot(p.x - 100, p.y - 100)).toBeCloseTo(60, 9);
    expect(p.x).toBeCloseTo(100 + 60 * Math.SQRT1_2, 9);
    expect(p.y).toBeCloseTo(100 - 60 * Math.SQRT1_2, 9);
  });
});

describe("pose: turn around the finger, item below the pivot", () => {
  test("half way, an item straight below the pivot has swung back towards the right", () => {
    const p = turnAround({ x: 100, y: 100 }, { x: 100, y: 160, angle: 180 }, 0.5);
    expect(p.x).toBeCloseTo(100 + 60 * Math.SQRT1_2, 9);
    expect(p.y).toBeCloseTo(100 + 60 * Math.SQRT1_2, 9);
    expect(p.angle).toBe(135);
  });
});

describe("pose: continuous angle", () => {
  test("a clockwise quarter from 270 goes to 360, not back to 0", () => {
    expect(cwAngle(270, 0)).toBe(360);
    expect(cwAngle(360, 1)).toBe(450);
    expect(cwAngle(0, 1)).toBe(90);
  });
  test("already there: no turn; works below zero too", () => {
    expect(cwAngle(90, 1)).toBe(90);
    expect(cwAngle(-90, 0)).toBe(0);
    expect(cwAngle(450, 3)).toBe(630);
  });
});

describe("pose: the 'no' shake", () => {
  test("starts and ends at rest", () => {
    expect(shake(0, 3)).toBe(0);
    expect(shake(1, 3)).toBeCloseTo(0, 9);
  });
  test("swings left and right `swings` times, never beyond the amplitude", () => {
    const samples = Array.from({ length: 999 }, (_, i) => shake((i + 1) / 1000, 3));
    let changes = 0;
    for (let i = 1; i < samples.length; i++) if (Math.sign(samples[i] ?? 0) !== Math.sign(samples[i - 1] ?? 0)) changes++;
    expect(changes).toBe(5);
    expect(Math.max(...samples.map(Math.abs))).toBeLessThanOrEqual(1);
    expect(samples[100]).toBeGreaterThan(0.5);
  });
  test("it fades: the last swing is smaller than the first", () => {
    expect(Math.abs(shake(3 / 4, 3))).toBeLessThan(Math.abs(shake(1 / 12, 3)));
  });
});

describe("obstaclePose: the picture of an obstacle (the sleeping cat) lies on its cells like a placed item", () => {
  const cat: Cell[] = [[0, 0], [1, 0]];
  const at = (x: number, y: number, rot: 0 | 1 | 2 | 3) => ({ x, y, rot, cells: rotate(cat, rot).map(([cx, cy]): Cell => [cx + x, cy + y]) });

  test("lying flat: centre of its two cells, no turn", () => {
    expect(obstaclePose(BOARD, at(1, 1, 0))).toEqual({ x: 10 + 2 * 50, y: 20 + 1.5 * 50, angle: 0 });
  });

  test("turned: the frame is 1 by 2, the body turns by rot quarters", () => {
    expect(obstaclePose(BOARD, at(1, 1, 1))).toEqual({ x: 10 + 1.5 * 50, y: 20 + 2 * 50, angle: 90 });
  });
});
