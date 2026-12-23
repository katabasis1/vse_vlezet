import { describe, expect, test } from "bun:test";
import { ITEMS } from "../../src/config/items";
import { NESTUI } from "../../src/config/tuning";
import { Catalog } from "../../src/core/catalog";
import { bounds, rotate } from "../../src/core/shape";
import { type Mini, miniRow } from "../../src/systems/minis";

/** GDD §4, catalog v0: id → cells. */
const GDD_AREAS: Record<string, number> = {
  mitten: 2, apple: 1, yarn: 1, book: 2, scarf: 3, sock: 3, pie: 4, plane: 4,
  rainboot: 4, rollpin: 4, chocolate: 2, cat: 2, valenok: 4, jam: 1, bubblebox: 4, teapot: 5, sockball: 1,
};

describe("catalog v0 (GDD §4)", () => {
  test("has every item of the table, with its size, and nothing else", () => {
    const catalog = new Catalog(ITEMS);
    expect(Object.fromEntries(catalog.ids().map((id) => [id, catalog.get(id).area]))).toEqual(GDD_AREAS);
  });
  test("shapes that look alike stay distinct where it matters: the sock is an L, the plane a T, the rain boot a J", () => {
    const catalog = new Catalog(ITEMS);
    expect(catalog.get("sock").rots).toHaveLength(4);
    expect(catalog.get("plane").rots).toHaveLength(4);
    expect(catalog.get("rainboot").rots).toHaveLength(4);
    expect(catalog.get("pie").rots).toHaveLength(1);
  });
  test("containers have their inner grids, everything else has none (GDD §3–4, nesting.md §7)", () => {
    const catalog = new Catalog(ITEMS);
    const inner = Object.fromEntries(
      catalog.ids().flatMap((id) => {
        const g = catalog.get(id).inner;
        return g ? [[id, { w: g.w, h: g.h, open: g.cells.length, scale: g.scale }]] : [];
      }),
    );
    expect(inner).toEqual({
      valenok: { w: 1, h: 1, open: 1, scale: 1 },
      bubblebox: { w: 2, h: 1, open: 2, scale: 1 },
      teapot: { w: 1, h: 1, open: 1, scale: 1 },
    });
  });
  test("on every container at every turn, the mini icons of a full bag stay inside its frame (nest-ui.md U5)", () => {
    const catalog = new Catalog(ITEMS);
    const out = catalog.ids().flatMap((id) => {
      const d = catalog.get(id);
      if (!d.inner) return [];
      const full = Array.from({ length: Math.min(d.inner.cells.length, NESTUI.miniMax) }, (_, idx): Mini => ({ kind: "item", idx }));
      return d.rots.flatMap((rot) => {
        const cells = rotate(d.cells, rot);
        const left = Math.min(...miniRow(full, cells, 1, NESTUI.miniScale).map((m) => m.x)) - NESTUI.miniScale / 2;
        return left < -bounds(cells).w / 2 ? [`${id} rot ${rot}`] : [];
      });
    });
    expect(out).toEqual([]);
  });
});
