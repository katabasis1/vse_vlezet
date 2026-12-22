/**
 * Local structural duplicate finder (stand-in for unclebob/dryer).
 *   bun tools/quality/dry.ts [--threshold 0.8] [--min-tokens 30]   exit 2 if a pair scores >= threshold
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { argValue, listFunctions, sourceOf } from "./functions";
import { fingerprint, jaccard, tokenize } from "./metrics";

const threshold = argValue("--threshold", 0.8);
// Starting value: 30 tokens ≈ a 3–4 line function. Test: if dry flags trivial getters, raise by 10.
const minTokens = argValue("--min-tokens", 30);
const fns = listFunctions(["src"])
  .map((f) => ({ f, toks: tokenize(sourceOf(f)) }))
  .filter((x) => x.toks.length >= minTokens)
  .map((x) => ({ ...x, fp: fingerprint(x.toks) }));

const pairs: { score: number; a: string; b: string }[] = [];
for (let i = 0; i < fns.length; i++) {
  for (let j = i + 1; j < fns.length; j++) {
    const a = fns[i]!;
    const b = fns[j]!;
    const nested = a.f.file === b.f.file && (a.f.start <= b.f.start && b.f.end <= a.f.end || b.f.start <= a.f.start && a.f.end <= b.f.end);
    if (nested) continue;
    const score = jaccard(a.fp, b.fp);
    if (score >= threshold) pairs.push({ score, a: `${a.f.file}:${a.f.startLine} ${a.f.name}`, b: `${b.f.file}:${b.f.startLine} ${b.f.name}` });
  }
}
pairs.sort((x, y) => y.score - x.score);
mkdirSync(".metrics", { recursive: true });
writeFileSync(".metrics/dry.json", JSON.stringify(pairs, null, 1));
console.log(`[dry] ${fns.length} functions compared, ${pairs.length} pair(s) >= ${threshold}`);
for (const p of pairs) console.log(`  ${p.score.toFixed(2)}  ${p.a}  <->  ${p.b}`);
if (pairs.length > 0) process.exit(2);
