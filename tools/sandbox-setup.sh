#!/usr/bin/env bash
# Agent sandbox only (Dust "Computer", no network).
# Copies the project to fast local disk and builds node_modules from /files/pod/vendor.
# Source: /files/pod/vse-vlezet-src-LATEST.zip (every save writes it: work tree with uncommitted files and .git);
# the /files/pod/game mirror only if there is no archive (its .md documents may lag behind, see sandbox-sync.py).
#   bash /files/pod/game/tools/sandbox-setup.sh          # keep /tmp/work/game if it already exists
#   bash /files/pod/game/tools/sandbox-setup.sh --force  # DESTROYS /tmp/work/game and copies fresh from the Pod
set -euo pipefail
POD=/files/pod
WORK=/tmp/work/game

if [ -d "$WORK" ] && [ "${1:-}" != "--force" ]; then
  echo "[setup] $WORK exists, keeping it (use --force for a fresh copy; unsynced work will be lost)"
else
  rm -rf "$WORK"
  mkdir -p /tmp/work
  if [ -f "$POD/vse-vlezet-src-LATEST.zip" ]; then
    unzip -q "$POD/vse-vlezet-src-LATEST.zip" -d /tmp/work
    echo "[setup] unpacked $POD/vse-vlezet-src-LATEST.zip → $WORK"
  else
    cp -a "$POD/game" "$WORK"
    echo "[setup] copied $POD/game → $WORK"
  fi
fi

cd "$WORK"
mkdir -p node_modules/phaser/dist node_modules/phaser/types
cp "$POD/vendor/phaser-4.2.1/phaser.esm.js" node_modules/phaser/dist/
cp "$POD/vendor/phaser-4.2.1/types/phaser.d.ts" node_modules/phaser/types/
cp "$POD/vendor/phaser-4.2.1/package.json" node_modules/phaser/

git config --global --add safe.directory '*' >/dev/null 2>&1 || true
if [ -d .git ]; then
  # A zip keeps no empty folders: without .git/refs git does not see the repo (all refs are in packed-refs).
  mkdir -p .git/refs/heads .git/refs/tags
  git config core.fileMode false  # the Pod mount keeps no exec bit
  git config user.name  >/dev/null 2>&1 || git config user.name  "vse-vlezet agent"
  git config user.email >/dev/null 2>&1 || git config user.email "agent@vse-vlezet.local"
  echo "[setup] git: $(git log --oneline -1 2>/dev/null || echo 'no commits')"
fi

echo "[setup] bun $(bun --version), $(tsc --version), $(git --version)"
echo "[setup] next: read docs/PROGRESS.md → «Продолжить отсюда»"
