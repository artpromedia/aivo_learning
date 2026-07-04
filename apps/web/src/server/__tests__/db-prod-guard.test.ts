/**
 * Production must never silently boot the in-process PGlite demo database —
 * that is exactly how the learner UI ended up serving demo content with no
 * baseline placement in real deployments. PGlite in production is explicit
 * opt-in (AIVO_ALLOW_PGLITE) for the self-contained topology only.
 */
import { describe, it, expect, afterEach } from "vitest";
import { assertPgliteAllowed } from "../db/client";

const saved = { NODE_ENV: process.env.NODE_ENV, AIVO_ALLOW_PGLITE: process.env.AIVO_ALLOW_PGLITE };

afterEach(() => {
  if (saved.NODE_ENV === undefined) delete (process.env as Record<string, unknown>).NODE_ENV;
  else (process.env as Record<string, string>).NODE_ENV = saved.NODE_ENV;
  if (saved.AIVO_ALLOW_PGLITE === undefined) delete process.env.AIVO_ALLOW_PGLITE;
  else process.env.AIVO_ALLOW_PGLITE = saved.AIVO_ALLOW_PGLITE;
});

describe("assertPgliteAllowed", () => {
  it("throws in production without the explicit opt-in", () => {
    (process.env as Record<string, string>).NODE_ENV = "production";
    delete process.env.AIVO_ALLOW_PGLITE;
    expect(() => assertPgliteAllowed()).toThrow(/DATABASE_URL is not set in a production build/);
  });

  it("allows production PGlite only with AIVO_ALLOW_PGLITE=1", () => {
    (process.env as Record<string, string>).NODE_ENV = "production";
    process.env.AIVO_ALLOW_PGLITE = "1";
    expect(() => assertPgliteAllowed()).not.toThrow();
  });

  it("is a no-op outside production (dev, test, e2e)", () => {
    (process.env as Record<string, string>).NODE_ENV = "test";
    delete process.env.AIVO_ALLOW_PGLITE;
    expect(() => assertPgliteAllowed()).not.toThrow();
  });
});
