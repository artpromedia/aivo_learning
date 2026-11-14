/**
 * Audit A01 / slice C01 — the web reads a RESTRICTED adult (a caregiver whose
 * grant lacks a policy) actually makes, end to end through this app:
 *
 *   caregiver UI → api.getLearner / api.listReports / api.listSessions
 *     → /api/bff/family/<path> (app/api/bff/[svc]/[...path]/route.ts, REAL handler)
 *       → family-svc /api/family/learners/:id/{detail,reports,sessions}
 *
 * family-svc now answers a per-action policy decision: 403 + { error, code }
 * with a stable `policy.*` reason, or the MINIMUM payload the action covers
 * (functioning level / IEP flag absent without the clinical / IEP policy).
 * This suite drives the real BFF proxy handler against a stubbed family-svc
 * and the real client transport/adapters, and pins that the contract is
 * carried through unchanged:
 *
 *   1. the proxy forwards the caller's OWN identity (the session bearer) —
 *      the identity family-svc decides on — and relays the 403 body verbatim:
 *      no learner field, no fabricated success;
 *   2. the client keeps the policy reason (`error.details.policy`) and does
 *      NOT flatten an authoritative denial (expired / revoked / sensitivity)
 *      into an empty "success", while `policy.denied_no_grant` keeps the
 *      setup-tolerant empty degrade;
 *   3. a minimum detail payload adapts with the withheld fields MARKED, never
 *      invented as facts about the learner.
 */
import { describe, it, expect, beforeAll, afterEach, vi } from "vitest";
import { isAuthoritativePolicyDenial } from "@/lib/api/policy-denial";

let currentCookie: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "aivo_session" ? (currentCookie ? { value: currentCookie } : undefined) : undefined),
  }),
  headers: async () => ({ get: () => null }),
}));

const LEARNER = "e50facc4-06d4-4837-9d45-4c6862310ded";
const CAREGIVER = "7c1c2c50-2b4e-4b7e-9a7e-0d2a1f5b9c11";
const TENANT = "3f8b6a1e-9d2c-4a4f-8c1b-2e7d9a5f6b21";

/** An unsigned-but-well-formed JWT with a far-future exp so the proxy forwards it verbatim (isJwtExpired → false). */
function fakeBearer(sub: string): string {
  const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${b64({ alg: "none", typ: "JWT" })}.${b64({ sub, tenantId: TENANT, role: "CAREGIVER", exp: 9_999_999_999 })}.sig`;
}
const CAREGIVER_BEARER = fakeBearer(CAREGIVER);

const DENIED = (code: string) =>
  new Response(JSON.stringify({ error: "Access denied", code }), { status: 403, headers: { "content-type": "application/json" } });
const OK = (body: unknown) =>
  new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });

/** The stub family-svc: what the policy layer answers this restricted caregiver. */
function familySvcStub(seen: Array<{ url: string; authorization: string | null; user: string | null }>) {
  return vi.fn(async (input: unknown, init?: RequestInit) => {
    const url = String(input);
    const headers = new Headers(init?.headers as HeadersInit | undefined);
    const authorization = headers.get("authorization");
    seen.push({ url, authorization, user: headers.get("x-aivo-user") });
    if (authorization !== `Bearer ${CAREGIVER_BEARER}`) return DENIED("policy.denied_no_grant");
    if (url.endsWith(`/api/family/learners/${LEARNER}/detail`)) return DENIED("policy.denied_sensitivity");
    if (url.endsWith(`/api/family/learners/${LEARNER}/reports`)) return DENIED("policy.denied_status_expired");
    if (url.endsWith(`/api/family/learners/${LEARNER}/sessions`)) return OK([{ id: "s1", learnerId: LEARNER, title: "Mathematics session", kind: "ai_lesson" }]);
    if (url.endsWith(`/api/family/learners/${LEARNER}/activity`)) return DENIED("policy.denied_no_grant");
    return new Response("not found", { status: 404 });
  });
}

const req = (path: string) => new Request(`http://localhost/api/bff/family${path}`);
const ctx = (segments: string[]) => ({ params: Promise.resolve({ svc: "family", path: segments }) });

beforeAll(async () => {
  const { sealSession } = await import("../../lib/auth/cookie-crypto");
  currentCookie = await sealSession({ userId: CAREGIVER, role: "caregiver", tenantId: TENANT, accessToken: CAREGIVER_BEARER });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  delete process.env.FAMILY_SVC_URL;
});

describe("BFF proxy — restricted caregiver's family-svc reads", () => {
  it("forwards the caller's own identity and relays the per-action denial verbatim (detail: clinical sensitivity)", async () => {
    process.env.FAMILY_SVC_URL = "http://family-svc.internal";
    const seen: Array<{ url: string; authorization: string | null; user: string | null }> = [];
    vi.stubGlobal("fetch", familySvcStub(seen));
    const { GET } = await import("../../app/api/bff/[svc]/[...path]/route");

    const res = await GET(req(`/api/family/learners/${LEARNER}/detail`), ctx(["api", "family", "learners", LEARNER, "detail"]));
    expect(res.status).toBe(403);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body).toEqual({ error: "Access denied", code: "policy.denied_sensitivity" });
    for (const k of ["firstName", "lastName", "functioningLevel", "hasIep", "status", "data"]) expect(body).not.toHaveProperty(k);

    expect(seen).toHaveLength(1);
    expect(seen[0].url).toBe(`http://family-svc.internal/api/family/learners/${LEARNER}/detail`);
    // The identity family-svc decides on is the caller's own session token —
    // the proxy never substitutes a broader service identity for a read.
    expect(seen[0].authorization).toBe(`Bearer ${CAREGIVER_BEARER}`);
    expect(seen[0].user).toBe(CAREGIVER);
  });

  it("relays an expired-grant denial on /reports and a policy-allowed /sessions read as-is", async () => {
    process.env.FAMILY_SVC_URL = "http://family-svc.internal";
    const seen: Array<{ url: string; authorization: string | null; user: string | null }> = [];
    vi.stubGlobal("fetch", familySvcStub(seen));
    const { GET } = await import("../../app/api/bff/[svc]/[...path]/route");

    const reports = await GET(req(`/api/family/learners/${LEARNER}/reports`), ctx(["api", "family", "learners", LEARNER, "reports"]));
    expect(reports.status).toBe(403);
    expect(await reports.json()).toEqual({ error: "Access denied", code: "policy.denied_status_expired" });

    const sessions = await GET(req(`/api/family/learners/${LEARNER}/sessions`), ctx(["api", "family", "learners", LEARNER, "sessions"]));
    expect(sessions.status).toBe(200);
    expect(await sessions.json()).toEqual([{ id: "s1", learnerId: LEARNER, title: "Mathematics session", kind: "ai_lesson" }]);
  });

  it("never forwards an unverified client bearer (the policy must see a real identity or none)", async () => {
    process.env.FAMILY_SVC_URL = "http://family-svc.internal";
    currentCookie = undefined; // no session cookie → the proxy strips a bearer it cannot verify
    const seen: Array<{ url: string; authorization: string | null; user: string | null }> = [];
    vi.stubGlobal("fetch", familySvcStub(seen));
    const { GET } = await import("../../app/api/bff/[svc]/[...path]/route");
    try {
      const res = await GET(
        new Request(`http://localhost/api/bff/family/api/family/learners/${LEARNER}/detail`, { headers: { authorization: "Bearer forged.token.value" } }),
        ctx(["api", "family", "learners", LEARNER, "detail"]),
      );
      expect(seen[0].authorization).toBeNull();
      expect(res.status).toBe(403);
      expect(await res.json()).toEqual({ error: "Access denied", code: "policy.denied_no_grant" });
    } finally {
      const { sealSession } = await import("../../lib/auth/cookie-crypto");
      currentCookie = await sealSession({ userId: CAREGIVER, role: "caregiver", tenantId: TENANT, accessToken: CAREGIVER_BEARER });
    }
  });
});

describe("client data layer — the policy contract reaches the caller", () => {
  /** Stub the BFF as the browser sees it: relative /api/bff/family/* URLs. */
  function bffStub(answer: (path: string) => Response) {
    return vi.fn(async (input: unknown) => answer(String(input)));
  }

  it("listReports: an authoritative denial (expired) is an error carrying the policy reason, not an empty success", async () => {
    vi.stubGlobal("fetch", bffStub((p) => (p.endsWith(`/api/bff/family/api/family/learners/${LEARNER}/reports`) ? DENIED("policy.denied_status_expired") : new Response("nope", { status: 404 }))));
    const api = await import("../../lib/api/index");
    const res = await api.listReports(LEARNER);
    expect(res.status).toBe("error");
    if (res.status !== "error" || !res.error) throw new Error("unreachable");
    expect(res.error.code).toBe("SVC_403");
    expect(res.error.details?.policy).toBe("policy.denied_status_expired");
    expect(res.error.message).toBe("Access denied");
    expect(isAuthoritativePolicyDenial(res)).toBe(true);
  });

  it("listSessions: a no-grant denial keeps the setup-tolerant empty degrade (no relationship yet is not a lost grant)", async () => {
    vi.stubGlobal("fetch", bffStub(() => DENIED("policy.denied_no_grant")));
    const api = await import("../../lib/api/index");
    const res = await api.listSessions(LEARNER);
    expect(res).toEqual({ status: "success", data: [] });
  });

  it("listSessions strict (an older page): the same denial is an error, never an empty page that reads as the end of the list", async () => {
    vi.stubGlobal("fetch", bffStub(() => DENIED("policy.denied_no_grant")));
    const api = await import("../../lib/api/index");
    const res = await api.listSessions(LEARNER, { limit: 21, before: "2026-10-01T15:00:00.000Z", beforeId: LEARNER }, { strict: true });
    expect(res.status).toBe("error");
  });

  it("getActivityFeed: a sensitivity denial surfaces with its reason", async () => {
    vi.stubGlobal("fetch", bffStub(() => DENIED("policy.denied_sensitivity")));
    const api = await import("../../lib/api/index");
    const res = await api.getActivityFeed(LEARNER);
    expect(res.status).toBe("error");
    if (res.status !== "error" || !res.error) throw new Error("unreachable");
    expect(res.error.details?.policy).toBe("policy.denied_sensitivity");
  });

  it("getLearner: a minimum detail payload marks withheld fields instead of inventing them", async () => {
    vi.stubGlobal(
      "fetch",
      bffStub((p) =>
        p.endsWith(`/api/bff/family/api/family/learners/${LEARNER}/detail`)
          ? OK({ id: LEARNER, firstName: "Policy", lastName: "Kid", age: 10, gradeBand: "Grade 4", status: "active", streakDays: 3, guardianIds: ["p1"] })
          : new Response("nope", { status: 404 }),
      ),
    );
    const api = await import("../../lib/api/index");
    const res = await api.getLearner(LEARNER);
    expect(res.status).toBe("success");
    if (res.status !== "success") throw new Error("unreachable");
    expect(res.data).toMatchObject({ id: LEARNER, firstName: "Policy", lastName: "Kid", gradeBand: "Grade 4", streakDays: 3 });
    expect(res.data?.withheld).toEqual(["functioningLevel", "hasIep"]);
    // Safe-unknown fallbacks, flagged as withheld — never a claim about the learner.
    expect(res.data?.functioningLevel).toBe(2);
    expect(res.data?.hasIep).toBe(false);
  });

  it("getLearner: a full payload (owner / clinical scope) has nothing withheld", async () => {
    vi.stubGlobal(
      "fetch",
      bffStub(() => OK({ id: LEARNER, firstName: "Policy", lastName: "Kid", age: 10, gradeBand: "Grade 4", functioningLevel: 3, status: "active", streakDays: 3, hasIep: true, guardianIds: ["p1"] })),
    );
    const api = await import("../../lib/api/index");
    const res = await api.getLearner(LEARNER);
    expect(res.status).toBe("success");
    if (res.status !== "success") throw new Error("unreachable");
    expect(res.data?.withheld).toBeUndefined();
    expect(res.data?.functioningLevel).toBe(3);
    expect(res.data?.hasIep).toBe(true);
  });
});
