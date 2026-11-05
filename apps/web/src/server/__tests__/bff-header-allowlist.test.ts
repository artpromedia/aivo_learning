/**
 * Red team 4 Nov 2026, P1 #4: the BFF forwards only an allowlist of client
 * headers. On the old proxy every client header except hop-by-hop ones was
 * copied, so a browser could hand a service its own `x-tenant-id`,
 * `x-internal-service`, `x-service-token`, `x-forwarded-for` or `x-aivo-*`
 * values, and the web's own session cookie rode along to every service.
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

const PATH = ["api", "family", "therapist", "caseload"];

beforeAll(async () => {
  process.env.COOKIE_SECRET = "test-cookie-secret-not-a-placeholder-32chars";
  const { sealSession } = await import("../../lib/auth/cookie-crypto");
  currentCookie = await sealSession({ userId: USER, role: "therapist", tenantId: TENANT, accessToken: fakeBearer(USER) });
});

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.FAMILY_SVC_URL;
  delete process.env.IDENTITY_SVC_URL;
});

async function forwardedHeaders(svc: string, path: string[], clientHeaders: Record<string, string>): Promise<Headers> {
  let seen: Headers | null = null;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: string, init?: RequestInit) => {
      seen = new Headers(init?.headers);
      return new Response("{}", { status: 200, headers: { "content-type": "application/json" } });
    }),
  );
  const { GET } = await import("../../app/api/bff/[svc]/[...path]/route");
  await GET(new Request(`http://localhost/api/bff/${svc}/${path.join("/")}`, { headers: clientHeaders }), {
    params: Promise.resolve({ svc, path }),
  });
  return seen!;
}

describe("BFF header allowlist", () => {
  it("drops client-sent tenant, service-identity and x-aivo-* headers", async () => {
    process.env.FAMILY_SVC_URL = "http://family-svc.internal";
    const h = await forwardedHeaders("family", PATH, {
      "x-tenant-id": "00000000-0000-4000-8000-0000000000ff",
      "x-internal-service": "billing-svc",
      "x-service-token": "guess",
      "x-internal-key": "guess",
      "x-aivo-audience": "admin-svc",
      "x-aivo-user": "someone-else",
      "x-aivo-cf-access-email": "ops@aivolearning.com",
      accept: "application/json",
      "x-request-id": "req-1",
    });
    expect(h.get("x-tenant-id")).toBeNull();
    expect(h.get("x-internal-service")).toBeNull();
    expect(h.get("x-service-token")).toBeNull();
    expect(h.get("x-internal-key")).toBeNull();
    expect(h.get("x-aivo-audience")).toBeNull();
    expect(h.get("x-aivo-cf-access-email")).toBeNull();
    // Set by the BFF from the verified session, never the client's value.
    expect(h.get("x-aivo-user")).toBe(USER);
    // Ordinary headers survive.
    expect(h.get("accept")).toBe("application/json");
    expect(h.get("x-request-id")).toBe("req-1");
  });

  it("forwards one edge-attributed x-forwarded-for hop, not the client's chain", async () => {
    process.env.FAMILY_SVC_URL = "http://family-svc.internal";
    const h = await forwardedHeaders("family", PATH, {
      "x-forwarded-for": "1.2.3.4, 10.0.0.9",
      "x-real-ip": "1.2.3.4",
      "x-forwarded-host": "evil.example",
    });
    expect(h.get("x-forwarded-for")).toBe("10.0.0.9");
    expect(h.get("x-real-ip")).toBeNull();
    expect(h.get("x-forwarded-host")).toBeNull();
  });

  it("never forwards the web session cookie; identity gets only its refresh cookie", async () => {
    process.env.FAMILY_SVC_URL = "http://family-svc.internal";
    const fam = await forwardedHeaders("family", PATH, { cookie: `aivo_session=${currentCookie}; refreshToken=r1` });
    expect(fam.get("cookie")).toBeNull();

    process.env.IDENTITY_SVC_URL = "http://identity-svc.internal";
    const id = await forwardedHeaders("identity", ["health"], { cookie: `aivo_session=${currentCookie}; refreshToken=r1; other=x` });
    expect(id.get("cookie")).toBe("refreshToken=r1");
  });
});
