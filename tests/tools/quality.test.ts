import { describe, expect, test } from "bun:test";
import {
  crapScore,
  findMutationSites,
  fingerprint,
  jaccard,
  lineCoverage,
  mutantFate,
  parseLcov,
  tokenize,
} from "../../tools/quality/metrics";

describe("crapScore", () => {
  test("matches the hand-computed unit: normalize() in shape.ts, CC 4, no coverage", () => {
    expect(crapScore(4, 0)).toBe(20);
  });
  test("full coverage leaves only the complexity", () => {
    expect(crapScore(7, 1)).toBe(7);
  });
  test("half coverage: 3² · 0.5³ + 3", () => {
    expect(crapScore(3, 0.5)).toBeCloseTo(4.125, 6);
  });
});

describe("parseLcov / lineCoverage", () => {
  const lcov = ["TN:", "SF:src/a.ts", "DA:2,1", "DA:3,0", "DA:4,5", "end_of_record", "SF:src/b.ts", "DA:1,0", "end_of_record"].join("\n");
  test("reads hit counts per file and line", () => {
    const cov = parseLcov(lcov);
    expect(cov.get("src/a.ts")?.get(3)).toBe(0);
    expect(cov.get("src/a.ts")?.get(4)).toBe(5);
    expect(cov.get("src/b.ts")?.get(1)).toBe(0);
  });
  test("coverage of a line range counts only executable lines", () => {
    const cov = parseLcov(lcov);
    expect(lineCoverage(cov.get("src/a.ts"), 1, 4)).toBeCloseTo(2 / 3, 6);
  });
  test("a file absent from the report has zero coverage", () => {
    expect(lineCoverage(undefined, 1, 10)).toBe(0);
  });
});

describe("tokenize", () => {
  test("drops comments and turns strings and numbers into literal tokens", () => {
    const toks = tokenize('const a = "x // not a comment"; // real\n/* block */ a + 42;');
    expect(toks.map((t) => t.text)).toEqual(["const", "a", "=", '"x // not a comment"', ";", "a", "+", "42", ";"]);
    expect(toks.map((t) => t.kind)).toEqual(["word", "word", "punct", "string", "punct", "word", "punct", "number", "punct"]);
  });
  test("keeps line numbers and multi-char operators", () => {
    const toks = tokenize("x === y\n&& z >= 1 ?? w => v");
    expect(toks.map((t) => t.text)).toEqual(["x", "===", "y", "&&", "z", ">=", "1", "??", "w", "=>", "v"]);
    expect(toks[3]?.line).toBe(2);
  });
});

describe("fingerprint / jaccard", () => {
  const a = "function f(xs) { let s = 0; for (const x of xs) { if (x > 0) s += x; } return total(s); }";
  const renamed = "function g(ys) { let t = 9; for (const y of ys) { if (y > 7) t += y; } return total(t); }";
  const other = "function h(m) { return m.map((k) => k * 2).filter(Boolean).join(','); }";
  test("renaming locals and literals does not hide a duplicate", () => {
    expect(jaccard(fingerprint(tokenize(a)), fingerprint(tokenize(renamed)))).toBe(1);
  });
  test("a different function is not a duplicate", () => {
    expect(jaccard(fingerprint(tokenize(a)), fingerprint(tokenize(other)))).toBeLessThan(0.3);
  });
  test("called names are kept, so calling something else lowers similarity", () => {
    const callsOther = a.replace("total(s)", "average(s)");
    expect(jaccard(fingerprint(tokenize(a)), fingerprint(tokenize(callsOther)))).toBeLessThan(1);
  });
});

describe("findMutationSites", () => {
  test("finds comparison, logic, arithmetic, boolean and 0/1 literal sites", () => {
    const src = "if (a === b && c < d) return x + 1;\nconst ok = true;";
    const muts = findMutationSites(src).map((m) => `${m.from}->${m.to}`);
    expect(muts).toEqual(["===->!==", "&&->||", "<-><=", "+->-", "1->0", "true->false"]);
  });
  test("skips TypeScript generics, arrows, strings and comments", () => {
    const src = 'const m: Map<string, number> = new Map<string, number>(); // a < b\nconst f = (x: number) => "a === b";';
    expect(findMutationSites(src)).toEqual([]);
  });
  test("negation is removed, unary minus is not treated as subtraction", () => {
    const src = "if (!done) y = -1;";
    const muts = findMutationSites(src).map((m) => `${m.from}->${m.to}`);
    expect(muts).toEqual(["!->", "1->0"]);
  });
  test("a postfix non-null assertion is a type, not a negation", () => {
    expect(findMutationSites("return this.grid[i]! + a[0]!;").map((m) => m.from)).toEqual(["+", "0"]);
  });
  test("literal types in interface members are skipped", () => {
    expect(findMutationSites("interface C {\n  schema: 1;\n  on: true;\n}\nconst c = { schema: 1 };")).toHaveLength(1);
  });
  test("apply() produces the mutated source", () => {
    const src = "return a >= b;";
    const [site] = findMutationSites(src);
    expect(site && site.apply(src)).toBe("return a > b;");
  });
});

describe("mutantFate: which mutation sites run", () => {
  const hits = new Map([[10, 3], [11, 0]]);
  test("a line the tests ran gets its mutants", () => {
    expect(mutantFate(hits, 10)).toBe("run");
  });
  test("a line the tests never ran is uncovered, no mutants", () => {
    expect(mutantFate(hits, 11)).toBe("uncovered");
  });
  test("a line Bun left without a record (class field initialisers) runs its mutants: the tests decide", () => {
    expect(mutantFate(hits, 12)).toBe("run");
  });
  test("a file the tests never loaded is uncovered everywhere", () => {
    expect(mutantFate(undefined, 10)).toBe("uncovered");
  });
});
