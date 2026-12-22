"""Turn a generated picture into a game sprite that sits on its cells (ART_BIBLE §2, §8).
  python3 tools/art/ingest.py ID PICTURE [--status temp|final]
Background: alpha from the file, or solid magenta #FF00FF keyed out (only the part connected to the border).
Writes art/source/raw/ID.webp (the picture, for re-fitting), art/source/ID.png (fitted, 128 px per cell),
public/assets/items/ID.webp (game), and prints three checks (ART_BIBLE §2):
  proportions — the drawing's width/height against the real object (`real:` in art/prompts/ID.md), within ART.maxAspectError;
  shape — coverage per cell against ART.minCellCoverage and spill outside the shape against ART.maxSpill;
  outline — the outer OUTLINE_PX of the drawing against COLORS.lining, plate and tray, at least 3:1 (WCAG 2.1 SC 1.4.11):
  a light item is told from the lining by its outline alone, a white sticker border or no outline fails (D-028).
Exit code 1 when any fails. Running it twice gives the same files.
"""
import sys
import numpy as np
from PIL import Image
from scipy import ndimage
from catalog import ROOT, front, load, real_aspect, size
from wcag import NON_TEXT, hexrgb, luminance

KEY = np.array([255.0, 0.0, 255.0])
OPAQUE = 250  # a generator's "transparent PNG" stops at alpha 250–254 inside the drawing: that is solid, not see-through
OUTLINE_PX = 3  # outer band of the fitted drawing sampled as its outline: the board CA line is ~2 px at 128 px per cell
OUTLINE_SHARE = 25  # percentile of the band's luminance taken as the outline: a 1-px line of a 3-px band is a third
UNDER = ("lining", "plate", "tray")  # what an item lies on: an empty cell, its own plate, the tray


def magenta_alpha(rgb, seeds=()):
    """Alpha from 'how magenta' a pixel is: key → 0, any colour with G >= min(R, B) → 1.
    Background = magenta connected to the border, plus magenta connected to any (x, y) in seeds (a frame's hole)."""
    strength = np.clip(np.minimum(rgb[..., 0], rgb[..., 2]) - rgb[..., 1], 0, None)
    bg = strength > 120
    labels, _ = ndimage.label(bg)
    inner = [labels[y, x] for x, y in seeds]
    border = np.unique(np.concatenate([labels[0], labels[-1], labels[:, 0], labels[:, -1], inner]))
    outside = np.isin(labels, border[border > 0])
    near = ndimage.binary_dilation(outside, iterations=3)
    alpha = np.where(near, 1.0 - np.clip(strength / 240.0, 0, 1), 1.0)
    alpha[outside] = 0.0
    a = alpha[..., None]
    fg = np.where(a > 0.02, (rgb - (1 - a) * KEY) / np.maximum(a, 0.02), 0)
    return np.dstack([np.clip(fg, 0, 255), alpha * 255]).astype(np.uint8)


def cutout(img, seeds=()):
    rgba = np.asarray(img.convert("RGBA")).astype(np.float64)
    if rgba[..., 3].min() < OPAQUE:
        alpha = rgba[..., 3]
        rgba[..., 3] = np.where(alpha >= OPAQUE, 255, alpha)
        return Image.fromarray(rgba.astype(np.uint8), "RGBA")
    return Image.fromarray(magenta_alpha(rgba[..., :3], seeds), "RGBA")


def trim(sprite):
    """The drawing without its empty border."""
    return sprite.crop(sprite.getchannel("A").point(lambda v: 255 if v > 12 else 0).getbbox())


def fit(sprite, w, h, cell, inset):
    fw, fh = w * cell, h * cell
    k = min((fw - 2 * inset) / sprite.width, (fh - 2 * inset) / sprite.height)
    sprite = sprite.resize((max(1, round(sprite.width * k)), max(1, round(sprite.height * k))), Image.LANCZOS)
    frame = Image.new("RGBA", (fw, fh), (0, 0, 0, 0))
    frame.alpha_composite(sprite, ((fw - sprite.width) // 2, (fh - sprite.height) // 2))
    return frame


def measure(frame, shape, cell):
    """Per-cell coverage of own cells and the share of drawn pixels that sit in cells outside the shape."""
    solid = np.asarray(frame.getchannel("A")) > 127
    cover, spill = {}, 0
    for y, row in enumerate(shape):
        for x, ch in enumerate(row.ljust(len(shape[0]), ".")):
            part = solid[y * cell:(y + 1) * cell, x * cell:(x + 1) * cell]
            if ch == "X":
                cover[(x, y)] = part.mean()
            else:
                spill += part.sum()
    return cover, spill / max(1, solid.sum())


def outline_contrast(frame, colors):
    """Worst contrast of the drawing's outline to UNDER: the OUTLINE_SHARE percentile luminance of its outer
    OUTLINE_PX band, opaque pixels only (the antialiased rim is the lining showing through, not the drawing)."""
    rgba = np.asarray(frame)
    solid = rgba[..., 3] == 255
    band = solid & ~ndimage.binary_erosion(solid, iterations=OUTLINE_PX)
    edge = np.percentile([luminance(px) for px in rgba[band][:, :3]], OUTLINE_SHARE)
    return min(((max(edge, luminance(hexrgb(colors[k]))) + 0.05) / (min(edge, luminance(hexrgb(colors[k]))) + 0.05), k)
               for k in UNDER)


def main():
    item, src = sys.argv[1], sys.argv[2]
    shapes, art, colors = load()
    shape = shapes[item]
    w, h = size(shape)
    picture = Image.open(src)
    (ROOT / "art/source/raw").mkdir(parents=True, exist_ok=True)
    (ROOT / "public/assets/items").mkdir(parents=True, exist_ok=True)
    keep = "RGBA" if "A" in picture.getbands() else "RGB"  # a cut-out picture keeps its alpha, or re-fitting finds no edge
    picture.convert(keep).save(ROOT / f"art/source/raw/{item}.webp", quality=92, method=6)
    drawing = trim(cutout(picture))
    real = real_aspect(front((ROOT / f"art/prompts/{item}.md").read_text()))
    aspect_err = drawing.width / drawing.height / real - 1
    frame = fit(drawing, w, h, art["sourceCellPx"], art["insetPx"])
    frame.save(ROOT / f"art/source/{item}.png", optimize=True)
    frame.save(ROOT / f"public/assets/items/{item}.webp", quality=90, method=6)
    cover, spill = measure(frame, shape, art["sourceCellPx"])
    worst = min(cover.values())
    edge, under = outline_contrast(frame, colors)
    true_to_life = abs(aspect_err) <= art["maxAspectError"]
    fits = worst >= art["minCellCoverage"] and spill <= art["maxSpill"]
    outlined = edge >= NON_TEXT
    cells = " ".join(f"{x},{y}:{v:.0%}" for (x, y), v in sorted(cover.items(), key=lambda kv: kv[0][::-1]))
    print(f"[ingest] {item} {w}x{h} proportions {drawing.width / drawing.height:.2f} vs real {real:.2f} ({aspect_err:+.0%})"
          f" → {'OK' if true_to_life else 'FAIL: redraw true to life, never stretch'}")
    print(f"[ingest] {item} cover {cells} | min {worst:.0%} spill {spill:.1%} → {'OK' if fits else 'FAIL'}")
    print(f"[ingest] {item} outline vs COLORS.{under} {edge:.1f}:1"
          f" → {'OK' if outlined else f'FAIL: under {NON_TEXT}:1, a thin dark outline all round (ART_BIBLE §2)'}")
    sys.exit(0 if true_to_life and fits and outlined else 1)


if __name__ == "__main__":
    main()
