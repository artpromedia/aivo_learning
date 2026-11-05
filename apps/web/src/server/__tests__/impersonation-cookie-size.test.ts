/**
 * Red team 4 Nov 2026, S1/SEC-2 interaction: the "View As" cookie must fit in
 * one browser cookie.
 *
 * Browsers drop a cookie whose name and value exceed 4096 bytes, and a
 * dropped session cookie looks like a sign-out. Before the restore cookie
 * existed, the impersonation cookie carried TWO identity access tokens (the
 * subject's and the admin's snapshot) and measured about 4.4 KB for a
 * district admin even before tokens gained an `aud` claim. The admin's own
 * session now lives in the separate restore cookie, so the impersonation
 * cookie carries only the subject's token.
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
// The audit append is best-effort; keep the test off the database.
vi.mock("@/server/db/client", () => ({ getDb: async () => { throw new Error("no db in this test"); } }));

const TENANT = "3f8b6a1e-9d2c-4a4f-8c1b-2e7d9a5f6b21";
const ADMIN = "a0000000-0000-4000-8000-000000000001";
const SUBJECT = "b0000000-0000-4000-8000-000000000002";
const PERMS = Array.from({ length: 12 }, (_, i) => `district:capability-${i}:manage`);
const nowS = () => Math.floor(Date.now() / 1000);
let key: CryptoKey;

/** An identity access token about as large as identity-svc's for a district admin. */
async function identityToken(claims: Record<string, unknown>, ttl = 900): Promise<string> {
  return new jose.SignJWT({
    tenantId: TENANT,
    token_use: "access",
    sid: crypto.randomUUID(),
    amr: ["pwd", "mfa"],
    acr: "aal2",
    auth_time: nowS(),
    email: "alexandra.example-longname@example-district.org",
    name: "Alexandra Example-Longname",
    permissions: PERMS,
    schoolId: crypto.randomUUID(),
    availableSchoolIds: [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()],
    aud: "aivo:customer",
    ...claims,
  })
    .setProtectedHeader({ alg: "RS256" })
    .setIssuedAt()
    .setExpirationTime(nowS() + ttl)
    .setIssuer("aivo:identity-svc")
    .sign(key);
}

beforeAll(async () => {
  ({ privateKey: key } = await jose.generateKeyPair("RS256"));
});

beforeEach(() => {
  jar.clear();
  process.env.COOKIE_SECRET = "test-cookie-secret-not-a-placeholder-32chars";
  process.env.IDENTITY_SVC_URL = "http://identity-svc.internal";
});

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.IDENTITY_SVC_URL;
});

describe("View As cookies fit the browser limit", () => {
  it("the impersonation cookie carries one token and both cookies stay under 4096 bytes", async () => {
    const { writeSession, SESSION_COOKIE, IMPERSONATOR_RESTORE_COOKIE } = await import("@/lib/auth/session");
    await writeSession({
      userId: ADMIN,
      role: "district_admin",
      tenantId: TENANT,
      email: "alexandra.example-longname@example-district.org",
      name: "Alexandra Example-Longname",
      accessToken: await identityToken({ sub: ADMIN, role: "DISTRICT_ADMIN", availableRoles: ["DISTRICT_ADMIN"] }),
      permissions: PERMS,
    });

    const impExp = nowS() + 1800;
    const impToken = await identityToken(
      { sub: SUBJECT, role: "PARENT", availableRoles: ["PARENT"], act: ADMIN, imp: true, imp_exp: impExp, imp_sid: crypto.randomUUID() },
      1800,
    );
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(JSON.stringify({ token: impToken, session: { id: "imp-1", endsAt: new Date(impExp * 1000).toISOString() } }), {
          status: 201,
          headers: { "content-type": "application/json" },
        }),
      ),
    );
    const { POST } = await import("@/app/api/auth/impersonate/route");
    const res = await POST(
      new Request("http://localhost/api/auth/impersonate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ stepUpToken: "s", subjectUserId: SUBJECT, reason: "support ticket 123" }),
      }),
    );
    expect(res.status).toBe(200);

    const session = jar.get(SESSION_COOKIE)!;
    const restore = jar.get(IMPERSONATOR_RESTORE_COOKIE)!;
    expect(`${SESSION_COOKIE}=${session}`.length).toBeLessThan(4096);
    expect(`${IMPERSONATOR_RESTORE_COOKIE}=${restore}`.length).toBeLessThan(4096);

    const inner = (jose.decodeJwt(session) as { s: { impersonator?: Record<string, unknown> } }).s;
    expect(inner.impersonator?.userId).toBe(ADMIN);
    expect(inner.impersonator).not.toHaveProperty("accessToken");
    expect(inner.impersonator).not.toHaveProperty("permissions");
  });
});
