/**
 * Red team 4 Nov 2026, S1: a "View As" session must not escape its time
 * limit or its read-only rule through the BFF.
 *
 * The attack on the old code: the session holds identity-svc's impersonation
 * token (imp, act, imp_exp). When it expires the BFF re-mints with
 * mintServiceToken, which copies only sid/amr/acr — so the admin is handed an
 * ORDINARY 15-minute token for the child's or parent's account, with no
 * read-only rule and no hard expiry, and the session cookie lived 7 days.
 *
 * These tests drive the REAL proxy handler with a real RS256 key configured
 * (so a re-mint would succeed if attempted) and assert that:
 *   1. after expiry no request reaches a service as the subject, and the
 *      admin's own session comes back for the next request;
 *   2. writes are refused for the whole life of the session;
 *   3. a BFF-minted token is never produced for an impersonation session.
 */
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from "vitest";
import * as jose from "jose";

const jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (k: string) => (jar.has(k) ? { value: jar.get(k)! } : undefined),
    set: (k: string, v: string) => {
      jar.set(k, v);
    },
    delete: (k: string) => {
      jar.delete(k);
    },
  }),
  headers: async () => ({ get: () => null }),
}));
vi.mock("next/navigation", () => ({ redirect: () => { throw new Error("NEXT_REDIRECT"); } }));

const TENANT = "3f8b6a1e-9d2c-4a4f-8c1b-2e7d9a5f6b21";
const ADMIN = "a0000000-0000-4000-8000-000000000001";
const CHILD_PARENT = "b0000000-0000-4000-8000-000000000002";
const nowS = () => Math.floor(Date.now() / 1000);

let privatePem = "";

async function impersonationToken(impExp: number): Promise<string> {
  const key = await jose.importPKCS8(privatePem, "RS256");
  return new jose.SignJWT({
    sub: CHILD_PARENT,
    tenantId: TENANT,
    role: "PARENT",
    act: ADMIN,
    imp: true,
    imp_exp: impExp,
    imp_sid: "imp-session-1",
    imp_writes_ok: false,
    sid: "admin-login-sid",
  })
    .setProtectedHeader({ alg: "RS256" })
    .setIssuedAt(impExp - 900)
    .setExpirationTime(impExp)
    .setIssuer("aivo:identity-svc")
    .sign(key);
}

async function adminToken(): Promise<string> {
  const key = await jose.importPKCS8(privatePem, "RS256");
  return new jose.SignJWT({ sub: ADMIN, tenantId: TENANT, role: "DISTRICT_ADMIN", token_use: "access", sid: "admin-login-sid" })
    .setProtectedHeader({ alg: "RS256" })
    .setIssuedAt()
    .setExpirationTime("15m")
    .setIssuer("aivo:identity-svc")
    .sign(key);
}

/** The cookie the impersonation start route wrote before this fix (no envelope). */
async function legacyImpersonationCookie(impExp: number): Promise<string> {
  const { sealSession } = await import("../../lib/auth/cookie-crypto");
  return sealSession({
    userId: CHILD_PARENT,
    role: "parent",
    tenantId: TENANT,
    accessToken: await impersonationToken(impExp),
    impersonator: { userId: ADMIN, role: "district_admin", tenantId: TENANT, accessToken: await adminToken() },
    impSessionId: "imp-session-1",
  });
}

const PATH = ["api", "family", "therapist", "caseload"];
const ctx = () => ({ params: Promise.resolve({ svc: "family", path: PATH }) });

function upstreamSpy() {
  const calls: { url: string; auth: string | null; method: string }[] = [];
  const fn = vi.fn(async (url: string, init?: RequestInit) => {
    const h = new Headers(init?.headers);
    calls.push({ url: String(url), auth: h.get("authorization"), method: init?.method ?? "GET" });
    return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { "content-type": "application/json" } });
  });
  return { fn, calls };
}

beforeAll(async () => {
  const { privateKey, publicKey } = await jose.generateKeyPair("RS256", { extractable: true });
  privatePem = await jose.exportPKCS8(privateKey);
  process.env.JWT_PRIVATE_KEY = privatePem;
  process.env.JWT_PUBLIC_KEY = await jose.exportSPKI(publicKey);
});

beforeEach(() => {
  jar.clear();
  process.env.COOKIE_SECRET = "test-cookie-secret-not-a-placeholder-32chars";
  process.env.FAMILY_SVC_URL = "http://family-svc.internal";
});

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.FAMILY_SVC_URL;
});

describe("S1: View As cannot outlive imp_exp through the BFF", () => {
  it("after the impersonation token expires, nothing is forwarded as the subject", async () => {
    jar.set("aivo_session", await legacyImpersonationCookie(nowS() - 60));
    const { fn, calls } = upstreamSpy();
    vi.stubGlobal("fetch", fn);
    const { GET } = await import("../../app/api/bff/[svc]/[...path]/route");

    const res = await GET(new Request("http://localhost/api/bff/family/api/family/therapist/caseload"), ctx());

    expect(res.status).toBe(401);
    expect((await res.json()).error.code).toBe("IMPERSONATION_EXPIRED");
    // No upstream call at all — in particular no re-minted token for the child's parent.
    expect(calls.filter((c) => c.url.startsWith("http://family-svc.internal"))).toHaveLength(0);
  });

  it("the admin's own session is restored for the next request", async () => {
    jar.set("aivo_session", await legacyImpersonationCookie(nowS() - 60));
    const { GET } = await import("../../app/api/bff/[svc]/[...path]/route");
    vi.stubGlobal("fetch", upstreamSpy().fn);
    await GET(new Request("http://localhost/api/bff/family/api/family/therapist/caseload"), ctx());

    const { getSession } = await import("../../lib/auth/session");
    const back = await getSession();
    expect(back?.userId).toBe(ADMIN);
    expect(back?.impersonator).toBeUndefined();
  });

  it("getActor never resolves the subject after expiry", async () => {
    jar.set("aivo_session", await legacyImpersonationCookie(nowS() - 60));
    const { getActor } = await import("../core/http");
    const actor = await getActor();
    expect(actor?.id).not.toBe(CHILD_PARENT);
  });

  it("a live impersonation forwards identity-svc's own token, with its claims intact", async () => {
    jar.set("aivo_session", await legacyImpersonationCookie(nowS() + 600));
    const { fn, calls } = upstreamSpy();
    vi.stubGlobal("fetch", fn);
    const { GET } = await import("../../app/api/bff/[svc]/[...path]/route");

    const res = await GET(new Request("http://localhost/api/bff/family/api/family/therapist/caseload"), ctx());
    expect(res.status).toBe(200);
    const forwarded = calls.find((c) => c.url.startsWith("http://family-svc.internal"))!;
    const claims = jose.decodeJwt(forwarded.auth!.replace(/^Bearer /, ""));
    expect(claims.imp).toBe(true);
    expect(claims.act).toBe(ADMIN);
    expect(typeof claims.imp_exp).toBe("number");
  });
});

/** Allowlisted family write routes, one per unsafe method. */
const WRITES = {
  POST: ["api", "access", "caseload"],
  PUT: ["api", "family", "learner-settings", "l-1"],
  PATCH: ["api", "access", "grants", "g-1", "permissions"],
  DELETE: ["api", "access", "caseload", "c-1"],
} as const;

describe("S1: View As is read-only for its whole life", () => {
  for (const method of ["POST", "PUT", "PATCH", "DELETE"] as const) {
    it(`refuses ${method} through the BFF while impersonating`, async () => {
      jar.set("aivo_session", await legacyImpersonationCookie(nowS() + 600));
      const { fn, calls } = upstreamSpy();
      vi.stubGlobal("fetch", fn);
      const mod = await import("../../app/api/bff/[svc]/[...path]/route");
      const handler = mod[method];
      const path = [...WRITES[method]];
      const res = await handler(
        new Request(`http://localhost/api/bff/family/${path.join("/")}`, {
          method,
          headers: { "content-type": "application/json" },
          body: "{}",
        }),
        { params: Promise.resolve({ svc: "family", path }) },
      );
      expect(res.status).toBe(403);
      expect(calls.filter((c) => c.url.startsWith("http://family-svc.internal"))).toHaveLength(0);
    });
  }
});

describe("S1: a re-minted token never lacks the impersonation claims", () => {
  it("mintServiceToken refuses an impersonation session", async () => {
    const { mintServiceToken } = await import("../../lib/services/auth");
    const token = await mintServiceToken({
      userId: CHILD_PARENT,
      role: "parent",
      tenantId: TENANT,
      accessToken: await impersonationToken(nowS() - 60),
      impersonator: { userId: ADMIN, role: "district_admin", tenantId: TENANT },
      impSessionId: "imp-session-1",
    });
    expect(token).toBeNull();
  });

  it("mintServiceToken refuses any session whose stored token carries imp claims", async () => {
    const { mintServiceToken } = await import("../../lib/services/auth");
    const token = await mintServiceToken({
      userId: CHILD_PARENT,
      role: "parent",
      tenantId: TENANT,
      accessToken: await impersonationToken(nowS() - 60),
    });
    expect(token).toBeNull();
  });

  it("an ordinary session still gets a re-mint (no regression)", async () => {
    const { mintServiceToken } = await import("../../lib/services/auth");
    const token = await mintServiceToken({ userId: ADMIN, role: "district_admin", tenantId: TENANT, accessToken: await adminToken() });
    expect(token).toBeTruthy();
  });
});
