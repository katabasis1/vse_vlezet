/** Pure helpers of tools/ci-step.ts: a failed CI step explains itself in an annotation, readable without a login. */

/** The last `n` non-trailing-blank lines of `text`, each cut to `width` characters. */
export function lastLines(text: string, n: number, width = 200): string[] {
  const lines = text.split(/\r?\n/);
  while (lines.at(-1)?.trim() === "") lines.pop();
  return lines.slice(-n).map((l) => (l.length > width ? `${l.slice(0, width)}…` : l));
}

const escapeData = (s: string) => s.replaceAll("%", "%25").replaceAll("\r", "%0D").replaceAll("\n", "%0A");
const escapeProperty = (s: string) => escapeData(s).replaceAll(":", "%3A").replaceAll(",", "%2C");

/** A GitHub workflow `::error` command for a step that exited with `code`, its last output lines as the message. */
export function failureAnnotation(step: string, code: number, lines: readonly string[]): string {
  const message = lines.length > 0 ? lines.join("\n") : "(no output)";
  return `::error title=${escapeProperty(`${step} failed (exit ${code})`)}::${escapeData(message)}`;
}
