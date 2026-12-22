import { describe, expect, test } from "bun:test";
import { crc32, createZip } from "../tools/lib/zip";

describe("zip writer", () => {
  test("crc32 matches the standard check value", () => {
    expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926);
  });

  test("archive has local headers and an end-of-central-directory record", () => {
    const zip = createZip([
      { name: "index.html", data: new TextEncoder().encode("<!doctype html>".repeat(50)) },
      { name: "assets/a.bin", data: new Uint8Array([1, 2, 3]) },
    ]);
    const view = new DataView(zip.buffer);
    expect(view.getUint32(0, true)).toBe(0x04034b50);
    const eocd = zip.length - 22;
    expect(view.getUint32(eocd, true)).toBe(0x06054b50);
    expect(view.getUint16(eocd + 10, true)).toBe(2);
  });
});
