import { describe, expect, test } from "bun:test";
import c1 from "../../levels/c1.json";
import { ITEMS } from "../../src/config/items";
import { BLOCKED } from "../../src/core/board";
import { Catalog } from "../../src/core/catalog";
import { type LevelData, parseChapter, spotOf } from "../../src/core/level";
import { Puzzle } from "../../src/core/puzzle";
import { Session } from "../../src/core/session";

const catalog = new Catalog(ITEMS);
const chapter = parseChapter(c1, catalog);
const levelAt = (n: number): LevelData => {
  const l = chapter.levels[n - 1];
  if (!l) throw new Error(`no level ${n}`);
  return l;
};
const sessionAt = (n: number) => new Session(new Puzzle(levelAt(n), catalog));

describe("chapter 1 «Бабушкина посылка» (GDD §6)", () => {
  test("parses: six levels from Nyura, each teaching one thing", () => {
    expect(chapter.client).toBe("hedgehog_nyura");
    expect(chapter.levels.map((l) => [l.id, l.container.kind, l.container.w, l.container.h, l.gift ?? null, l.meta?.teaches])).toEqual([
      ["c1-l01", "box", 2, 2, null, "drag"],
      ["c1-l02", "box", 3, 2, null, "rotate"],
      ["c1-l03", "box", 3, 3, "chocolate", "gift"],
      ["c1-l04", "box", 4, 3, "chocolate", "plan-for-gift"],
      ["c1-l05", "suitcase", 4, 4, "chocolate", "obstacle"],
      ["c1-l06", "suitcase", 3, 3, null, "nest"],
    ]);
  });
  test("the items are the ones on paper, in tray order", () => {
    expect(chapter.levels.map((l) => l.items)).toEqual([
      ["mitten", "mitten"],
      ["scarf", "book", "apple"],
      ["sock", "sock", "yarn"],
      ["pie", "sock", "scarf"],
      ["plane", "rainboot", "sock", "apple"],
      ["valenok", "valenok", "sockball", "sockball", "sockball"],
    ]);
  });
  test("played through a session, every known solution wins, with the gift where there is one", () => {
    [1, 2, 3, 4, 5, 6].forEach((n) => {
      const s = sessionAt(n);
      for (const p of levelAt(n).solution ?? []) {
        while (s.puzzle.get(p.i).loc.rot !== p.rot) s.rotate(p.i);
        expect(s.put(p.i, spotOf(p))).toBe("changed");
      }
      expect([n, s.puzzle.isSolved(), s.puzzle.isGiftPlaced()]).toEqual([n, true, n >= 3 && n <= 5]);
    });
  });
  test("level 2 teaches turning: the scarf lies turned in the tray and fits nowhere until a tap", () => {
    const s = sessionAt(2);
    const scarf = s.puzzle.get(0);
    expect(scarf.def.id).toBe("scarf");
    const turned = scarf.loc.rot;
    const spots = [0, 1, 2].flatMap((x) => [0, 1].map((y) => [x, y] as const));
    expect(spots.filter(([x, y]) => s.puzzle.canPlace(0, x, y, turned))).toEqual([]);
    expect(s.rotate(0)).toBe("changed");
    expect(spots.filter(([x, y]) => s.puzzle.canPlace(0, x, y, s.puzzle.get(0).loc.rot))).toEqual([[0, 0], [0, 1]]);
  });
  test("level 5: the sleeping cat takes two cells of the suitcase, (1,1) and (2,1)", () => {
    const board = sessionAt(5).puzzle.board;
    expect([board.get(1, 1), board.get(2, 1)]).toEqual([BLOCKED, BLOCKED]);
    expect(board.freeCount()).toBe(14);
  });
  test("level 6 «всё не влезет?!»: the things take more cells than the suitcase has, so only nesting packs them (GDD §3)", () => {
    const puzzle = sessionAt(6).puzzle;
    const area = puzzle.items.reduce((sum, it) => sum + it.def.area, 0);
    expect([area, puzzle.board.usableCount()]).toEqual([11, 9]);
    const inside = (levelAt(6).solution ?? []).filter((p) => p.in !== undefined).map((p) => [puzzle.get(p.i).def.id, puzzle.get(p.in ?? -1).def.id]);
    expect(inside).toEqual([["sockball", "valenok"], ["sockball", "valenok"]]);
  });
  test("level 6 teaches only nesting: both boots lie in the tray turned as in the solution, no turn needed", () => {
    const s = sessionAt(6);
    const board = (levelAt(6).solution ?? []).filter((p) => p.in === undefined);
    expect(board.filter((p) => s.puzzle.get(p.i).loc.rot !== p.rot)).toEqual([]);
  });
  test("level 6: rolled socks drop into a boot lying in the suitcase, and the level is packed", () => {
    const s = sessionAt(6);
    for (const p of (levelAt(6).solution ?? []).filter((q) => q.in === undefined)) {
      while (s.puzzle.get(p.i).loc.rot !== p.rot) s.rotate(p.i);
      s.put(p.i, spotOf(p));
    }
    const balls = s.puzzle.items.filter((it) => it.loc.where === "tray").map((it) => it.idx);
    expect(balls.map((i) => s.puzzle.get(i).def.id)).toEqual(["sockball", "sockball"]);
    expect(s.puzzle.board.freeCount()).toBe(0);
    expect(s.puzzle.isSolved()).toBe(false);
    const boots = s.puzzle.items.filter((it) => it.def.id === "valenok").map((it) => it.idx);
    balls.forEach((b, k) => expect(s.put(b, { where: "inside", host: boots[k] ?? -1, x: 0, y: 0, rot: 0 })).toBe("changed"));
    expect(s.puzzle.isSolved()).toBe(true);
  });
});
