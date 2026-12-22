// Minimal typings for `bun:test` so that `tsc` can check tests without @types/bun.
// Reason: the agent sandbox has no network access to npm (see docs/DECISIONS.md D-011).
// If you install @types/bun locally, delete this file to avoid duplicate declarations.
declare module "bun:test" {
  type TestFn = () => void | Promise<void>;
  interface Matchers {
    readonly not: Matchers;
    toBe(expected: unknown): void;
    toEqual(expected: unknown): void;
    toStrictEqual(expected: unknown): void;
    toMatchObject(expected: object): void;
    toBeTruthy(): void;
    toBeFalsy(): void;
    toBeNull(): void;
    toBeUndefined(): void;
    toBeDefined(): void;
    toBeNaN(): void;
    toContain(expected: unknown): void;
    toContainEqual(expected: unknown): void;
    toHaveLength(length: number): void;
    toBeGreaterThan(n: number | bigint): void;
    toBeGreaterThanOrEqual(n: number | bigint): void;
    toBeLessThan(n: number | bigint): void;
    toBeLessThanOrEqual(n: number | bigint): void;
    toBeCloseTo(n: number, digits?: number): void;
    toThrow(expected?: unknown): void;
  }
  export function describe(name: string, fn: () => void): void;
  export function test(name: string, fn: TestFn, timeoutMs?: number): void;
  export const it: typeof test;
  export function beforeAll(fn: TestFn): void;
  export function afterAll(fn: TestFn): void;
  export function beforeEach(fn: TestFn): void;
  export function afterEach(fn: TestFn): void;
  export function expect(actual: unknown): Matchers;
}
