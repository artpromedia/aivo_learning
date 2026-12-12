/**
 * Readiness / required-secret validation (F-2 / F-27 / F-3).
 *
 * A platform-admin pod must NOT become Ready without the secrets it cannot
 * run correctly without — otherwise it boots and then 500s every MFA/login
 * request (the 2026-07-18 outage). These tests pin `missingRequiredSecrets`
 * (consumed by /api/ready) and the `hasValidPlatformSessionSecret` helper.
 */
import { describe, it, expect } from "vitest";
import { missingRequiredSecrets } from "@/lib/env";
import { hasValidPlatformSessionSecret } from "@/lib/auth/cookie-crypto";

const REAL = "platform-cookie-secret-not-placeholder-32c";

// Test-only stand-ins for the Okta workforce SSO settings. Not real values.
const SSO = {
  AIVO_AUTH_ENTRY_V2: "true",
  PLATFORM_SSO_AUTHORIZE_URL: "https://sso.test.invalid/authorize",
  PLATFORM_SSO_TOKEN_URL: "https://sso.test.invalid/token",
  PLATFORM_SSO_CLIENT_ID: "test-client",
  PLATFORM_SSO_JWKS_URL: "https://sso.test.invalid/keys",
  PLATFORM_SSO_ISSUER: "https://sso.test.invalid",
  JWT_PUBLIC_KEY: "-----BEGIN PUBLIC KEY-----\nMIIB…\n-----END PUBLIC KEY-----",
  WORKFORCE_PHISHING_RESISTANT_ACR: "phr",
  IDENTITY_SVC_URL: "http://identity-svc.test.invalid:3000",
};

describe("hasValidPlatformSessionSecret", () => {
  it("true for a real key (COOKIE_SECRET or AUTH_SECRET)", () => {
    expect(hasValidPlatformSessionSecret({ COOKIE_SECRET: REAL } as unknown as NodeJS.ProcessEnv)).toBe(true);
    expect(hasValidPlatformSessionSecret({ AUTH_SECRET: REAL } as unknown as NodeJS.ProcessEnv)).toBe(true);
  });
  it("false for missing or placeholder keys", () => {
    expect(hasValidPlatformSessionSecret({} as unknown as NodeJS.ProcessEnv)).toBe(false);
    expect(
      hasValidPlatformSessionSecret({ COOKIE_SECRET: "aivo-dev-cookie-secret-change-me" } as unknown as NodeJS.ProcessEnv),
    ).toBe(false);
  });
});

describe("missingRequiredSecrets", () => {
  it("is empty outside production (dev/test use safe fallbacks)", () => {
    expect(missingRequiredSecrets({ NODE_ENV: "development" } as unknown as NodeJS.ProcessEnv)).toEqual([]);
  });

  it("requires workforce SSO configuration before a rollout pod can receive traffic", () => {
    const missing = missingRequiredSecrets({ NODE_ENV: "production", AIVO_AUTH_ENTRY_V2: "true" });
    expect(missing).toContain("PLATFORM_SSO_AUTHORIZE_URL");
    expect(missing).toContain("WORKFORCE_PHISHING_RESISTANT_ACR");
    expect(missing).toContain("JWT_PUBLIC_KEY");
    expect(missing).toContain("IDENTITY_SVC_URL");
    expect(new Set(missing).size).toBe(missing.length);
  });

  it("in production, reports COOKIE_SECRET, PLATFORM_SESSION_KEY, JWT_PRIVATE_KEY and INTERNAL_SERVICE_KEY when absent", () => {
    const missing = missingRequiredSecrets({ NODE_ENV: "production" } as unknown as NodeJS.ProcessEnv);
    expect(missing).toContain("COOKIE_SECRET");
    expect(missing).toContain("PLATFORM_SESSION_KEY");
    expect(missing).toContain("JWT_PRIVATE_KEY");
    expect(missing).toContain("INTERNAL_SERVICE_KEY");
  });

  it("in production with all present, is empty", () => {
    const missing = missingRequiredSecrets({
      ...SSO,
      NODE_ENV: "production",
      COOKIE_SECRET: REAL,
      PLATFORM_SESSION_KEY: "a-real-platform-session-key",
      JWT_PRIVATE_KEY: "-----BEGIN PRIVATE KEY-----\nMIIB…\n-----END PRIVATE KEY-----",
      INTERNAL_SERVICE_KEY: "a-real-shared-internal-secret",
    } as unknown as NodeJS.ProcessEnv);
    expect(missing).toEqual([]);
  });

  // The coupon-create HTTP_401 incident: identity access tokens live 15m
  // inside the 30m platform session; a pod without the re-mint signing key
  // half-works (first 15 minutes per login) and must never become Ready.
  it("in production without JWT_PRIVATE_KEY, fails readiness naming the key", () => {
    const missing = missingRequiredSecrets({
      ...SSO,
      NODE_ENV: "production",
      COOKIE_SECRET: REAL,
      PLATFORM_SESSION_KEY: "a-real-platform-session-key",
      INTERNAL_SERVICE_KEY: "a-real-shared-internal-secret",
    } as unknown as NodeJS.ProcessEnv);
    expect(missing).toEqual(["JWT_PRIVATE_KEY"]);
  });

  // Red-team round 4 (A/P0): the BFF presents INTERNAL_SERVICE_KEY to
  // identity-svc's internal-key-gated platform MFA doors; without it every
  // platform password login dead-ends at the MFA step, so the pod must
  // never become Ready.
  it("in production without INTERNAL_SERVICE_KEY, fails readiness naming the key", () => {
    const missing = missingRequiredSecrets({
      ...SSO,
      NODE_ENV: "production",
      COOKIE_SECRET: REAL,
      PLATFORM_SESSION_KEY: "a-real-platform-session-key",
      JWT_PRIVATE_KEY: "-----BEGIN PRIVATE KEY-----\nMIIB…\n-----END PRIVATE KEY-----",
    } as unknown as NodeJS.ProcessEnv);
    expect(missing).toEqual(["INTERNAL_SERVICE_KEY"]);
  });

  // Okta SSO is the only sign-in gate. With AIVO_AUTH_ENTRY_V2 unset or not
  // "true", password + TOTP login is accepted again, so production must fail
  // readiness rather than silently change the sign-in gate.
  it("in production without AIVO_AUTH_ENTRY_V2=\"true\", fails readiness naming the flag", () => {
    const configured = {
      ...SSO,
      NODE_ENV: "production",
      COOKIE_SECRET: REAL,
      PLATFORM_SESSION_KEY: "a-real-platform-session-key",
      JWT_PRIVATE_KEY: "-----BEGIN PRIVATE KEY-----\nMIIB…\n-----END PRIVATE KEY-----",
      INTERNAL_SERVICE_KEY: "a-real-shared-internal-secret",
    } as unknown as NodeJS.ProcessEnv;
    expect(missingRequiredSecrets(configured)).toEqual([]);
    const { AIVO_AUTH_ENTRY_V2: _flag, ...unset } = configured;
    expect(missingRequiredSecrets(unset as NodeJS.ProcessEnv)).toEqual(["AIVO_AUTH_ENTRY_V2"]);
    expect(
      missingRequiredSecrets({ ...configured, AIVO_AUTH_ENTRY_V2: "false" } as unknown as NodeJS.ProcessEnv),
    ).toEqual(["AIVO_AUTH_ENTRY_V2"]);
  });

  it("does not depend on any Cloudflare Access setting (Okta SSO is the only sign-in gate)", () => {
    const base = {
      ...SSO,
      NODE_ENV: "production",
      COOKIE_SECRET: REAL,
      PLATFORM_SESSION_KEY: "a-real-platform-session-key",
      JWT_PRIVATE_KEY: "-----BEGIN PRIVATE KEY-----\nMIIB…\n-----END PRIVATE KEY-----",
      INTERNAL_SERVICE_KEY: "a-real-shared-internal-secret",
    } as unknown as NodeJS.ProcessEnv;
    expect(missingRequiredSecrets(base)).toEqual([]);
    // A leftover CF_ACCESS_ENFORCE=true with no audience no longer blocks readiness.
    expect(
      missingRequiredSecrets({ ...base, CF_ACCESS_ENFORCE: "true" } as unknown as NodeJS.ProcessEnv),
    ).toEqual([]);
  });
});
