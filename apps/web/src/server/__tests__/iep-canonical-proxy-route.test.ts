/**
 * app/api/iep-canonical/[...path]/route.ts — the flag-gated canonical IEP
 * BFF proxy. Drives the REAL route handlers (guard → authorize → flag
 * check → forward), same idiom as learner-profiles-route.test.ts: a mocked
 * `next/headers` cookie jar carrying a real sealed session, and the tenant
 * override loader injected via `__setIepCutoverLoaderForTests` so no live
 * identity-svc or iep-svc is needed.
 */
import { describe, it, expect, beforeAll, afterEach, vi } from "vitest";

let currentCookie: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "aivo_session" ? (currentCookie ? { value: currentCookie } : undefined) : undefined),
  }),
  headers: async () => ({ get: () => null }),
}));

const req = (path: string, init?: RequestInit) => new Request(`http://localhost/api/iep-canonical${path}`, init);
async function json(res: Response) {
  return res.json() as Promise<{ status?: string; error?: { code?: string; message?: string } } | Record<string, unknown>>;
}

let T: string;
beforeAll(async () => {
  const { DEFAULT_TENANT_ID } = await import("../core/rbac");
  T = DEFAULT_TENANT_ID;
  const { sealSession } = await import("../../lib/auth/cookie-crypto");
  // accessToken already present → the proxy forwards it directly, no JWT_PRIVATE_KEY needed.
  currentCookie = await sealSession({ userId: "u-teacher", role: "teacher", tenantId: T, accessToken: "test-access-token" });
});

afterEach(async () => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  const { __setIepCutoverLoaderForTests } = await import("../services/iep/cutover");
  __setIepCutoverLoaderForTests(null);
  delete process.env.IEP_SVC_URL;
});

describe("GET /api/iep-canonical/* — unauthenticated", () => {
  it("401s before ever checking the flag", async () => {
    currentCookie = undefined;
    const { GET } = await import("../../app/api/iep-canonical/[...path]/route");
    const res = await GET(req("/learners/l1/plans"), { params: Promise.resolve({ path: ["learners", "l1", "plans"] }) });
    expect(res.status).toBe(401);
    // Restore for subsequent tests in this file.
    const { sealSession } = await import("../../lib/auth/cookie-crypto");
    currentCookie = await sealSession({ userId: "u-teacher", role: "teacher", tenantId: T, accessToken: "test-access-token" });
  });
});

describe("GET /api/iep-canonical/* — flag-off honest state", () => {
  it("403s with IEP_CANONICAL_NOT_ENABLED, never a silent empty success", async () => {
    const { __setIepCutoverLoaderForTests } = await import("../services/iep/cutover");
    __setIepCutoverLoaderForTests(async () => null); // no override → env default OFF
    process.env.IEP_SVC_URL = "http://iep-svc.internal";

    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    const { GET } = await import("../../app/api/iep-canonical/[...path]/route");
    const res = await GET(req("/learners/l1/plans"), { params: Promise.resolve({ path: ["learners", "l1", "plans"] }) });
    expect(res.status).toBe(403);
    const body = await json(res);
    expect((body as { error?: { code?: string } }).error?.code).toBe("IEP_CANONICAL_NOT_ENABLED");
    // The flag gate must short-circuit BEFORE any upstream call is attempted.
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe("GET /api/iep-canonical/* — 410-aware passthrough once cut over", () => {
  it("relays iep-svc's status and body verbatim, including a 410, never flattened to a 500", async () => {
    const { __setIepCutoverLoaderForTests } = await import("../services/iep/cutover");
    __setIepCutoverLoaderForTests(async (tenantId) => (tenantId === T ? { iepCanonicalCutover: true } : { iepCanonicalCutover: false }));
    process.env.IEP_SVC_URL = "http://iep-svc.internal";

    const upstreamCalls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: unknown) => {
        upstreamCalls.push(String(url));
        return new Response(JSON.stringify({ error: "Gone", detail: "This route has been retired." }), {
          status: 410,
          headers: { "content-type": "application/json" },
        });
      }),
    );

    const { GET } = await import("../../app/api/iep-canonical/[...path]/route");
    const res = await GET(req("/versions/v1"), { params: Promise.resolve({ path: ["versions", "v1"] }) });
    expect(res.status).toBe(410);
    const body = (await res.json()) as { detail?: string };
    expect(body.detail).toBe("This route has been retired.");
    expect(upstreamCalls[0]).toBe("http://iep-svc.internal/api/iep/versions/v1");
  });

  it("forwards the caller's identity — never an anonymous upstream call", async () => {
    const { __setIepCutoverLoaderForTests } = await import("../services/iep/cutover");
    __setIepCutoverLoaderForTests(async () => ({ iepCanonicalCutover: true }));
    process.env.IEP_SVC_URL = "http://iep-svc.internal";

    let capturedAuth: string | null = null;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: unknown, init: unknown) => {
        const headers = (init as RequestInit).headers as Headers;
        capturedAuth = headers.get("authorization");
        return new Response(JSON.stringify([]), { status: 200, headers: { "content-type": "application/json" } });
      }),
    );

    const { GET } = await import("../../app/api/iep-canonical/[...path]/route");
    const res = await GET(req("/learners/l1/plans"), { params: Promise.resolve({ path: ["learners", "l1", "plans"] }) });
    expect(res.status).toBe(200);
    expect(capturedAuth).toBe("Bearer test-access-token");
  });
});

describe("GET /api/iep-canonical/* — bare `learner` role, route-scoped exception", () => {
  it("a learner (no role-default iep:read) is admitted for GET — their own self-service read", async () => {
    currentCookie = await (await import("../../lib/auth/cookie-crypto")).sealSession({
      userId: "kid-1", role: "learner", tenantId: T, accessToken: "test-access-token",
    });
    const { __setIepCutoverLoaderForTests } = await import("../services/iep/cutover");
    __setIepCutoverLoaderForTests(async () => ({ iepCanonicalCutover: true }));
    process.env.IEP_SVC_URL = "http://iep-svc.internal";
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({}), { status: 200, headers: { "content-type": "application/json" } })));

    const { GET } = await import("../../app/api/iep-canonical/[...path]/route");
    const res = await GET(req("/family/kid-1/overview"), { params: Promise.resolve({ path: ["family", "kid-1", "overview"] }) });
    expect(res.status).toBe(200);

    // Restore for subsequent tests.
    currentCookie = await (await import("../../lib/auth/cookie-crypto")).sealSession({
      userId: "u-teacher", role: "teacher", tenantId: T, accessToken: "test-access-token",
    });
  });

  it("the SAME bare learner is STILL denied a write — the exception is GET-only", async () => {
    currentCookie = await (await import("../../lib/auth/cookie-crypto")).sealSession({
      userId: "kid-1", role: "learner", tenantId: T, accessToken: "test-access-token",
    });
    const { __setIepCutoverLoaderForTests } = await import("../services/iep/cutover");
    __setIepCutoverLoaderForTests(async () => ({ iepCanonicalCutover: true }));
    process.env.IEP_SVC_URL = "http://iep-svc.internal";
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    const { POST } = await import("../../app/api/iep-canonical/[...path]/route");
    const res = await POST(req("/observations/o1/assign-goal", { method: "POST", body: "{}" }), {
      params: Promise.resolve({ path: ["observations", "o1", "assign-goal"] }),
    });
    expect(res.status).toBe(403);
    expect(fetchSpy).not.toHaveBeenCalled();

    currentCookie = await (await import("../../lib/auth/cookie-crypto")).sealSession({
      userId: "u-teacher", role: "teacher", tenantId: T, accessToken: "test-access-token",
    });
  });

  it("forwards parent-package hash/receipt headers and always sets Cache-Control: no-store", async () => {
    const { __setIepCutoverLoaderForTests } = await import("../services/iep/cutover");
    __setIepCutoverLoaderForTests(async () => ({ iepCanonicalCutover: true }));
    process.env.IEP_SVC_URL = "http://iep-svc.internal";
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ activeVersion: { contentHash: "abc123" } }), {
            status: 200,
            headers: {
              "content-type": "application/json",
              "x-export-receipt-id": "rcpt-999",
              "x-iep-content-hash": "sha256-deadbeef",
              "cache-control": "public, max-age=3600",
            },
          }),
      ),
    );

    const { GET } = await import("../../app/api/iep-canonical/[...path]/route");
    const res = await GET(req("/learners/l1/export/parent-package"), {
      params: Promise.resolve({ path: ["learners", "l1", "export", "parent-package"] }),
    });
    expect(res.status).toBe(200);
    expect(res.headers.get("x-export-receipt-id")).toBe("rcpt-999");
    expect(res.headers.get("x-iep-content-hash")).toBe("sha256-deadbeef");
    expect(res.headers.get("cache-control")).toBe("no-store");
  });
});
