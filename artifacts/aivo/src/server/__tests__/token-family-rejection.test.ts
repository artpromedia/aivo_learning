/**
 * Token-family rejection at the web BFF boundary (round 10).
 *
 * identity-svc signs EVERY auth artifact with the same RS256 keypair: access
 * tokens, MFA challenges, step-up challenges, WebAuthn ceremony tokens, and
 * step-up grants. A step-up CHALLENGE token is minted before any proof is
 * presented and carries a real top-level role/tenant — if `verifyServiceToken`
 * admitted it as a bearer, `can()`'s role-default fallback would hand the
 * holder the role's ENTIRE permission baseline (district_admin → ALL) from a
 * token that proves nothing. These tests drive the REAL `getActor()` /
 * `authorize()` path with each non-access family and prove: no actor is
 * formed (401 UNAUTHENTICATED, never 403 — a 403 would mean an actor
 * existed), and no role-default permission recovery is possible.
 *
 * Policy under test (mirrors @aivo/security `verifyJWT`'s default-strict
 * access policy):
 *   - any token carrying a `purpose` claim is refused;
 *   - a present `token_use` must be exactly "access";
 *   - a rollout-era token with NEITHER claim is still admitted.
 */
import { describe, it, expect, beforeAll } from "vitest";
import { NextResponse } from "next/server";
import { vi } from "vitest";

// No session cookie ever; the Bearer header is swapped per test — the exact
// transport a stolen/replayed intermediate token would arrive on.
let currentBearer: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (_name: string) => undefined }),
  headers: async () => ({
    get: (name: string) =>
      name.toLowerCase() === "authorization" && currentBearer ? `Bearer ${currentBearer}` : null,
  }),
}));

type Http = typeof import("../core/http");
type Auth = typeof import("../../lib/services/auth");

let http: Http;
let auth: Auth;
let sign: (claims: Record<string, unknown>) => Promise<string>;

beforeAll(async () => {
  const jose = await import("jose");
  const pair = await jose.generateKeyPair("RS256", { extractable: true });
  process.env.JWT_PUBLIC_KEY = await jose.exportSPKI(pair.publicKey);
  process.env.JWT_PRIVATE_KEY = await jose.exportPKCS8(pair.privateKey);
  const key = pair.privateKey;
  sign = (claims) =>
    new jose.SignJWT(claims)
      .setProtectedHeader({ alg: "RS256" })
      .setIssuedAt()
      .setExpirationTime("5m")
      .setIssuer("aivo:identity-svc")
      .sign(key);
  // Import AFTER the keys are set — the verifier caches "no key" permanently.
  http = await import("../core/http");
  auth = await import("../../lib/services/auth");
});

/** Every non-access family below carries claims copied from the REAL shapes
 *  in @aivo/security — the exact tokens identity-svc mints today. */
const families: Array<{ name: string; claims: () => Record<string, unknown> }> = [
  {
    // Pre-proof challenge: real role/tenant, NO permissions claim — the
    // strongest role-default-recovery candidate (district_admin → ALL).
    name: "step-up challenge (StepUpChallengeJWT)",
    claims: () => ({
      sub: "admin-1",
      tenantId: "tenant-demo",
      role: "DISTRICT_ADMIN",
      purpose: "step-up-challenge",
      scope: "billing:write",
      factor: "totp",
      nonce: "n-1",
      jti: "chal-1",
      sid: "22222222-2222-2222-2222-222222222222",
    }),
  },
  {
    name: "WebAuthn step-up ceremony (WebauthnChallengeJWT)",
    claims: () => ({
      sub: "admin-1",
      tenantId: "tenant-demo",
      role: "DISTRICT_ADMIN",
      purpose: "webauthn-step-up",
      challenge: "Y2hhbGxlbmdl",
      jti: "cer-1",
      parentChallengeJti: "chal-1",
    }),
  },
  {
    name: "completed step-up grant (StepUpJWT)",
    claims: () => ({
      sub: "admin-1",
      purpose: "step-up",
      token_use: "step_up",
      scope: "billing:write",
      factor: "webauthn",
      stepUpCtx: { tenantId: "tenant-demo", role: "DISTRICT_ADMIN" },
      jti: "grant-1",
      sid: "22222222-2222-2222-2222-222222222222",
      amr: ["otp"],
      acr: "aal2",
    }),
  },
  {
    // Hypothetical future/foreign family: no purpose claim at all, but an
    // explicit non-access token_use. Must still be refused — absence of
    // `purpose` alone is not admission.
    name: "arbitrary signed foreign token_use",
    claims: () => ({
      sub: "admin-1",
      tenantId: "tenant-demo",
      role: "DISTRICT_ADMIN",
      availableRoles: ["DISTRICT_ADMIN"],
      token_use: "refresh",
    }),
  },
];

describe("verifyServiceToken refuses every non-access token family", () => {
  it.each(families)("$name → null", async ({ claims }) => {
    const token = await sign(claims());
    expect(await auth.verifyServiceToken(token)).toBeNull();
  });

  it("admits a modern access token (token_use access, no purpose)", async () => {
    const token = await sign({
      sub: "admin-1",
      tenantId: "tenant-demo",
      role: "DISTRICT_ADMIN",
      token_use: "access",
    });
    const verified = await auth.verifyServiceToken(token);
    expect(verified?.userId).toBe("admin-1");
    expect(verified?.tenantId).toBe("tenant-demo");
  });

  it("admits a rollout-era access token (neither token_use nor purpose)", async () => {
    const token = await sign({ sub: "admin-1", tenantId: "tenant-demo", role: "DISTRICT_ADMIN" });
    expect((await auth.verifyServiceToken(token))?.userId).toBe("admin-1");
  });
});

describe("getActor() forms NO actor from a non-access bearer", () => {
  it.each(families)("$name → null actor", async ({ claims }) => {
    currentBearer = await sign(claims());
    expect(await http.getActor()).toBeNull();
    currentBearer = undefined;
  });
});

describe("authorize() — no role-default permission recovery from a non-access bearer", () => {
  it.each(families)("$name → 401 UNAUTHENTICATED (never a 403: no actor exists)", async ({ claims }) => {
    currentBearer = await sign(claims());
    const res = await http.authorize("iep:read");
    expect(res).toBeInstanceOf(NextResponse);
    const response = res as NextResponse;
    // 401, not 403: a 403 would mean an actor WAS formed and only the
    // permission check failed — i.e. the role default was reachable.
    expect(response.status).toBe(401);
    const body = (await response.json()) as { error?: { code?: string } };
    expect(body.error?.code).toBe("UNAUTHENTICATED");
    currentBearer = undefined;
  });

  it("control: the SAME sub/role/tenant as a real access token IS authorized — proving the family check alone stands between a challenge token and the role baseline", async () => {
    currentBearer = await sign({
      sub: "admin-1",
      tenantId: "tenant-demo",
      role: "DISTRICT_ADMIN",
      token_use: "access",
    });
    const res = await http.authorize("iep:read");
    expect(res).not.toBeInstanceOf(NextResponse);
    const { actor } = res as { actor: { id: string; role: string } };
    expect(actor.id).toBe("admin-1");
    expect(actor.role).toBe("district_admin");
    currentBearer = undefined;
  });
});
