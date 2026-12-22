"""Storyboard of the tutorial hand in the level scene (docs/features/tutorial-hand.md §2.3), for checking without a
browser: chapter 1 levels 1–3 on one screen, five moments of each demo, with the real floor, item and hand pictures.
Geometry and demo frames come from the game code itself (tools/art/coach_story.ts: Tutor, demoLook, layout); the
container is drawn in engine colours without its frame picture. Not pixel-exact: a check of where and how big.
  python3 tools/art/coach_story.py [OUT] [W H]   → one row per level (default docs/art/sheets/coach.png, 360×640)
Drawn at 2× and saved at 1×, so lines stay smooth.
"""
import json
import subprocess
import sys
from PIL import Image, ImageDraw
from catalog import ROOT, numbers

S = 2  # px per CSS px in the picture
GAP = 16
LABEL_H = 34


def rgb(v, a=255):
    return ((v >> 16) & 255, (v >> 8) & 255, v & 255, a)


def faded(im, alpha):
    r, g, b, a = im.split()
    return Image.merge("RGBA", (r, g, b, a.point(lambda v: int(v * alpha))))


def floor(w, h):
    tile = Image.open(ROOT / "public/assets/floor/wood.webp").convert("RGBA")
    out = Image.new("RGBA", (w, h))
    for y in range(0, h, tile.height):
        for x in range(0, w, tile.width):
            out.paste(tile, (x, y))
    return out


def item_body(item, c, cfg):
    """Plate in the item's cells and its picture over it, at rot 0, c px a cell; plus its shadow."""
    cells, draw = item["cells"], cfg["DRAW"]
    w = max(x for x, _ in cells) + 1
    h = max(y for _, y in cells) + 1
    inset, corner = draw["insetCells"] * c, draw["cornerCells"] * c
    plate = Image.new("RGBA", (int(w * c), int(h * c)))
    shade = Image.new("RGBA", plate.size)
    for x, y in cells:
        box = [x * c + inset, y * c + inset, (x + 1) * c - inset, (y + 1) * c - inset]
        ImageDraw.Draw(plate).rounded_rectangle(box, corner, fill=rgb(cfg["COLORS"]["plate"]))
        ImageDraw.Draw(shade).rounded_rectangle(box, corner, fill=rgb(cfg["COLORS"]["outline"], int(255 * cfg["JUICE"]["shadowAlpha"])))
    pic = Image.open(ROOT / f"public/assets/items/{item['id']}.webp").convert("RGBA")
    k = c / cfg["ART"]["sourceCellPx"]
    pic = pic.resize((max(1, int(pic.width * k)), max(1, int(pic.height * k))), Image.LANCZOS)
    plate.alpha_composite(pic, ((plate.width - pic.width) // 2, (plate.height - pic.height) // 2))
    return plate, shade


def put(im, body, pose, size, alpha, lift, c, cfg, shade=None):
    """An item body centred on its pose, turned clockwise by pose.angle, scaled by size, with its shadow."""
    juice = cfg["JUICE"]
    def place(layer, dx, dy):
        layer = layer.resize((max(1, int(layer.width * size)), max(1, int(layer.height * size))), Image.LANCZOS)
        layer = layer.rotate(-pose["angle"], resample=Image.BICUBIC, expand=True)
        layer = faded(layer, alpha) if alpha < 1 else layer
        im.alpha_composite(layer, (int(pose["x"] * S + dx - layer.width / 2), int(pose["y"] * S + dy - layer.height / 2)))
    if shade is not None:
        off = (juice["shadowRestCells"] + (juice["shadowLiftCells"] - juice["shadowRestCells"]) * lift) * c * size
        place(shade, off, off)
    place(body, 0, 0)


def panel(level, moment, story, cfg, hand):
    w, h = story["w"] * S, story["h"] * S
    im = floor(w, h)
    d = ImageDraw.Draw(im, "RGBA")
    colors, draw = cfg["COLORS"], cfg["DRAW"]
    b = level["board"]
    c = b["cellPx"] * S
    r = lambda q: [q["x"] * S, q["y"] * S, (q["x"] + q["w"]) * S, (q["y"] + q["h"]) * S]
    d.rounded_rectangle(r(level["tray"]), draw["cornerCells"] * 2 * c, fill=rgb(colors["tray"]))
    d.rounded_rectangle(r(level["box"]), draw["cornerCells"] * c, fill=rgb(colors["box"]))
    for q in level["lining"]:
        d.rectangle(r(q), fill=rgb(colors["lining"]))
    bodies = {it["idx"]: item_body(it, c, cfg) for it in level["items"]}
    for it in level["items"]:
        body, shade = bodies[it["idx"]]
        put(im, body, it["pose"], it["size"], 1, 0, c, cfg, shade)
    look = moment["look"]
    for x, y in look.get("ghost") or []:
        box = [b["originX"] * S + x * c, b["originY"] * S + y * c, b["originX"] * S + (x + 1) * c, b["originY"] * S + (y + 1) * c]
        d.rectangle(box, fill=rgb(colors["ghostOk"], int(255 * cfg["JUICE"]["ghostFillAlpha"])))
    for x, y in look.get("ghost") or []:
        box = [b["originX"] * S + x * c, b["originY"] * S + y * c, b["originX"] * S + (x + 1) * c, b["originY"] * S + (y + 1) * c]
        d.rectangle(box, outline=rgb(colors["ghostOk"]), width=max(2, int(cfg["JUICE"]["ghostLineCells"] * c)))
    copy = look["copy"]
    if copy["alpha"] > 0:
        body, shade = bodies[level["idx"]]
        put(im, body, copy["pose"], copy["size"], copy["alpha"], copy["lift"], c, cfg, shade)
    hl = look["hand"]
    if hl["alpha"] > 0:
        hp = story["handPx"][story["levels"].index(level)] * S * hl["scale"]
        pic = hand.resize((int(hp * hand.width / hand.height), int(hp)), Image.LANCZOS)
        pic = faded(pic, hl["alpha"]) if hl["alpha"] < 1 else pic
        tip = story["tip"]
        im.alpha_composite(pic, (int(hl["x"] * S - tip["x"] * pic.width), int(hl["y"] * S - tip["y"] * pic.height)))
    return im


def main():
    out = ROOT / (sys.argv[1] if len(sys.argv) > 1 else "docs/art/sheets/coach.png")
    size = sys.argv[2:4] if len(sys.argv) > 3 else ["360", "640"]
    story = json.loads(subprocess.run(["bun", "tools/art/coach_story.ts", *size], cwd=ROOT, capture_output=True, text=True, check=True).stdout)
    cfg = numbers()
    hand = Image.open(ROOT / "public/assets/hand/point.webp").convert("RGBA")
    rows = [[panel(level, m, story, cfg, hand) for m in level["moments"]] for level in story["levels"]]
    pw, ph = rows[0][0].size
    cols = max(len(r) for r in rows)
    sheet = Image.new("RGB", (cols * (pw + GAP) + GAP, len(rows) * (ph + LABEL_H + GAP) + GAP), (255, 255, 255))
    d = ImageDraw.Draw(sheet)
    for n, (level, row) in enumerate(zip(story["levels"], rows)):
        y = GAP + n * (ph + LABEL_H + GAP)
        for i, (p, m) in enumerate(zip(row, level["moments"])):
            x = GAP + i * (pw + GAP)
            d.text((x, y + 4), f"{level['id']}  {level['kind']}  t = {m['t']} / {level['cycleMs']} ms", fill=(40, 40, 40), font_size=22)
            sheet.paste(p.convert("RGB"), (x, y + LABEL_H))
    sheet = sheet.resize((sheet.width // S, sheet.height // S), Image.LANCZOS)
    out.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(out, optimize=True)
    print(f"[coach_story] {out} {sheet.width}×{sheet.height}")


if __name__ == "__main__":
    main()
