/**
 * alerts-proxy-svc's x-service-token check (service-token.ts) compared the
 * header with `===` (red team 2026-11-04, SEC-2). It now uses the shared
 * constant-time receiver check; the accepted value is unchanged: the
 * configured INTERNAL_SERVICE_TOKEN, else the dev token outside production.
 * In production the module still refuses to load without a token.
 *
 * Synthetic values only.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const TOKEN = "synthetic-alerts-proxy-token-0123456789";
const DEV_TOKEN = "aivo-internal-dev-token";
const SAVED = { NODE_ENV: process.env.NODE_ENV, TOKEN: process.env.INTERNAL_SERVICE_TOKEN };

afterEach(() => {
  for (const [key, value] of [
    ["NODE_ENV", SAVED.NODE_ENV],
    ["INTERNAL_SERVICE_TOKEN", SAVED.TOKEN],
  ] as const) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

/** The module reads its environment when it is loaded, so each posture gets a fresh copy. */
async function load(env: { NODE_ENV: string; INTERNAL_SERVICE_TOKEN?: string }) {
  process.env.NODE_ENV = env.NODE_ENV;
  if (env.INTERNAL_SERVICE_TOKEN === undefined) delete process.env.INTERNAL_SERVICE_TOKEN;
  else process.env.INTERNAL_SERVICE_TOKEN = env.INTERNAL_SERVICE_TOKEN;
  vi.resetModules();
  const { requireServiceToken } = await import("./service-token.js");
  return (presented: string | undefined): boolean =>
    requireServiceToken({ headers: presented === undefined ? {} : { "x-service-token": presented } } as never);
}

const wrong = (secret: string): Array<[string, string | undefined]> => [
  ["same length", `${secret.slice(0, -1)}X`],
  ["shorter", secret.slice(0, 8)],
  ["longer", `${secret}-and-more`],
  ["empty", ""],
  ["missing", undefined],
];

describe("requireServiceToken", () => {
  for (const NODE_ENV of ["production", "test"]) {
    it(`allows the configured token and denies wrong and wrong-length ones (NODE_ENV=${NODE_ENV})`, async () => {
      const check = await load({ NODE_ENV, INTERNAL_SERVICE_TOKEN: TOKEN });
      expect(check(TOKEN)).toBe(true);
      for (const [label, presented] of wrong(TOKEN)) {
        expect(check(presented), label).toBe(false);
      }
      // A configured token replaces the dev token in every environment.
      expect(check(DEV_TOKEN)).toBe(false);
    });
  }

  it("production without a token refuses to load at all", async () => {
    await expect(load({ NODE_ENV: "production" })).rejects.toThrow(/INTERNAL_SERVICE_TOKEN must be set in production/);
  });

  it("outside production the dev token still works, and only that exact value", async () => {
    const check = await load({ NODE_ENV: "test" });
    expect(check(DEV_TOKEN)).toBe(true);
    for (const [label, presented] of wrong(DEV_TOKEN)) {
      expect(check(presented), label).toBe(false);
    }
  });

  it("does not compare the token with an equality operator", () => {
    const src = readFileSync(fileURLToPath(new URL("./service-token.ts", import.meta.url)), "utf8");
    expect(src).toMatch(/matchesLegacyInternalSecret\(presented, EXPECTED_SERVICE_TOKEN\)/);
    expect(src).not.toMatch(/presented\s*[!=]==\s*EXPECTED_SERVICE_TOKEN/);
  });
});
