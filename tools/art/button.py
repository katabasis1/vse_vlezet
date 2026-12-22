"""Button art → one round picture per button: disc, outline, icon (docs/features/buttons.md, ART_BIBLE §6, D-027).
  python3 tools/art/button.py ID PICTURE      ID from BUTTONS in src/config/assets.ts (undo, reset, next, hint)
  python3 tools/art/button.py --sheet         only redraw the sheet
PICTURE: one round button on a transparent or solid magenta #FF00FF background (art/prompts/buttons/ID.md), or the
agent's temporary one from tools/art/button_temp.py.
Keys out the background (ingest.cutout), keeps the largest blob as the disc, checks that it is round
(ART.maxButtonRoundError: area against a circle on the longer side), that its main fill — the disc without its
outline, the cream icon and the light top edge — is within ART.maxButtonDrift of COLORS.button<Id>, the engine button,
and that its outline (the outer OUTLINE_BAND of the disc) keeps 3:1 to COLORS.floor (WCAG 2.1 SC 1.4.11): teal on the
wood is 1.1:1, only the outline shows where the button ends.
Crops a square around the disc, scales it to ART.buttonPx and writes art/source/raw/buttons/ID.webp,
art/source/buttons/ID.png, public/assets/buttons/ID.webp and the sheet docs/art/sheets/buttons.png (every button at
1× and 2× on the floor with the engine shadow, HUD.buttonShadowR, in colour and in grey). Exit 1 when a check fails. Running it twice gives the same files.
"""
import sys
import numpy as np
from PIL import Image, ImageOps
from scipy import ndimage
from catalog import ROOT, numbers
from ingest import cutout
from wcag import NON_TEXT, contrast, hexrgb

SHEET = ROOT / "docs/art/sheets/buttons.png"
RIM = 0.12  # share of the radius skipped at the edge when sampling the fill: the outline and its antialiasing
ICON_MIN = 200  # a pixel whose darkest channel is above this is the cream icon (#FFF1D6: 214) or a highlight, not the fill
DARK_MAX = 0.35  # a pixel darker than this share of the fill's luminance is outline, not fill
OUTLINE_BAND = 0.025  # share of the radius sampled at the edge as the outline: half of the board's (2 px of 43)
PHONE_CELL = 44  # INPUT.minCellCssPx: the floor on the sheet at the scale of a level on a phone


def disc_of(sprite):
    """The largest opaque blob with its holes filled, and the sprite with everything else made transparent."""
    rgba = np.asarray(sprite).copy()
    labels, n = ndimage.label(rgba[..., 3] > 12)
    sizes = ndimage.sum(np.ones_like(labels), labels, range(1, n + 1))
    keep = labels == 1 + int(np.argmax(sizes))
    rgba[..., 3] = np.where(keep, rgba[..., 3], 0)
    return ndimage.binary_fill_holes(keep & (rgba[..., 3] > 127)), Image.fromarray(rgba, "RGBA")


def roundness(disc):
    """Disc area against a circle on the longer side of its box, minus one; and the box."""
    ys, xs = np.nonzero(disc)
    box = (xs.min(), ys.min(), xs.max() + 1, ys.max() + 1)
    d = max(box[2] - box[0], box[3] - box[1])
    return float(disc.sum() / (np.pi * d * d / 4) - 1), box


def main_fill(rgb, disc, box):
    """Median colour of the disc inside its rim, without the icon, the highlight and the outline."""
    r = max(box[2] - box[0], box[3] - box[1]) / 2
    inner = ndimage.binary_erosion(disc, iterations=max(1, int(r * RIM)))
    px = rgb[inner].astype(np.float64)
    px = px[px.min(axis=1) <= ICON_MIN]
    lum = px @ np.array([0.2126, 0.7152, 0.0722])
    return np.median(px[lum > DARK_MAX * np.median(lum)], axis=0)


def outline_of(rgba, disc, box):
    """Median colour of the outer OUTLINE_BAND of the disc, fully opaque pixels only (no antialiased edge)."""
    r = max(box[2] - box[0], box[3] - box[1]) / 2
    band = disc & ~ndimage.binary_erosion(disc, iterations=max(1, int(r * OUTLINE_BAND)))
    return np.median(rgba[band & (rgba[..., 3] == 255)][:, :3].astype(np.float64), axis=0)


def square(sprite, box, size):
    """A square around the disc's box, centred on it, scaled to size × size."""
    cx, cy = (box[0] + box[2]) / 2, (box[1] + box[3]) / 2
    half = max(box[2] - box[0], box[3] - box[1]) / 2
    crop = sprite.crop((round(cx - half), round(cy - half), round(cx + half), round(cy + half)))
    return crop.resize((size, size), Image.LANCZOS)


def build(bid, src, data):
    art, colors = data["ART"], data["COLORS"]
    picture = Image.open(src)
    disc, sprite = disc_of(cutout(picture))
    error, box = roundness(disc)
    fill = main_fill(np.asarray(sprite)[..., :3], disc, box)
    target = colors["button" + bid.capitalize()]
    drift = float(np.abs(fill - hexrgb(target)).max() / 255)
    edge = contrast(outline_of(np.asarray(sprite), disc, box), hexrgb(colors["floor"]))
    round_ok, colour_ok = abs(error) <= art["maxButtonRoundError"], drift <= art["maxButtonDrift"]
    edge_ok = edge >= NON_TEXT
    print(f"[button] {bid} disc {box[2] - box[0]}×{box[3] - box[1]} px, area vs circle {error:+.1%}"
          f" → {'OK' if round_ok else 'FAIL: not round, the tap circle would not match'}")
    print(f"[button] {bid} fill #{''.join(f'{int(round(c)):02X}' for c in fill)} vs COLORS.button{bid.capitalize()}"
          f" #{target:06X}, drift {drift:.3f} → {'OK' if colour_ok else 'FAIL: recolour to the palette'}")
    print(f"[button] {bid} outline vs COLORS.floor {edge:.2f}:1"
          f" → {'OK' if edge_ok else f'FAIL: under {NON_TEXT}:1, darken the outline or the button melts into the floor'}")
    for d in ("art/source/raw/buttons", "art/source/buttons", "public/assets/buttons"):
        (ROOT / d).mkdir(parents=True, exist_ok=True)
    out = square(sprite, box, art["buttonPx"])
    picture.convert("RGB").save(ROOT / f"art/source/raw/buttons/{bid}.webp", quality=92, method=6)
    out.save(ROOT / f"art/source/buttons/{bid}.png", optimize=True)
    out.save(ROOT / f"public/assets/buttons/{bid}.webp", quality=90, method=6)
    return round_ok and colour_ok and edge_ok


def floor(w, h, art):
    """The floor tile at the scale of a phone level, repeated over w × h."""
    tex = Image.open(ROOT / "art/source/floor/wood.png").convert("RGB")
    s = PHONE_CELL / art["sourceCellPx"]
    t = tex.resize((max(1, round(tex.width * s)), max(1, round(tex.height * s))), Image.LANCZOS)
    canvas = Image.new("RGB", (w, h))
    for y in range(0, h, t.height):
        for x in range(0, w, t.width):
            canvas.paste(t, (x, y))
    return canvas


def shadow(pic, alpha, rgb):
    """The picture's silhouette in the outline colour at the engine shadow alpha (src/view/Buttons.ts)."""
    out = Image.new("RGBA", pic.size, (*rgb, 255))
    out.putalpha(pic.getchannel("A").point(lambda v: round(v * alpha)))
    return out


def sheet(data):
    """Every button picture at 1× and 2× of HUD.buttonCssPx on the floor, colour on top, grey below."""
    art, hud = data["ART"], data["HUD"]
    alpha, rgb = data["JUICE"]["shadowAlpha"], tuple(int(c) for c in hexrgb(data["COLORS"]["outline"]))
    ids = [b for b in data["BUTTONS"] if (ROOT / f"art/source/buttons/{b}.png").exists()]
    gap = hud["marginCssPx"] * 2
    rows = [hud["buttonCssPx"] * k for k in (1, 2)]
    w = gap + len(ids) * (rows[-1] + gap)
    h = gap + sum(r + gap for r in rows)
    canvas = floor(w, h, art)
    y = gap
    for r in rows:
        for i, b in enumerate(ids):
            pic = Image.open(ROOT / f"art/source/buttons/{b}.png").resize((r, r), Image.LANCZOS)
            x, off = gap + i * (rows[-1] + gap) + (rows[-1] - r) // 2, round(hud["buttonShadowR"] * r / 2)
            shade = shadow(pic, alpha, rgb)
            canvas.paste(shade, (x + off, y + off), shade)
            canvas.paste(pic, (x, y), pic)
        y += r + gap
    out = Image.new("RGB", (w, 2 * h))
    out.paste(canvas, (0, 0))
    out.paste(ImageOps.grayscale(canvas).convert("RGB"), (0, h))
    out.save(SHEET, optimize=True)
    print(f"[button] sheet {SHEET.relative_to(ROOT)} ({', '.join(ids)})")


def main():
    data = numbers()
    if sys.argv[1:] == ["--sheet"]:
        sheet(data)
        return
    if len(sys.argv) != 3 or sys.argv[1] not in data["BUTTONS"]:
        print(__doc__)
        sys.exit(2)
    passed = build(sys.argv[1], sys.argv[2], data)
    sheet(data)
    sys.exit(0 if passed else 1)


if __name__ == "__main__":
    main()
