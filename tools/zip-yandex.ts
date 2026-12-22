/**
 * Pack dist/yandex into a zip for the Yandex Games console (index.html at the archive root).
 *   bun tools/zip-yandex.ts   → dist/vse-vlezet-yandex-<version>.zip
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createZip } from "./lib/zip";
import { walkFiles } from "./lib/fs-walk";
import { ROOT, build, readVersion } from "./build";

const dir = join(ROOT, "dist", "yandex");
if (!existsSync(join(dir, "index.html"))) await build("yandex");

const files = walkFiles(dir, (rel) => rel.endsWith(".map"));
const zip = createZip(files.map((rel) => ({ name: rel, data: new Uint8Array(readFileSync(join(dir, rel))) })));
const out = join(ROOT, "dist", `vse-vlezet-yandex-${readVersion()}.zip`);
writeFileSync(out, zip);
console.log(`zip: ${files.length} files, ${(zip.length / 1024).toFixed(1)} KB → ${out}`);
