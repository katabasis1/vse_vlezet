"""Item shapes and art numbers for the Python art tools, read from the TypeScript source of truth.
src/config/items.ts (shapes), src/config/assets.ts (buttons, hand) and src/config/tuning.ts (ART, COLORS, HUD, JUICE…) stay the only places these live (ub-mode: one decision, one place)."""
import json
import re
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
_JS = ('import {ITEMS} from "./src/config/items.ts"; import {BUTTONS, HAND_ART} from "./src/config/assets.ts"; '
       'import {ART, COLORS, DRAW, HUD, JUICE, SCREEN, TUTORIAL} from "./src/config/tuning.ts"; '
       'console.log(JSON.stringify({ITEMS, BUTTONS, HAND_ART, ART, COLORS, DRAW, HUD, JUICE, SCREEN, TUTORIAL}))')


def numbers():
    """ITEMS, BUTTONS, HAND_ART, ART, COLORS, DRAW, HUD, JUICE, SCREEN and TUTORIAL from the TypeScript config, as plain JSON."""
    out = subprocess.run(["bun", "-e", _JS], cwd=ROOT, capture_output=True, text=True, check=True).stdout
    return json.loads(out)


def load():
    data = numbers()
    shapes = {it["id"]: it["shape"] for it in data["ITEMS"]}
    return shapes, data["ART"], data["COLORS"]


def size(shape):
    """(w, h) of a shape given as rows of 'X' / '.'."""
    return max(len(r) for r in shape), len(shape)


def front(text):
    """Front matter of an art/prompts/<id>.md file as a dict of strings."""
    head = re.match(r"---\n(.*?)\n---\n", text, re.S).group(1)
    return dict(line.split(": ", 1) for line in head.splitlines())


def real_aspect(meta):
    """Width / height of the real object in the drawn pose, from `real: 26x15` (cm, ART_BIBLE §2)."""
    w, h = (float(v) for v in meta["real"].lower().split("x"))
    return w / h
