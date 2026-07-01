/**
 * F-27 — platform session cookie integrity.
 *
 * The platform session cookie is a SIGNED HS256 JWS (cookie-crypto.ts), not
 * plain base64(JSON). Before signing, a hand-crafted cookie with the right
 * SHAPE (correct audience/issuer/role/mfa) would pass validatePlatformClaims
 * and become a platform session. These tests prove the signature is now the
 * authenticity gate: a legit seal round-trips; a forged base64 JSON blob and a
 * cookie signed with a different key are both rejected.
 */
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import * as jose from "jose";
import {
  sealPlatformSession,
  openPlatformSession,
  platformSessionSecret,
} from "@/lib/auth/cookie-crypto";
import type { PlatformSession } from "@/lib/auth/claims";

const SECRET = "platform-cookie-secret-not-placeholder-32c";

const legit: PlatformSession = {
  userId: "op-1",
  role: "PLATFORM_ADMIN",
  audience: "aivo:platform-admin",
  issuer: "aivo:identity-svc",
  mfa: true,
  assuranceLevel: "aal2",
  issuedAt: 0,
};

beforeEach(() => {
  process.env.COOKIE_SECRET = SECRET;
  (process.env as Record<string, string | undefined>).NODE_ENV = undefined;
});

afterEach(() => {
  delete process.env.COOKIE_SECRET;
});

describe("platform cookie integrity (F-27)", () => {
  it("round-trips a legitimately sealed session", async () => {
    const sealed = await sealPlatformSession(legit);
    const back = await openPlatformSession<PlatformSession>(sealed);
    expect(back).not.toBeNull();
    expect(back!.userId).toBe("op-1");
    expect(back!.role).toBe("PLATFORM_ADMIN");
    expect(back!.audience).toBe("aivo:platform-admin");
  });

  it("rejects a forged base64(JSON) cookie", async () => {
    const forged = Buffer.from(JSON.stringify(legit)).toString("base64");
    expect(await openPlatformSession(forged)).toBeNull();
  });

  it("rejects a validly-signed cookie minted with a DIFFERENT key", async () => {
    const otherKey = new TextEncoder().encode("some-other-secret-that-is-also-32chars!!!");
    const alien = await new jose.SignJWT({ s: legit })
      .setProtectedHeader({ alg: "HS256" })
      .setIssuedAt()
      .sign(otherKey);
    expect(await openPlatformSession(alien)).toBeNull();
  });

  it("fails closed: missing secret in production makes open() reject", async () => {
    (process.env as Record<string, string | undefined>).NODE_ENV = "production";
    delete process.env.COOKIE_SECRET;
    delete process.env.AUTH_SECRET;
    // Even a structurally-valid-looking token can't be verified without a key → null.
    expect(await openPlatformSession("a.b.c")).toBeNull();
    // And sealing throws rather than signing with a guessable key.
    await expect(sealPlatformSession(legit)).rejects.toThrow(/COOKIE_SECRET/);
  });

  it("uses the dev fallback outside production", () => {
    delete process.env.COOKIE_SECRET;
    delete process.env.AUTH_SECRET;
    // No throw in dev; returns deterministic dev key bytes.
    expect(platformSessionSecret().length).toBeGreaterThan(0);
  });
});
