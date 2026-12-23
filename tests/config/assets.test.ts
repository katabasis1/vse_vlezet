import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { BUTTONS, FLOOR_ART, FRAME_ART, FRAME_KINDS, HAND_ART, ITEM_ART, LEVEL_PICTURES, buttonArtUrl, buttonKey, buttonLook, frameKey, frameLook, itemKey } from "../../src/config/assets";
import { ITEMS } from "../../src/config/items";
import { ART, HUD, SCREEN, TUTORIAL } from "../../src/config/tuning";
import { CONTAINER_KINDS } from "../../src/core/level";

const DIR = "public/assets/items";

describe("asset manifest (src/config/assets.ts)", () => {
  test("lists exactly the item pictures that are on disk, each a catalog item", () => {
    const onDisk = readdirSync(DIR).filter((f) => f.endsWith(".webp")).map((f) => f.slice(0, -5)).sort();
    expect([...ITEM_ART].sort()).toEqual(onDisk);
    const ids = new Set(ITEMS.map((d) => d.id));
    for (const id of ITEM_ART) expect(ids.has(id)).toBe(true);
  });

  test("frame slices (src/config/frames.json, written by tools/art/frame.py) exist exactly for the frame pictures on disk", () => {
    const onDisk = readdirSync("public/assets/frames").filter((f) => f.endsWith(".webp")).map((f) => f.slice(0, -5)).sort();
    expect(Object.keys(FRAME_ART).sort()).toEqual(onDisk);
    for (const kind of Object.keys(FRAME_ART)) expect(CONTAINER_KINDS).toContain(kind);
  });

  test("the scene loads a frame picture for every kind that has cuts, under its own key", () => {
    expect([...FRAME_KINDS].sort()).toEqual(Object.keys(FRAME_ART).sort());
    expect(frameKey("suitcase")).not.toBe(frameKey("box"));
  });

  test("frame look: the picture and its cuts once loaded; nothing (engine frame) before that or without cuts", () => {
    const loaded = (key: string) => key === frameKey("suitcase");
    expect(frameLook("suitcase", loaded, FRAME_ART)).toEqual({ key: frameKey("suitcase"), slices: FRAME_ART.suitcase! });
    expect(frameLook("box", loaded, FRAME_ART)).toBeUndefined();
    expect(frameLook("suitcase", () => true, {})).toBeUndefined();
  });

  test("the level scene loads every picture once, each from a file on disk, the tutorial hand included", () => {
    const keys = LEVEL_PICTURES.map((p) => p.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const key of [itemKey("mitten"), frameKey("suitcase"), FLOOR_ART.key, buttonKey("undo"), HAND_ART.key]) expect(keys).toContain(key);
    expect(keys).toHaveLength(ITEM_ART.length + FRAME_KINDS.length + 1 + BUTTONS.length + 1);
    for (const p of LEVEL_PICTURES) expect(readFileSync(`public/${p.url}`).length).toBeGreaterThan(0);
  });

  test("the floor tile (written by tools/art/floor.py) is on disk under its URL, with its own key", () => {
    const slash = FLOOR_ART.url.lastIndexOf("/");
    expect(readdirSync(`public/${FLOOR_ART.url.slice(0, slash)}`)).toContain(FLOOR_ART.url.slice(slash + 1));
    expect(FLOOR_ART.key).not.toBe(frameKey("box"));
  });

  test("the open bag's turn button is a round button with its own picture (nest-ui.md U11)", () => {
    expect(BUTTONS).toContain("rotate");
    expect(buttonArtUrl("rotate")).toBe("assets/buttons/rotate.webp");
    expect(LEVEL_PICTURES.map((p) => p.key)).toContain(buttonKey("rotate"));
  });

  test("every button (undo, reset, next, hint, rotate) has its picture on disk (written by tools/art/button.py), and nothing else does", () => {
    const onDisk = readdirSync("public/assets/buttons").filter((f) => f.endsWith(".webp")).map((f) => f.slice(0, -5)).sort();
    expect([...BUTTONS].sort()).toEqual(onDisk);
    for (const id of BUTTONS) expect(`public/${buttonArtUrl(id)}`).toBe(`public/assets/buttons/${id}.webp`);
  });

  test("button look: the picture once loaded; nothing (the engine draws the button) before that or when it failed", () => {
    const loaded = (key: string) => key === buttonKey("undo");
    expect(buttonLook("undo", loaded)).toBe(buttonKey("undo"));
    expect(buttonLook("reset", loaded)).toBeUndefined();
    const keys = new Set([...BUTTONS.map(buttonKey), ...ITEM_ART.map((id) => `item:${id}`), frameKey("box"), FLOOR_ART.key]);
    expect(keys.size).toBe(BUTTONS.length + ITEM_ART.length + 2);
  });

  test("a button picture is only ever scaled down: ART.buttonPx covers the button at the highest device ratio", () => {
    expect(ART.buttonPx).toBeGreaterThanOrEqual(HUD.buttonCssPx * SCREEN.maxDpr);
  });
});

describe("tutorial hand picture (docs/features/tutorial-hand.md §2.3, written by tools/art/hand.py)", () => {
  test("is on disk under its URL, with its own key", () => {
    const slash = HAND_ART.url.lastIndexOf("/");
    expect(readdirSync(`public/${HAND_ART.url.slice(0, slash)}`)).toContain(HAND_ART.url.slice(slash + 1));
    expect([FLOOR_ART.key, frameKey("box"), ...BUTTONS.map(buttonKey)]).not.toContain(HAND_ART.key);
  });

  test("the touch point is the fingertip: inside the picture, near its top, left of the middle (the hand lies below-right)", () => {
    expect(HAND_ART.tip.x).toBeGreaterThan(0);
    expect(HAND_ART.tip.x).toBeLessThan(0.5);
    expect(HAND_ART.tip.y).toBeGreaterThan(0);
    expect(HAND_ART.tip.y).toBeLessThanOrEqual(0.2);
  });

  test("is only ever scaled down: the picture is TUTORIAL.handMaxPx tall at the highest device ratio", () => {
    expect(webpSize(readFileSync(`public/${HAND_ART.url}`)).h).toBe(TUTORIAL.handMaxPx * SCREEN.maxDpr);
  });
});

/** Width and height from a WebP header (VP8X extended, VP8L lossless or VP8 lossy). */
function webpSize(b: Uint8Array): { w: number; h: number } {
  const kind = String.fromCharCode(...b.slice(12, 16));
  const le = (o: number, n: number) => b.slice(o, o + n).reduceRight((v, x) => v * 256 + x, 0);
  if (kind === "VP8X") return { w: le(24, 3) + 1, h: le(27, 3) + 1 };
  if (kind === "VP8L") {
    const bits = le(21, 4);
    return { w: (bits & 0x3fff) + 1, h: ((bits >> 14) & 0x3fff) + 1 };
  }
  return { w: le(26, 2) & 0x3fff, h: le(28, 2) & 0x3fff };
}
