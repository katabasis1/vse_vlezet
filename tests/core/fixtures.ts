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
  /** Containers (docs/features/nesting.md). A soft bag: the same 2×2 inside as outside. */
  { id: "bag", shape: ["XX", "XX"], inner: { shape: ["XX", "XX"] } },
  /** One cell inside an L. */
  { id: "boot", shape: ["X.", "XX"], inner: { shape: ["X"] } },
  /** A pencil case: 2×1 outside, 4×2 half cells inside. */
  { id: "case", shape: ["XX"], inner: { shape: ["XXXX", "XXXX"], scale: 0.5 } },
  /** A ring: one half cell, lives only in half-cell grids. */
  { id: "ring", shape: ["X"], scale: 0.5 },
  /** Walls inside: only the bottom row and the top-left cell are open. Empty rows and columns around are trimmed. */
  { id: "hook", shape: ["XXX"], inner: { shape: ["....", "X...", "XXX."] } },
];
export const catalog = new Catalog(DEFS);

export function level(over: Partial<LevelData> = {}): LevelData {
  return { id: "t", container: { kind: "box", w: 3, h: 2 }, items: ["bar3", "bar2", "dot"], ...over };
}
