import type { ItemDefData } from "../core/catalog";

/**
 * Item catalog v0 (docs/GDD.md §4, chapter 1 «Бабушкина посылка»). The only place where item shapes live.
 * Shape rows at rotation 0, "X" = cell. Names shown to the player come from src/i18n by `item.<id>`.
 * Containers carry `inner` (docs/features/nesting.md N1, numbers in §7). Rule tags (jam fragile, bubblebox padded) arrive
 * in S2.3.
 */
export const ITEMS: readonly ItemDefData[] = [
  { id: "mitten", shape: ["XX"] },
  { id: "apple", shape: ["X"] },
  { id: "yarn", shape: ["X"] },
  { id: "book", shape: ["XX"] },
  { id: "scarf", shape: ["XXX"] },
  /** A sock lying flat: the heel makes the corner (ART_BIBLE §2: the object fits the shape, not the other way). */
  { id: "sock", shape: ["X.", "XX"] },
  { id: "pie", shape: ["XX", "XX"] },
  { id: "plane", shape: ["XXX", ".X."] },
  /** A rain boot lying on its side: shaft along the bottom row, foot up the left column. */
  { id: "rainboot", shape: ["X..", "XXX"] },
  { id: "rollpin", shape: ["XXXX"] },
  /** The usual gift: levels name it in `gift`. */
  { id: "chocolate", shape: ["XX"] },
  /** Sleeping cat: used as an obstacle, never in the tray. */
  { id: "cat", shape: ["XX"] },
  /** Container: 1 cell inside the shaft (the level 6 aha: socks go in the boot). */
  { id: "valenok", shape: ["X.", "X.", "XX"], inner: { shape: ["X"] } },
  /** S2: fragile. */
  { id: "jam", shape: ["X"] },
  /** Container, 1×2 inside: the padding takes the rest. S2.3 tags it padded. */
  { id: "bubblebox", shape: ["XX", "XX"], inner: { shape: ["XX"] } },
  /** Container: 1 cell inside, the cavity nobody expects (level 8). */
  { id: "teapot", shape: ["XX", "XX", "X."], inner: { shape: ["X"] } },
  /** A pair of wool socks rolled into a ball: fits the boot's shaft, where the sock (3 cells) does not (GDD §3, level 6). */
  { id: "sockball", shape: ["X"] },
];
