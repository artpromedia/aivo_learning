/**
 * Mobile E2E #595 (run 36032552911) failed its fixture convergence on
 * "therapist caseload read failed: HTTP 429". The caseload read goes through
 * this app's BFF proxy (app/api/bff/[svc]/[...path]/route.ts, REAL handler),
 * which relayed the 429 but DROPPED its Retry-After and x-ratelimit-* headers,
 * so the caller could only guess how long family-svc's one-minute limiter
 * window had left.
 *
 * Pinned here:
 *   1. a 429 keeps its status and body and relays Retry-After (delta-seconds
 *      and HTTP-date alike), the @fastify/rate-limit x-ratelimit-* / draft-spec
 *      ratelimit-* headers and the upstream x-request-id;
 *   2. an upstream 503 relays Retry-After the same way; the proxy's OWN 503
 *      (service unconfigured) and 502 (unreachable) invent no Retry-After;
 *   3. normal responses are unchanged: the caching contract only, no
 *      rate-limit headers, and never cookies or hop-by-hop headers.
 */
import { describe, it, expect, beforeAll, afterEach, vi } from "vitest";

let currentCookie: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "aivo_session" ? (currentCookie ? { value: currentCookie } : undefined) : undefined),
  }),
  headers: async () => ({ get: () => null }),
}));

const THERAPIST = "0b7e3c1a-5f2d-4c8e-9a1b-3d4e5f6a7b8c";
const TENANT = "3f8b6a1e-9d2c-4a4f-8c1b-2e7d9a5f6b21";

function fakeBearer(sub: string): string {
  const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${b64({ alg: "none", typ: "JWT" })}.${b64({ sub, tenantId: TENANT, role: "THERAPIST", exp: 9_999_999_999 })}.sig`;
}

const CASELOAD = ["api", "family", "therapist", "caseload"];
const req = () => new Request("http://localhost/api/bff/family/api/family/therapist/caseload");
const ctx = (segments: string[]) => ({ params: Promise.resolve({ svc: "family", path: segments }) });

/** The exact body @fastify/rate-limit 10.x sends on a 429. */
const LIMITER_BODY = { statusCode: 429, error: "Too Many Requests", message: "Rate limit exceeded, retry in 1 minute" };

function upstream(status: number, body: unknown, headers: Record<string, string>) {
  return vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } }));
}

beforeAll(async () => {
  const { sealSession } = await import("../../lib/auth/cookie-crypto");
  currentCookie = await sealSession({ userId: THERAPIST, role: "therapist", tenantId: TENANT, accessToken: fakeBearer(THERAPIST) });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  delete process.env.FAMILY_SVC_URL;
});

describe("BFF proxy — the upstream rate-limit contract survives the hop", () => {
  it("relays a 429 with its body, a delta-seconds Retry-After and the limiter headers", async () => {
    process.env.FAMILY_SVC_URL = "http://family-svc.internal";
    vi.stubGlobal(
      "fetch",
      upstream(429, LIMITER_BODY, {
        "retry-after": "45",
        "x-ratelimit-limit": "120",
        "x-ratelimit-remaining": "0",
        "x-ratelimit-reset": "45",
        "x-request-id": "fxc-abc123-7",
        "set-cookie": "upstream_session=leak; Path=/; HttpOnly",
        connection: "keep-alive",
      }),
    );
    const { GET } = await import("../../app/api/bff/[svc]/[...path]/route");

    const res = await GET(req(), ctx(CASELOAD));
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual(LIMITER_BODY);
    expect(res.headers.get("retry-after")).toBe("45");
    expect(res.headers.get("x-ratelimit-limit")).toBe("120");
    expect(res.headers.get("x-ratelimit-remaining")).toBe("0");
    expect(res.headers.get("x-ratelimit-reset")).toBe("45");
    expect(res.headers.get("x-request-id")).toBe("fxc-abc123-7");
    expect(res.headers.get("content-type")).toBe("application/json");
    // Still an allowlist: an upstream cookie or hop-by-hop header never rides along.
    expect(res.headers.get("set-cookie")).toBeNull();
    expect(res.headers.get("connection")).toBeNull();
  });

  it("relays an HTTP-date Retry-After verbatim, and the draft-spec ratelimit-* headers", async () => {
    process.env.FAMILY_SVC_URL = "http://family-svc.internal";
    const date = "Thu, 24 Sep 2026 17:14:49 GMT";
    vi.stubGlobal(
      "fetch",
      upstream(429, LIMITER_BODY, { "retry-after": date, "ratelimit-limit": "120", "ratelimit-remaining": "0", "ratelimit-reset": "38" }),
    );
    const { GET } = await import("../../app/api/bff/[svc]/[...path]/route");

    const res = await GET(req(), ctx(CASELOAD));
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBe(date);
    expect(res.headers.get("ratelimit-limit")).toBe("120");
    expect(res.headers.get("ratelimit-remaining")).toBe("0");
    expect(res.headers.get("ratelimit-reset")).toBe("38");
  });

  it("relays Retry-After on an upstream 503 (maintenance / overload)", async () => {
    process.env.FAMILY_SVC_URL = "http://family-svc.internal";
    vi.stubGlobal("fetch", upstream(503, { error: "unavailable" }, { "retry-after": "30" }));
    const { GET } = await import("../../app/api/bff/[svc]/[...path]/route");

    const res = await GET(req(), ctx(CASELOAD));
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: "unavailable" });
    expect(res.headers.get("retry-after")).toBe("30");
  });

  it("the proxy's own 503 (unconfigured service) and 502 (unreachable) invent no Retry-After", async () => {
    const { GET } = await import("../../app/api/bff/[svc]/[...path]/route");
    const unconfigured = await GET(req(), ctx(CASELOAD));
    expect(unconfigured.status).toBe(503);
    expect(unconfigured.headers.get("retry-after")).toBeNull();

    process.env.FAMILY_SVC_URL = "http://family-svc.internal";
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("fetch failed"); }));
    const unreachable = await GET(req(), ctx(CASELOAD));
    expect(unreachable.status).toBe(502);
    expect(unreachable.headers.get("retry-after")).toBeNull();
  });

  it("leaves normal responses unchanged: caching and x-request-id correlation only, no rate-limit headers", async () => {
    process.env.FAMILY_SVC_URL = "http://family-svc.internal";
    vi.stubGlobal(
      "fetch",
      upstream(200, [{ id: "l-1", name: "Alpha" }], {
        "cache-control": "private, max-age=30",
        etag: 'W/"abc"',
        vary: "authorization",
        "retry-after": "10",
        "x-ratelimit-limit": "120",
        "x-ratelimit-remaining": "117",
        "x-request-id": "fxc-abc123-8",
        "set-cookie": "upstream_session=leak",
      }),
    );
    const { GET } = await import("../../app/api/bff/[svc]/[...path]/route");

    const res = await GET(req(), ctx(CASELOAD));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual([{ id: "l-1", name: "Alpha" }]);
    expect(res.headers.get("cache-control")).toBe("private, max-age=30");
    expect(res.headers.get("etag")).toBe('W/"abc"');
    expect(res.headers.get("vary")).toBe("authorization");
    expect(res.headers.get("x-request-id")).toBe("fxc-abc123-8");
    for (const h of ["retry-after", "x-ratelimit-limit", "x-ratelimit-remaining", "set-cookie"]) {
      expect(res.headers.get(h), h).toBeNull();
    }
  });

  it("does not relay rate-limit headers on other error statuses (e.g. a 403 policy denial)", async () => {
    process.env.FAMILY_SVC_URL = "http://family-svc.internal";
    vi.stubGlobal("fetch", upstream(403, { error: "Access denied", code: "policy.denied_no_grant" }, { "x-ratelimit-remaining": "3", "retry-after": "5" }));
    const { GET } = await import("../../app/api/bff/[svc]/[...path]/route");

    const res = await GET(req(), ctx(CASELOAD));
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "Access denied", code: "policy.denied_no_grant" });
    expect(res.headers.get("retry-after")).toBeNull();
    expect(res.headers.get("x-ratelimit-remaining")).toBeNull();
  });
});
