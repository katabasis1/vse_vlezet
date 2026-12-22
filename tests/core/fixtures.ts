import { Catalog, type ItemDefData } from "../../src/core/catalog";
import type { LevelData } from "../../src/core/level";

export const DEFS: ItemDefData[] = [
  { id: "dot", shape: ["X"] },
  { id: "bar2", shape: ["XX"] },
  { id: "bar3", shape: ["XXX"] },
  { id: "ell", shape: ["X.", "XX"], tags: ["soft"] },
  { id: "sq", shape: ["XX", "XX"] },
  { id: "tee", shape: ["XXX", ".X."] },
  { id: "jar", shape: ["X", "X"], noRotate: true },
  { id: "cat", shape: ["XX"] },
];
export const catalog = new Catalog(DEFS);

export function level(over: Partial<LevelData> = {}): LevelData {
  return { id: "t", container: { kind: "box", w: 3, h: 2 }, items: ["bar3", "bar2", "dot"], ...over };
}
