/**
 * The peer-service guard (routes/require-service-token.ts) compared
 * x-service-token with `!==` (red team 2026-11-04, SEC-2). It now uses the
 * shared constant-time receiver check; the accepted value is unchanged: the
 * configured INTERNAL_SERVICE_TOKEN, else the dev token outside production,
 * else nothing (503).
 *
 * Synthetic values only.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const TOKEN = "synthetic-math-recognizer-svc-token-0123456789";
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

/** The module reads NODE_ENV when it is loaded, so each posture gets a fresh copy. */
async function guard(env: { NODE_ENV: string; INTERNAL_SERVICE_TOKEN?: string }) {
  process.env.NODE_ENV = env.NODE_ENV;
  if (env.INTERNAL_SERVICE_TOKEN === undefined) delete process.env.INTERNAL_SERVICE_TOKEN;
  else process.env.INTERNAL_SERVICE_TOKEN = env.INTERNAL_SERVICE_TOKEN;
  vi.resetModules();
  const { requireServiceToken } = await import("../routes/require-service-token.js");
  /** 200 when the guard let the request through, else the status it sent. */
  return async (presented: string | undefined): Promise<number> => {
    let status = 200;
    const reply = {
      code(code: number) {
        status = code;
        return reply;
      },
      send() {
        return reply;
      },
    };
    const headers = presented === undefined ? {} : { "x-service-token": presented };
    await requireServiceToken({ headers } as never, reply as never);
    return status;
  };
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
      const check = await guard({ NODE_ENV, INTERNAL_SERVICE_TOKEN: TOKEN });
      expect(await check(TOKEN)).toBe(200);
      for (const [label, presented] of wrong(TOKEN)) {
        expect(await check(presented), label).toBe(401);
      }
      // A configured token replaces the dev token in every environment.
      expect(await check(DEV_TOKEN)).toBe(401);
    });
  }

  it("production without a token is unavailable to every caller, the dev token included", async () => {
    const check = await guard({ NODE_ENV: "production" });
    for (const presented of [DEV_TOKEN, TOKEN, "", undefined]) {
      expect(await check(presented), String(presented)).toBe(503);
    }
  });

  it("staging without a token is unavailable too: the public dev token is never a credential there (X9)", async () => {
    const check = await guard({ NODE_ENV: "staging" });
    for (const presented of [DEV_TOKEN, TOKEN, "", undefined]) {
      expect(await check(presented), String(presented)).toBe(503);
    }
  });

  it("outside production the dev token still works, and only that exact value", async () => {
    const check = await guard({ NODE_ENV: "test" });
    expect(await check(DEV_TOKEN)).toBe(200);
    for (const [label, presented] of wrong(DEV_TOKEN)) {
      expect(await check(presented), label).toBe(401);
    }
  });

  it("does not compare the token with an equality operator", () => {
    const src = readFileSync(fileURLToPath(new URL("../routes/require-service-token.ts", import.meta.url)), "utf8");
    expect(src).toMatch(/!matchesLegacyInternalSecret\(presented, expected\)/);
    expect(src).not.toMatch(/presented\s*[!=]==\s*expected/);
  });
});
