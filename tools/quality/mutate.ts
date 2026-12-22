/**
 * Local mutation tester (stand-in for unclebob/mutator).
 *   bun tools/quality/mutate.ts [files...] [--reuse] [--workers 4]   default files: src/{core,ecs,components,systems,platform}/**.ts (Phaser-free logic)
 * Mutates operators and literals on covered lines, runs `bun test` in a scratch copy, and lists
 * survivors. Exit 3 if any mutant survives. Scratch dirs: /tmp/vse-mut-<pid>-<n> (removed at the end).
 */
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { argValue, runCoverage } from "./functions";
import { findMutationSites, mutantFate, parseLcov, type MutationSite } from "./metrics";

const args = process.argv.slice(2).filter((a, i, all) => !a.startsWith("--") && !all[i - 1]?.startsWith("--workers"));
const workers = argValue("--workers", 4);
const targets = args.length > 0 ? args : [...new Bun.Glob("src/{core,ecs,components,systems,platform}/**/*.ts").scanSync(".")].sort();
if (!process.argv.includes("--reuse") || !existsSync("coverage/lcov.info")) runCoverage();
const cov = parseLcov(readFileSync("coverage/lcov.info", "utf8"));

const COPY = ["src", "tests", "types", "levels", "tools", "package.json", "tsconfig.json", "bunfig.toml", "docs/ART_BIBLE.md", "public/assets"];
function makeWorkdir(n: number): string {
  const dir = `/tmp/vse-mut-${process.pid}-${n}`;
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  for (const p of COPY) if (existsSync(p)) cpSync(p, `${dir}/${p}`, { recursive: true });
  symlinkSync(resolve("node_modules"), `${dir}/node_modules`);
  return dir;
}

async function runTests(dir: string, timeoutMs: number): Promise<"pass" | "fail" | "timeout"> {
  const proc = Bun.spawn(["bun", "test", "--bail"], { cwd: dir, stdout: "ignore", stderr: "ignore" });
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; proc.kill(); }, timeoutMs);
  const code = await proc.exited;
  clearTimeout(timer);
  return timedOut ? "timeout" : code === 0 ? "pass" : "fail";
}

interface Job { file: string; site: MutationSite; original: string }
const jobs: Job[] = [];
for (const file of targets) {
  const original = readFileSync(file, "utf8");
  const hits = cov.get(file);
  for (const site of findMutationSites(original)) if (mutantFate(hits, site.line) === "run") jobs.push({ file, site, original });
}

const dirs = Array.from({ length: Math.max(1, workers) }, (_, n) => makeWorkdir(n));
const t0 = performance.now();
if ((await runTests(dirs[0]!, 60_000)) !== "pass") throw new Error("baseline bun test fails in the scratch copy");
// Starting value: 10× baseline, at least 3 s. Test: a mutant that loops forever must be killed, a normal run never times out.
const timeoutMs = Math.max(3000, (performance.now() - t0) * 10);

const survivors: Job[] = [];
let next = 0;
await Promise.all(dirs.map(async (dir) => {
  while (next < jobs.length) {
    const job = jobs[next++]!;
    const path = `${dir}/${job.file}`;
    writeFileSync(path, job.site.apply(job.original));
    const res = await runTests(dir, timeoutMs);
    writeFileSync(path, job.original);
    if (res === "pass") survivors.push(job);
  }
}));
for (const d of dirs) rmSync(d, { recursive: true, force: true });

survivors.sort((a, b) => a.file.localeCompare(b.file) || a.site.start - b.site.start);
const report = survivors.map((j) => ({ file: j.file, line: j.site.line, from: j.site.from, to: j.site.to, code: j.original.split("\n")[j.site.line - 1]?.trim() }));
mkdirSync(".metrics", { recursive: true });
writeFileSync(".metrics/mutate.json", JSON.stringify(report, null, 1));
const uncovered = targets.flatMap((f) => findMutationSites(readFileSync(f, "utf8")).filter((s) => mutantFate(cov.get(f), s.line) === "uncovered").map((s) => `${f}:${s.line}`));
console.log(`[mutate] ${targets.length} file(s), ${jobs.length} mutants, ${jobs.length - survivors.length} killed, ${survivors.length} survived, ${uncovered.length} site(s) on uncovered lines`);
for (const r of report) console.log(`  SURVIVED ${r.file}:${r.line}  ${r.from} -> ${r.to || "(removed)"}   ${r.code}`);
if (uncovered.length > 0) console.log(`  uncovered: ${[...new Set(uncovered)].slice(0, 15).join(", ")}${uncovered.length > 15 ? " …" : ""}`);
if (survivors.length > 0 || uncovered.length > 0) process.exit(3);
