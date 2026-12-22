import { describe, expect, test } from "bun:test";
import { Catalog } from "../../src/core/catalog";
import { catalog } from "./fixtures";

describe("Catalog", () => {
  test("builds definitions with cells, area, tags and distinct rotations", () => {
    const ell = catalog.get("ell");
    expect(ell.cells).toEqual([[0, 0], [0, 1], [1, 1]]);
    expect(ell.area).toBe(3);
    expect(ell.tags.has("soft")).toBe(true);
    expect(ell.noRotate).toBe(false);
    expect(ell.rots).toEqual([0, 1, 2, 3]);
    expect(catalog.get("sq").rots).toEqual([0]);
    expect(catalog.get("dot").tags.size).toBe(0);
  });
  test("a this-side-up item has only rotation 0", () => {
    const jar = catalog.get("jar");
    expect(jar.noRotate).toBe(true);
    expect(jar.rots).toEqual([0]);
  });
  test("knows its ids and rejects unknown ones", () => {
    expect(catalog.has("tee")).toBe(true);
    expect(catalog.has("piano")).toBe(false);
    expect(catalog.ids()).toContain("bar3");
    expect(() => catalog.get("piano")).toThrow("Unknown item id: piano");
  });
  test("duplicate ids are a data error", () => {
    expect(() => new Catalog([{ id: "a", shape: ["X"] }, { id: "a", shape: ["XX"] }])).toThrow("Duplicate item id: a");
  });
});
