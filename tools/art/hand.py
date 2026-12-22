"""Tutorial hand picture (docs/features/tutorial-hand.md §2.3, ART_BIBLE §6): a generated picture → the game sprite.
  python3 tools/art/hand.py PICTURE
Background: alpha from the file, solid magenta #FF00FF, or plain white (the generator often ignores "magenta"): only
the part connected to the border is keyed out; the dark outline closes the hand, so light skin inside stays.
Writes:
  art/source/raw/hand.webp      the picture as given (for re-cutting)
  public/assets/hand/point.webp trimmed, outline grown by GROW, TUTORIAL.handMaxPx × SCREEN.maxDpr px tall: the
                                game only scales it down
  src/config/hand.json          HAND_ART.tip, the touch point as shares of the picture: the middle of the fingertip
and prints the checks; exit code 1 when one fails:
  tip     — on the hand, in the top TIP_TOP of the picture, left of its middle (the hand lies below-right of the
            point, so it does not cover the item, tutorial-hand.md §3 Clarity);
  outline — the outer band of the drawing against COLORS.floor at least 3:1 (WCAG 2.1 SC 1.4.11), as items (D-028).
Running it twice gives the same files.
"""
import json
import sys
import numpy as np
from PIL import Image
from scipy import ndimage
from catalog import ROOT, numbers
from ingest import OUTLINE_PX, OUTLINE_SHARE, cutout, trim
from wcag import NON_TEXT, hexrgb, luminance

WHITE_MIN = 228  # a background pixel: every channel at least this…
WHITE_GREY = 18  # …and channels this close (a pale warm highlight on the skin is not grey)
TIP_BAND = 0.06  # the fingertip: the top 6% of the drawing's height; its middle is the touch point
TIP_TOP = 0.2
GROW = 0.006  # outline added around the drawing, share of its height: ~1 px at 192 px, so the line weighs as an item's
#              (~1.5 px at 128 px a cell, the hand is 1.2 cells) and holds 3:1 to the floor; the generator's is thinner
OUT = {
    "raw": ROOT / "art/source/raw/hand.webp",
    "game": ROOT / "public/assets/hand/point.webp",
    "json": ROOT / "src/config/hand.json",
}


def white_alpha(rgb):
    """Alpha for a picture on white: white connected to the border → 0; the antialiased rim between it and the dark
    outline gets alpha by how dark it is, its colour unmixed from white."""
    light = (rgb.min(axis=2) >= WHITE_MIN) & (np.ptp(rgb, axis=2) <= WHITE_GREY)
    labels, _ = ndimage.label(light)
    border = np.unique(np.concatenate([labels[0], labels[-1], labels[:, 0], labels[:, -1]]))
    outside = np.isin(labels, border[border > 0])
    rim = ndimage.binary_dilation(outside, iterations=3) & ~outside
    lum = rgb.mean(axis=2)
    alpha = np.where(rim, np.clip((255.0 - lum) / (255.0 - 90.0), 0, 1), 1.0)
    alpha[outside] = 0.0
    a = np.maximum(alpha[..., None], 0.02)
    fg = np.clip((rgb - (1 - a) * 255.0) / a, 0, 255)
    return np.dstack([fg, alpha * 255]).astype(np.uint8)


def on_white(rgba):
    edge = np.concatenate([rgba[0], rgba[-1], rgba[:, 0], rgba[:, -1]])[:, :3]
    return np.median(edge.min(axis=1)) >= WHITE_MIN


def cut(picture):
    rgba = np.asarray(picture.convert("RGBA")).astype(np.float64)
    if rgba[..., 3].min() == 255 and on_white(rgba):
        return Image.fromarray(white_alpha(rgba[..., :3]), "RGBA")
    return cutout(picture)


def grown(drawing, outline):
    """The drawing over a GROW-wide band of `outline` colour around it, antialiased (distance to the drawing)."""
    alpha = np.asarray(drawing.getchannel("A")).astype(np.float64) / 255.0
    pad = int(np.ceil(GROW * drawing.height)) + 2
    alpha = np.pad(alpha, pad)
    dist = ndimage.distance_transform_edt(alpha < 0.5)
    band = np.clip(GROW * drawing.height - dist + 0.5, 0, 1)
    under = Image.new("RGBA", (alpha.shape[1], alpha.shape[0]), (*outline, 0))
    under.putalpha(Image.fromarray((band * 255).astype(np.uint8)))
    under.alpha_composite(drawing, (pad, pad))
    return under


def tip_of(sprite):
    """Middle of the fingertip, shares of the picture: centroid of the solid pixels in the top TIP_BAND rows."""
    solid = np.asarray(sprite.getchannel("A")) > 127
    top = np.where(solid.any(axis=1))[0][0]
    band = solid.copy()
    band[top + max(1, round(TIP_BAND * sprite.height)):] = False
    ys, xs = np.nonzero(band)
    return round((xs.mean() + 0.5) / sprite.width, 3), round((ys.mean() + 0.5) / sprite.height, 3)


def outline_contrast(sprite, floor):
    rgba = np.asarray(sprite)
    solid = rgba[..., 3] == 255
    ring = solid & ~ndimage.binary_erosion(solid, iterations=OUTLINE_PX)
    edge = np.percentile([luminance(px) for px in rgba[ring][:, :3]], OUTLINE_SHARE)
    lo, hi = sorted((edge, luminance(hexrgb(floor))))
    return (hi + 0.05) / (lo + 0.05)


def main():
    src = sys.argv[1]
    cfg = numbers()
    height = round(cfg["TUTORIAL"]["handMaxPx"] * cfg["SCREEN"]["maxDpr"])
    picture = Image.open(src)
    for p in OUT.values():
        p.parent.mkdir(parents=True, exist_ok=True)
    picture.convert("RGBA" if "A" in picture.getbands() else "RGB").save(OUT["raw"], quality=92, method=6)
    drawing = trim(grown(trim(cut(picture)), tuple(int(v) for v in hexrgb(cfg["COLORS"]["outline"]))))
    sprite = drawing.resize((round(drawing.width * height / drawing.height), height), Image.LANCZOS)
    sprite.save(OUT["game"], quality=90, method=6)
    x, y = tip_of(sprite)
    OUT["json"].write_text(json.dumps({"tip": {"x": x, "y": y}}, indent=2) + "\n")
    on_hand = np.asarray(sprite.getchannel("A"))[int(y * sprite.height), int(x * sprite.width)] > 127
    tip_ok = bool(on_hand and y <= TIP_TOP and x < 0.5)
    ratio = outline_contrast(sprite, cfg["COLORS"]["floor"])
    print(f"[hand] {OUT['game'].relative_to(ROOT)} {sprite.width}×{sprite.height}, tip ({x}, {y}) → {OUT['json'].relative_to(ROOT)}")
    print(f"[hand] tip on the hand, in the top {TIP_TOP:.0%}, left half: {'ok' if tip_ok else 'FAIL'}")
    print(f"[hand] outline to floor {ratio:.1f}:1 (≥ {NON_TEXT}): {'ok' if ratio >= NON_TEXT else 'FAIL'}")
    sys.exit(0 if tip_ok and ratio >= NON_TEXT else 1)


if __name__ == "__main__":
    main()
