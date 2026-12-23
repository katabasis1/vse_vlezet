"""Assemble the ready-to-paste prompt of every art/prompts/<id>.md from art/prompts/_style.md (ART_BIBLE §8).
  python3 tools/art/prompts.py              # rewrite the "## Промпт" section in every prompt file (idempotent)
  python3 tools/art/prompts.py --agent ID   # print the agent's variant (magenta background) for one id
"""
import re
import sys
from catalog import ROOT, front, load, size

PROMPTS = ROOT / "art" / "prompts"


def blocks():
    text = (PROMPTS / "_style.md").read_text()
    code = {m.group(1): m.group(2).strip() for m in re.finditer(r"## (\w+)\n\n```\n(.*?)```", text, re.S)}
    bg = dict(re.findall(r"- `(\w+)`: `(.*?)`", text))
    return code, bg


def prompt(meta, shape, code, background):
    w, h = size(shape)
    fill = dict(subject=meta["subject"], w=w, h=h, footprint=meta["footprint"], background=background)
    return "\n\n".join(code[k].format(**fill) for k in ("STYLE", "ITEM", "TECH"))


def main():
    shapes, _, _ = load()
    code, bg = blocks()
    # Item prompts only: the hand (D-030) and prompts of removed items (D-023) are written by hand and not in the catalog.
    files = sorted(p for p in PROMPTS.glob("*.md") if not p.name.startswith("_") and front(p.read_text())["id"] in shapes)
    if sys.argv[1:2] == ["--agent"]:
        meta = front((PROMPTS / f"{sys.argv[2]}.md").read_text())
        print(prompt(meta, shapes[meta["id"]], code, bg["agent"]))
        return
    for p in files:
        text = p.read_text()
        meta = front(text)
        body = "## Промпт\n\n```\n" + prompt(meta, shapes[meta["id"]], code, bg["chatgpt"]) + "\n```\n\n"
        text = re.sub(r"## Промпт\n.*?(?=## )", lambda _: body, text, count=1, flags=re.S)
        p.write_text(text)
    print(f"[prompts] {len(files)} file(s) assembled")


main()
