/** Pure helpers of tools/release.ts (docs/RELEASE.md): what goes into a GitHub release. */

/** The tag of a version: `v0.0.1`. */
export function tagOf(version: string): string {
  return `v${version}`;
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * The `## [<version>]` section of a Keep a Changelog file, up to the next `## ` heading, trimmed.
 * Undefined when the section is missing or empty: such a version must not be released.
 */
export function releaseNotes(changelog: string, version: string): string | undefined {
  const lines = changelog.split(/\r?\n/);
  const head = new RegExp(`^## \\[${escapeRe(version)}\\](\\s|$)`);
  const start = lines.findIndex((l) => head.test(l));
  if (start < 0) return undefined;
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((l) => l.startsWith("## "));
  const body = (end < 0 ? rest : rest.slice(0, end)).join("\n").trim();
  return body === "" ? undefined : body;
}
