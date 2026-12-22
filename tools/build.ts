/**
 * Build the game.
 *   bun tools/build.ts --target web      → dist/web     (GitHub Pages / local, LocalPlatform)
 *   bun tools/build.ts --target yandex   → dist/yandex  (index.html at root + /sdk.js, YandexPlatform)
 *   add --dev for an unminified build with inline source maps (used by tools/dev.ts)
 */
import { parseArgs } from "node:util";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";

export type Target = "web" | "yandex";

export const ROOT = resolve(import.meta.dir, "..");

export function readVersion(): string {
  return JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")).version as string;
}

export async function build(target: Target, dev = false): Promise<{ outdir: string; mainJs: string; ms: number }> {
  const t0 = performance.now();
  const outdir = join(ROOT, "dist", target);
  rmSync(outdir, { recursive: true, force: true });
  mkdirSync(outdir, { recursive: true });

  const result = await Bun.build({
    entrypoints: [join(ROOT, "src/main.ts")],
    outdir,
    target: "browser",
    format: "esm",
    minify: !dev,
    sourcemap: dev ? "inline" : target === "web" ? "linked" : "none",
    naming: { entry: "[name]-[hash].[ext]", chunk: "[name]-[hash].[ext]", asset: "assets/[name]-[hash].[ext]" },
    define: {
      __TARGET__: JSON.stringify(target),
      __VERSION__: JSON.stringify(readVersion()),
      __DEV__: JSON.stringify(dev),
      "process.env.NODE_ENV": JSON.stringify(dev ? "development" : "production"),
    },
  });
  if (!result.success) {
    for (const log of result.logs) console.error(log);
    throw new Error("Bun.build failed");
  }
  const entry = result.outputs.find((o) => o.kind === "entry-point");
  if (!entry) throw new Error("No entry-point output");
  const mainJs = basename(entry.path);

  const publicDir = join(ROOT, "public");
  if (existsSync(publicDir)) {
    cpSync(publicDir, outdir, { recursive: true, filter: (src) => !src.endsWith(".gitkeep") });
  }

  const sdkTag = target === "yandex" ? '<script src="/sdk.js"></script>' : "";
  const html = readFileSync(join(ROOT, "index.html"), "utf8")
    .replace("<!--YANDEX_SDK-->", sdkTag)
    .replace("%MAIN_JS%", mainJs);
  writeFileSync(join(outdir, "index.html"), html);

  return { outdir, mainJs, ms: Math.round(performance.now() - t0) };
}

if (import.meta.main) {
  const { values } = parseArgs({
    args: Bun.argv.slice(2),
    options: { target: { type: "string", default: "web" }, dev: { type: "boolean", default: false } },
  });
  const target = values.target as Target;
  if (target !== "web" && target !== "yandex") {
    console.error(`Unknown --target ${target}. Use web or yandex.`);
    process.exit(1);
  }
  const r = await build(target, values.dev);
  console.log(`build ${target}${values.dev ? " (dev)" : ""}: ${r.mainJs} in ${r.ms} ms → ${r.outdir}`);
}
