/**
 * Pure helpers for the local quality lever (crap, dry, mutate). No Bun or Node APIs here,
 * so the module is type-checked and unit-tested like game code (tests/tools/quality.test.ts).
 * Local stand-ins for unclebob's crapper/dryer/mutator, see docs/skills/ub-mode/PROJECT.md.
 */

export type TokenKind = "word" | "number" | "string" | "regex" | "punct";
export interface Token {
  readonly text: string;
  readonly kind: TokenKind;
  readonly line: number;
  readonly start: number;
  readonly end: number;
}

/** CRAP = CC² · (1 − cov)³ + CC (Savoia & Evans). cov in [0, 1]. */
export function crapScore(cc: number, cov: number): number {
  return cc * cc * (1 - cov) ** 3 + cc;
}

export type LineHits = ReadonlyMap<number, number>;

/** LCOV → file → line → hits. Only SF and DA records matter here. */
export function parseLcov(text: string): Map<string, Map<number, number>> {
  const out = new Map<string, Map<number, number>>();
  let cur: Map<number, number> | undefined;
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (line.startsWith("SF:")) {
      cur = new Map();
      out.set(line.slice(3), cur);
    } else if (line.startsWith("DA:") && cur) {
      const [ln, hits] = line.slice(3).split(",");
      cur.set(Number(ln), Number(hits));
    }
  }
  return out;
}

/** Share of executable lines in [from, to] that ran at least once. Unknown file → 0. */
export function lineCoverage(hits: LineHits | undefined, from: number, to: number): number {
  if (!hits) return 0;
  let total = 0;
  let hit = 0;
  for (const [ln, n] of hits) {
    if (ln < from || ln > to) continue;
    total++;
    if (n > 0) hit++;
  }
  return total === 0 ? 0 : hit / total;
}

/**
 * Whether the mutants of a site on `line` are run. A line with no lcov record is not "uncovered": Bun leaves some
 * executed lines without one (class field initialisers), so their mutants run and the tests decide. Only a line the
 * tests provably never ran (0 hits), or a file they never loaded, is uncovered.
 */
export function mutantFate(hits: LineHits | undefined, line: number): "run" | "uncovered" {
  return hits?.get(line) === 0 || !hits ? "uncovered" : "run";
}

const PUNCT = [
  ">>>=", "===", "!==", "**=", "...", ">>>", "<<=", ">>=", "&&=", "||=", "??=",
  "=>", "==", "!=", "<=", ">=", "&&", "||", "??", "?.", "++", "--", "+=", "-=", "*=", "/=", "%=", "&=", "|=", "^=", "**", "<<", ">>",
];
const REGEX_AFTER = new Set(["(", ",", "=", ":", "[", "!", "&&", "||", "?", "{", "}", ";", "return", "typeof"]);

/** Small TypeScript tokenizer: enough for fingerprints and operator mutation, not a parser. */
export function tokenize(src: string): Token[] {
  const out: Token[] = [];
  let i = 0;
  let line = 1;
  const push = (kind: TokenKind, start: number, end: number, startLine: number) =>
    out.push({ text: src.slice(start, end), kind, line: startLine, start, end });
  while (i < src.length) {
    const c = src[i]!;
    if (c === "\n") { line++; i++; continue; }
    if (/\s/.test(c)) { i++; continue; }
    if (src.startsWith("//", i)) { while (i < src.length && src[i] !== "\n") i++; continue; }
    if (src.startsWith("/*", i)) {
      const end = src.indexOf("*/", i + 2);
      const stop = end < 0 ? src.length : end + 2;
      line += countLines(src, i, stop);
      i = stop;
      continue;
    }
    const start = i;
    const startLine = line;
    if (c === '"' || c === "'" || c === "`") {
      i = skipQuoted(src, i, c);
      line += countLines(src, start, i);
      push("string", start, i, startLine);
      continue;
    }
    if (c === "/" && regexAllowed(out[out.length - 1])) {
      i = skipQuoted(src, i, "/");
      while (i < src.length && /[a-z]/.test(src[i]!)) i++;
      push("regex", start, i, startLine);
      continue;
    }
    const num = /^(0[xXbBoO][\da-fA-F_]+|\d[\d_]*(\.\d+)?([eE][+-]?\d+)?|\.\d+)/.exec(src.slice(i, i + 40));
    if (num) { i += num[0].length; push("number", start, i, startLine); continue; }
    const word = /^#?[A-Za-z_$][\w$]*/.exec(src.slice(i, i + 200));
    if (word) { i += word[0].length; push("word", start, i, startLine); continue; }
    const op = PUNCT.find((p) => src.startsWith(p, i)) ?? c;
    i += op.length;
    push("punct", start, i, startLine);
  }
  return out;
}

function countLines(src: string, from: number, to: number): number {
  let n = 0;
  for (let k = from; k < to; k++) if (src[k] === "\n") n++;
  return n;
}

function skipQuoted(src: string, i: number, q: string): number {
  let k = i + 1;
  while (k < src.length && src[k] !== q) k += src[k] === "\\" ? 2 : 1;
  return Math.min(k + 1, src.length);
}

function regexAllowed(prev: Token | undefined): boolean {
  return !prev || (prev.kind === "punct" ? REGEX_AFTER.has(prev.text) : REGEX_AFTER.has(prev.text) && prev.kind === "word");
}

const KEYWORDS = new Set(
  ("break case catch class const continue debugger default delete do else export extends false finally for function if import in " +
    "instanceof let new null of return super switch this throw true try typeof undefined var void while yield async await static " +
    "readonly private public protected get set as type interface implements enum").split(" "),
);

/**
 * Structural fingerprint: k-grams over tokens where local names, fields and literals collapse
 * to placeholders, while keywords, operators and called names stay. Tokens before the first "("
 * (the function's own name) are dropped: a signature name is not structure.
 */
export function fingerprint(tokens: readonly Token[], k = 5): Set<string> {
  const first = tokens.findIndex((t) => t.text === "(");
  const body = first > 0 ? tokens.slice(first) : tokens;
  const norm = body.map((t, idx) => normalizeToken(t, body[idx + 1]));
  const grams = new Set<string>();
  if (norm.length < k) {
    if (norm.length > 0) grams.add(norm.join(" "));
    return grams;
  }
  for (let s = 0; s + k <= norm.length; s++) grams.add(norm.slice(s, s + k).join(" "));
  return grams;
}

function normalizeToken(t: Token, next: Token | undefined): string {
  if (t.kind === "number" || t.kind === "string" || t.kind === "regex") return "#";
  if (t.kind === "punct" || KEYWORDS.has(t.text)) return t.text;
  return next?.text === "(" ? t.text : "$";
}

export function jaccard(a: ReadonlySet<string>, b: ReadonlySet<string>): number {
  if (a.size === 0 && b.size === 0) return 0;
  let inter = 0;
  for (const g of a) if (b.has(g)) inter++;
  return inter / (a.size + b.size - inter);
}

export interface MutationSite {
  readonly line: number;
  readonly start: number;
  readonly end: number;
  readonly from: string;
  readonly to: string;
  apply(src: string): string;
}

const SWAP: Readonly<Record<string, string>> = {
  "===": "!==", "!==": "===", "==": "!=", "!=": "==", "&&": "||", "||": "&&", true: "false", false: "true", "0": "1", "1": "0",
};
const SPACED: Readonly<Record<string, string>> = { "<": "<=", "<=": "<", ">": ">=", ">=": ">", "+": "-", "-": "+", "*": "/", "/": "*" };
const ARITH = new Set(["+", "-", "*", "/"]);

/**
 * Operator and literal mutation sites. Heuristics instead of a parser:
 * relational and arithmetic operators only when surrounded by spaces (TS generics never are),
 * arithmetic only after an operand (so unary minus is skipped), `!` only before an operand
 * (a postfix `!` is a non-null assertion), literals in type aliases, unions and interface
 * members (`key: 1;`) are skipped (bun strips types, such mutants could never be killed).
 */
export function findMutationSites(src: string): MutationSite[] {
  const toks = tokenize(src);
  const lines = src.split("\n");
  const sites: MutationSite[] = [];
  toks.forEach((t, i) => {
    const to = mutationFor(t, toks[i - 1], toks[i + 1], src, lines[t.line - 1] ?? "");
    if (to === null) return;
    sites.push({ line: t.line, start: t.start, end: t.end, from: t.text, to, apply: (s) => s.slice(0, t.start) + to + s.slice(t.end) });
  });
  return sites;
}

function mutationFor(t: Token, prev: Token | undefined, next: Token | undefined, src: string, lineText: string): string | null {
  if (t.kind === "string" || t.kind === "regex") return null;
  if (/^\s*(export\s+)?type\s/.test(lineText)) return null;
  if (t.kind === "number" || t.kind === "word") {
    if (prev?.text === "|" || next?.text === "|") return null;
    if (prev?.text === ":" && next?.text === ";") return null;
    return t.kind === "word" && !(t.text === "true" || t.text === "false") ? null : SWAP[t.text] ?? null;
  }
  if (t.text === "!") return isOperand(prev) ? null : "";
  if (SWAP[t.text] !== undefined) return SWAP[t.text]!;
  const spaced = SPACED[t.text];
  if (spaced === undefined || src[t.start - 1] !== " " || src[t.end] !== " ") return null;
  if (ARITH.has(t.text) && !isOperand(prev)) return null;
  return spaced;
}

function isOperand(t: Token | undefined): boolean {
  if (!t) return false;
  if (t.kind === "word") return !KEYWORDS.has(t.text) || t.text === "this";
  return t.kind !== "punct" || t.text === ")" || t.text === "]" || t.text === "!";
}
