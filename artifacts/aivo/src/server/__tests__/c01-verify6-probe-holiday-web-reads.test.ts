/**
 * Audit A01 / slice C01 — verification round 3 probe (this run's verify-3).
 *
 * Fix round 5 (C01-fix-3.md) moved the three holiday-plan reads onto the
 * canonical HOLIDAY_PLAN_READ decision with the uniform `{ error, code }`
 * denial. The prompt asks for "the actual web/BFF reads used by the
 * restricted adult": the parent holiday surface reads them through
 * `lib/api/holiday.ts` (`listHolidayPlans` / `getHolidayPlan` /
 * `getHolidayEligibility` → `viaService` → the real BFF proxy). No suite
 * pinned that the new holiday denial survives that path, so this one does:
 *
 *   1. the real BFF proxy handler forwards the caller's OWN bearer and relays
 *      a holiday-plan denial verbatim (no plan field, no fabricated success)
 *      and a permitted read-only list as-is;
 *   2. the client data layer keeps the policy reason on `error.details.policy`
 *      for every holiday read — an expired / revoked grant is authoritative,
 *      and even `policy.denied_no_grant` is an ERROR here (the holiday module
 *      has no setup-tolerant empty degrade, so a denial can never render as
 *      "no plans yet"); a permitted reader receives the plan with
 *      `readOnly: true`.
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
const PLAN = "1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f";
const CAREGIVER = "7c1c2c50-2b4e-4b7e-9a7e-0d2a1f5b9c11";
const TENANT = "3f8b6a1e-9d2c-4a4f-8c1b-2e7d9a5f6b21";

function fakeBearer(sub: string): string {
  const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${b64({ alg: "none", typ: "JWT" })}.${b64({ sub, tenantId: TENANT, role: "CAREGIVER", exp: 9_999_999_999 })}.sig`;
}
const CAREGIVER_BEARER = fakeBearer(CAREGIVER);

const DENIED = (code: string) =>
  new Response(JSON.stringify({ error: "Access denied", code }), { status: 403, headers: { "content-type": "application/json" } });
const OK = (body: unknown) =>
  new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });

const PLAN_LIST = { learnerId: LEARNER, readOnly: true, plans: [{ id: PLAN, status: "ACTIVE", version: 1, breakId: null, startDate: "2026-12-21", endDate: "2026-12-31", totalMinutes: 30, supersedesPlanId: null, createdAt: "2026-09-01T00:00:00.000Z" }] };
const PLAN_STRINGS = ["2026-12-21", "plans", "readOnly", "rationale", "preferences", "days"];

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

describe("C01 verify 6 — the holiday-plan reads a restricted adult makes through the web", () => {
  it("BFF proxy: forwards the caller's own bearer and relays the holiday denial verbatim; a permitted list passes as-is", async () => {
    process.env.FAMILY_SVC_URL = "http://family-svc.internal";
    const seen: Array<{ url: string; authorization: string | null }> = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: unknown, init?: RequestInit) => {
        const url = String(input);
        const authorization = new Headers(init?.headers as HeadersInit | undefined).get("authorization");
        seen.push({ url, authorization });
        if (authorization !== `Bearer ${CAREGIVER_BEARER}`) return DENIED("policy.denied_no_grant");
        if (url.endsWith(`/api/family/learners/${LEARNER}/holiday-plans/${PLAN}`)) return DENIED("policy.denied_status_expired");
        if (url.endsWith(`/api/family/learners/${LEARNER}/holiday-plans/eligibility`)) return DENIED("policy.denied_status_revoked");
        if (url.endsWith(`/api/family/learners/${LEARNER}/holiday-plans`)) return OK(PLAN_LIST);
        return new Response("not found", { status: 404 });
      }),
    );
    const { GET } = await import("../../app/api/bff/[svc]/[...path]/route");

    const detail = await GET(req(`/api/family/learners/${LEARNER}/holiday-plans/${PLAN}`), ctx(["api", "family", "learners", LEARNER, "holiday-plans", PLAN]));
    expect(detail.status).toBe(403);
    const detailBody = (await detail.json()) as Record<string, unknown>;
    expect(detailBody).toEqual({ error: "Access denied", code: "policy.denied_status_expired" });
    for (const k of PLAN_STRINGS) expect(detailBody).not.toHaveProperty(k);
    expect(seen[0].url).toBe(`http://family-svc.internal/api/family/learners/${LEARNER}/holiday-plans/${PLAN}`);
    expect(seen[0].authorization).toBe(`Bearer ${CAREGIVER_BEARER}`);

    const eligibility = await GET(req(`/api/family/learners/${LEARNER}/holiday-plans/eligibility`), ctx(["api", "family", "learners", LEARNER, "holiday-plans", "eligibility"]));
    expect(eligibility.status).toBe(403);
    expect(await eligibility.json()).toEqual({ error: "Access denied", code: "policy.denied_status_revoked" });

    const list = await GET(req(`/api/family/learners/${LEARNER}/holiday-plans`), ctx(["api", "family", "learners", LEARNER, "holiday-plans"]));
    expect(list.status).toBe(200);
    expect(await list.json()).toEqual(PLAN_LIST);
  });

  it("client: every holiday read carries the policy reason — an ended grant is an authoritative denial, never a success", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: unknown) => {
        const p = String(input);
        if (p.endsWith(`/api/bff/family/api/family/learners/${LEARNER}/holiday-plans`)) return DENIED("policy.denied_status_expired");
        if (p.endsWith(`/api/bff/family/api/family/learners/${LEARNER}/holiday-plans/${PLAN}`)) return DENIED("policy.denied_status_revoked");
        if (p.endsWith(`/api/bff/family/api/family/learners/${LEARNER}/holiday-plans/eligibility`)) return DENIED("policy.denied_status_expired");
        return new Response("nope", { status: 404 });
      }),
    );
    const holiday = await import("../../lib/api/holiday");
    const results = [
      ["listHolidayPlans", await holiday.listHolidayPlans(LEARNER), "policy.denied_status_expired"],
      ["getHolidayPlan", await holiday.getHolidayPlan(LEARNER, PLAN), "policy.denied_status_revoked"],
      ["getHolidayEligibility", await holiday.getHolidayEligibility(LEARNER), "policy.denied_status_expired"],
    ] as const;
    for (const [label, res, code] of results) {
      expect(res.status, label).toBe("error");
      if (res.status !== "error" || !res.error) throw new Error(`${label}: unreachable`);
      expect(res.error.code, label).toBe("SVC_403");
      expect(res.error.details?.policy, label).toBe(code);
      expect(res.error.message, label).toBe("Access denied");
      expect(isAuthoritativePolicyDenial(res), label).toBe(true);
      expect(res).not.toHaveProperty("data");
    }
  });

  it("client: a no-grant denial is still an error on the holiday reads (no empty-plan degrade), and a permitted reader gets the read-only plan", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: unknown) => {
        const p = String(input);
        if (p.endsWith(`/api/bff/family/api/family/learners/${LEARNER}/holiday-plans/eligibility`)) return DENIED("policy.denied_no_grant");
        if (p.endsWith(`/api/bff/family/api/family/learners/${LEARNER}/holiday-plans`)) return OK(PLAN_LIST);
        return new Response("nope", { status: 404 });
      }),
    );
    const holiday = await import("../../lib/api/holiday");
    const denied = await holiday.getHolidayEligibility(LEARNER);
    expect(denied.status).toBe("error");
    if (denied.status !== "error" || !denied.error) throw new Error("unreachable");
    expect(denied.error.code).toBe("SVC_403");
    expect(denied.error.details?.policy).toBe("policy.denied_no_grant");
    // "no relationship" is not an authoritative ended-grant state, but it is
    // not a success either — the surface must not render "no plans yet".
    expect(isAuthoritativePolicyDenial(denied)).toBe(false);
    expect(denied).not.toHaveProperty("data");

    const list = await holiday.listHolidayPlans(LEARNER);
    expect(list.status).toBe("success");
    if (list.status !== "success" || !list.data) throw new Error("unreachable");
    expect(list.data.readOnly).toBe(true);
    expect(list.data.plans.map((p) => p.id)).toEqual([PLAN]);
  });
});
