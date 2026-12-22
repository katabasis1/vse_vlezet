import { describe, expect, test } from "bun:test";
import { failureAnnotation, lastLines } from "../../tools/lib/ci";

describe("a failed CI step tells why without a GitHub login (docs/RELEASE.md §4)", () => {
  test("the last lines of the output, blank lines at the end dropped", () => {
    expect(lastLines("a\nb\nc\nd\n\n", 2)).toEqual(["c", "d"]);
    expect(lastLines("only\n", 5)).toEqual(["only"]);
    expect(lastLines("\n \n\n", 3)).toEqual([]);
  });

  test("very long lines are cut so one line cannot eat the annotation", () => {
    expect(lastLines(`${"x".repeat(300)}\n`, 1, 10)).toEqual([`${"x".repeat(10)}…`]);
    expect(lastLines("y".repeat(10), 1, 10)).toEqual(["y".repeat(10)]);
  });

  test("an error annotation: title with the exit code, the lines in the message", () => {
    expect(failureAnnotation("crapper", 1, ["Traceback", "boom"])).toBe("::error title=crapper failed (exit 1)::Traceback%0Aboom");
  });

  test("characters that break a workflow command are escaped", () => {
    expect(failureAnnotation("a:b, c", 2, ["50% done\r"])).toBe("::error title=a%3Ab%2C c failed (exit 2)::50%25 done%0D");
  });

  test("no output still says which step failed", () => {
    expect(failureAnnotation("dryer", 2, [])).toBe("::error title=dryer failed (exit 2)::(no output)");
  });
});
