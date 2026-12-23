import { describe, expect, test } from "bun:test";
import c1 from "../../levels/c1.json";
import { ITEMS } from "../../src/config/items";
import { BLOCKED } from "../../src/core/board";
import { Catalog } from "../../src/core/catalog";
import { type LevelData, parseChapter } from "../../src/core/level";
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
  test("parses: five levels from Nyura, each teaching one thing", () => {
    expect(chapter.client).toBe("hedgehog_nyura");
    expect(chapter.levels.map((l) => [l.id, l.container.kind, l.container.w, l.container.h, l.gift ?? null, l.meta?.teaches])).toEqual([
      ["c1-l01", "box", 2, 2, null, "drag"],
      ["c1-l02", "box", 3, 2, null, "rotate"],
      ["c1-l03", "box", 3, 3, "chocolate", "gift"],
      ["c1-l04", "box", 4, 3, "chocolate", "plan-for-gift"],
      ["c1-l05", "suitcase", 4, 4, "chocolate", "obstacle"],
    ]);
  });
  test("the items are the ones on paper, in tray order", () => {
    expect(chapter.levels.map((l) => l.items)).toEqual([
      ["mitten", "mitten"],
      ["scarf", "book", "apple"],
      ["sock", "sock", "yarn"],
      ["pie", "sock", "scarf"],
      ["plane", "rainboot", "sock", "apple"],
    ]);
  });
  test("played through a session, every known solution wins, with the gift where there is one", () => {
    [1, 2, 3, 4, 5].forEach((n) => {
      const s = sessionAt(n);
      for (const p of levelAt(n).solution ?? []) {
        while (s.puzzle.get(p.i).loc.rot !== p.rot) s.rotate(p.i);
        expect(s.put(p.i, { where: "board", x: p.x, y: p.y, rot: p.rot })).toBe("changed");
      }
      expect([n, s.puzzle.isSolved(), s.puzzle.isGiftPlaced()]).toEqual([n, true, n >= 3]);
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
});
