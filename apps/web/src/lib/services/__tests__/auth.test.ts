import { describe, it, expect, beforeAll, vi } from "vitest";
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

/**
 * Round 9: a BFF re-mint must remain the SAME login session — it copies the
 * stable `sid` and the assurance context (amr/acr/auth_time) out of the
 * identity-issued access token stored on the session, and stamps the
 * explicit `token_use: "access"` family marker. Without the sid carry-over,
 * every re-mint looked like a NEW session and step-up grants died the
 * moment the 15-minute identity token lapsed.
 */
describe("mintServiceToken session-context preservation (round 9)", () => {
  let mintServiceToken: typeof import("../auth").mintServiceToken;
  let publicKey: jose.CryptoKey | Uint8Array;
  let privateKey: jose.CryptoKey;

  beforeAll(async () => {
    const pair = await jose.generateKeyPair("RS256", { extractable: true });
    publicKey = pair.publicKey;
    privateKey = pair.privateKey as jose.CryptoKey;
    process.env.JWT_PRIVATE_KEY = await jose.exportPKCS8(pair.privateKey);
    // The module caches the signing key from the previous describe block —
    // reset so it re-reads THIS block's key.
    vi.resetModules();
    ({ mintServiceToken } = await import("../auth"));
  });

  it("carries sid/amr/acr/auth_time from the stored identity token and stamps token_use", async () => {
    // The (long-expired) ORIGINAL identity token: expiry is irrelevant for
    // copying identity claims forward — the token came from our own sealed
    // session cookie.
    const original = await new jose.SignJWT({
      sub: "user-1",
      tenantId: "11111111-1111-1111-1111-111111111111",
      role: "DISTRICT_ADMIN",
      token_use: "access",
      sid: "22222222-2222-2222-2222-222222222222",
      amr: ["saml"],
      acr: "aal1",
      auth_time: 1_700_000_000,
    })
      .setProtectedHeader({ alg: "RS256" })
      .setIssuedAt(1_700_000_000)
      .setExpirationTime(1_700_000_900)
      .setIssuer("aivo:identity-svc")
      .sign(privateKey);

    const token = await mintServiceToken({
      userId: "user-1",
      role: "district_admin",
      tenantId: "11111111-1111-1111-1111-111111111111",
      accessToken: original,
    } as SessionData);
    const { payload } = await jose.jwtVerify(token!, publicKey, { issuer: "aivo:identity-svc" });
    expect(payload.token_use).toBe("access");
    expect(payload.sid).toBe("22222222-2222-2222-2222-222222222222");
    expect(payload.amr).toEqual(["saml"]);
    expect(payload.acr).toBe("aal1");
    expect(payload.auth_time).toBe(1_700_000_000);
  });

  it("keeps a sponsor admin's canonical role instead of the shared web role (R7 per-request authority)", async () => {
    const identityToken = (role: string) =>
      new jose.SignJWT({ sub: "user-1", tenantId: "11111111-1111-1111-1111-111111111111", role, token_use: "access" })
        .setProtectedHeader({ alg: "RS256" })
        .setIssuedAt(1_700_000_000)
        .setExpirationTime(1_700_000_900)
        .setIssuer("aivo:identity-svc")
        .sign(privateKey);
    const mint = async (webRole: string, identityRole: string) => {
      const token = await mintServiceToken({
        userId: "user-1",
        role: webRole,
        tenantId: "11111111-1111-1111-1111-111111111111",
        accessToken: await identityToken(identityRole),
      } as SessionData);
      return (await jose.jwtVerify(token!, publicKey, { issuer: "aivo:identity-svc" })).payload;
    };
    // Both legacy cookies (webRole: "district_admin") and newly issued sponsor
    // sessions (webRole: "sponsor_admin") preserve the canonical identity role.
    for (const sponsor of ["NONPROFIT_ADMIN", "FOUNDATION_ADMIN"]) {
      for (const webRole of ["district_admin", "sponsor_admin"]) {
        const payload = await mint(webRole, sponsor);
        expect(payload.role).toBe(sponsor);
        expect(payload.availableRoles).toEqual([sponsor]);
      }
    }
    expect((await mint("district_admin", "DISTRICT_ADMIN")).role).toBe("DISTRICT_ADMIN");
    // A stored token whose role does not map to the session's web role never
    // decides the claim: the stand-in stays the session's own role.
    expect((await mint("teacher", "PLATFORM_ADMIN")).role).toBe("TEACHER");
    expect((await mint("teacher", "NONPROFIT_ADMIN")).role).toBe("TEACHER");
    expect((await mint("parent", "SUPPORT")).role).toBe("PARENT");
  });

  it("mints without invented context when the session holds no identity token", async () => {
    const token = await mintServiceToken({
      userId: "user-1",
      role: "teacher",
      tenantId: "11111111-1111-1111-1111-111111111111",
    } as SessionData);
    const { payload } = await jose.jwtVerify(token!, publicKey, { issuer: "aivo:identity-svc" });
    expect(payload.token_use).toBe("access");
    expect(payload.sid).toBeUndefined();
    expect(payload.amr).toBeUndefined();
    expect(payload.acr).toBeUndefined();
  });
});
