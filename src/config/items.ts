import type { ItemDefData } from "../core/catalog";

/**
 * Item catalog v0 (docs/GDD.md §4, chapter 1 «Бабушкина посылка»). The only place where item shapes live.
 * Shape rows at rotation 0, "X" = cell. Names shown to the player come from src/i18n by `item.<id>`.
 * Nesting and rule tags (valenok, jam, bubblebox, teapot) arrive in S2; for now they are plain shapes.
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
  /** S2: container, 1 cell inside the shaft. */
  { id: "valenok", shape: ["X.", "X.", "XX"] },
  /** S2: fragile. */
  { id: "jam", shape: ["X"] },
  /** S2: padded container, 1×2 inside. */
  { id: "bubblebox", shape: ["XX", "XX"] },
  /** S2: container, 1 cell inside. */
  { id: "teapot", shape: ["XX", "XX", "X."] },
];
