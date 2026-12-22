"""Readability sheet (ART_BIBLE §8.4): every sprite from public/assets/items on the container lining with
engine plates, packed edge to edge like in a level; next to it the same board 270 px wide, in colour and in grey.
  python3 tools/art/sheet.py [NAME] [--cols 7]     → docs/art/sheets/NAME.png (default: readability)
Colours come from COLORS in src/config/tuning.ts, so the sheet shows what the engine will draw.
"""
import sys
from PIL import Image, ImageDraw, ImageOps
from catalog import ROOT, load, size

PHONE_PX = 270  # board width on the S0.3 readability test (docs/art/STYLE_BOARDS.md)


def hexrgb(v):
    return ((v >> 16) & 255, (v >> 8) & 255, v & 255)


def cells_of(shape, ox, oy):
    return [(ox + x, oy + y) for y, row in enumerate(shape) for x, ch in enumerate(row) if ch == "X"]


def pack(ids, shapes, cols):
    """First fit, reading order, no gaps: like a tight level. Returns {id: (x, y)} and the row count."""
    taken, spots, rows = set(), {}, 0
    for item in sorted(ids, key=lambda i: -sum(r.count("X") for r in shapes[i])):
        w, _ = size(shapes[item])
        y = 0
        while item not in spots:
            for x in range(cols - w + 1):
                cells = cells_of(shapes[item], x, y)
                if not taken.intersection(cells):
                    taken.update(cells)
                    spots[item] = (x, y)
                    break
            y += 1
    rows = max(c[1] for c in taken) + 1
    return spots, rows


def board(ids, shapes, colors, cell, cols):
    spots, rows = pack(ids, shapes, cols)
    img = Image.new("RGBA", (cols * cell, rows * cell), hexrgb(colors["seam"]) + (255,))
    d = ImageDraw.Draw(img)
    plates = {c for i, (x, y) in spots.items() for c in cells_of(shapes[i], x, y)}
    for y in range(rows):
        for x in range(cols):
            fill = colors["plate"] if (x, y) in plates else colors["lining"]
            d.rounded_rectangle([x * cell + 2, y * cell + 2, (x + 1) * cell - 3, (y + 1) * cell - 3], cell // 10, fill=hexrgb(fill))
    for item, (x, y) in spots.items():
        sprite = Image.open(ROOT / f"public/assets/items/{item}.webp").convert("RGBA")
        img.alpha_composite(sprite, (x * cell, y * cell))
    return img


def main():
    name = sys.argv[1] if len(sys.argv) > 1 and not sys.argv[1].startswith("--") else "readability"
    cols = int(sys.argv[sys.argv.index("--cols") + 1]) if "--cols" in sys.argv else 7
    shapes, art, colors = load()
    ids = sorted(p.stem for p in (ROOT / "public/assets/items").glob("*.webp"))
    big = board(ids, shapes, colors, art["sourceCellPx"], cols).convert("RGB")
    small = big.resize((PHONE_PX, round(big.height * PHONE_PX / big.width)), Image.LANCZOS)
    grey = ImageOps.grayscale(small).convert("RGB")
    pad = 24
    sheet = Image.new("RGB", (big.width + 2 * small.width + 4 * pad, big.height + 2 * pad), hexrgb(colors["floor"]))
    sheet.paste(big, (pad, pad))
    sheet.paste(small, (big.width + 2 * pad, pad))
    sheet.paste(grey, (big.width + small.width + 3 * pad, pad))
    out = ROOT / f"docs/art/sheets/{name}.png"
    out.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(out, optimize=True)
    print(f"[sheet] {len(ids)} item(s) → {out.relative_to(ROOT)} {sheet.size[0]}x{sheet.size[1]}")


main()
