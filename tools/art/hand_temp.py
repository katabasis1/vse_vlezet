"""Agent's temporary tutorial hand, drawn in code (docs/features/tutorial-hand.md §2.3, D-029).
  python3 tools/art/hand_temp.py [OUT]     writes OUT (default public/assets/hand/point.webp)

A cartoon hand pointing up, seen from its back: cream glove, thin warm dark outline (ART_BIBLE §2, COLORS.outline),
sky cuff. The fingertip is the touch point: its position, as shares of the picture, is HAND_ART.tip in
src/config/assets.ts; this script reads it from there and draws the tip on it, so the two cannot drift.
Height HEIGHT px = TUTORIAL.handMaxPx (96) × SCREEN.maxDpr (2): the picture is only ever scaled down.
Final hand: ART_BIBLE, S4. Deterministic.
"""
import re
import sys
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
HEIGHT = 192
SS = 4  # supersampling
W = H = HEIGHT * SS
CREAM = (0xF6, 0xEB, 0xD9, 255)
SHADE = (0xE6, 0xD2, 0xB8, 255)
SKY = (0x6F, 0xA8, 0xDC, 255)
OUTLINE = (0x4A, 0x2C, 0x1D, 255)
LINE = 0.028  # outline width, share of the picture


def tip_from_assets() -> tuple[float, float]:
    src = (ROOT / "src/config/assets.ts").read_text(encoding="utf-8")
    m = re.search(r"tip:\s*\{\s*x:\s*([0-9.]+),\s*y:\s*([0-9.]+)\s*\}", src)
    if not m:
        sys.exit("HAND_ART.tip not found in src/config/assets.ts")
    return float(m.group(1)), float(m.group(2))


def px(v: float) -> float:
    return v * W


def capsule(d: ImageDraw.ImageDraw, x0, y0, x1, y1, r, fill, grow=0.0):
    """Rounded bar between two points (vertical or horizontal), radius r, all in shares."""
    r += grow
    d.rounded_rectangle([px(min(x0, x1) - r), px(min(y0, y1) - r), px(max(x0, x1) + r), px(max(y0, y1) + r)], radius=px(r), fill=fill)


def rrect(d, x0, y0, x1, y1, r, fill, grow=0.0):
    d.rounded_rectangle([px(x0 - grow), px(y0 - grow), px(x1 + grow), px(y1 + grow)], radius=px(r + grow), fill=fill)


def draw(tip: tuple[float, float]) -> Image.Image:
    tx, ty = tip
    fr = 0.085  # finger radius
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    finger = (tx, ty + fr, tx, 0.56, fr)
    thumb = (tx - 0.13, 0.56, tx - 0.06, 0.64, 0.07)
    knuckles = [(tx + 0.17, 0.47, 0.085), (tx + 0.33, 0.49, 0.085), (tx + 0.46, 0.53, 0.075)]
    palm = (tx - 0.09, 0.46, tx + 0.53, 0.86, 0.14)
    cuff = (tx - 0.02, 0.82, tx + 0.50, 0.97, 0.05)
    parts = [
        lambda g, f: rrect(d, *palm[:4], palm[4], f, g),
        *[lambda g, f, k=k: d.ellipse([px(k[0] - k[2] - g), px(k[1] - k[2] - g), px(k[0] + k[2] + g), px(k[1] + k[2] + g)], fill=f) for k in knuckles],
        lambda g, f: capsule(d, *thumb[:4], thumb[4], f, g),
        lambda g, f: capsule(d, *finger[:4], finger[4], f, g),
        lambda g, f: rrect(d, *cuff[:4], cuff[4], f, g),
    ]
    fills = [CREAM, CREAM, CREAM, CREAM, CREAM, CREAM, SKY]
    for part in parts:  # one outline around the whole hand
        part(LINE, OUTLINE)
    for part, fill in zip(parts, fills):  # each part over the last, with its own outline: knuckles and fingers read apart
        part(LINE, OUTLINE)
        part(0.0, fill)
    # a soft shade along the palm's bottom, the glove's underside
    d.rounded_rectangle([px(palm[0] + 0.03), px(palm[3] - 0.07), px(palm[2] - 0.03), px(palm[3] - 0.02)], radius=px(0.03), fill=SHADE)
    rrect(d, *cuff[:4], cuff[4], OUTLINE, LINE)
    rrect(d, *cuff[:4], cuff[4], SKY)
    return img.resize((HEIGHT, HEIGHT), Image.LANCZOS)


def main() -> None:
    out = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "public/assets/hand/point.webp"
    tip = tip_from_assets()
    img = draw(tip)
    a = img.getchannel("A")
    x, y = round(tip[0] * HEIGHT), round(tip[1] * HEIGHT)
    assert a.getpixel((x, y + 2)) > 0, "the fingertip is not on HAND_ART.tip"
    assert a.getbbox()[1] <= y + 1, "something sticks out above the fingertip"
    out.parent.mkdir(parents=True, exist_ok=True)
    img.save(out, "WEBP", lossless=True) if out.suffix == ".webp" else img.save(out)
    print(f"[hand] {out.relative_to(ROOT) if out.is_relative_to(ROOT) else out}: {HEIGHT}×{HEIGHT}, tip {tip}, {out.stat().st_size} B")


if __name__ == "__main__":
    main()
