/**
 * SEC-3 (red team 2026-11-04) — the web fixture gate and the production
 * test-mode boot refusal.
 *
 *  - An UNSET AIVO_DEPLOY_ENV under NODE_ENV=production is production: the
 *    fixture gate stays shut. Only the explicit values development / test /
 *    staging / preview open it (with WEB_TEST_MODE=1 and the token).
 *  - instrumentation register() refuses to start a production server while a
 *    `*_TEST_MODE` flag is truthy.
 */
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { webTestModeEnabled } from "../core/fixture-gate";

const KEYS = ["NODE_ENV", "AIVO_DEPLOY_ENV", "WEB_TEST_MODE", "NEXT_RUNTIME", "NEXT_PHASE", "IDENTITY_TEST_MODE"];
const saved: Record<string, string | undefined> = {};
const env = process.env as Record<string, string | undefined>;

beforeEach(() => {
  for (const k of KEYS) saved[k] = env[k];
});
afterEach(() => {
  for (const k of KEYS) {
    if (saved[k] === undefined) delete env[k];
    else env[k] = saved[k];
  }
});

describe("webTestModeEnabled: deploy-env resolution", () => {
  it("is shut when AIVO_DEPLOY_ENV is unset and NODE_ENV=production", () => {
    expect(webTestModeEnabled({ NODE_ENV: "production", WEB_TEST_MODE: "1" })).toBe(false);
    expect(webTestModeEnabled({ NODE_ENV: "production", WEB_TEST_MODE: "1", AIVO_DEPLOY_ENV: "" })).toBe(false);
  });

  it("is shut for explicit production and for any unrecognised value", () => {
    for (const value of ["production", "prod", "live", "qa"]) {
      expect(webTestModeEnabled({ NODE_ENV: "production", WEB_TEST_MODE: "1", AIVO_DEPLOY_ENV: value }), value).toBe(false);
    }
  });

  it("opens only for explicit non-production values (with WEB_TEST_MODE=1)", () => {
    for (const value of ["staging", "preview", "test", "development"]) {
      expect(webTestModeEnabled({ NODE_ENV: "production", WEB_TEST_MODE: "1", AIVO_DEPLOY_ENV: value }), value).toBe(true);
      expect(webTestModeEnabled({ NODE_ENV: "production", WEB_TEST_MODE: "0", AIVO_DEPLOY_ENV: value }), value).toBe(false);
    }
  });

  it("local next dev / vitest without the configmap stays non-production", () => {
    expect(webTestModeEnabled({ NODE_ENV: "development", WEB_TEST_MODE: "1" })).toBe(true);
    expect(webTestModeEnabled({ NODE_ENV: "test", WEB_TEST_MODE: "1" })).toBe(true);
  });

  it("reads process.env by default", () => {
    env.NODE_ENV = "production";
    delete env.AIVO_DEPLOY_ENV;
    env.WEB_TEST_MODE = "1";
    expect(webTestModeEnabled()).toBe(false);
    env.AIVO_DEPLOY_ENV = "staging";
    expect(webTestModeEnabled()).toBe(true);
  });
});

describe("instrumentation register(): production test-mode refusal", () => {
  it("throws for a production server with a truthy *_TEST_MODE", async () => {
    const { register } = await import("../../instrumentation");
    env.NEXT_RUNTIME = "nodejs";
    delete env.NEXT_PHASE;
    env.NODE_ENV = "production";
    delete env.AIVO_DEPLOY_ENV;
    env.WEB_TEST_MODE = "1";
    await expect(register()).rejects.toThrow(/WEB_TEST_MODE is enabled/);
    env.WEB_TEST_MODE = "0";
    env.IDENTITY_TEST_MODE = "true";
    await expect(register()).rejects.toThrow(/IDENTITY_TEST_MODE is enabled/);
  });

  it("never runs during next build", async () => {
    const { register } = await import("../../instrumentation");
    env.NEXT_RUNTIME = "nodejs";
    env.NEXT_PHASE = "phase-production-build";
    env.NODE_ENV = "production";
    env.WEB_TEST_MODE = "1";
    await expect(register()).resolves.toBeUndefined();
  });
});
