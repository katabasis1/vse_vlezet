import { CONTAINER_KINDS, type ContainerKind } from "../core/level";
import frames from "./frames.json";
import hand from "./hand.json";

/**
 * Item pictures in public/assets/items/<id>.webp, written by tools/art/ingest.py (art/ASSETS.md).
 * An item without a picture is drawn by the engine as coloured cells (temporary, S1.5 brings the rest).
 * tests/config/assets.test.ts keeps this list equal to the files on disk.
 */
export const ITEM_ART: readonly string[] = [
  "apple", "book", "cat", "chocolate", "mitten", "pie", "plane", "rainboot", "rollpin", "scarf", "sock", "sockball", "yarn",
];

export const itemArtUrl = (id: string): string => `assets/items/${id}.webp`;
export const itemKey = (id: string): string => `item:${id}`;

/** The floor tile in public/, written by tools/art/floor.py (docs/features/floor.md); until it loads the camera shows COLORS.floor. */
export const FLOOR_ART = { key: "floor:wood", url: "assets/floor/wood.webp" } as const;

/**
 * Container frame pictures in public/assets/frames/<kind>.webp and their NineSlice cuts in texture px, both written by
 * tools/art/frame.py (docs/features/container-frames.md). tileX / tileY: the side repeats one period of its pattern;
 * false: the side is plain and one piece stretches. A kind without an entry keeps the engine-drawn frame.
 */
export interface FrameSlices {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
  readonly tileX: boolean;
  readonly tileY: boolean;
}

export const FRAME_ART: Readonly<Partial<Record<ContainerKind, FrameSlices>>> = frames;

/** Container kinds that have a frame picture: the scene loads these. */
export const FRAME_KINDS: readonly ContainerKind[] = CONTAINER_KINDS.filter((k) => FRAME_ART[k]);

export const frameArtUrl = (kind: ContainerKind): string => `assets/frames/${kind}.webp`;
export const frameKey = (kind: ContainerKind): string => `frame:${kind}`;

/** A loaded frame picture with its cuts. */
export interface FrameLook {
  readonly key: string;
  readonly slices: FrameSlices;
}

/** The frame picture of a kind when it has cuts and its texture loaded; undefined → the engine frame alone. */
export function frameLook(kind: ContainerKind, loaded: (key: string) => boolean, art = FRAME_ART): FrameLook | undefined {
  const slices = art[kind];
  return slices && loaded(frameKey(kind)) ? { key: frameKey(kind), slices } : undefined;
}

/**
 * Round buttons (docs/features/buttons.md, D-027): one picture each in public/assets/buttons/<id>.webp, written by
 * tools/art/button.py — the whole button, disc and icon. "Again" on the result card is the reset button; hint waits
 * for S3.4; rotate turns the open bag (nest-ui.md U11) and stands under its grid, not in the band.
 * tests/config/assets.test.ts keeps this list equal to the files on disk.
 */
export const BUTTONS = ["undo", "reset", "next", "hint", "rotate"] as const;
export type ButtonId = (typeof BUTTONS)[number];

export const buttonArtUrl = (id: ButtonId): string => `assets/buttons/${id}.webp`;
export const buttonKey = (id: ButtonId): string => `button:${id}`;

/** The picture's key once its texture loaded; undefined → the engine draws the button (disc and line icon). */
export function buttonLook(id: ButtonId, loaded: (key: string) => boolean): string | undefined {
  return loaded(buttonKey(id)) ? buttonKey(id) : undefined;
}

/**
 * Tutorial hand (docs/features/tutorial-hand.md §2.3): public/assets/hand/point.webp and its touch point `tip` (the
 * middle of the fingertip) as shares of the picture, both written by tools/art/hand.py. Not loaded → the engine draws
 * a touch circle there.
 */
export const HAND_ART = { key: "hand:point", url: "assets/hand/point.webp", tip: hand.tip } as const;

/** A picture the level scene loads: its texture key and its URL under public/. */
export interface Picture {
  readonly key: string;
  readonly url: string;
}

/** Every picture of the level scene, each key once: items, container frames, floor, buttons, the tutorial hand. */
export const LEVEL_PICTURES: readonly Picture[] = [
  ...ITEM_ART.map((id) => ({ key: itemKey(id), url: itemArtUrl(id) })),
  ...FRAME_KINDS.map((k) => ({ key: frameKey(k), url: frameArtUrl(k) })),
  { key: FLOOR_ART.key, url: FLOOR_ART.url },
  ...BUTTONS.map((id) => ({ key: buttonKey(id), url: buttonArtUrl(id) })),
  { key: HAND_ART.key, url: HAND_ART.url },
];
