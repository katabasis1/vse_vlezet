#!/usr/bin/env python3
"""Agent sandbox only. Bring the Pod's Markdown documents in line with the work copy, through the documents tools.

  python3 tools/sandbox-docs.py          # dry run: list what differs and what would happen
  python3 tools/sandbox-docs.py apply    # rewrite the documents that only the agent ever changed

Why: sandbox-sync.py never overwrites an existing .md in the Pod (people may have it open in the editor),
so after every session the Pod copies of docs lag behind git. This closes the gap without clobbering anyone:
a document is rewritten only when its current Pod text equals some version of that file committed in git,
that is, nobody edited it in the editor. Documents with comment threads or with human edits are listed, not touched.
Documents that exist in the Pod but not in the work copy are listed for deletion with files__delete.
Runs dsbx tool calls: keep it inside one bash call (credentials end with the call).
"""
import functools, json, os, subprocess, sys

print = functools.partial(print, flush=True)

WORK = "/tmp/work/game"
POD = "/files/pod/game"
SKIP_DIRS = {"node_modules", "dist", "coverage", ".metrics", ".git"}


def pod_scope():
    target = os.path.realpath("/files/pod")
    return f"{os.path.basename(target)}/game"


def md_files(root):
    out = set()
    for d, dirs, files in os.walk(root):
        dirs[:] = [x for x in dirs if x not in SKIP_DIRS]
        out |= {os.path.relpath(os.path.join(d, f), root) for f in files if f.endswith(".md")}
    return out


def tool(name, args):
    run = subprocess.run(["dsbx", "tools", "--json", "--args-json", "-", "documents", name],
                         input=json.dumps(args), capture_output=True, text=True)
    res = json.loads(run.stdout)
    # Short results come back as text blocks, long ones as a resource block.
    text = "".join(c.get("text") or c.get("resource", {}).get("text", "") for c in res.get("content", []))
    return (not res.get("isError")), text


def committed_versions(rel):
    shas = subprocess.run(["git", "log", "--format=%H", "--", rel], cwd=WORK, capture_output=True, text=True).stdout.split()
    for sha in shas:
        show = subprocess.run(["git", "show", f"{sha}:{rel}"], cwd=WORK, capture_output=True, text=True)
        if show.returncode == 0:
            yield show.stdout


def same(a, b):
    """Equal up to blank lines: the editor adds one after the front matter and around some blocks."""
    def norm(s):
        return [line for line in s.splitlines() if line.strip()]
    return norm(a) == norm(b)


def split_front(text):
    if text.startswith("---\n"):
        end = text.index("\n---\n", 4) + 5
        return text[:end], text[end:]
    return "", text


def rewrite(path, old, new):
    ok, msg = tool("edit_document", {"path": path, "old_string": old.rstrip("\n"), "new_string": new.rstrip("\n")})
    if ok:
        return True, msg
    (of, ob), (nf, nb) = split_front(old), split_front(new)
    for o, n in ((of, nf), (ob, nb)):
        if o and not same(o, n):
            ok, msg = tool("edit_document", {"path": path, "old_string": o.strip("\n"), "new_string": n.strip("\n")})
            if not ok:
                return False, msg
    return True, "front matter and body"


def plan(rel, scope):
    path = f"{scope}/{rel}"
    mine = open(os.path.join(WORK, rel)).read()
    ok, theirs = tool("read_document", {"path": path})
    if not ok:
        return "error", path, theirs[:200], mine
    if same(theirs, mine):
        return "same", path, "", mine
    if ":::annotations" in theirs or ":comment-start" in theirs:
        return "comments", path, "has comment threads", mine
    if not any(same(theirs, v) for v in committed_versions(rel)):
        return "edited", path, "Pod text matches no committed version (edited in the editor?)", mine
    return "rewrite", path, theirs, mine


def main():
    apply = len(sys.argv) > 1 and sys.argv[1] == "apply"
    scope = pod_scope()
    mine, pods = md_files(WORK), md_files(POD)
    counts = {}
    for rel in sorted(mine & pods):
        if os.path.getsize(os.path.join(POD, rel)) == os.path.getsize(os.path.join(WORK, rel)) and \
                open(os.path.join(POD, rel)).read() == open(os.path.join(WORK, rel)).read():
            continue
        kind, path, info, text = plan(rel, scope)
        if kind == "rewrite" and apply:
            ok, msg = rewrite(path, info, text)
            kind = "rewritten" if ok else "error"
            info = "" if ok else msg[:300]
        elif kind == "rewrite":
            info = ""
        counts[kind] = counts.get(kind, 0) + 1
        if kind != "same":
            print(f"[docs] {kind:9} {rel} {info if kind not in ('rewrite', 'rewritten') else ''}".rstrip())
    for rel in sorted(pods - mine):
        print(f"[docs] stale     {rel} (not in the work copy: delete with files__delete {scope}/{rel})")
    print(f"[docs] {'applied' if apply else 'dry run'}: {counts}")


if __name__ == "__main__":
    main()
