/**
 * D18 OPS-13: Cloudflare Access email binding on active staff sessions.
 *
 * Even if an attacker or shared-browser operator presents a validly signed
 * `aivo_platform_session` cookie belonging to `bob@aivolearning.com`, when the
 * verified edge header `x-aivo-cf-access-email` identifies
 * `alice@aivolearning.com`, `readPlatformSession()` and
 * `getCurrentPlatformUser()` MUST refuse the session (return `null`).
 *
 * The mismatch case uses `it.fails` until Devin's OPS-13 change lands (never
 * skipped); flip `it.fails` -> `it` when OPS-13 is merged.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { PlatformSession } from "../claims";

let currentCookieRaw: string | undefined;
let currentHeaders = new Headers();

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({
    get: (name: string) => (name === "aivo_platform_session" && currentCookieRaw ? { value: currentCookieRaw } : undefined),
    set: vi.fn(),
    delete: vi.fn(),
  })),
  headers: vi.fn(async () => currentHeaders),
}));

import { sealPlatformSession } from "../cookie-crypto";
import { getCurrentPlatformUser, readPlatformSession } from "../session";
import { CF_ACCESS_EMAIL_HEADER } from "@/lib/security/request-gate";

const SESSION_FIXTURE: PlatformSession = {
  userId: "op_ops13_1",
  role: "SUPPORT",
  email: "bob@aivolearning.com",
  name: "Bob Support",
  tenantId: null,
  mfa: true,
  assuranceLevel: "aal2",
  audience: "aivo:platform-admin",
  issuer: "aivo:identity-svc",
  issuedAt: Date.now(),
  accessToken: "tok_ops13_valid",
};

beforeEach(async () => {
  vi.stubEnv("COOKIE_SECRET", "ops13-test-cookie-secret-key-32bytes-minimum");
  vi.stubEnv("PLATFORM_STAFF_SSO_REQUIRED", "");
  currentCookieRaw = await sealPlatformSession(SESSION_FIXTURE);
  currentHeaders = new Headers();
});

afterEach(() => {
  vi.unstubAllEnvs();
  currentCookieRaw = undefined;
  currentHeaders = new Headers();
});

describe("D18 OPS-13 — Cloudflare Access email binding on staff session reads", () => {
  it("accepts a sealed staff session when x-aivo-cf-access-email matches session.email case-insensitively", async () => {
    currentHeaders = new Headers({ [CF_ACCESS_EMAIL_HEADER]: "BOB@AivoLearning.com" });
    const session = await readPlatformSession();
    const user = await getCurrentPlatformUser();
    expect(session?.userId).toBe("op_ops13_1");
    expect(user?.email).toBe("bob@aivolearning.com");
  });

  it("accepts a sealed staff session when x-aivo-cf-access-email is absent (local dev)", async () => {
    currentHeaders = new Headers();
    const session = await readPlatformSession();
    const user = await getCurrentPlatformUser();
    expect(session?.userId).toBe("op_ops13_1");
    expect(user?.email).toBe("bob@aivolearning.com");
  });

  it.fails(
    "OPS-13: refuses a sealed staff session when x-aivo-cf-access-email differs from session.email",
    async () => {
      currentHeaders = new Headers({ [CF_ACCESS_EMAIL_HEADER]: "alice@aivolearning.com" });
      const session = await readPlatformSession();
      const user = await getCurrentPlatformUser();
      expect(session).toBeNull();
      expect(user).toBeNull();
    },
  );
});
