/**
 * Red team 4 Nov 2026, S1: "View As" through the web BFF.
 *
 * Before: once the identity-svc impersonation token expired, the BFF called
 * mintServiceToken(session) and forwarded a fresh 15-minute ordinary token
 * for the SUBJECT (no imp claims, so services no longer applied their
 * impersonation write guard), renewable for the life of the 7-day cookie, and
 * writes were forwarded like any other session's.
 *
 * Now:
 *   - an impersonation session is never re-minted;
 *   - it ends at the earlier of imp_exp and exp: the in-flight request gets
 *     401 IMPERSONATION_EXPIRED with nothing forwarded, the admin's own
 *     session is written back (audited impersonate.expired) and serves the
 *     next request;
 *   - it is read-only: every unsafe method is refused with 403 before any
 *     upstream call.
 *
 * Synthetic ids and tokens only.
 */
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from "vitest";
import * as jose from "jose";

let jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { value: jar.get(name)! } : undefined),
    set: (name: string, value: string) => {
      jar.set(name, value);
    },
    delete: (name: string) => {
      jar.delete(name);
    },
  }),
  headers: async () => ({ get: () => null }),
}));

const audits: Array<Record<string, unknown>> = [];
vi.mock("@/server/db/client", () => ({ getDb: async () => ({}) }));
vi.mock("@/server/core/audit", () => ({
  appendAudit: async (_db: unknown, input: Record<string, unknown>) => {
    audits.push(input);
  },
}));

const TENANT = "3f8b6a1e-9d2c-4a4f-8c1b-2e7d9a5f6b21";
const ADMIN = "a0000000-0000-4000-8000-000000000001";
const SUBJECT = "b0000000-0000-4000-8000-000000000002";
const IMP_SID = "c0000000-0000-4000-8000-000000000003";
const CASELOAD = ["api", "family", "therapist", "caseload"];

const now = () => Math.floor(Date.now() / 1000);
function token(claims: Record<string, unknown>): string {
  const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${b64({ alg: "none", typ: "JWT" })}.${b64(claims)}.sig`;
}
const adminToken = () => token({ sub: ADMIN, tenantId: TENANT, role: "DISTRICT_ADMIN", exp: now() + 900 });
function impToken(opts: { exp: number; impExp: number }): string {
  return token({
    sub: SUBJECT,
    tenantId: TENANT,
    role: "PARENT",
    act: ADMIN,
    imp: true,
    imp_exp: opts.impExp,
    imp_sid: IMP_SID,
    imp_writes_ok: false,
    exp: opts.exp,
  });
}

async function seal(data: Record<string, unknown>): Promise<string> {
  const { sealSession } = await import("../../lib/auth/cookie-crypto");
  return sealSession(data);
}
async function impersonationCookie(accessToken: string): Promise<string> {
  return seal({
    userId: SUBJECT,
    role: "parent",
    tenantId: TENANT,
    accessToken,
    impersonator: { userId: ADMIN, role: "district_admin", tenantId: TENANT, accessToken: adminToken() },
    impSessionId: IMP_SID,
  });
}

let upstream: ReturnType<typeof vi.fn>;
function stubUpstream() {
  upstream = vi.fn(async () => new Response("{}", { status: 200, headers: { "content-type": "application/json" } }));
  vi.stubGlobal("fetch", upstream);
}
const forwardedAuth = (): string | null => {
  const init = upstream.mock.calls[0]?.[1] as RequestInit | undefined;
  return init ? new Headers(init.headers).get("authorization") : null;
};

async function call(method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE", path = CASELOAD): Promise<Response> {
  const route = await import("../../app/api/bff/[svc]/[...path]/route");
  return route[method](
    new Request(`http://localhost/api/bff/family/${path.join("/")}`, {
      method,
      ...(method === "GET" ? {} : { body: "{}", headers: { "content-type": "application/json" } }),
    }),
    { params: Promise.resolve({ svc: "family", path }) },
  );
}

let privateKeyPem = "";
beforeAll(async () => {
  const { privateKey } = await jose.generateKeyPair("RS256", { extractable: true });
  privateKeyPem = await jose.exportPKCS8(privateKey);
});

beforeEach(() => {
  jar = new Map();
  audits.length = 0;
  vi.stubEnv("FAMILY_SVC_URL", "http://family-svc.internal");
  // A real signing key, so a re-mint WOULD happen if the guard were missing.
  vi.stubEnv("JWT_PRIVATE_KEY", privateKeyPem);
  stubUpstream();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("View As through the BFF", () => {
  it("forwards a read with the live impersonation token, never a re-minted one", async () => {
    const live = impToken({ exp: now() + 600, impExp: now() + 600 });
    jar.set("aivo_session", await impersonationCookie(live));
    const res = await call("GET");
    expect(res.status).toBe(200);
    expect(forwardedAuth()).toBe(`Bearer ${live}`);
  });

  it("ends at the token's exp: 401 IMPERSONATION_EXPIRED, nothing forwarded, no stand-in minted", async () => {
    jar.set("aivo_session", await impersonationCookie(impToken({ exp: now() - 5, impExp: now() + 600 })));
    const res = await call("GET");
    expect(res.status).toBe(401);
    expect((await res.json()).error.code).toBe("IMPERSONATION_EXPIRED");
    expect(upstream).not.toHaveBeenCalled();
  });

  it("ends at imp_exp even while the JWT exp is still in the future", async () => {
    jar.set("aivo_session", await impersonationCookie(impToken({ exp: now() + 600, impExp: now() - 1 })));
    const res = await call("GET");
    expect(res.status).toBe(401);
    expect(upstream).not.toHaveBeenCalled();
  });

  it("an impersonation session whose end cannot be read is treated as ended (fail closed)", async () => {
    jar.set(
      "aivo_session",
      await seal({ userId: SUBJECT, role: "parent", tenantId: TENANT, impersonator: { userId: ADMIN, role: "district_admin", tenantId: TENANT } }),
    );
    const res = await call("GET");
    expect(res.status).toBe(401);
    expect(upstream).not.toHaveBeenCalled();
  });

  it("restores the admin's own session for the next request and audits impersonate.expired", async () => {
    jar.set("aivo_session", await impersonationCookie(impToken({ exp: now() - 5, impExp: now() - 5 })));
    expect((await call("GET")).status).toBe(401);

    const { openSession } = await import("../../lib/auth/cookie-crypto");
    const restored = await openSession<Record<string, unknown>>(jar.get("aivo_session"));
    expect(restored).toMatchObject({ userId: ADMIN, role: "district_admin", tenantId: TENANT });
    expect(restored).not.toHaveProperty("impersonator");
    expect(restored).not.toHaveProperty("impSessionId");
    expect(audits).toEqual([
      expect.objectContaining({ action: "impersonate.expired", actorId: ADMIN, subjectId: SUBJECT, tenantId: TENANT }),
    ]);

    const next = await call("GET");
    expect(next.status).toBe(200);
    const sent = upstream.mock.calls[0]?.[1] as RequestInit;
    expect(new Headers(sent.headers).get("x-aivo-user")).toBe(ADMIN);
  });

  // Each path is on the BFF route allowlist, so only the read-only rule can refuse it.
  const WRITES = {
    POST: ["api", "family", "learners", SUBJECT, "brain", "corrections"],
    PUT: ["api", "family", "learner-settings", SUBJECT],
    PATCH: ["api", "family", "learner", "voice", "goals", "g-1"],
    DELETE: ["api", "family", "collaboration", "c-1", "member", "m-1"],
  } as const;
  it.each(Object.keys(WRITES) as Array<keyof typeof WRITES>)("refuses %s while impersonating, before any upstream call", async (method) => {
    jar.set("aivo_session", await impersonationCookie(impToken({ exp: now() + 600, impExp: now() + 600 })));
    const res = await call(method, [...WRITES[method]]);
    expect(res.status).toBe(403);
    expect((await res.json()).error.code).toBe("IMPERSONATION_READ_ONLY");
    expect(upstream).not.toHaveBeenCalled();
  });

  it("mintServiceToken refuses any session whose token carries impersonation claims", async () => {
    const { mintServiceToken } = await import("../../lib/services/auth");
    expect(
      await mintServiceToken({ userId: SUBJECT, role: "parent", tenantId: TENANT, accessToken: impToken({ exp: now() + 60, impExp: now() + 60 }) }),
    ).toBeNull();
  });

  it("an ordinary session with an expired token is still re-minted (allow)", async () => {
    const expired = token({ sub: ADMIN, tenantId: TENANT, role: "DISTRICT_ADMIN", exp: now() - 60 });
    jar.set("aivo_session", await seal({ userId: ADMIN, role: "district_admin", tenantId: TENANT, accessToken: expired }));
    const res = await call("GET");
    expect(res.status).toBe(200);
    const auth = forwardedAuth();
    expect(auth).toMatch(/^Bearer /);
    expect(auth).not.toBe(`Bearer ${expired}`);
    const claims = jose.decodeJwt(auth!.slice(7));
    expect(claims.sub).toBe(ADMIN);
    expect(claims).not.toHaveProperty("imp");
  });

  it("an ordinary session may still write through the BFF (allow)", async () => {
    jar.set("aivo_session", await seal({ userId: ADMIN, role: "district_admin", tenantId: TENANT, accessToken: adminToken() }));
    const res = await call("POST", ["api", "family", "learners", SUBJECT, "brain", "corrections"]);
    expect(res.status).not.toBe(403);
    expect(upstream).toHaveBeenCalled();
  });
});

describe("View As and getActor", () => {
  it("acts as the subject while live, and for nobody once ended", async () => {
    const { getActor } = await import("../core/http");
    jar.set("aivo_session", await impersonationCookie(impToken({ exp: now() + 600, impExp: now() + 600 })));
    expect(await getActor()).toMatchObject({ id: SUBJECT, role: "parent" });
    jar.set("aivo_session", await impersonationCookie(impToken({ exp: now() + 600, impExp: now() - 1 })));
    expect(await getActor()).toBeNull();
  });
});
