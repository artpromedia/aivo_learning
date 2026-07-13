/**
 * End-to-end wiring tests for the /admin/settings data layer
 * (check-admin-e2e-wiring gate): getAdminSettings / setAdminMfaRequired /
 * getAdminSystemHealth / getAdminTenant.
 *
 * These drive the REAL Next BFF proxy handler (app/api/bff/[svc]/[...path])
 * with a mocked signed session cookie — the same harness as
 * compliance-console-routes.test.ts — and a STATEFUL in-memory admin-svc
 * stand-in upstream that enforces the same authorization semantics as the
 * real service (401 with no identity, 403 for non-platform roles, 400 on
 * schema violations). They prove:
 *
 *   - deny-by-default authZ surfaces as a typed error envelope (never a
 *     fabricated success) — 401 unauth, 403 org-scoped admin;
 *   - input validation errors (400) surface as typed errors;
 *   - the happy path is a real persisted round-trip: a confirmed MFA-policy
 *     write is reflected by the next settings read;
 *   - system health adapts the live aggregate (including per-source
 *     degradation) and the tenant record maps the admin-svc tenant route;
 *   - the client builds the exact upstream admin-svc paths (no mangling).
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from "vitest";
import type { Role } from "@/lib/contracts/types";
import * as api from "@/lib/api";

let currentCookie: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (_name: string) => (currentCookie ? { value: currentCookie } : undefined) }),
  headers: async () => ({ get: (_name: string) => null }),
}));

async function signIn(userId: string, role: Role): Promise<void> {
  const { sealSession } = await import("../../lib/auth/cookie-crypto");
  currentCookie = await sealSession({ userId, role, tenantId: "tenant-demo" });
}
function signOut(): void { currentCookie = undefined; }

const ORIGIN = "http://localhost";
const UPSTREAM = "http://admin-svc.test";

/** Durable state of the admin-svc stand-in (persists across requests). */
const store = { adminMfaRequired: true, auditLogging: true, scheduledExports: false };
/** Every request the stand-in served — used to pin exact upstream paths. */
const upstreamCalls: Array<{ method: string; path: string }> = [];

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/**
 * In-memory admin-svc. The real service authorizes from the verified JWT's
 * role claim; the test BFF mints no token (no JWT_PRIVATE_KEY), so the
 * stand-in reads the BFF's session-derived identity headers instead — same
 * decision, same status codes as requirePlatformAdmin / requirePermission.
 */
async function adminSvcStandIn(url: string, init?: RequestInit): Promise<Response> {
  const headers = new Headers(init?.headers as HeadersInit | undefined);
  const method = (init?.method ?? "GET").toUpperCase();
  const path = url.slice(UPSTREAM.length).split("?")[0];
  upstreamCalls.push({ method, path });

  if (!headers.get("x-aivo-user")) return json(401, { error: "missing_bearer_token" });
  if (headers.get("x-aivo-active-role") !== "platform_admin") {
    return json(403, { error: "forbidden", required_permission: "platform:read" });
  }

  if (method === "GET" && path === "/api/admin-svc/settings/platform") {
    return json(200, {
      adminMfaRequired: store.adminMfaRequired !== false,
      auditLogging: store.auditLogging !== false,
      scheduledExports: store.scheduledExports === true,
    });
  }

  if (method === "POST" && path === "/api/admin-svc/settings/admin-mfa-required") {
    const raw = init?.body;
    const text = typeof raw === "string" ? raw : new TextDecoder().decode(raw as ArrayBuffer);
    const body = JSON.parse(text || "{}") as { enabled?: unknown };
    // Mirrors the Fastify body schema: `enabled` is required and boolean.
    if (typeof body.enabled !== "boolean") {
      return json(400, { error: "body must have required property 'enabled'" });
    }
    store.adminMfaRequired = body.enabled;
    return json(200, { enabled: body.enabled });
  }

  if (method === "GET" && path === "/api/admin-svc/platform/system-health") {
    return json(200, {
      tenantCounts: { district: 2, school: 5, family: 40, unknown: 0 },
      tenantsTotal: 47,
      usersTotal: 310,
      learnersTotal: 122,
      lessonRunsTotal: 900,
      lessonRunsCompleted: 750,
      aiRequests24h: 64,
      aiModelsActive24h: 3,
      aiAvgLatencyMs24h: 420,
      aiEstimatedCostUsd24h: 1.73,
      degraded: true,
      issues: [{ source: "ai_usage", error: 'relation "ai_usage_log" does not exist' }],
    });
  }

  const tenantMatch = path.match(/^\/api\/admin-svc\/tenants\/([^/]+)$/);
  if (method === "GET" && tenantMatch) {
    const id = decodeURIComponent(tenantMatch[1]);
    if (id !== "tenant-demo") return json(404, { error: "Tenant not found" });
    return json(200, {
      id: "tenant-demo",
      name: "Demo Unified School District",
      type: "B2B_DISTRICT",
      status: "active",
      createdAt: "2025-09-01T00:00:00.000Z",
      users: [],
      learners: [],
      userCount: 18,
      learnerCount: 122,
    });
  }

  return json(404, { error: "not_found" });
}

beforeAll(() => {
  process.env.ADMIN_SVC_URL = UPSTREAM;
  // Route the client's /api/bff/admin/** fetches through the REAL Next BFF
  // proxy handler; the handler's own upstream fetch lands on the stand-in.
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: unknown, init?: RequestInit) => {
      const url = String(input);
      if (url.startsWith(UPSTREAM + "/")) return adminSvcStandIn(url, init);
      if (url.startsWith("/api/bff/") || url.startsWith(`${ORIGIN}/api/bff/`)) {
        const route = await import("../../app/api/bff/[svc]/[...path]/route");
        const abs = url.startsWith("http") ? url : ORIGIN + url;
        const segments = abs.split("/api/bff/")[1].split("?")[0].split("/").filter(Boolean);
        const ctx = { params: Promise.resolve({ svc: segments[0], path: segments.slice(1) }) };
        const req = new Request(abs, init);
        const method = (init?.method ?? "GET").toUpperCase();
        return method === "GET" ? route.GET(req, ctx) : route.POST(req, ctx);
      }
      throw new Error(`unexpected fetch: ${url}`);
    }),
  );
});

afterAll(() => {
  vi.unstubAllGlobals();
  delete process.env.ADMIN_SVC_URL;
});

beforeEach(() => {
  upstreamCalls.length = 0;
});

describe("admin settings load (GET /api/admin-svc/settings/platform)", () => {
  it("401 unauthenticated → typed error, never fabricated settings", async () => {
    signOut();
    const r = await api.getAdminSettings();
    expect(r.status).toBe("error");
    expect(r.error?.code).toBe("SVC_401");
    expect(r.data).toBeUndefined();
  });

  it("403 org-scoped admin → typed error the client can render as platform-managed", async () => {
    await signIn("ppl-okafor", "district_admin");
    const r = await api.getAdminSettings();
    expect(r.status).toBe("error");
    expect(r.error?.code).toBe("SVC_403");
    expect(r.data).toBeUndefined();
  });

  it("200 platform operator → durable policy values through the real BFF path", async () => {
    await signIn("ops-root", "platform_admin");
    const r = await api.getAdminSettings();
    expect(r.status).toBe("success");
    expect(r.data).toEqual({ adminMfaRequired: true, auditLogging: true, scheduledExports: false });
    // The exact upstream admin-svc route was hit — no path mangling.
    expect(upstreamCalls).toContainEqual({ method: "GET", path: "/api/admin-svc/settings/platform" });
  });
});

describe("admin MFA policy write (POST /api/admin-svc/settings/admin-mfa-required)", () => {
  it("401 unauthenticated → typed error and no state change", async () => {
    signOut();
    const before = store.adminMfaRequired;
    const r = await api.setAdminMfaRequired(false);
    expect(r.status).toBe("error");
    expect(r.error?.code).toBe("SVC_401");
    expect(store.adminMfaRequired).toBe(before);
  });

  it("403 org-scoped admin → write refused, policy untouched", async () => {
    await signIn("ppl-okafor", "district_admin");
    const before = store.adminMfaRequired;
    const r = await api.setAdminMfaRequired(false);
    expect(r.status).toBe("error");
    expect(r.error?.code).toBe("SVC_403");
    expect(store.adminMfaRequired).toBe(before);
  });

  it("400 schema violation (missing boolean) → typed validation error", async () => {
    await signIn("ops-root", "platform_admin");
    const r = await api.setAdminMfaRequired(undefined as unknown as boolean);
    expect(r.status).toBe("error");
    expect(r.error?.code).toBe("SVC_400");
  });

  it("happy path: confirmed write persists and the next settings read reflects it", async () => {
    await signIn("ops-root", "platform_admin");
    const w = await api.setAdminMfaRequired(false);
    expect(w.status).toBe("success");
    expect(w.data).toEqual({ enabled: false });
    expect(upstreamCalls).toContainEqual({ method: "POST", path: "/api/admin-svc/settings/admin-mfa-required" });

    const r = await api.getAdminSettings();
    expect(r.status).toBe("success");
    expect(r.data?.adminMfaRequired).toBe(false);

    // Restore for other blocks and prove the round-trip both ways.
    const back = await api.setAdminMfaRequired(true);
    expect(back.status).toBe("success");
    const r2 = await api.getAdminSettings();
    expect(r2.data?.adminMfaRequired).toBe(true);
  });
});

describe("platform system health (GET /api/admin-svc/platform/system-health)", () => {
  it("403 for an org-scoped admin", async () => {
    await signIn("ppl-hana", "school_admin");
    const r = await api.getAdminSystemHealth();
    expect(r.status).toBe("error");
    expect(r.error?.code).toBe("SVC_403");
  });

  it("adapts the live aggregate into per-domain rows, flagging the degraded source", async () => {
    await signIn("ops-root", "platform_admin");
    const r = await api.getAdminSystemHealth();
    expect(r.status).toBe("success");
    expect(r.data).toHaveLength(5);
    expect(upstreamCalls).toContainEqual({ method: "GET", path: "/api/admin-svc/platform/system-health" });

    const byName = new Map(r.data!.map((s) => [s.name, s]));
    expect(byName.get("Tenants")).toMatchObject({ tone: "ok", status: "Operational", detail: "47 total" });
    expect(byName.get("Learners")).toMatchObject({ tone: "ok", detail: "122 records" });
    expect(byName.get("Learning sessions")).toMatchObject({ detail: "750/900 completed" });
    // The named broken source degrades ONLY its own row.
    expect(byName.get("AI usage")).toMatchObject({ tone: "warn", status: "Degraded" });
  });
});

describe("tenant record (GET /api/admin-svc/tenants/:id)", () => {
  it("403 for an org-scoped admin — the backend owns tenant:read", async () => {
    await signIn("ppl-okafor", "district_admin");
    const r = await api.getAdminTenant("tenant-demo");
    expect(r.status).toBe("error");
    expect(r.error?.code).toBe("SVC_403");
  });

  it("404 unknown tenant id → typed error", async () => {
    await signIn("ops-root", "platform_admin");
    const r = await api.getAdminTenant("no-such-tenant");
    expect(r.status).toBe("error");
    expect(r.error?.code).toBe("SVC_404");
  });

  it("maps the admin-svc tenant payload into the settings card record", async () => {
    await signIn("ops-root", "platform_admin");
    const r = await api.getAdminTenant("tenant-demo");
    expect(r.status).toBe("success");
    expect(r.data).toEqual({
      id: "tenant-demo",
      name: "Demo Unified School District",
      type: "B2B_DISTRICT",
      status: "active",
      createdAt: "2025-09-01T00:00:00.000Z",
      userCount: 18,
      learnerCount: 122,
    });
    expect(upstreamCalls).toContainEqual({ method: "GET", path: "/api/admin-svc/tenants/tenant-demo" });
  });
});
