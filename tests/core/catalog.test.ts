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

describe("Catalog: inner grids and scale (docs/features/nesting.md N1, N2)", () => {
  test("a plain item holds nothing and is measured in whole cells", () => {
    const dot = catalog.get("dot");
    expect(dot.inner).toBeUndefined();
    expect(dot.scale).toBe(1);
  });
  test("a container gets its inner grid: size, open cells, walls, whole cells by default", () => {
    const bag = catalog.get("bag").inner;
    expect(bag).toEqual({ w: 2, h: 2, cells: [[0, 0], [1, 0], [0, 1], [1, 1]], walls: [], scale: 1 });
  });
  test("walls are the cells of the inner frame that are not open; empty edges are trimmed", () => {
    const hook = catalog.get("hook").inner;
    expect(hook?.w).toBe(3);
    expect(hook?.h).toBe(2);
    expect(hook?.cells).toEqual([[0, 0], [0, 1], [1, 1], [2, 1]]);
    expect(hook?.walls).toEqual([[1, 0], [2, 0]]);
  });
  test("a wall in the left column counts too", () => {
    const cup = new Catalog([{ id: "cup", shape: ["XX"], inner: { shape: [".X", "XX"] } }]).get("cup").inner;
    expect(cup?.walls).toEqual([[0, 0]]);
  });
  test("half-cell grids and half-cell items keep their scale", () => {
    expect(catalog.get("case").inner?.scale).toBe(0.5);
    expect(catalog.get("ring").scale).toBe(0.5);
  });
  test("an inner grid without open cells is a data error", () => {
    expect(() => new Catalog([{ id: "a", shape: ["X"], inner: { shape: [".."] } }])).toThrow("Empty shape");
  });
});
