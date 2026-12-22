// Minimal typing for the one Node API used by tests (no @types/node offline, see D-011).
declare module "node:fs" {
  export function readdirSync(path: string): string[];
  export function readFileSync(path: string, encoding: "utf8"): string;
}
