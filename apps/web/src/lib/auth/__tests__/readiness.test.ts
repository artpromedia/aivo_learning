/**
 * Session-bridge readiness contract (workstream 2): /api/ready must refuse a
 * pod that would answer session_write_failed / identity_unconfigured to its
 * FIRST user. Provider mode, IDENTITY_SVC_URL, the publishable key, and the
 * capability manifest are read from the injected env; the cookie-seal probe
 * runs the REAL sealSession/openSession path, which reads process.env — those
 * are stubbed per-test via vi.stubEnv.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { sessionBridgeReadiness } from "../readiness";

const REAL_SECRET = "readiness-test-cookie-secret-32chars!!";

const b64 = (value: string) => Buffer.from(value, "utf8").toString("base64");
/** Same shape the CSP deriver validates: pk_(test|live)_ + base64("host$"), padding stripped. */
const VALID_PK = `pk_live_${b64("clerk.aivolearning.com$").replace(/=+$/, "")}`;

const VALID_MANIFEST = JSON.stringify({
  schema: 1,
  generatedAt: "2026-08-01T00:00:00Z",
  methods: { email_code: { operational: true } },
});

const env = (over: Record<string, string | undefined> = {}): NodeJS.ProcessEnv =>
  ({ ...over }) as NodeJS.ProcessEnv;

const dualEnv = (over: Record<string, string | undefined> = {}): NodeJS.ProcessEnv =>
  env({
    AUTH_PROVIDER: "dual",
    IDENTITY_SVC_URL: "http://identity-svc:8080",
    NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: VALID_PK,
    CLERK_METHOD_CAPABILITIES: VALID_MANIFEST,
    ...over,
  });

beforeEach(() => {
  // The seal probe reads process.env (the exact writeSession path).
  vi.stubEnv("NODE_ENV", "test");
  vi.stubEnv("COOKIE_SECRET", REAL_SECRET);
  vi.stubEnv("AUTH_SECRET", "");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("sessionBridgeReadiness", () => {
  it("legacy mode with a real secret is ready (seal round-trip actually runs)", async () => {
    const report = await sessionBridgeReadiness(env({ AUTH_PROVIDER: "legacy" }));
    expect(report.ok).toBe(true);
    expect(report.mode).toBe("legacy");
    expect(report.problems).toEqual([]);
  });

  it("dual mode missing IDENTITY_SVC_URL + publishable key names both problems", async () => {
    const report = await sessionBridgeReadiness(env({ AUTH_PROVIDER: "dual" }));
    expect(report.ok).toBe(false);
    expect(report.mode).toBe("dual");
    expect(report.problems).toEqual(
      expect.arrayContaining([
        expect.stringContaining("identity_svc_url_missing"),
        expect.stringContaining("clerk_publishable_missing"),
      ]),
    );
  });

  it("a non-URL IDENTITY_SVC_URL is as bad as a missing one", async () => {
    const report = await sessionBridgeReadiness(dualEnv({ IDENTITY_SVC_URL: "identity-svc:8080" }));
    expect(report.problems).toEqual([expect.stringContaining("identity_svc_url_missing")]);
  });

  it("a publishable key that derives no Frontend API host is a problem", async () => {
    const report = await sessionBridgeReadiness(
      dualEnv({ NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "pk_live_!!!not-base64!!!" }),
    );
    expect(report.problems).toEqual([expect.stringContaining("clerk_publishable_invalid")]);
  });

  it("an AUTH_PROVIDER typo is a deploy failure, not a silent legacy rollback", async () => {
    const report = await sessionBridgeReadiness(env({ AUTH_PROVIDER: "cerk" }));
    expect(report.ok).toBe(false);
    expect(report.mode).toBe("legacy"); // runtime fallback the check exists to expose
    expect(report.problems).toEqual([expect.stringContaining("provider_mode_invalid")]);
  });

  it("production clerk mode without a capability manifest refuses readiness", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const report = await sessionBridgeReadiness(
      dualEnv({ AUTH_PROVIDER: "clerk", NODE_ENV: "production", REDIS_URL: "redis://redis:6379", CLERK_METHOD_CAPABILITIES: undefined }),
    );
    expect(report.ok).toBe(false);
    expect(report.problems).toEqual([expect.stringContaining("capability_manifest_missing")]);
  });

  it("outside production a missing manifest is only a warning", async () => {
    const report = await sessionBridgeReadiness(dualEnv({ CLERK_METHOD_CAPABILITIES: undefined }));
    expect(report.ok).toBe(true);
    expect(report.warnings).toEqual([expect.stringContaining("capability_manifest_missing")]);
  });

  it("malformed manifest JSON is a problem in every environment", async () => {
    const report = await sessionBridgeReadiness(dualEnv({ CLERK_METHOD_CAPABILITIES: "{not json" }));
    expect(report.ok).toBe(false);
    expect(report.problems).toEqual([expect.stringContaining("capability_manifest_malformed")]);
  });

  it("a schema-1 manifest with an unparseable generatedAt is malformed", async () => {
    const report = await sessionBridgeReadiness(
      dualEnv({
        CLERK_METHOD_CAPABILITIES: JSON.stringify({ schema: 1, generatedAt: "yesterday-ish", methods: {} }),
      }),
    );
    expect(report.problems).toEqual([expect.stringContaining("capability_manifest_malformed")]);
  });

  it("a valid manifest + url + key in dual mode is ready", async () => {
    const report = await sessionBridgeReadiness(dualEnv());
    expect(report.ok).toBe(true);
    expect(report.mode).toBe("dual");
    expect(report.problems).toEqual([]);
  });

  it("production without a session revocation store (REDIS_URL) refuses readiness (red team 4 Nov 2026, S6)", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const report = await sessionBridgeReadiness(env({ AUTH_PROVIDER: "legacy", NODE_ENV: "production" }));
    expect(report.ok).toBe(false);
    expect(report.problems).toEqual([expect.stringContaining("session_revocation_store_missing")]);
    const withStore = await sessionBridgeReadiness(env({ AUTH_PROVIDER: "legacy", NODE_ENV: "production", REDIS_URL: "redis://redis:6379" }));
    expect(withStore.ok).toBe(true);
  });

  it("production with a placeholder COOKIE_SECRET fails the seal probe (fail closed)", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("COOKIE_SECRET", "aivo-dev-cookie-secret-do-not-use-in-prod-0000");
    const report = await sessionBridgeReadiness(env({ NODE_ENV: "production", REDIS_URL: "redis://redis:6379" }));
    expect(report.ok).toBe(false);
    expect(report.problems).toEqual([expect.stringContaining("cookie_secret_missing")]);
    // Problems name the variable, never its content.
    expect(report.problems.join(" ")).not.toContain("aivo-dev-cookie-secret-do-not-use-in-prod-0000");
  });
});
