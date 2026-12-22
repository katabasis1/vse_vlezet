/**
 * Dev server: rebuilds dist/web on change and serves it.
 *   bun run dev            → http://localhost:8080
 *   PORT=3000 bun run dev
 * Open on a phone in the same Wi-Fi via http://<your-ip>:8080.
 */
import { watch } from "node:fs";
import { join } from "node:path";
import { ROOT, build } from "./build";

const port = Number(process.env.PORT ?? 8080);
const outdir = join(ROOT, "dist", "web");

let pending: ReturnType<typeof setTimeout> | undefined;
let building = false;
async function rebuild() {
  if (building) return;
  building = true;
  try {
    const r = await build("web", true);
    console.log(`[dev] rebuilt ${r.mainJs} in ${r.ms} ms`);
  } catch (e) {
    console.error("[dev] build failed", e);
  } finally {
    building = false;
  }
}
await rebuild();

for (const p of ["src", "public", "levels", "index.html"]) {
  try {
    watch(join(ROOT, p), { recursive: true }, () => {
      clearTimeout(pending);
      pending = setTimeout(rebuild, 120);
    });
  } catch {
    /* path may not exist yet */
  }
}

Bun.serve({
  port,
  hostname: "0.0.0.0",
  async fetch(req) {
    const url = new URL(req.url);
    const path = url.pathname === "/" ? "/index.html" : decodeURIComponent(url.pathname);
    const file = Bun.file(join(outdir, path));
    if (await file.exists()) return new Response(file, { headers: { "Cache-Control": "no-store" } });
    return new Response("Not found", { status: 404 });
  },
});
console.log(`[dev] http://localhost:${port}`);
