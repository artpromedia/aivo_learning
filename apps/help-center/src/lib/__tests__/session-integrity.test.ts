/**
 * Regression: the shared `aivo_session` cookie must be a VERIFIED HS256 JWS.
 * Before this fix the help center parsed the cookie as unsigned base64(JSON),
 * so a hand-crafted `{role:"PLATFORM_ADMIN"}` cookie granted the content-admin
 * area. These tests assert a forged/unsigned/wrong-key cookie is rejected and
 * only a correctly-signed cookie authenticates.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const DEV_SECRET = "aivo-dev-cookie-secret-do-not-use-in-prod-0000";

// Mock next/headers cookies() to return whatever value the test sets.
let cookieValue: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (_n: string) => (cookieValue ? { value: cookieValue } : undefined) }),
}));

import { getSession, canManageHelp } from "../auth";
import { sealForTest } from "./seal-helper";

describe("help-center session cookie integrity", () => {
  beforeEach(() => {
    cookieValue = undefined;
    delete process.env.COOKIE_SECRET;
    delete process.env.AUTH_SECRET;
  });
  afterEach(() => vi.restoreAllMocks());

  it("rejects a forged unsigned base64(JSON) admin cookie", async () => {
    // The exact pre-fix attack: base64 of a JSON payload, no signature.
    cookieValue = Buffer.from(JSON.stringify({ userId: "x", role: "PLATFORM_ADMIN" }), "utf8").toString("base64");
    const session = await getSession();
    expect(session).toBeNull();
    expect(canManageHelp(session)).toBe(false);
  });

  it("rejects a JWS signed with a different key", async () => {
    cookieValue = await sealForTest({ userId: "x", role: "PLATFORM_ADMIN" }, "some-other-attacker-key-000000000000");
    const session = await getSession();
    expect(session).toBeNull();
  });

  it("accepts a correctly-signed session and exposes the role", async () => {
    cookieValue = await sealForTest({ userId: "u1", role: "PLATFORM_ADMIN" }, DEV_SECRET);
    const session = await getSession();
    expect(session).not.toBeNull();
    expect(session?.role).toBe("PLATFORM_ADMIN");
    expect(canManageHelp(session)).toBe(true);
  });

  it("a correctly-signed non-admin role cannot manage help content", async () => {
    cookieValue = await sealForTest({ userId: "p1", role: "PARENT" }, DEV_SECRET);
    const session = await getSession();
    expect(session?.role).toBe("PARENT");
    expect(canManageHelp(session)).toBe(false);
  });
});
