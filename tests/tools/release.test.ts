import { describe, expect, test } from "bun:test";
import { releaseNotes, tagOf } from "../../tools/lib/release";

const CHANGELOG = `# Changelog

## [Unreleased]

- Next thing.

## [0.0.2] - 2027-01-10

- Bags inside the suitcase.

## [0.0.1] - 2026-12-22

- First playable build.
- Tutorial hand.

### Added
- Toolchain.

## [0.0.0]

- Skeleton.
`;

describe("release notes come from CHANGELOG.md (docs/RELEASE.md)", () => {
  test("the section of that version, sub-headings included, up to the next version", () => {
    expect(releaseNotes(CHANGELOG, "0.0.1")).toBe("- First playable build.\n- Tutorial hand.\n\n### Added\n- Toolchain.");
  });

  test("the newest version stops at the next section, not at the end", () => {
    expect(releaseNotes(CHANGELOG, "0.0.2")).toBe("- Bags inside the suitcase.");
  });

  test("the last section runs to the end of the file", () => {
    expect(releaseNotes(CHANGELOG, "0.0.0")).toBe("- Skeleton.");
  });

  test("no section, or an empty one: no notes, the release must not go out", () => {
    expect(releaseNotes(CHANGELOG, "0.1.0")).toBeUndefined();
    expect(releaseNotes("## [0.0.3] - 2027-02-01\n\n## [0.0.2]\n- x\n", "0.0.3")).toBeUndefined();
  });

  test("a version is a whole heading: 0.0.1 is not found inside 0.0.10", () => {
    expect(releaseNotes("## [0.0.10]\n- ten\n", "0.0.1")).toBeUndefined();
    expect(releaseNotes("## [0.0.10]\n- ten\n", "0.0.10")).toBe("- ten");
  });

  test("no blank lines around the text: the first line counts, the next heading ends it", () => {
    expect(releaseNotes("## [0.0.2]\n- two\n## [0.0.1]\n- one", "0.0.2")).toBe("- two");
    expect(releaseNotes("## [0.0.3]\n## [0.0.2]\n- two", "0.0.3")).toBeUndefined();
  });

  test("Windows line ends read the same", () => {
    expect(releaseNotes(CHANGELOG.replaceAll("\n", "\r\n"), "0.0.2")).toBe("- Bags inside the suitcase.");
  });
});

describe("tags", () => {
  test("a version is tagged with a v in front", () => {
    expect(tagOf("0.0.1")).toBe("v0.0.1");
  });
});
