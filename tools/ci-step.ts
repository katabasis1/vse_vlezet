/**
 * Run one CI step; when it fails, leave an ::error annotation with its last output lines and the same lines in the
 * run summary. Annotations are public, a job log needs a GitHub login (docs/RELEASE.md §4). Exits with the step's code.
 *   bun tools/ci-step.ts crapper -- ../crapper/crapper --threshold 10 src
 */
import { appendFileSync } from "node:fs";
import { failureAnnotation, lastLines } from "./lib/ci";

const KEEP_BYTES = 64 * 1024;
const LINES = 30;

const args = Bun.argv.slice(2);
const name = args[0];
const command = args.slice(2);
if (name === undefined || args[1] !== "--" || command.length === 0) {
  console.error("usage: bun tools/ci-step.ts <name> -- <command…>");
  process.exit(64);
}

// stderr joins stdout so the tail keeps the order the tool printed in.
const proc = Bun.spawn(["sh", "-c", '"$@" 2>&1', "sh", ...command], { stdout: "pipe", stdin: "ignore" });
const decoder = new TextDecoder();
let tail = "";
for await (const chunk of proc.stdout) {
  process.stdout.write(chunk);
  tail = (tail + decoder.decode(chunk, { stream: true })).slice(-KEEP_BYTES);
}
const code = await proc.exited;
if (code !== 0) {
  const lines = lastLines(tail, LINES);
  console.log(failureAnnotation(name, code, lines));
  const summary = process.env.GITHUB_STEP_SUMMARY;
  if (summary) appendFileSync(summary, `### ${name} failed (exit ${code})\n\n\`\`\`\n${lines.join("\n")}\n\`\`\`\n`);
}
process.exit(code);
