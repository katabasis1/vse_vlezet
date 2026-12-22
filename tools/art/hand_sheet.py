"""Readability sheet of the tutorial hand (docs/features/tutorial-hand.md §2.3): the drag demo in four moments
(appear, press, move, hold over the fit ghost) with the real hand, item and floor pictures, at the three hand sizes
the game uses (cells of 44, 60 and 80 CSS px), in colour and in grey. Drawn at SCREEN.maxDpr.
  python3 tools/art/hand_sheet.py [OUT]     → docs/art/sheets/hand.png
Numbers (TUTORIAL, HAND_ART, COLORS, JUICE) come from the TypeScript config through catalog.numbers(). Deterministic.
"""
import sys
from PIL import Image, ImageDraw, ImageOps
from catalog import ROOT, numbers

ITEM = "mitten"  # level 1's lesson item, 1×2
CELLS = (44, 60, 80)  # INPUT.minCellCssPx, a common phone, a tablet
TILE_W, TILE_H = 4.4, 3.2  # one moment, in cells
HOME, SPOT = (0.6, 0.6), (2.8, 0.6)  # the item's top-left at home and on its spot, in cells
GAP = 12


def rgb(v, a=255):
    return ((v >> 16) & 255, (v >> 8) & 255, v & 255, a)


def floor(w, h):
    tile = Image.open(ROOT / "public/assets/floor/wood.webp").convert("RGBA")
    out = Image.new("RGBA", (w, h))
    for y in range(0, h, tile.height):
        for x in range(0, w, tile.width):
            out.paste(tile, (x, y))
    return out


def faded(im, alpha):
    r, g, b, a = im.split()
    return Image.merge("RGBA", (r, g, b, a.point(lambda v: int(v * alpha))))


def moment(n, c, cfg, item, hand):
    """Moment n (0 appear, 1 press, 2 move, 3 hold) at cell c px (already × dpr)."""
    t, colors, juice = cfg["TUTORIAL"], cfg["COLORS"], cfg["JUICE"]
    im = floor(int(TILE_W * c), int(TILE_H * c))
    d = ImageDraw.Draw(im, "RGBA")
    iw, ih = c, 2 * c
    home = (int(HOME[0] * c), int(HOME[1] * c))
    spot = (int(SPOT[0] * c), int(SPOT[1] * c))
    if n == 3:
        d.rectangle([spot[0], spot[1], spot[0] + iw, spot[1] + ih], fill=rgb(colors["ghostOk"], int(255 * juice["ghostFillAlpha"])),
                    outline=rgb(colors["ghostOk"]), width=max(2, int(juice["ghostLineCells"] * c)))
    pic = item.resize((iw, ih), Image.LANCZOS)
    im.alpha_composite(pic, home)
    at = [home, home, ((home[0] + spot[0]) // 2, home[1]), spot][n]
    if n > 0:
        im.alpha_composite(faded(pic, t["phantomAlpha"]), at)
    hp = min(max(c / cfg["dpr"] * t["handCells"], t["handMinPx"]), t["handMaxPx"]) * cfg["dpr"]
    hp *= t["pressScale"] if n > 0 else 1
    hand_pic = hand.resize((int(hp * hand.width / hand.height), int(hp)), Image.LANCZOS)
    tip = cfg["HAND_ART"]["tip"]
    im.alpha_composite(hand_pic, (int(at[0] + iw / 2 - tip["x"] * hand_pic.width), int(at[1] + ih / 2 - tip["y"] * hand_pic.height)))
    return im


def main():
    out = sys.argv[1] if len(sys.argv) > 1 else str(ROOT / "docs/art/sheets/hand.png")
    cfg = numbers()
    cfg["dpr"] = cfg["SCREEN"]["maxDpr"]
    item = Image.open(ROOT / f"public/assets/items/{ITEM}.webp").convert("RGBA")
    hand = Image.open(ROOT / "public/assets/hand/point.webp").convert("RGBA")
    rows = [[moment(n, c * cfg["dpr"], cfg, item, hand) for n in range(4)] for c in CELLS]
    w = max(sum(m.width for m in r) + GAP * 3 for r in rows)
    h = sum(r[0].height for r in rows) + GAP * (len(rows) - 1)
    sheet = Image.new("RGBA", (w * 2 + GAP * 3, h + GAP * 2), (255, 255, 255, 255))
    y = GAP
    for r in rows:
        x = GAP
        for m in r:
            sheet.alpha_composite(m, (x, y))
            sheet.alpha_composite(ImageOps.grayscale(m.convert("RGB")).convert("RGBA"), (x + w + GAP, y))
            x += m.width + GAP
        y += r[0].height + GAP
    sheet.convert("RGB").save(out)
    print(f"[hand_sheet] {out} {sheet.width}×{sheet.height}")


if __name__ == "__main__":
    main()
