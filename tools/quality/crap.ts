/**
 * Local CRAP report (stand-in for unclebob/crapper, which needs pip + tree-sitter).
 *   bun tools/quality/crap.ts [--threshold 10] [--reuse]   exit 2 if any function scores >= threshold
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { argValue, listFunctions, runCoverage } from "./functions";
import { crapScore, lineCoverage, parseLcov } from "./metrics";

const threshold = argValue("--threshold", 10);
if (!process.argv.includes("--reuse")) runCoverage();
const cov = parseLcov(readFileSync("coverage/lcov.info", "utf8"));
const rows = listFunctions(["src"])
  .map((f) => {
    const c = lineCoverage(cov.get(f.file), f.startLine, f.endLine);
    return { ...f, cov: c, crap: crapScore(f.cc, c) };
  })
  .sort((a, b) => b.crap - a.crap);

mkdirSync(".metrics", { recursive: true });
writeFileSync(".metrics/crap.json", JSON.stringify(rows, null, 1));
const bad = rows.filter((r) => r.crap >= threshold);
const show = bad.length > 0 ? bad : rows.slice(0, 5);
console.log(`[crap] ${rows.length} functions, worst ${rows[0]?.crap.toFixed(1) ?? "-"}, threshold ${threshold}`);
for (const r of show) console.log(`  ${r.crap.toFixed(1).padStart(6)}  cc ${String(r.cc).padStart(2)}  cov ${(r.cov * 100).toFixed(0).padStart(3)}%  ${r.file}:${r.startLine} ${r.name}`);
if (bad.length > 0) {
  console.error(`[crap] FAIL: ${bad.length} function(s) at or above ${threshold}. Split them, test them, or both.`);
  process.exit(2);
}
