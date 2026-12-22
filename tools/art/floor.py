"""Floor art → one seamless tile that repeats under the whole screen (docs/features/floor.md, ART_BIBLE §6).
  python3 tools/art/floor.py PICTURE
PICTURE: horizontal planks running the full width, thin dark seams between them (art/prompts/floor/wood.md).
Finds the seams, keeps an even number of planks from seam to seam (light and dark planks keep alternating across the
join), cross-fades the left and right ends over BLEND of the width so the tile wraps sideways, scales one plank to
ART.floorPlankCells × ART.sourceCellPx px (the item scale). Writes art/source/raw/floor/wood.webp,
art/source/floor/wood.png, public/assets/floor/wood.webp and the sheet docs/art/sheets/floor.png (the floor under a box
and a tray on a portrait and a landscape phone, in colour and in grey). Exit 1 when fewer than two planks are found,
plank heights differ more than PLANK_SPREAD, a join differs more than ART.maxSeamError or the mean colour is further
than ART.maxFloorDrift (WCAG contrast) from COLORS.floor. Running it twice gives the same files.
"""
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageOps
from catalog import ROOT, numbers
from wcag import contrast, hexrgb

BLEND = 0.15  # share of the width cross-faded at the wrap
SEAM_DARK = 0.12  # a row is part of a seam when its mean luminance is this much (0..1) under the median row
PLANK_SPREAD = 0.1
SHEET = ROOT / "docs/art/sheets/floor.png"
SCREENS = ((360, 640), (640, 304))  # portrait and landscape reference phones, CSS px
PHONE_CELL = 44  # INPUT.minCellCssPx


def seams(img):
    """Top rows of the dark seam lines between planks, top to bottom."""
    rows = img.mean(axis=(1, 2)) / 255.0
    dark = rows < np.median(rows) - SEAM_DARK
    return [y for y in range(1, len(rows)) if dark[y] and not dark[y - 1]]


def build(src):
    data = numbers()
    art, colors = data["ART"], data["COLORS"]
    img = np.asarray(Image.open(src).convert("RGB")).astype(np.float64)
    tops = seams(img)
    heights = np.diff(tops)
    ok = len(heights) >= 2
    spread = float((heights.max() - heights.min()) / heights.mean()) if ok else 1.0
    print(f"[floor] seams at {tops}, plank heights {list(heights)}, spread {spread:.0%}")
    if not ok:
        return None, False
    count = len(heights) - len(heights) % 2
    y0, y1 = tops[0], tops[count]
    h, w = y1 - y0, img.shape[1]
    band = int(round(w * BLEND))
    tile = img[y0:y1, : w - band].copy()
    t = np.linspace(0.0, 1.0, band)[None, :, None]
    tile[:, :band] = img[y0:y1, w - band :] * (1 - t) + img[y0:y1, :band] * t
    # Joins, mean colour difference 0..1: sideways the wrap against a step inside the picture, down the next seam
    # of the source against the tile's first rows.
    side = float(np.abs(tile[:, 0] - tile[:, -1]).mean() / 255)
    down = float(np.abs(img[y1 : y1 + 2, : w - band] - tile[:2]).mean() / 255) if y1 + 2 <= img.shape[0] else 0.0
    seam = max(side, down)
    drift = contrast(tile.reshape(-1, 3).mean(axis=0), hexrgb(colors["floor"]))
    passed = spread <= PLANK_SPREAD and seam <= art["maxSeamError"] and drift <= art["maxFloorDrift"]
    print(f"[floor] {count} planks, joins side {side:.3f} down {down:.3f}, mean colour contrast to COLORS.floor {drift:.2f}"
          f" → {'OK' if passed else 'FAIL'}")
    scale = art["floorPlankCells"] * art["sourceCellPx"] / heights[:count].mean()
    out = Image.fromarray(np.clip(tile, 0, 255).astype(np.uint8), "RGB")
    out = out.resize((int(round(out.width * scale)), int(round(out.height * scale))), Image.LANCZOS)
    for d in ("art/source/raw/floor", "art/source/floor", "public/assets/floor"):
        (ROOT / d).mkdir(parents=True, exist_ok=True)
    Image.open(src).convert("RGB").save(ROOT / "art/source/raw/floor/wood.webp", quality=92, method=6)
    out.save(ROOT / "art/source/floor/wood.png", optimize=True)
    out.save(ROOT / "public/assets/floor/wood.webp", quality=88, method=6)
    print(f"[floor] tile {out.width}×{out.height} px ({count} planks of {art['floorPlankCells']} cell)")
    return out, passed


def screen(tex, sw, sh, data):
    """One phone at PHONE_CELL px per cell: the floor tiled from a box at a third of the height, a 4×4 box, a tray."""
    colors, art, draw = data["COLORS"], data["ART"], data["DRAW"]
    s = PHONE_CELL / art["sourceCellPx"]
    t = tex.resize((max(1, round(tex.width * s)), max(1, round(tex.height * s))), Image.LANCZOS)
    bx, by = (sw - 4 * PHONE_CELL) // 2, sh // 6
    canvas = Image.new("RGB", (sw, sh))
    for y in range(by % t.height - t.height, sh, t.height):
        for x in range(bx % t.width - t.width, sw, t.width):
            canvas.paste(t, (x, y))
    g = ImageDraw.Draw(canvas)
    f = round(draw["frameCells"] * PHONE_CELL)
    g.rectangle((bx - f, by - f, bx + 4 * PHONE_CELL + f, by + 4 * PHONE_CELL + f), fill=tuple(hexrgb(colors["box"]).astype(int)))
    g.rectangle((bx, by, bx + 4 * PHONE_CELL, by + 4 * PHONE_CELL), fill=tuple(hexrgb(colors["lining"]).astype(int)))
    ty = by + 4 * PHONE_CELL + 3 * f
    g.rounded_rectangle((16, ty, sw - 16, min(sh - 8, ty + 2 * PHONE_CELL)), radius=12, fill=tuple(hexrgb(colors["tray"]).astype(int)))
    return canvas


def sheet(tex):
    data = numbers()
    shots = [screen(tex, w, h, data) for w, h in SCREENS]
    gap = 24
    width = sum(s.width for s in shots) + gap * (len(shots) + 1)
    height = max(s.height for s in shots) + 2 * gap
    out = Image.new("RGB", (width, 2 * height), (136, 136, 136))
    x = gap
    for s in shots:
        out.paste(s, (x, gap))
        out.paste(ImageOps.grayscale(s).convert("RGB"), (x, height + gap))
        x += s.width + gap
    out.save(SHEET, optimize=True)
    print(f"[floor] sheet {SHEET.relative_to(ROOT)}")


def main():
    if len(sys.argv) != 2:
        print(__doc__)
        sys.exit(2)
    tex, passed = build(sys.argv[1])
    if tex is not None:
        sheet(tex)
    sys.exit(0 if passed else 1)


if __name__ == "__main__":
    main()
