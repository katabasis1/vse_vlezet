"""Mini icons sheet (docs/features/nest-ui.md U5): closed containers with what lies in them, as the scene draws them.
No browser in the Computer, so this is how the icons are checked before a phone: at a 44-CSS-px cell (the smallest the
layout allows, INPUT.minCellCssPx) on DPR 3 and on DPR 1, in colour and in grey.
  python3 tools/art/minis_sheet.py → docs/art/sheets/minis.png
Numbers come from src/config/tuning.ts (NESTUI, DRAW, COLORS, ART), shapes from src/config/items.ts.
Containers without a picture yet are drawn as the engine's temporary blobs (one colour, S2.6 brings the art).
"""
import json
import subprocess
from PIL import Image, ImageDraw, ImageOps
from catalog import ROOT, size

CELL_CSS = 44
_JS = ('import {ITEMS} from "./src/config/items.ts"; import {ART, COLORS, DRAW, NESTUI} from "./src/config/tuning.ts"; '
       'console.log(JSON.stringify({ITEMS, ART, COLORS, DRAW, NESTUI}))')
N = json.loads(subprocess.run(["bun", "-e", _JS], cwd=ROOT, capture_output=True, text=True, check=True).stdout)
SHAPES = {it["id"]: it["shape"] for it in N["ITEMS"]}
C, D, U = N["COLORS"], N["DRAW"], N["NESTUI"]
STUB = 0x9C8A78  # sheet only: stands for the engine's temporary colour of a container without art

# (container, turn 0..3, items in it in reading order); "+" = more than miniMax, the dots
CASES = [("valenok", 0, ["yarn"]), ("valenok", 1, ["yarn"]), ("teapot", 0, ["apple"]),
         ("bubblebox", 0, ["yarn", "apple"]), ("bubblebox", 0, ["sock", "mitten", "+"])]


def rgb(v):
    return ((v >> 16) & 255, (v >> 8) & 255, v & 255, 255)


def cells(shape, rot):
    out = [(x, y) for y, row in enumerate(shape) for x, ch in enumerate(row) if ch == "X"]
    for _ in range(rot):
        h = max(y for _, y in out) + 1
        out = [(h - 1 - y, x) for x, y in out]
    return out


def sprite(item_id, px):
    """The item's picture fitted into px by its longer side, proportions kept (miniCell)."""
    w, h = size(SHAPES[item_id])
    path = ROOT / f"public/assets/items/{item_id}.webp"
    cell = px / max(w, h)
    if not path.exists():
        img = Image.new("RGBA", (round(w * cell), round(h * cell)), (0, 0, 0, 0))
        d = ImageDraw.Draw(img)
        for x, y in cells(SHAPES[item_id], 0):
            d.rounded_rectangle([x * cell, y * cell, (x + 1) * cell - 1, (y + 1) * cell - 1], cell * D["cornerCells"], fill=rgb(STUB))
        return img
    return Image.open(path).convert("RGBA").resize((round(w * cell), round(h * cell)), Image.LANCZOS)


def mini(img, cx, cy, side, cell, what):
    d = ImageDraw.Draw(img)
    ins = D["insetCells"] * side
    box = [cx - side / 2 + ins, cy - side / 2 + ins, cx + side / 2 - ins, cy + side / 2 - ins]
    d.rounded_rectangle(box, D["cornerCells"] * side, fill=rgb(C["plate"]), outline=rgb(C["outline"]), width=max(1, round(D["outlineCells"] * cell)))
    if what == "+":
        r = U["moreDotR"] * side
        for k in (-1, 0, 1):
            x = cx + k * U["moreDotStep"] * side
            d.ellipse([x - r, cy - r, x + r, cy + r], fill=rgb(C["outline"]))
        return
    s = sprite(what, side - 4 * ins)
    img.alpha_composite(s, (round(cx - s.width / 2), round(cy - s.height / 2)))


def tile(case, cell):
    """One container on a lining a cell wider all round, its icons in a row at the bottom-right corner of its last cell."""
    bag, rot, inside = case
    cs = cells(SHAPES[bag], rot)
    w, h = max(x for x, _ in cs) + 1, max(y for _, y in cs) + 1
    img = Image.new("RGBA", ((w + 2) * cell, (h + 2) * cell), rgb(C["seam"]))
    d = ImageDraw.Draw(img)
    for y in range(h + 2):
        for x in range(w + 2):
            fill = C["plate"] if (x - 1, y - 1) in cs else C["lining"]
            d.rounded_rectangle([x * cell + 2, y * cell + 2, (x + 1) * cell - 3, (y + 1) * cell - 3], cell * D["cornerCells"], fill=rgb(fill))
    for x, y in cs:
        d.rounded_rectangle([(x + 1) * cell + cell * 0.1, (y + 1) * cell + cell * 0.1, (x + 2) * cell - cell * 0.1, (y + 2) * cell - cell * 0.1], cell * 0.2, fill=rgb(STUB))
    side = U["miniScale"] * cell
    ax, ay = max(cs, key=lambda c: (c[1], c[0]))  # last cell in reading order on screen (miniRow)
    right, bottom = (ax + 2) * cell, (ay + 2) * cell
    for k, what in enumerate(inside):
        mini(img, right - (len(inside) - k - 0.5) * side, bottom - side / 2, side, cell, what)
    return img


def row(cell):
    tiles = [tile(c, cell) for c in CASES]
    gap = cell // 2
    out = Image.new("RGBA", (sum(t.width for t in tiles) + gap * (len(tiles) + 1), max(t.height for t in tiles) + 2 * gap), rgb(C["floor"]))
    x = gap
    for t in tiles:
        out.alpha_composite(t, (x, gap))
        x += t.width + gap
    return out


def main():
    big = row(CELL_CSS * 3).convert("RGB")  # DPR 3: physical pixels of a modern phone
    small = row(CELL_CSS).convert("RGB")  # DPR 1
    grey = ImageOps.grayscale(small).convert("RGB")
    pad = 16
    sheet = Image.new("RGB", (big.width + 2 * pad, big.height + 2 * small.height + 4 * pad), rgb(C["floor"])[:3])
    sheet.paste(big, (pad, pad))
    sheet.paste(small, (pad, big.height + 2 * pad))
    sheet.paste(grey, (pad, big.height + small.height + 3 * pad))
    out = ROOT / "docs/art/sheets/minis.png"
    sheet.save(out, optimize=True)
    print(f"[minis] {len(CASES)} case(s) → {out.relative_to(ROOT)} {sheet.size[0]}x{sheet.size[1]}")


main()
