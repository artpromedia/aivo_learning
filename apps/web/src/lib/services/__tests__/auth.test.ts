import { describe, it, expect, beforeAll } from "vitest";
import * as jose from "jose";
import type { SessionData } from "@/lib/auth/session";

/**
 * Regression guard: the BFF stand-in token (`mintServiceToken`) is used whenever
 * the real identity-svc access token is missing or expired. identity-svc role
 * guards match the canonical UPPERCASE `user_role` enum (e.g.
 * `requireDistrictAdmin` admits only DISTRICT_ADMIN/PLATFORM_ADMIN). The web
 * session stores roles lowercase, so the stand-in MUST re-uppercase the role —
 * otherwise every `/api/district/*` (and similarly guarded) call 403s once the
 * 15m identity token lapses. See the prod incident where all district-admin
 * views failed with "Something went wrong".
 */
describe("mintServiceToken role casing", () => {
  let mintServiceToken: typeof import("../auth").mintServiceToken;
  let publicKey: jose.CryptoKey | Uint8Array;

  beforeAll(async () => {
    const { publicKey: pub, privateKey } = await jose.generateKeyPair("RS256", {
      extractable: true,
    });
    publicKey = pub;
    process.env.JWT_PRIVATE_KEY = await jose.exportPKCS8(privateKey);
    // Import AFTER the key env is set (the module lazily reads + caches it).
    ({ mintServiceToken } = await import("../auth"));
  });

  const session = (role: string): SessionData =>
    ({ userId: "user-1", role, tenantId: "11111111-1111-1111-1111-111111111111" }) as SessionData;

  it("uppercases the role claim to mirror identity-svc's canonical enum", async () => {
    const token = await mintServiceToken(session("district_admin"));
    expect(token).toBeTruthy();
    const { payload } = await jose.jwtVerify(token!, publicKey, {
      issuer: "aivo:identity-svc",
    });
    expect(payload.role).toBe("DISTRICT_ADMIN");
    expect(payload.availableRoles).toEqual(["DISTRICT_ADMIN"]);
  });

  it("uppercases every persona role consistently", async () => {
    for (const [lower, upper] of [
      ["platform_admin", "PLATFORM_ADMIN"],
      ["school_admin", "SCHOOL_ADMIN"],
      ["sped_lead", "SPED_LEAD"],
      ["teacher", "TEACHER"],
      ["parent", "PARENT"],
    ] as const) {
      const token = await mintServiceToken(session(lower));
      const { payload } = await jose.jwtVerify(token!, publicKey, {
        issuer: "aivo:identity-svc",
      });
      expect(payload.role).toBe(upper);
    }
  });
});
