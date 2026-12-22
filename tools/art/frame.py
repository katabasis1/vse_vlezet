"""Container frame art → a NineSlice texture whose sides repeat instead of stretching (ART_BIBLE §6,
docs/features/container-frames.md).
  python3 tools/art/frame.py KIND PICTURE    # one frame, then the sheet
  python3 tools/art/frame.py --sheet         # only the sheet
Background: alpha from the file, or magenta #FF00FF keyed out around the frame and in its hole.
Scales the picture so its thinnest side is DRAW.frameCells × ART.sourceCellPx px (the item scale), finds one period of
the side pattern on top+bottom and on left+right, and keeps corner + one period + corner, cut on plain columns.
Writes art/source/raw/frames/KIND.webp, art/source/frames/KIND.png, public/assets/frames/KIND.webp, the slices in
src/config/frames.json and the sheet docs/art/sheets/frames.png (the frames on several board sizes, at the smallest
phone cell, in colour and in grey). Exit 1 when the frame is open, its sides differ more than ART.maxBandSpread or a
join differs more than ART.maxSeamError. Running it twice gives the same files.
"""
import json
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageOps
from scipy import ndimage
from catalog import ROOT, numbers
from ingest import cutout

# A column (row) of a side counts as plain when its 90th-percentile colour difference from the side's median column is
# under this (0..1). Stitches and corner caps are far above it, the soft gradient of leather or cardboard far below.
PLAIN = 0.1
FRAMES_JSON = ROOT / "src/config/frames.json"
SHEET = ROOT / "docs/art/sheets/frames.png"
SHEET_BOARDS = ((2, 2), (3, 2), (4, 4), (7, 5))
PHONE_CELL = 44  # INPUT.minCellCssPx, the smallest cell a player sees
GAP = 24


def geometry(rgba):
    """Outer box and hole box (x0, y0, x1, y1), ends exclusive; the hole is None when the frame is not closed."""
    solid = rgba[..., 3] > 127
    ys, xs = np.nonzero(solid)
    outer = (xs.min(), ys.min(), xs.max() + 1, ys.max() + 1)
    labels, _ = ndimage.label(~solid)
    centre = labels[(outer[1] + outer[3]) // 2, (outer[0] + outer[2]) // 2]
    hole = labels == centre
    if centre == 0 or hole[0].any() or hole[-1].any() or hole[:, 0].any() or hole[:, -1].any():
        return outer, None
    ys, xs = np.nonzero(hole)
    return outer, (xs.min(), ys.min(), xs.max() + 1, ys.max() + 1)


def columns(img, rows):
    """Each column of the given rows as one vector: colour premultiplied by alpha, then alpha, 0..1."""
    part = img[rows].astype(np.float64) / 255
    return np.concatenate([part[..., :3] * part[..., 3:], part[..., 3:]], axis=2).transpose(1, 0, 2).reshape(img.shape[1], -1)


def diff(cols, a, b, width=3):
    """Mean colour difference between `width` columns from a and from b."""
    return float(np.abs(cols[a:a + width] - cols[b:b + width]).mean())


def period(detail):
    """Smallest lag with a strong autocorrelation peak of the detail signal."""
    s = detail - detail.mean()
    ac = np.array([np.dot(s[:-lag], s[lag:]) / len(s[lag:]) for lag in range(1, len(s) // 2)])
    peaks = [i for i in range(1, len(ac) - 1) if ac[i] >= ac[i - 1] and ac[i] >= ac[i + 1] and ac[i] > 0]
    best = max(ac[i] for i in peaks)
    return next(i for i in peaks if ac[i] >= 0.6 * best) + 1


def cut(img, band_rows, hole_lo, hole_hi, band):
    """Cuts of one pair of opposite sides along their length: corner [0, x0), one period [x0, x0 + p), corner [xr, end).
    Returns x0, p, xr, tiled, and the two joins: tile to tile, last tile to corner."""
    cols = columns(img, band_rows)
    median = np.median(cols[hole_lo:hole_hi], axis=0)
    detail = np.percentile(np.abs(cols - median), 90, axis=1)
    plain = detail < PLAIN
    start = next(x for x in range(hole_lo, hole_hi) if plain[x])
    run = next((x for x in range(start, hole_hi) if not plain[x]), hole_hi) - start
    x0 = start + min(run // 2, band // 4)
    mirror = hole_hi - (x0 - hole_lo)
    tiled = not plain[x0:mirror].all()
    p = period(detail[x0:mirror]) if tiled else band
    xr = max(range(mirror - p + 1, mirror + 1), key=lambda x: (-diff(cols, x0, x), x)) if tiled else mirror
    return x0, p, xr, tiled, diff(cols, x0, x0 + p), diff(cols, x0, xr)


def build(kind, src):
    data = numbers()
    art, target = data["ART"], data["DRAW"]["frameCells"] * data["ART"]["sourceCellPx"]
    picture = Image.open(src)
    w, h = picture.size
    rgba = np.asarray(cutout(picture, seeds=[(w // 2, h // 2)]))
    outer, hole = geometry(rgba)
    if hole is None:
        print(f"[frame] {kind} FAIL: the frame is not closed (no hole in the middle)")
        sys.exit(1)
    bands = [hole[1] - outer[1], outer[3] - hole[3], hole[0] - outer[0], outer[2] - hole[2]]
    k = target / min(bands)
    crop = Image.fromarray(rgba).crop(outer)
    img = np.asarray(crop.resize((round(crop.width * k), round(crop.height * k)), Image.LANCZOS))
    (o, hole), H, W = geometry(img), img.shape[0], img.shape[1]
    top, bottom, left, right = hole[1] - o[1], o[3] - hole[3], hole[0] - o[0], o[2] - hole[2]
    rows_h = [*range(0, top), *range(H - bottom, H)]
    cols_v = [*range(0, left), *range(W - right, W)]
    x0, px, xr, tile_x, seam_x, join_x = cut(img, rows_h, hole[0], hole[2], min(left, right))
    y0, py, yr, tile_y, seam_y, join_y = cut(img.transpose(1, 0, 2), cols_v, hole[1], hole[3], min(top, bottom))
    tex = img[[*range(0, y0 + py), *range(yr, H)]][:, [*range(0, x0 + px), *range(xr, W)]]
    slices = {"left": int(x0), "right": int(W - xr), "top": int(y0), "bottom": int(H - yr), "tileX": bool(tile_x), "tileY": bool(tile_y)}

    for d in ("art/source/raw/frames", "art/source/frames", "public/assets/frames"):
        (ROOT / d).mkdir(parents=True, exist_ok=True)
    picture.convert("RGB").save(ROOT / f"art/source/raw/frames/{kind}.webp", quality=92, method=6)
    out = Image.fromarray(np.ascontiguousarray(tex), "RGBA")
    out.save(ROOT / f"art/source/frames/{kind}.png", optimize=True)
    out.save(ROOT / f"public/assets/frames/{kind}.webp", quality=90, method=6)
    frames = json.loads(FRAMES_JSON.read_text()) if FRAMES_JSON.exists() else {}
    frames[kind] = slices
    FRAMES_JSON.write_text(json.dumps(dict(sorted(frames.items())), indent=2) + "\n")

    spread = max(top, bottom, left, right) / min(top, bottom, left, right) - 1
    seams = max(seam_x, join_x, seam_y, join_y)
    bands_ok, seams_ok = spread <= art["maxBandSpread"], seams <= art["maxSeamError"]
    print(f"[frame] {kind} texture {out.width}x{out.height}, sides t{top} b{bottom} l{left} r{right} px for {target:.1f}"
          f" (spread {spread:.0%}) → {'OK' if bands_ok else 'FAIL: redraw with sides of one thickness'}")
    for axis, tiled, p, s, j in (("x", tile_x, px, seam_x, join_x), ("y", tile_y, py, seam_y, join_y)):
        what = f"repeats a {p}-px period" if tiled else f"plain, one {p}-px piece stretches"
        print(f"[frame] {kind} {axis}: {what}; tile join {s:.3f}, corner join {j:.3f}")
    print(f"[frame] {kind} joins max {seams:.3f} → {'OK' if seams_ok else 'FAIL: redraw with even stitches at an even step'}")
    return bands_ok and seams_ok


def spans(total, size, a, b, tiled):
    """(source from, source to, dest from, dest to) along one axis, as Phaser 4.2.1 NineSlice lays them out:
    floor(scalable / period) whole tiles, each stretched a little to fill the side."""
    orig, mid = size - a - b, total - a - b
    n = max(1, int(mid // orig)) if tiled else 1
    step = mid / n
    return [(0, a, 0, a), *((a, size - b, a + i * step, a + (i + 1) * step) for i in range(n)), (size - b, size, total - b, total)]


def nine_slice(tex, s, w, h):
    out = Image.new("RGBA", (round(w), round(h)), (0, 0, 0, 0))
    for sx0, sx1, dx0, dx1 in spans(w, tex.width, s["left"], s["right"], s["tileX"]):
        for sy0, sy1, dy0, dy1 in spans(h, tex.height, s["top"], s["bottom"], s["tileY"]):
            dw, dh = round(dx1) - round(dx0), round(dy1) - round(dy0)
            if dw > 0 and dh > 0:
                out.alpha_composite(tex.crop((sx0, sy0, sx1, sy1)).resize((dw, dh), Image.LANCZOS), (round(dx0), round(dy0)))
    return out


def hexrgb(v):
    return ((v >> 16) & 255, (v >> 8) & 255, v & 255)


def board(tex, s, bw, bh, data):
    """A board like drawBoard draws it at ART.sourceCellPx per cell: engine frame, seam, lining, then the frame art."""
    cell, colors, draw = data["ART"]["sourceCellPx"], data["COLORS"], data["DRAW"]
    f = draw["frameCells"] * cell
    w, h = bw * cell + 2 * f, bh * cell + 2 * f
    img = Image.new("RGBA", (round(w), round(h)), (0, 0, 0, 0))
    g = ImageDraw.Draw(img)
    g.rounded_rectangle((0, 0, w - 1, h - 1), draw["cornerCells"] * cell, fill=hexrgb(colors["box"]))
    g.rectangle((f, f, f + bw * cell - 1, f + bh * cell - 1), fill=hexrgb(colors["seam"]))
    seam = draw["seamCells"] * cell
    for y in range(bh):
        for x in range(bw):
            x0, y0 = f + x * cell + seam / 2, f + y * cell + seam / 2
            g.rectangle((x0, y0, x0 + cell - seam - 1, y0 + cell - seam - 1), fill=hexrgb(colors["lining"]))
    img.alpha_composite(nine_slice(tex, s, w, h))
    return img


def sheet():
    data = numbers()
    frames = json.loads(FRAMES_JSON.read_text())
    scale = PHONE_CELL / data["ART"]["sourceCellPx"]
    rows = []
    for kind, s in frames.items():
        tex = Image.open(ROOT / f"public/assets/frames/{kind}.webp").convert("RGBA")
        boards = [board(tex, s, bw, bh, data) for bw, bh in SHEET_BOARDS]
        rows.append([b.resize((round(b.width * scale), round(b.height * scale)), Image.LANCZOS) for b in boards])
    width = max(sum(b.width for b in r) + GAP * (len(r) + 1) for r in rows)
    height = sum(max(b.height for b in r) + GAP for r in rows) + GAP
    colour = Image.new("RGBA", (width, height), hexrgb(data["COLORS"]["floor"]) + (255,))
    y = GAP
    for r in rows:
        x = GAP
        for b in r:
            colour.alpha_composite(b, (x, y))
            x += b.width + GAP
        y += max(b.height for b in r) + GAP
    out = Image.new("RGB", (width, height * 2))
    out.paste(colour.convert("RGB"), (0, 0))
    out.paste(ImageOps.grayscale(colour.convert("RGB")).convert("RGB"), (0, height))
    SHEET.parent.mkdir(parents=True, exist_ok=True)
    out.save(SHEET, optimize=True)
    print(f"[frame] sheet {SHEET.relative_to(ROOT)}: {', '.join(frames)} on {len(SHEET_BOARDS)} boards at {PHONE_CELL} px per cell")


def main():
    ok = True
    if sys.argv[1:2] != ["--sheet"]:
        ok = build(sys.argv[1], sys.argv[2])
    sheet()
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main()
