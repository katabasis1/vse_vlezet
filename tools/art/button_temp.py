"""Agent's temporary button pictures, drawn in code after the buttons of style board CA (docs/features/buttons.md, D-027).
  python3 tools/art/button_temp.py [OUT_DIR [ID…]]   writes OUT_DIR/<id>.png for every id in BUTTONS, or only the IDs
                                                     given (default /tmp/buttons-temp)
Then: python3 tools/art/button.py <id> OUT_DIR/<id>.png — the same check and cut as for a ChatGPT picture.

The look, measured on docs/art/style-boards/CA-vector-toy.jpg (orange undo, teal hint, disc radius ~43 px there):
a matte token seen from above and a little from the front. Thin outline in a burnt dark shade of the fill, as on the
board (#FDB250 → #8A3F05), pulled towards COLORS.outline just as far as it needs to keep 3:1 to COLORS.floor
(tools/art/button.py checks the same); the face raised by a darker band at the bottom (the token's side, ~0.08 R)
and lit by a thin lighter line along its top edge (~0.05 R); no glossy highlight. A chunky cream icon in the middle with a thin edge and a drop under it in a dark tone
of the fill. No shadow on the floor: the engine draws it (ART_BIBLE §2, HUD.buttonShadowR).
Deterministic: the same COLORS give the same files.
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage
from catalog import numbers
from wcag import NON_TEXT, contrast, hexrgb as rgb

SIZE = 1024  # canvas = disc diameter; button.py scales it to ART.buttonPx
R = SIZE / 2
OUTLINE = 0.045  # share of R: outline ring (2 px of 43 on the board)
SIDE = 0.08  # share of R: the token's side under the face (3–4 px of 43)
BEVEL = 0.04  # share of R: light line along the top edge of the face
SIDE_SHADE = 0.84  # side band = fill × this (board: #FDB250 → #DD842A)
BEVEL_LIGHT = 0.45  # bevel = fill mixed with this share of the highlight #FFF8EC (board: #FFE584)
FACE_GRADIENT = 0.04  # face is this much lighter at the top and darker at the bottom: matte, no gloss
EDGE = 0.025  # share of the face radius: thin icon edge all round, in a mid tone of the fill (EDGE_SHADE)
EDGE_SHADE = 0.78  # icon edge = fill × this (board: #CE893B around the cream arrow on #FDB250)
DROP = 0.04  # share of the face radius: the icon's drop to the bottom, in edge_tone of the fill
BURNT = (2.2, 0.55)  # outline target = fill ** gamma × k per channel; fits the board's orange: #FDB250 → #8A3F05
HIGHLIGHT = 0xFFF8EC  # ART_BIBLE §3 "Блик"
RAYS = 0xF8DE8A  # bulb rays: pale sunflower
FILAMENT = 0xE59A3A  # bulb filament: warm orange


def edge_tone(fill):
    """The lightest shade of the fill that keeps NON_TEXT against it (the cream icon alone is ~1.6:1 on orange)."""
    k = 1.0
    while contrast(fill * k, fill) < NON_TEXT:
        k -= 0.01
    return fill * k


def outline_tone(fill, plain, floor):
    """The fill burnt to a dark shade of itself (BURNT), mixed with the plain outline as little as keeps NON_TEXT to
    the floor: orange needs ~40% of the plain brown, blue and teal none."""
    gamma, k = BURNT
    burnt = (fill / 255) ** gamma * k * 255
    t = 1.0
    while contrast(plain * (1 - t) + burnt * t, floor) < NON_TEXT:
        t -= 0.01
    return plain * (1 - t) + burnt * t


class Canvas:
    """RGBA float canvas; shapes come as 8-bit masks drawn 1:1 (SIZE is already 8× the final picture)."""

    def __init__(self):
        self.px = np.zeros((SIZE, SIZE, 4))

    def paint(self, mask, color, alpha=1.0):
        a = np.asarray(mask, dtype=np.float64)[..., None] / 255 * alpha
        col = np.broadcast_to(color, (SIZE, SIZE, 3)) if np.ndim(color) == 1 else color
        self.px[..., :3] = self.px[..., :3] * (1 - a) + col * a
        self.px[..., 3:] = self.px[..., 3:] * (1 - a) + a

    def image(self):
        out = self.px.copy()
        out[..., 3] *= 255
        return Image.fromarray(np.clip(out, 0, 255).round().astype(np.uint8), "RGBA")


def mask():
    return Image.new("L", (SIZE, SIZE), 0)


def disc(cx, cy, r):
    m = mask()
    ImageDraw.Draw(m).ellipse((cx - r, cy - r, cx + r, cy + r), fill=255)
    return m


def stroke(draw, pts, w):
    """Polyline with round joins and caps: discs of diameter w stamped along it, w / 16 apart."""
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        n = max(1, int(np.hypot(x1 - x0, y1 - y0) / (w / 16)))
        for t in np.linspace(0, 1, n + 1):
            x, y = x0 + (x1 - x0) * t, y0 + (y1 - y0) * t
            draw.ellipse((x - w / 2, y - w / 2, x + w / 2, y + w / 2), fill=255)


def arc_pts(cx, cy, rho, a0, a1, n=96):
    """Points on a circle from a0 to a1 degrees, screen angles (y down, clockwise grows)."""
    t = np.radians(np.linspace(a0, a1, n))
    return [(cx + rho * np.cos(a), cy + rho * np.sin(a)) for a in t]


def grow(m, r):
    """The shape grown by r px in every direction (dilation by a disc)."""
    inside = np.asarray(m) > 127
    return Image.fromarray(np.where(ndimage.distance_transform_edt(~inside) <= r, 255, 0).astype(np.uint8), "L")


def shrink(m, r):
    """The shape shrunk by r px (erosion by a disc)."""
    inside = np.asarray(m) > 127
    return Image.fromarray(np.where(ndimage.distance_transform_edt(inside) > r, 255, 0).astype(np.uint8), "L")


def rounded(m, r):
    """Round the convex corners of a shape: open it with a disc of radius r."""
    return grow(shrink(m, r), r)


def tri(draw, tip, back, half):
    """Arrowhead: tip point, centre of the back edge, half-width of the back edge."""
    (tx, ty), (bx, by) = tip, back
    dx, dy = tx - bx, ty - by
    n = np.hypot(dx, dy)
    px, py = -dy / n * half, dx / n * half
    draw.polygon([(tx, ty), (bx + px, by + py), (bx - px, by - py)], fill=255)


def icon_undo(cx, cy, u):
    """U-turn to the left: arrowhead on the left at the top, the bend on the right, open end at the bottom left."""
    m = mask()
    d = ImageDraw.Draw(m)
    w, ox, oy, rho = 0.23 * u, cx + 0.07 * u, cy + 0.08 * u, 0.33 * u
    top, bottom = oy - rho, oy + rho
    stroke(d, [(cx - 0.14 * u, top), *arc_pts(ox, oy, rho, -90, 100), (cx - 0.14 * u, bottom + 0.03 * u)], w)
    tri(d, (cx - 0.56 * u, top), (cx - 0.12 * u, top), 0.29 * u)
    return rounded(m, 0.05 * u)


def icon_reset(cx, cy, u):
    """Circular arrow clockwise (↻): open at the top right, arrowhead at twelve o'clock pointing right into the gap."""
    m = mask()
    d = ImageDraw.Draw(m)
    w, rho, a0, a1 = 0.21 * u, 0.34 * u, -10, 270
    pts = arc_pts(cx - 0.03 * u, cy + 0.05 * u, rho, a0, a1)
    stroke(d, pts, w)
    a = np.radians(a1)
    ex, ey = pts[-1]
    tx, ty = -np.sin(a), np.cos(a)  # clockwise tangent
    tri(d, (ex + tx * 0.32 * u, ey + ty * 0.32 * u), (ex - tx * 0.02 * u, ey - ty * 0.02 * u), 0.27 * u)
    return rounded(m, 0.05 * u)


def icon_next(cx, cy, u):
    """Play triangle ▶ with soft corners, nudged right so it looks centred."""
    m = mask()
    ImageDraw.Draw(m).polygon([(cx - 0.29 * u, cy - 0.43 * u), (cx + 0.48 * u, cy), (cx - 0.29 * u, cy + 0.43 * u)], fill=255)
    return rounded(m, 0.09 * u)


def icon_hint(cx, cy, u):
    """Light bulb: round glass, neck, screw base with grooves, small tip; rays and filament come apart."""
    m = mask()
    d = ImageDraw.Draw(m)
    by, br = cy - 0.15 * u, 0.32 * u
    d.ellipse((cx - br, by - br, cx + br, by + br), fill=255)
    d.polygon([(cx - 0.26 * u, by + 0.18 * u), (cx + 0.26 * u, by + 0.18 * u), (cx + 0.17 * u, cy + 0.27 * u),
               (cx - 0.17 * u, cy + 0.27 * u)], fill=255)
    d.rounded_rectangle((cx - 0.17 * u, cy + 0.24 * u, cx + 0.17 * u, cy + 0.45 * u), radius=0.06 * u, fill=255)
    d.rounded_rectangle((cx - 0.09 * u, cy + 0.42 * u, cx + 0.09 * u, cy + 0.52 * u), radius=0.05 * u, fill=255)
    return rounded(m, 0.03 * u)


def bulb_extras(cx, cy, u):
    """Masks drawn over the bulb: grooves of the base, the filament, and the rays around the glass."""
    grooves, filament, rays = mask(), mask(), mask()
    g = ImageDraw.Draw(grooves)
    for y in (0.31, 0.38):
        stroke(g, [(cx - 0.12 * u, cy + y * u), (cx + 0.12 * u, cy + y * u)], 0.035 * u)
    f = ImageDraw.Draw(filament)
    by = cy - 0.15 * u
    for s in (-1, 1):
        stroke(f, [(cx + s * 0.1 * u, by - 0.06 * u), (cx + s * 0.035 * u, by + 0.2 * u)], 0.055 * u)
    r = ImageDraw.Draw(rays)
    for a in (-90, -140, -40, 175, 5, 140, 40):
        t = np.radians(a)
        p0 = (cx + 0.45 * u * np.cos(t), by + 0.45 * u * np.sin(t))
        p1 = (cx + 0.58 * u * np.cos(t), by + 0.58 * u * np.sin(t))
        stroke(r, [p0, p1], 0.08 * u)
    return grooves, filament, rays


def corner(cx, cy, a0, rho):
    """A quarter of a rounded corner: 90 degrees clockwise from a0 around (cx, cy); reversed, it runs anticlockwise."""
    return arc_pts(cx, cy, rho, a0, a0 + 90, 24)


def icon_rotate(cx, cy, u):
    """Square with a clockwise arrow (docs/vfx/bag-open/target_open-peak.png, row «Кнопка «повернуть»»): a hollow
    rounded square; from the top middle its outline steps out a little and runs on as an arrow round the top right
    corner, down the right side, the arrowhead pointing down just short of where the square's own line ends."""
    m = mask()
    d = ImageDraw.Draw(m)
    w, s, c, out = 0.15 * u, 0.4 * u, 0.13 * u, 0.05 * u
    x0, y0 = cx - 0.08 * u, cy + 0.025 * u  # the square's middle: the arrowhead sticks out on the right
    body = [(x0, y0 - s), *corner(x0 - s + c, y0 - s + c, 180, c)[::-1], *corner(x0 - s + c, y0 + s - c, 90, c)[::-1],
            *corner(x0 + s - c, y0 + s - c, 0, c)[::-1]]
    stroke(d, body, w)
    t = s + out
    tail = [(x0 - 0.05 * u, y0 - t), *corner(x0 + t - c, y0 - t + c, 270, c), (x0 + t, y0 - 0.11 * u)]
    stroke(d, tail, w)
    tri(d, (x0 + t, y0 + 0.13 * u), (x0 + t, y0 - 0.13 * u), 0.21 * u)
    return rounded(m, 0.04 * u)


ICONS = {"undo": icon_undo, "reset": icon_reset, "next": icon_next, "hint": icon_hint, "rotate": icon_rotate}


def draw(bid, fill_hex, colors):
    fill, icon = rgb(fill_hex), rgb(colors["icon"])
    outline = outline_tone(fill, rgb(colors["outline"]), rgb(colors["floor"]))
    c = Canvas()
    c.paint(disc(R, R, R), outline)
    body = R * (1 - OUTLINE)
    c.paint(disc(R, R, body), fill * SIDE_SHADE)
    lift = R * SIDE / 2
    fr, fy = body - lift, R - lift  # the face: touches the outline at the top, leaves the side band at the bottom
    c.paint(disc(R, fy, fr), BEVEL_LIGHT * rgb(HIGHLIGHT) + (1 - BEVEL_LIGHT) * fill)
    ys = (np.arange(SIZE)[:, None, None] - fy) / fr  # −1 at the top of the face, +1 at the bottom
    face = np.clip(fill * (1 - FACE_GRADIENT * ys), 0, 255) * np.ones((1, SIZE, 1))
    c.paint(disc(R, fy + R * BEVEL, fr - R * BEVEL / 2), face)
    u = fr
    shape = ICONS[bid](R, fy, u)
    tone = edge_tone(fill)
    edge = grow(shape, EDGE * u)
    drop = Image.new("L", (SIZE, SIZE), 0)
    drop.paste(edge, (round(DROP * u / 3), round(DROP * u)))
    c.paint(drop, tone)
    c.paint(edge, fill * EDGE_SHADE)
    c.paint(shape, icon)
    if bid == "hint":
        grooves, filament, rays = bulb_extras(R, fy, u)
        c.paint(grooves, icon * 0.75 + fill * EDGE_SHADE * 0.25)
        c.paint(filament, rgb(FILAMENT))
        c.paint(rays, rgb(RAYS))
    return c.image()


def main():
    out = Path(sys.argv[1] if len(sys.argv) > 1 else "/tmp/buttons-temp")
    out.mkdir(parents=True, exist_ok=True)
    data = numbers()
    colors = data["COLORS"]
    for bid in sys.argv[2:] or data["BUTTONS"]:
        pic = draw(bid, colors["button" + bid.capitalize()], colors)
        pic.save(out / f"{bid}.png", optimize=True)
        print(f"[button_temp] {out / bid}.png")


if __name__ == "__main__":
    main()
