/**
 * Red team 4 Nov 2026, P1 #4: the BFF forwards only an allowlist of client
 * headers (lib/services/bff-headers.ts). The old proxy copied every client
 * header except hop-by-hop ones, so a browser could hand a service its own
 * `x-tenant-id`, `x-internal-service`, `x-service-token`, `x-forwarded-for`
 * or `x-aivo-*` values, and the web's session cookie (and any `access_token`
 * cookie, which @aivo/enterprise-core reads as a bearer) rode along to every
 * service. Every deny below reached the upstream before the change.
 *
 * Synthetic ids and tokens only.
 */
import { describe, it, expect, beforeAll, afterEach, vi } from "vitest";

let currentCookie: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "aivo_session" ? (currentCookie ? { value: currentCookie } : undefined) : undefined),
    set: () => {},
    delete: () => {},
  }),
  headers: async () => ({ get: () => null }),
}));

const TENANT = "3f8b6a1e-9d2c-4a4f-8c1b-2e7d9a5f6b21";
const USER = "0b7e3c1a-5f2d-4c8e-9a1b-3d4e5f6a7b8c";

function fakeBearer(sub: string): string {
  const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${b64({ alg: "none", typ: "JWT" })}.${b64({ sub, tenantId: TENANT, role: "THERAPIST", exp: 9_999_999_999 })}.sig`;
}

const CASELOAD = ["api", "family", "therapist", "caseload"];
let sealedSession = "";

beforeAll(async () => {
  const { sealSession } = await import("../../lib/auth/cookie-crypto");
  sealedSession = await sealSession({ userId: USER, role: "therapist", tenantId: TENANT, accessToken: fakeBearer(USER) });
  currentCookie = sealedSession;
});

afterEach(() => {
  currentCookie = sealedSession;
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

async function forwarded(
  svc: string,
  path: string[],
  clientHeaders: Record<string, string>,
  method: "GET" | "POST" = "GET",
): Promise<{ headers: Headers | null; status: number }> {
  let seen: Headers | null = null;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: string, init?: RequestInit) => {
      seen = new Headers(init?.headers);
      return new Response("{}", { status: 200, headers: { "content-type": "application/json" } });
    }),
  );
  const route = await import("../../app/api/bff/[svc]/[...path]/route");
  const handler = method === "GET" ? route.GET : route.POST;
  const res = await handler(
    new Request(`http://localhost/api/bff/${svc}/${path.join("/")}`, {
      method,
      headers: clientHeaders,
      ...(method === "POST" ? { body: "{}" } : {}),
    }),
    { params: Promise.resolve({ svc, path }) },
  );
  return { headers: seen, status: res.status };
}

describe("BFF client header allowlist", () => {
  it("drops client-sent tenant, service-identity, actor and x-aivo-* identity headers", async () => {
    vi.stubEnv("FAMILY_SVC_URL", "http://family-svc.internal");
    const { headers: h } = await forwarded("family", CASELOAD, {
      "x-tenant-id": "00000000-0000-4000-8000-0000000000ff",
      "x-internal-service": "billing-svc",
      "x-service-token": "guess",
      "x-internal-key": "guess",
      "x-internal-auth": "guess",
      "x-actor-id": "00000000-0000-4000-8000-0000000000aa",
      "x-actor-role": "PLATFORM_ADMIN",
      "x-test-actor-role": "PLATFORM_ADMIN",
      "x-aivo-audience": "admin-svc",
      "x-aivo-user": "someone-else",
      "x-aivo-active-role": "district_admin",
      "x-aivo-learner-authorization": "Bearer stolen",
      "x-aivo-cf-access-email": "ops@aivo.test",
      "x-fixture-auth": "not-a-fixture-route",
    });
    expect(h).not.toBeNull();
    for (const name of [
      "x-tenant-id",
      "x-internal-service",
      "x-service-token",
      "x-internal-key",
      "x-internal-auth",
      "x-actor-id",
      "x-actor-role",
      "x-test-actor-role",
      "x-aivo-audience",
      "x-aivo-learner-authorization",
      "x-aivo-cf-access-email",
      "x-fixture-auth",
    ]) {
      expect(h!.get(name), name).toBeNull();
    }
    // Set by the BFF from the verified session, never the client's value.
    expect(h!.get("x-aivo-user")).toBe(USER);
    expect(h!.get("x-aivo-active-role")).toBe("therapist");
    expect(h!.get("authorization")).toBe(`Bearer ${fakeBearer(USER)}`);
  });

  it("forwards the headers first-party clients send and services read", async () => {
    vi.stubEnv("FAMILY_SVC_URL", "http://family-svc.internal");
    const sent = {
      accept: "application/json",
      "accept-language": "es-US",
      "content-type": "application/json",
      "if-match": 'W/"7"',
      "if-none-match": '"etag-1"',
      range: "bytes=0-99",
      "idempotency-key": "idem-1",
      "x-idempotency-key": "idem-2",
      "x-request-id": "req-1",
      "x-correlation-id": "corr-1",
      "x-step-up-token": "step-up-1",
      "x-support-reason": "ticket-42",
      "x-aivo-client": "native",
      "x-aivo-device-id": "device-1",
      "x-aivo-queued-at": "2026-11-04T10:00:00.000Z",
      "user-agent": "AivoTest/1.0",
    };
    const { headers: h } = await forwarded("family", CASELOAD, sent);
    for (const [name, value] of Object.entries(sent)) expect(h!.get(name), name).toBe(value);
  });

  it("forwards one edge-attributed x-forwarded-for hop, never the client's chain or other forwarding headers", async () => {
    vi.stubEnv("FAMILY_SVC_URL", "http://family-svc.internal");
    const { headers: h } = await forwarded("family", CASELOAD, {
      "x-forwarded-for": "1.2.3.4, 10.0.0.9",
      "x-real-ip": "1.2.3.4",
      "x-forwarded-host": "evil.example",
      "x-forwarded-proto": "http",
      forwarded: "for=1.2.3.4",
    });
    expect(h!.get("x-forwarded-for")).toBe("10.0.0.9");
    expect(h!.get("x-real-ip")).toBeNull();
    expect(h!.get("x-forwarded-host")).toBeNull();
    expect(h!.get("x-forwarded-proto")).toBeNull();
    expect(h!.get("forwarded")).toBeNull();
    // No ingress hop at all → no invented address.
    const bare = await forwarded("family", CASELOAD, {});
    expect(bare.headers!.get("x-forwarded-for")).toBeNull();
  });

  it("never forwards the web session or an access_token cookie; identity gets only its refresh cookie", async () => {
    vi.stubEnv("FAMILY_SVC_URL", "http://family-svc.internal");
    const fam = await forwarded("family", CASELOAD, { cookie: `aivo_session=${sealedSession}; access_token=forged; refreshToken=r1` });
    expect(fam.headers!.get("cookie")).toBeNull();

    vi.stubEnv("IDENTITY_SVC_URL", "http://identity-svc.internal");
    const id = await forwarded(
      "identity",
      ["api", "auth", "refresh"],
      { cookie: `aivo_session=${sealedSession}; refreshToken=r1; access_token=forged` },
      "POST",
    );
    expect(id.status).toBe(200);
    expect(id.headers!.get("cookie")).toBe("refreshToken=r1");
  });

  it("an unauthenticated caller's own authorization header is stripped, not forwarded", async () => {
    currentCookie = undefined;
    vi.stubEnv("FAMILY_SVC_URL", "http://family-svc.internal");
    const { headers: h } = await forwarded("family", CASELOAD, { authorization: "Bearer not-a-real-token", "x-aivo-user": USER });
    expect(h!.get("authorization")).toBeNull();
    expect(h!.get("x-aivo-user")).toBeNull();
  });

  it("forwards x-fixture-auth only to a fixture route the BFF's own fixture gate admitted", async () => {
    vi.stubEnv("IDENTITY_SVC_URL", "http://identity-svc.internal");
    vi.stubEnv("FIXTURE_AUTH_TOKEN", "fixture-token-for-tests");
    vi.stubEnv("WEB_TEST_MODE", "1");
    vi.stubEnv("AIVO_DEPLOY_ENV", "staging");
    const seed = ["api", "__test__", "seed-parent"];
    const ok = await forwarded("identity", seed, { "x-fixture-auth": "fixture-token-for-tests" }, "POST");
    expect(ok.status).toBe(200);
    expect(ok.headers!.get("x-fixture-auth")).toBe("fixture-token-for-tests");

    // Wrong token: the fixture gate refuses before any upstream call.
    const wrong = await forwarded("identity", seed, { "x-fixture-auth": "nope" }, "POST");
    expect(wrong.status).toBe(404);
    expect(wrong.headers).toBeNull();

    // Production refuses fixture routes outright.
    vi.stubEnv("AIVO_DEPLOY_ENV", "production");
    const prod = await forwarded("identity", seed, { "x-fixture-auth": "fixture-token-for-tests" }, "POST");
    expect(prod.status).toBe(404);
    expect(prod.headers).toBeNull();
  });

  it("forwards the JWT role claim in x-aivo-active-role when web maps sponsor admins to district_admin", async () => {
    vi.stubEnv("FAMILY_SVC_URL", "http://family-svc.internal");
    const { sealSession } = await import("../../lib/auth/cookie-crypto");
    const headerB64 = Buffer.from(JSON.stringify({ alg: "RS256", typ: "JWT" })).toString("base64url");
    const payloadB64 = Buffer.from(
      JSON.stringify({ sub: USER, role: "NONPROFIT_ADMIN", exp: Math.floor(Date.now() / 1000) + 3600 }),
    ).toString("base64url");
    const nonprofitJwt = `${headerB64}.${payloadB64}.sig`;
    currentCookie = await sealSession({
      userId: USER,
      role: "district_admin",
      tenantId: "00000000-0000-4000-8000-000000000099",
      accessToken: nonprofitJwt,
    });
    const { headers: h } = await forwarded("family", ["api", "family", "sponsor", "facilitators"], {});
    expect(h).not.toBeNull();
    expect(h!.get("x-aivo-active-role")).toBe("nonprofit_admin");
    expect(h!.get("authorization")).toBe(`Bearer ${nonprofitJwt}`);
  });
});
