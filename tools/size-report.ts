/**
 * Print raw and gzip sizes of a build and compare with BUDGET from src/config/tuning.ts.
 *   bun tools/size-report.ts                 → all built targets
 *   bun tools/size-report.ts --strict        → exit 1 if over budget (CI)
 */
import { parseArgs } from "node:util";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { BUDGET } from "../src/config/tuning";
import { walkFiles } from "./lib/fs-walk";
import { ROOT } from "./build";

const { values } = parseArgs({
  args: Bun.argv.slice(2),
  options: { strict: { type: "boolean", default: false }, target: { type: "string" } },
});

const kb = (n: number) => (n / 1024).toFixed(1).padStart(8) + " KB";
let over = false;

for (const target of values.target ? [values.target] : ["web", "yandex"]) {
  const dir = join(ROOT, "dist", target);
  if (!existsSync(dir)) continue;
  const files = walkFiles(dir, (rel) => rel.endsWith(".map"));
  let rawTotal = 0;
  let gzTotal = 0;
  let jsGz = 0;
  console.log(`\n== ${target} ==`);
  console.log("        raw         gzip  file");
  for (const rel of files) {
    const data = readFileSync(join(dir, rel));
    const gz = Bun.gzipSync(data, { level: 9 }).length;
    rawTotal += data.length;
    gzTotal += gz;
    if (rel.endsWith(".js")) jsGz += gz;
    console.log(`${kb(data.length)} ${kb(gz)}  ${rel}`);
  }
  console.log(`${kb(rawTotal)} ${kb(gzTotal)}  TOTAL`);
  const jsOk = jsGz / 1024 <= BUDGET.jsGzipKB;
  const allOk = gzTotal / 1024 <= BUDGET.startupGzipKB;
  console.log(`JS gzip ${(jsGz / 1024).toFixed(1)} / ${BUDGET.jsGzipKB} KB ${jsOk ? "OK" : "OVER"}`);
  console.log(`Startup gzip ${(gzTotal / 1024).toFixed(1)} / ${BUDGET.startupGzipKB} KB ${allOk ? "OK" : "OVER"}`);
  if (!jsOk || !allOk) over = true;
}

if (over && values.strict) process.exit(1);
