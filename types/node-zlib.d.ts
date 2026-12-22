// Minimal typing for the one Node API used by tools/lib/zip.ts (no @types/node offline, see D-011).
declare module "node:zlib" {
  export function deflateRawSync(data: Uint8Array, options?: { level?: number }): Uint8Array;
}
