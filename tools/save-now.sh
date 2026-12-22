#!/usr/bin/env bash
# Quick save, no checks: archive the work copy (uncommitted files included) and sync it to the Pod.
# Use it often: before a risky step, mid-step, before answering the user. A full checkpoint still needs sandbox-checkpoint.sh.
#   bash tools/save-now.sh "why"            # e.g. "S1.1 session tests written"
# Writes:
#   /files/pod/vse-vlezet-src-LATEST.zip                 ← always the newest source (Pod root, easy to find)
#   /files/pod/releases/latest/vse-vlezet-src.zip        ← same file, old path kept for tools
#   /files/pod/releases/snapshots/vse-vlezet-src-<UTC>.zip  ← history, last 15 kept
#   /files/pod/vse-vlezet-for-github-LATEST.zip          ← committed files only (git archive HEAD), no .git:
#       unpack over a fresh clone of the GitHub repo, commit, push (docs/PROGRESS.md «Как перенести на GitHub»)
set -euo pipefail
WORK=/tmp/work/game
POD=/files/pod
NOTE="${1:-quick save}"
cd "$WORK"
TS=$(date -u +%Y%m%d-%H%M%S)
python3 - "$WORK" "$POD" "$TS" <<'PY'
import os, shutil, sys, zipfile, glob
root, pod, ts = sys.argv[1:4]
tmp = f"/tmp/vse-vlezet-src-{ts}.zip"
with zipfile.ZipFile(tmp, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    for d, dirs, files in os.walk(root):
        if os.path.relpath(d, root) == ".":
            dirs[:] = [x for x in dirs if x not in ("node_modules", "dist", "coverage", ".metrics")]
        for f in files:
            p = os.path.join(d, f)
            z.write(p, os.path.join("game", os.path.relpath(p, root)))
snaps = f"{pod}/releases/snapshots"
os.makedirs(snaps, exist_ok=True)
os.makedirs(f"{pod}/releases/latest", exist_ok=True)
for out in (f"{pod}/vse-vlezet-src-LATEST.zip", f"{pod}/releases/latest/vse-vlezet-src.zip", f"{snaps}/vse-vlezet-src-{ts}.zip"):
    shutil.copyfile(tmp, out)
for old in sorted(glob.glob(f"{snaps}/vse-vlezet-src-*.zip"))[:-15]:
    os.remove(old)
print(f"[save] {pod}/vse-vlezet-src-LATEST.zip ({os.path.getsize(tmp)//1024} KB), snapshot {ts}")
PY
git archive --format=zip -o "/tmp/vse-vlezet-for-github-$TS.zip" HEAD
cp "/tmp/vse-vlezet-for-github-$TS.zip" "$POD/vse-vlezet-for-github-LATEST.zip"
python3 tools/sandbox-sync.py push >/dev/null
echo "$(date -u +%FT%TZ) save-now: $NOTE" >> "$POD/releases/SAVES.log"
echo "[save] synced to $POD/game, logged in releases/SAVES.log"
