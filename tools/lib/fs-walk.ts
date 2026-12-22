import { readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";

/** Recursively list files under `dir`, returning paths relative to `dir` with forward slashes. */
export function walkFiles(dir: string, skip: (rel: string) => boolean = () => false): string[] {
  const out: string[] = [];
  const visit = (abs: string) => {
    for (const name of readdirSync(abs)) {
      const full = join(abs, name);
      const rel = relative(dir, full).split(sep).join("/");
      if (skip(rel)) continue;
      if (statSync(full).isDirectory()) visit(full);
      else out.push(rel);
    }
  };
  visit(dir);
  return out.sort();
}
