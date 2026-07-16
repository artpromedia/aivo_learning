/**
 * Production and staging must never boot the in-process PGlite demo
 * database — that is exactly how the learner UI ended up serving demo
 * content with no baseline placement in real deployments. There is NO
 * override: the former AIVO_ALLOW_PGLITE opt-in is removed, and setting it
 * must have no effect.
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
  it("throws unconditionally in production", () => {
    (process.env as Record<string, string>).NODE_ENV = "production";
    delete process.env.AIVO_ALLOW_PGLITE;
    expect(() => assertPgliteAllowed()).toThrow(/DATABASE_URL is not set in a production build/);
  });

  it("throws unconditionally in staging", () => {
    (process.env as Record<string, string>).NODE_ENV = "staging";
    delete process.env.AIVO_ALLOW_PGLITE;
    expect(() => assertPgliteAllowed()).toThrow(/DATABASE_URL is not set in a staging build/);
  });

  it("the retired AIVO_ALLOW_PGLITE flag has NO effect in production", () => {
    (process.env as Record<string, string>).NODE_ENV = "production";
    process.env.AIVO_ALLOW_PGLITE = "1";
    expect(() => assertPgliteAllowed()).toThrow(/There is no override/);
  });

  it("the retired AIVO_ALLOW_PGLITE flag has NO effect in staging", () => {
    (process.env as Record<string, string>).NODE_ENV = "staging";
    process.env.AIVO_ALLOW_PGLITE = "true";
    expect(() => assertPgliteAllowed()).toThrow(/There is no override/);
  });

  it("is a no-op outside production/staging (dev, test, e2e)", () => {
    (process.env as Record<string, string>).NODE_ENV = "test";
    delete process.env.AIVO_ALLOW_PGLITE;
    expect(() => assertPgliteAllowed()).not.toThrow();
  });
});
