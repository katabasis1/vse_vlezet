#!/usr/bin/env bash
# Agent sandbox only. One-command checkpoint (AGENTS.md §3).
# Update docs/PROGRESS.md, docs/DEVLOG.md and PLAN checkboxes BEFORE running this.
#   bash tools/sandbox-checkpoint.sh "S1.3: drag and snap"            # checks + commit + sync + archives
#   bash tools/sandbox-checkpoint.sh "S1.8: v0.0.1" --release         # also copies archives to releases/vX.Y.Z/
set -euo pipefail
MSG="${1:?commit message required, e.g. \"S1.3: drag and snap\"}"
RELEASE="${2:-}"
WORK=/tmp/work/game
REL=/files/pod/releases
cd "$WORK"

echo "== checks =="
bun run typecheck
bun test
bun run quality
if [ -f src/main.ts ]; then
  bun run build
  bun run size
  bun run zip
fi

echo "== commit =="
git add -A
if git diff --cached --quiet; then echo "[checkpoint] nothing to commit"; else git commit -q -m "$MSG" -m "Proof: typecheck, bun test, quality (crap/dry/mutate), build, size, zip all passed in sandbox-checkpoint.sh"; git log --oneline -1; fi

echo "== sync to Pod =="
python3 tools/sandbox-sync.py push

echo "== archives =="
VERSION=$(bun -e 'console.log(require("./package.json").version)')
mkdir -p "$REL/latest"
python3 - "$WORK" "$REL/latest/vse-vlezet-src.zip" <<'PY'
import os, shutil, sys, zipfile
root, out = sys.argv[1], sys.argv[2]
tmp = "/tmp/vse-vlezet-src.zip"
with zipfile.ZipFile(tmp, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    for d, dirs, files in os.walk(root):
        if os.path.relpath(d, root) == ".":
            dirs[:] = [x for x in dirs if x not in ("node_modules", "dist", "coverage", ".metrics")]
        for f in files:
            p = os.path.join(d, f)
            z.write(p, os.path.join("game", os.path.relpath(p, root)))
shutil.copyfile(tmp, out)
print(f"[archive] {out} ({os.path.getsize(out)//1024} KB)")
PY
YZIP="dist/vse-vlezet-yandex-$VERSION.zip"
if [ -f "$YZIP" ]; then cp "$YZIP" "$REL/latest/vse-vlezet-yandex.zip"; cp "$YZIP" /files/pod/vse-vlezet-yandex-LATEST.zip; echo "[archive] /files/pod/vse-vlezet-yandex-LATEST.zip"; fi
# Pod root copy + timestamped snapshot (the user looks for archives in the Pod root).
bash "$WORK/tools/save-now.sh" "checkpoint: $MSG"
if [ "$RELEASE" = "--release" ]; then
  mkdir -p "$REL/v$VERSION"
  cp "$REL/latest/vse-vlezet-src.zip" "$REL/v$VERSION/vse-vlezet-src-$VERSION.zip"
  if [ -f "$YZIP" ]; then cp "$YZIP" "$REL/v$VERSION/"; fi
  echo "[archive] release copy → $REL/v$VERSION/"
fi
echo "== checkpoint done =="
