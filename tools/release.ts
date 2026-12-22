/**
 * The GitHub release of the version in package.json (docs/RELEASE.md §3).
 *   bun tools/release.ts check     → fails when CHANGELOG.md has no section for that version (every CI run)
 *   bun tools/release.ts publish   → once per version: tag v<version> and a release with the Yandex zip (CI, GH_TOKEN)
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT, readVersion } from "./build";
import { releaseNotes, tagOf } from "./lib/release";

const version = readVersion();
const tag = tagOf(version);
const notes = releaseNotes(readFileSync(join(ROOT, "CHANGELOG.md"), "utf8"), version);
const mode = Bun.argv[2];

if (notes === undefined) {
  console.log(`::error title=No release notes::CHANGELOG.md has no "## [${version}]" section with text. Add it before raising the version (docs/RELEASE.md §3).`);
  process.exit(1);
}
if (mode === "check") {
  console.log(`release: CHANGELOG.md has notes for ${version}`);
  process.exit(0);
}
if (mode !== "publish") {
  console.error("usage: bun tools/release.ts check|publish");
  process.exit(64);
}

const run = (cmd: string[]) => Bun.spawnSync(cmd, { stdout: "inherit", stderr: "inherit" }).exitCode;

// ls-remote exits 0 when the tag is there (this version is already out), 2 when it is not, else it could not ask.
const seen = run(["git", "ls-remote", "--exit-code", "--tags", "origin", `refs/tags/${tag}`]);
if (seen === 0) {
  console.log(`release: ${tag} is already out, nothing to do`);
  process.exit(0);
}
if (seen !== 2) {
  console.log(`::error title=Cannot see tags::git ls-remote origin exited ${seen}: no release made`);
  process.exit(1);
}
const zip = join(ROOT, "dist", `vse-vlezet-yandex-${version}.zip`);
if (!existsSync(zip)) {
  console.log(`::error title=No Yandex zip::${zip} is missing: run bun run zip first`);
  process.exit(1);
}
const notesFile = join(ROOT, "dist", "release-notes.md");
writeFileSync(notesFile, `${notes}\n`);
const target = process.env.GITHUB_SHA ?? "main";
process.exit(run(["gh", "release", "create", tag, zip, "--title", `Всё влезет! ${tag}`, "--notes-file", notesFile, "--target", target]));
