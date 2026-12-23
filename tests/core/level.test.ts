import { describe, expect, test } from "bun:test";
import { LevelDataError, parseChapter } from "../../src/core/level";
import { catalog } from "./fixtures";

/** A 3×2 box: bar3 on top, bar2 + dot below; slack 0. */
function validLevel(): Record<string, unknown> {
  return {
    id: "c9-l01",
    container: { kind: "box", w: 3, h: 2 },
    items: ["bar3", "bar2", "dot"],
    solution: [
      { i: 0, x: 0, y: 0, rot: 0 },
      { i: 1, x: 0, y: 1, rot: 0 },
      { i: 2, x: 2, y: 1, rot: 0 },
    ],
  };
}
function chapter(levels: unknown[] = [validLevel()]): Record<string, unknown> {
  return { schema: 1, id: "c9", client: "test_client", levels };
}
function problemsOf(raw: unknown): string[] {
  try {
    parseChapter(raw, catalog);
  } catch (e) {
    if (e instanceof LevelDataError) return e.problems;
    throw e;
  }
  return [];
}
function withLevel(patch: Record<string, unknown>): unknown {
  return chapter([{ ...validLevel(), ...patch }]);
}

describe("parseChapter: valid data", () => {
  test("returns typed chapter data equal to the input", () => {
    const ch = parseChapter(chapter(), catalog);
    expect(ch.schema).toBe(1);
    expect(ch.id).toBe("c9");
    expect(ch.client).toBe("test_client");
    expect(ch.levels[0]?.items).toEqual(["bar3", "bar2", "dot"]);
    expect(ch.levels[0]?.solution?.[2]).toEqual({ i: 2, x: 2, y: 1, rot: 0 });
  });
  test("keeps optional fields: gift, trayRot, blocked, obstacles, meta", () => {
    // 3×3 suitcase, one blocked corner, a cat on two cells: 6 free cells, 5 required + 1 gift.
    const lvl = {
      id: "c9-l02",
      container: { kind: "suitcase", w: 3, h: 3, blocked: [[0, 2]], obstacles: [{ def: "cat", x: 1, y: 2, rot: 0 }] },
      items: ["bar3", "dot", "dot"],
      trayRot: [1, 0, 0, 0],
      gift: "dot",
      solution: [
        { i: 0, x: 0, y: 0, rot: 0 },
        { i: 1, x: 0, y: 1, rot: 0 },
        { i: 2, x: 1, y: 1, rot: 0 },
        { i: 3, x: 2, y: 1, rot: 0 },
      ],
      meta: { teaches: "gift", story: "story.c9.l02" },
    };
    const l = parseChapter(chapter([lvl]), catalog).levels[0];
    expect(l?.container).toEqual({ kind: "suitcase", w: 3, h: 3, blocked: [[0, 2]], obstacles: [{ def: "cat", x: 1, y: 2, rot: 0 }] });
    expect(l?.gift).toBe("dot");
    expect(l?.trayRot).toEqual([1, 0, 0, 0]);
    expect(l?.meta).toEqual({ teaches: "gift", story: "story.c9.l02" });
  });
});

describe("parseChapter: chapter shape", () => {
  test("rejects non-objects, a wrong schema and missing ids", () => {
    expect(problemsOf(null)).toEqual(["chapter: expected an object"]);
    expect(problemsOf({ ...chapter(), schema: 2 })).toEqual(["c9.schema: expected 1"]);
    expect(problemsOf({ ...chapter(), id: "" })).toContain("chapter.id: expected a non-empty string");
    expect(problemsOf({ ...chapter(), client: 5 })).toContain("c9.client: expected a non-empty string");
    expect(problemsOf({ ...chapter(), levels: [] })).toEqual(["c9.levels: expected a non-empty array"]);
  });
  test("level ids are unique inside a chapter", () => {
    expect(problemsOf(chapter([validLevel(), validLevel()]))).toEqual(['c9.levels[1].id: duplicate "c9-l01"']);
  });
  test("a level must be an object with an id", () => {
    expect(problemsOf(chapter([7]))).toEqual(["c9.levels[0]: expected an object"]);
    expect(problemsOf(withLevel({ id: 3 }))).toContain("c9.levels[0].id: expected a non-empty string");
  });
});

describe("parseChapter: container", () => {
  const p = "c9.levels[0].container";
  test("kind and size", () => {
    expect(problemsOf(withLevel({ container: { kind: "barrel", w: 3, h: 2 } }))).toEqual([`${p}.kind: expected box | suitcase`]);
    expect(problemsOf(withLevel({ container: { kind: "box", w: 0, h: 2 } }))).toContain(`${p}.w: expected an integer 1..12`);
    expect(problemsOf(withLevel({ container: { kind: "box", w: 3, h: 13 } }))).toContain(`${p}.h: expected an integer 1..12`);
    expect(problemsOf(withLevel({ container: "box" }))).toEqual([`${p}: expected an object`]);
  });
  test("blocked cells must be inside and unique", () => {
    expect(problemsOf(withLevel({ container: { kind: "box", w: 3, h: 2, blocked: [[3, 0]] } }))).toContain(`${p}.blocked[0]: cell 3,0 is outside 3×2`);
    expect(problemsOf(withLevel({ container: { kind: "box", w: 3, h: 2, blocked: "x" } }))).toContain(`${p}.blocked: expected an array of [x, y]`);
    expect(problemsOf(withLevel({ container: { kind: "box", w: 3, h: 2, blocked: [[1]] } }))).toContain(`${p}.blocked[0]: expected [x, y] integers`);
  });
  test("obstacles: known def, inside, not on blocked cells or each other", () => {
    const box = (obstacles: unknown, blocked: unknown = []) => withLevel({ container: { kind: "box", w: 3, h: 2, blocked, obstacles } });
    expect(problemsOf(box([{ def: "piano", x: 0, y: 0 }]))).toContain(`${p}.obstacles[0].def: unknown item "piano"`);
    expect(problemsOf(box([{ def: "cat", x: 2, y: 0 }]))).toContain(`${p}.obstacles[0]: cell 3,0 is outside 3×2`);
    expect(problemsOf(box([{ def: "cat", x: 0, y: 0 }], [[1, 0]]))).toContain(`${p}.obstacles[0]: cell 1,0 is already taken`);
    expect(problemsOf(box([{ def: "cat", x: 0, y: 0 }, { def: "dot", x: 1, y: 0 }]))).toContain(`${p}.obstacles[1]: cell 1,0 is already taken`);
    expect(problemsOf(box([{ def: "cat", x: 0, y: 0, rot: 4 }]))).toContain(`${p}.obstacles[0].rot: expected 0..3`);
    expect(problemsOf(box([{ def: "cat", x: "0", y: 0 }]))).toContain(`${p}.obstacles[0].x: expected an integer`);
    expect(problemsOf(box(["cat"]))).toContain(`${p}.obstacles[0]: expected an object`);
  });
});

describe("parseChapter: items, gift, tray rotation", () => {
  const p = "c9.levels[0]";
  test("items are known ids", () => {
    expect(problemsOf(withLevel({ items: ["bar3", "sockz", "dot"] }))).toContain(`${p}.items[1]: unknown item "sockz"`);
    expect(problemsOf(withLevel({ items: [] }))).toContain(`${p}.items: expected a non-empty array of item ids`);
  });
  test("gift is optional, null or a known id", () => {
    expect(problemsOf(withLevel({ gift: null }))).toEqual([]);
    expect(problemsOf(withLevel({ gift: "piano" }))).toContain(`${p}.gift: unknown item "piano"`);
  });
  test("tray rotation: 0..3, not longer than the tray, never on a this-side-up item", () => {
    expect(problemsOf(withLevel({ trayRot: [0, 7] }))).toContain(`${p}.trayRot[1]: expected 0..3`);
    expect(problemsOf(withLevel({ trayRot: [0, 0, 0, 0] }))).toContain(`${p}.trayRot: 4 values for 3 items`);
    expect(problemsOf(withLevel({ trayRot: "1" }))).toContain(`${p}.trayRot: expected an array`);
    const jarLevel = { container: { kind: "box", w: 1, h: 2 }, items: ["jar"], solution: [{ i: 0, x: 0, y: 0, rot: 0 }] };
    expect(problemsOf(withLevel({ ...jarLevel, trayRot: [1] }))).toContain(`${p}.trayRot[0]: "jar" cannot be rotated`);
    expect(problemsOf(withLevel(jarLevel))).toEqual([]);
  });
});

describe("parseChapter: solution", () => {
  const p = "c9.levels[0].solution";
  const sol = (s: unknown) => withLevel({ solution: s });
  test("is required and places every item exactly once", () => {
    expect(problemsOf(sol(undefined))).toContain(`${p}: expected an array of placements`);
    expect(problemsOf(sol([{ i: 0, x: 0, y: 0, rot: 0 }, { i: 1, x: 0, y: 1, rot: 0 }]))).toContain(`${p}: item 2 is not placed`);
    expect(problemsOf(sol([{ i: 0, x: 0, y: 0, rot: 0 }, { i: 1, x: 0, y: 1, rot: 0 }, { i: 1, x: 0, y: 1, rot: 0 }]))).toContain(`${p}[2]: item 1 is placed twice`);
  });
  test("placements are well-formed and refer to existing items", () => {
    expect(problemsOf(sol([{ i: 9, x: 0, y: 0, rot: 0 }]))).toContain(`${p}[0].i: no item 9`);
    expect(problemsOf(sol([{ i: 0, x: 0, y: 0, rot: 5 }]))).toContain(`${p}[0].rot: expected 0..3`);
    expect(problemsOf(sol([{ i: 0, x: 0.5, y: 0, rot: 0 }]))).toContain(`${p}[0].x: expected an integer`);
    expect(problemsOf(sol([3]))).toContain(`${p}[0]: expected an object`);
  });
  test("placements must be legal on the board", () => {
    const overlap = [{ i: 0, x: 0, y: 0, rot: 0 }, { i: 1, x: 0, y: 0, rot: 0 }, { i: 2, x: 2, y: 1, rot: 0 }];
    expect(problemsOf(sol(overlap))).toContain(`${p}[1]: "bar2" cannot stand at 0,0 rot 0`);
  });
  test("with a gift, the solution must place the gift too", () => {
    const lvl = withLevel({ container: { kind: "box", w: 3, h: 3 }, gift: "bar3" });
    expect(problemsOf(lvl)).toContain(`${p}: item 3 is not placed`);
  });
});

describe("parseChapter: area", () => {
  test("free cells minus required area must be within 0..2", () => {
    const loose = withLevel({ container: { kind: "box", w: 3, h: 3 } });
    expect(problemsOf(loose)).toContain("c9.levels[0]: 3 free cells left without the gift, allowed 0..2");
  });
});

describe("parseChapter: boundaries", () => {
  const p = "c9.levels[0]";
  test("the largest container side (12) and the last rotation (3) are valid", () => {
    const wide = { container: { kind: "box", w: 12, h: 1 }, items: ["bar3", "bar3", "bar3", "bar3"], trayRot: [3, 0, 0, 0],
      solution: [0, 3, 6, 9].map((x, i) => ({ i, x, y: 0, rot: 0 })) };
    expect(problemsOf(withLevel(wide))).toEqual([]);
    const tall = { container: { kind: "box", w: 1, h: 12 }, items: ["bar3", "bar3", "bar3", "bar3"],
      solution: [0, 3, 6, 9].map((y, i) => ({ i, x: 0, y, rot: 3 })) };
    expect(problemsOf(withLevel(tall))).toEqual([]);
  });
  test("exactly the allowed slack (2 cells) is valid, one more is not, overfull is not", () => {
    expect(problemsOf(withLevel({ container: { kind: "box", w: 4, h: 2 } }))).toEqual([]);
    const overfull = { items: ["bar3", "bar3", "dot"], solution: [{ i: 0, x: 0, y: 0, rot: 0 }, { i: 1, x: 0, y: 1, rot: 0 }, { i: 2, x: 0, y: 0, rot: 0 }] };
    expect(problemsOf(withLevel(overfull))).toContain(`${p}: -1 free cells left without the gift, allowed 0..2`);
  });
  test("cells on the first row and column are inside; negative cells are outside", () => {
    const corner = { container: { kind: "box", w: 3, h: 2, blocked: [[0, 0]] }, items: ["bar2", "bar3"],
      solution: [{ i: 0, x: 1, y: 0, rot: 0 }, { i: 1, x: 0, y: 1, rot: 0 }] };
    expect(problemsOf(withLevel(corner))).toEqual([]);
    const c = `${p}.container`;
    expect(problemsOf(withLevel({ container: { kind: "box", w: 3, h: 2, blocked: [[-1, 0]] } }))).toContain(`${c}.blocked[0]: cell -1,0 is outside 3×2`);
    expect(problemsOf(withLevel({ container: { kind: "box", w: 3, h: 2, blocked: [[0, -1]] } }))).toContain(`${c}.blocked[0]: cell 0,-1 is outside 3×2`);
    expect(problemsOf(withLevel({ container: { kind: "box", w: 3, h: 2, blocked: [[0, 2]] } }))).toContain(`${c}.blocked[0]: cell 0,2 is outside 3×2`);
  });
  test("a blocked cell listed twice is reported; obstacles must be an array", () => {
    const c = `${p}.container`;
    expect(problemsOf(withLevel({ container: { kind: "box", w: 3, h: 2, blocked: [[1, 1], [1, 1]] } }))).toContain(`${c}.blocked[1]: cell 1,1 is already taken`);
    expect(problemsOf(withLevel({ container: { kind: "box", w: 3, h: 2, obstacles: {} } }))).toEqual([`${c}.obstacles: expected an array`]);
  });
  test("one-letter ids are fine; an obstacle without rot lies unrotated", () => {
    expect(problemsOf({ ...chapter(), client: "x" })).toEqual([]);
    const lvl = { container: { kind: "box", w: 3, h: 2, obstacles: [{ def: "cat", x: 0, y: 0 }] }, items: ["bar3", "dot"],
      solution: [{ i: 0, x: 0, y: 1, rot: 0 }, { i: 1, x: 2, y: 0, rot: 0 }] };
    const ch = parseChapter(chapter([{ ...validLevel(), ...lvl }]), catalog);
    expect(ch.levels[0]?.container.obstacles).toEqual([{ def: "cat", x: 0, y: 0, rot: 0 }]);
  });
  test("item numbers run from 0 to count-1", () => {
    expect(problemsOf(withLevel({ solution: [{ i: 3, x: 0, y: 0, rot: 0 }] }))).toContain(`${p}.solution[0].i: no item 3`);
  });
  test("the first item can be the missing one; negative item numbers do not exist", () => {
    expect(problemsOf(withLevel({ solution: [{ i: 1, x: 0, y: 1, rot: 0 }, { i: 2, x: 2, y: 1, rot: 0 }] }))).toContain(`${p}.solution: item 0 is not placed`);
    expect(problemsOf(withLevel({ solution: [{ i: -1, x: 0, y: 0, rot: 0 }] }))).toContain(`${p}.solution[0].i: no item -1`);
  });
  test("two levels without ids are not reported as duplicates of each other", () => {
    const noId = { ...validLevel(), id: undefined };
    expect(problemsOf(chapter([noId, noId]))).toEqual(["c9.levels[0].id: expected a non-empty string", "c9.levels[1].id: expected a non-empty string"]);
  });
  test("meta, when present, is an object of strings", () => {
    expect(problemsOf(withLevel({ meta: "x" }))).toEqual([`${p}.meta: expected an object`]);
    expect(problemsOf(withLevel({ meta: { story: 5 } }))).toEqual([`${p}.meta.story: expected a string`]);
    expect(problemsOf(withLevel({ meta: { teaches: false } }))).toEqual([`${p}.meta.teaches: expected a string`]);
  });
});

describe("parseChapter: items inside items (docs/features/nesting.md N13)", () => {
  const p = "c9.levels[0].solution";
  /** A 2×2 box filled by a bag; a bar and two dots fill the bag. Contents are listed before their host. */
  const packed = () => ({
    container: { kind: "box", w: 2, h: 2 },
    items: ["bag", "bar2", "dot", "dot"],
    solution: [
      { i: 1, x: 0, y: 0, rot: 0, in: 0 },
      { i: 2, x: 0, y: 1, rot: 0, in: 0 },
      { i: 3, x: 1, y: 1, rot: 0, in: 0 },
      { i: 0, x: 0, y: 0, rot: 0 },
    ],
  });
  test("a placement may lie in another item; hosts go first whatever the order; free cells count the board only", () => {
    expect(problemsOf(withLevel(packed()))).toEqual([]);
    const l = parseChapter(withLevel(packed()), catalog).levels[0];
    expect(l?.solution?.[0]).toEqual({ i: 1, x: 0, y: 0, rot: 0, in: 0 });
    expect(l?.solution?.[3]).toEqual({ i: 0, x: 0, y: 0, rot: 0 });
  });
  test("`in` names another existing item", () => {
    const sol = (host: unknown) => withLevel({ ...packed(), solution: [{ ...packed().solution[0], in: host }, ...packed().solution.slice(1)] });
    expect(problemsOf(sol(9))).toContain(`${p}[0].in: no item 9`);
    expect(problemsOf(sol(-1))).toContain(`${p}[0].in: no item -1`);
    expect(problemsOf(sol(0.5))).toContain(`${p}[0].in: expected an integer`);
  });
  test("the host must hold the item: a plain item holds nothing, walls and other contents take room", () => {
    const lvl = packed();
    const inDot = withLevel({ ...lvl, solution: [{ i: 1, x: 0, y: 0, rot: 0, in: 2 }, ...lvl.solution.slice(1)] });
    expect(problemsOf(inDot)).toContain(`${p}[0]: "bar2" cannot stand at 0,0 rot 0 in 2`);
    const overlap = withLevel({ ...lvl, solution: [lvl.solution[0], { ...lvl.solution[1], y: 0 }, ...lvl.solution.slice(2)] });
    expect(problemsOf(overlap)).toContain(`${p}[1]: "dot" cannot stand at 0,0 rot 0 in 0`);
  });
  test("a loop of hosts is reported once per placement in it", () => {
    const loop = { container: { kind: "box", w: 2, h: 2 }, items: ["bag", "bag"],
      solution: [{ i: 0, x: 0, y: 0, rot: 0, in: 1 }, { i: 1, x: 0, y: 0, rot: 0, in: 0 }] };
    const problems = problemsOf(withLevel(loop));
    expect(problems).toContain(`${p}[0]: lies in a loop of hosts`);
    expect(problems).toContain(`${p}[1]: lies in a loop of hosts`);
    const self = { ...loop, items: ["bag"], container: { kind: "box", w: 2, h: 1 }, solution: [{ i: 0, x: 0, y: 0, rot: 0, in: 0 }] };
    expect(problemsOf(withLevel(self))).toContain(`${p}[0]: lies in a loop of hosts`);
  });
});

describe("LevelDataError", () => {
  test("lists every problem in the message", () => {
    try {
      parseChapter({ schema: 1, id: "", client: "", levels: [] }, catalog);
    } catch (e) {
      expect(e instanceof LevelDataError).toBe(true);
      expect((e as LevelDataError).problems).toHaveLength(3);
      expect((e as Error).message).toContain("3 problem(s)");
      return;
    }
    throw new Error("expected LevelDataError");
  });
});
