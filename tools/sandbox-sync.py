#!/usr/bin/env python3
"""Agent sandbox only. Mirror the project between fast local disk and the Pod (GCS-backed, slow).

  python3 tools/sandbox-sync.py push   # /tmp/work/game → /files/pod/game  (after a checkpoint)
  python3 tools/sandbox-sync.py pull   # /files/pod/game → /tmp/work/game  (rarely; setup.sh does this)

Copies files that are new or differ (size, then content; the GCS mount cannot set mtime),
deletes files missing in the source. Git objects are immutable: same name + size = same file.
Never touches node_modules/ or dist/.
In the Pod, an existing .md is a document people may have open in the editor: push never overwrites or deletes one
(a write from the sandbox would clobber their edits). It lists them; tools/sandbox-docs.py brings them up to date through the documents tools.
"""
import filecmp, os, shutil, sys

WORK = "/tmp/work/game"
POD = "/files/pod/game"
SKIP_DIRS = {"node_modules", "dist", "coverage", ".metrics"}


def listing(root):
    out = {}
    for d, dirs, files in os.walk(root):
        if os.path.relpath(d, root) == ".":
            dirs[:] = [x for x in dirs if x not in SKIP_DIRS]
        for f in files:
            p = os.path.join(d, f)
            st = os.stat(p)
            out[os.path.relpath(p, root)] = st.st_size
    return out


def mirror(src, dst, keep_docs):
    if not os.path.isdir(src):
        sys.exit(f"[sync] source {src} missing")
    s = listing(src)
    t = listing(dst) if os.path.isdir(dst) else {}
    copied = deleted = 0
    kept = []
    for rel, size in s.items():
        old = t.get(rel)
        a, b = os.path.join(src, rel), os.path.join(dst, rel)
        if old == size:
            immutable = rel.startswith(os.path.join(".git", "objects") + os.sep)
            if immutable or filecmp.cmp(a, b, shallow=False):
                continue
        if keep_docs and old is not None and rel.endswith(".md"):
            kept.append(rel)
            continue
        os.makedirs(os.path.dirname(b), exist_ok=True)
        shutil.copyfile(a, b)
        copied += 1
    for rel in t.keys() - s.keys():
        if keep_docs and rel.endswith(".md"):
            kept.append(rel)
            continue
        os.remove(os.path.join(dst, rel))
        deleted += 1
    for d, dirs, files in os.walk(dst, topdown=False):
        rel = os.path.relpath(d, dst)
        if rel != "." and rel.split(os.sep)[0] not in SKIP_DIRS and not os.listdir(d):
            os.rmdir(d)
    print(f"[sync] {src} → {dst}: {copied} copied, {deleted} deleted, {len(s)} files total")
    for rel in sorted(kept):
        print(f"[sync] document left as is (run tools/sandbox-docs.py): {rel}")


if __name__ == "__main__":
    mode = sys.argv[1] if len(sys.argv) > 1 else ""
    if mode == "push":
        mirror(WORK, POD, keep_docs=True)
    elif mode == "pull":
        mirror(POD, WORK, keep_docs=False)
    else:
        print(__doc__)
        sys.exit(1)
