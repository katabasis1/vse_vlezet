/** Lists functions with cyclomatic complexity and source span, using oxlint's `complexity` rule (max 0 = report all). */
import { readFileSync } from "node:fs";

export interface Fn {
  readonly file: string;
  readonly name: string;
  readonly cc: number;
  readonly start: number;
  readonly end: number;
  readonly startLine: number;
  readonly endLine: number;
}

interface OxDiag {
  message: string;
  code: string;
  filename: string;
  labels: { span: { offset: number; length: number; line: number } }[];
}

const MSG = /^(?:function|method)?\s*(?:`([^`]+)`\s*)?has a complexity of (\d+)/;

export function listFunctions(paths: readonly string[]): Fn[] {
  const cfg = new URL("./oxlint-complexity.json", import.meta.url).pathname;
  const cmd = Bun.which("oxlint") ? ["oxlint"] : ["bunx", "oxlint@1.83.0"];
  const r = Bun.spawnSync([...cmd, "-c", cfg, "--format", "json", ...paths], { stdout: "pipe", stderr: "pipe" });
  const out = r.stdout.toString();
  let diags: OxDiag[];
  try {
    diags = (JSON.parse(out) as { diagnostics: OxDiag[] }).diagnostics;
  } catch {
    throw new Error(`oxlint output is not JSON:\n${out.slice(0, 500)}\n${r.stderr.toString().slice(0, 500)}`);
  }
  const texts = new Map<string, string>();
  const fns: Fn[] = [];
  for (const d of diags) {
    if (d.code !== "eslint(complexity)") continue;
    const m = MSG.exec(d.message);
    const span = d.labels[0]?.span;
    if (!m || !span) continue;
    const text = texts.get(d.filename) ?? readFileSync(d.filename, "utf8");
    texts.set(d.filename, text);
    const end = span.offset + span.length;
    const endLine = span.line + (text.slice(span.offset, end).match(/\n/g)?.length ?? 0);
    fns.push({ file: d.filename, name: m[1] ?? `<anon@${span.line}>`, cc: Number(m[2]), start: span.offset, end, startLine: span.line, endLine });
  }
  return fns;
}

export function sourceOf(fn: Fn): string {
  return readFileSync(fn.file, "utf8").slice(fn.start, fn.end);
}

export function argValue(name: string, fallback: number): number {
  const i = process.argv.indexOf(name);
  return i >= 0 ? Number(process.argv[i + 1]) : fallback;
}

export function runCoverage(): void {
  const r = Bun.spawnSync(["bun", "test", "--coverage", "--coverage-reporter=lcov", "--coverage-dir=coverage"], { stdout: "pipe", stderr: "pipe" });
  if (r.exitCode !== 0) {
    console.error(r.stderr.toString().slice(-3000));
    throw new Error("bun test failed; fix the tests before measuring quality");
  }
}
