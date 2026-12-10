/**
 * Server-side source transport — error classification, bounded retry, and
 * correlation (2026-08 /admin outage repair, P0-D), plus the consumer half
 * of the DistrictOverview response contract (P0-E).
 *
 * The outage's web-side defect: admin-svc 404'd (district routes
 * unregistered) and the transport reported a generic retryable
 * "unavailable" — indistinguishable from a network outage, invisible to
 * triage, and invitation to useless retries. These tests pin the full
 * classification taxonomy, the retry doctrine (never on 401/403/404/typed
 * feature-disable; at most ONE bounded retry for transient classes), and
 * the correlation contract (request id + customer-safe support reference on
 * every failure).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/services/auth", () => ({
  mintServiceToken: vi.fn(async () => null),
}));

import { readService, failedSource } from "../server";
import { readDistrictSources } from "../district";
import { readSchoolSources } from "../school";
import { canonicalDistrictSummary } from "../overview-validation";
import { buildSchoolViewModel } from "../../school-builders";
import { reviewWindows } from "../../review-windows";
import type { SessionData } from "@/lib/auth/session";

/** Unexpired unsigned JWT — the transport only reads `exp` before sending. */
function freshJwt(): string {
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${b64({ alg: "none" })}.${b64({ exp: Math.floor(Date.now() / 1000) + 3600 })}.sig`;
}

const session = { accessToken: freshJwt() } as unknown as SessionData;

/** No-delay sleep injected so retry tests run instantly; calls recorded. */
let sleeps: number[] = [];
const instantSleep = async (ms: number) => {
  sleeps.push(ms);
};
const OPTS = { sleep: instantSleep };

function jsonResponse(body: unknown, init: { status?: number; headers?: Record<string, string> } = {}) {
  return new Response(JSON.stringify(body), {
    status: init.status ?? 200,
    headers: { "content-type": "application/json", ...(init.headers ?? {}) },
  });
}

beforeEach(() => {
  process.env.ADMIN_SVC_URL = "http://admin-svc.test:3000";
  sleeps = [];
});

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.ADMIN_SVC_URL;
});

describe("readService — classification", () => {
  it("service_url_unset → not_configured, not retryable, no fetch", async () => {
    delete process.env.ADMIN_SVC_URL;
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const res = await readService("admin", "/x", session, OPTS);
    expect(res).toMatchObject({
      kind: "failed",
      state: "not_configured",
      reasonCode: "service_url_unset",
      retryable: false,
    });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it.each([401, 403] as const)("%s → permission_limited http_%s, ONE attempt", async (status) => {
    const fetchSpy = vi.fn(async () => jsonResponse({ error: "nope" }, { status }));
    vi.stubGlobal("fetch", fetchSpy);
    const res = await readService("admin", "/x", session, OPTS);
    expect(res).toMatchObject({
      kind: "failed",
      state: "permission_limited",
      reasonCode: `http_${status}`,
      retryable: false,
    });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("404 → capability_missing / not_configured, NOT generically retryable, ONE attempt", async () => {
    // THE outage regression: a 404 from an unregistered capability was
    // classified as retryable `unavailable http_404` — a generic outage.
    const fetchSpy = vi.fn(async () => jsonResponse({ message: "Route not found" }, { status: 404 }));
    vi.stubGlobal("fetch", fetchSpy);
    const res = await readService("admin", "/x", session, OPTS);
    expect(res).toMatchObject({
      kind: "failed",
      state: "not_configured",
      reasonCode: "capability_missing",
      retryable: false,
    });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    if (res.kind === "failed") {
      expect(res.status).toBe(404);
      expect(res.requestId).toBeTruthy();
      expect(res.supportReference).toMatch(/^AIVO-[0-9A-F]{8}$/);
    }
  });

  it("typed 503 feature_disabled → not_configured, not retryable, ONE attempt", async () => {
    const fetchSpy = vi.fn(async () =>
      jsonResponse(
        {
          error: "feature_disabled",
          code: "feature_disabled",
          capability: "district_enterprise",
          retryable: false,
          requestId: "req-upstream",
        },
        { status: 503 },
      ),
    );
    vi.stubGlobal("fetch", fetchSpy);
    const res = await readService("admin", "/x", session, OPTS);
    expect(res).toMatchObject({
      kind: "failed",
      state: "not_configured",
      reasonCode: "feature_disabled",
      retryable: false,
    });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("plain 503 → upstream_5xx, retried ONCE, success on second attempt wins", async () => {
    const fetchSpy = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ err: "boom" }, { status: 503 }))
      .mockResolvedValueOnce(jsonResponse({ fine: true }));
    vi.stubGlobal("fetch", fetchSpy);
    const res = await readService<{ fine: boolean }>("admin", "/x", session, OPTS);
    expect(res.kind).toBe("ok");
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(sleeps.length).toBe(1); // backoff happened between attempts
  });

  it("persistent 502 → at most ONE server-side retry (2 attempts total)", async () => {
    const fetchSpy = vi.fn(async () => jsonResponse({ err: "bad gateway" }, { status: 502 }));
    vi.stubGlobal("fetch", fetchSpy);
    const res = await readService("admin", "/x", session, OPTS);
    expect(res).toMatchObject({
      kind: "failed",
      state: "unavailable",
      reasonCode: "upstream_5xx",
      retryable: true,
    });
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  it("500 → upstream_5xx but NOT retryable (only 502/503/504 retry)", async () => {
    const fetchSpy = vi.fn(async () => jsonResponse({ err: "boom" }, { status: 500 }));
    vi.stubGlobal("fetch", fetchSpy);
    const res = await readService("admin", "/x", session, OPTS);
    expect(res).toMatchObject({
      kind: "failed",
      state: "unavailable",
      reasonCode: "upstream_5xx",
      retryable: false,
    });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("429 with Retry-After honors the hint on its single retry", async () => {
    const fetchSpy = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ err: "slow down" }, { status: 429, headers: { "retry-after": "1" } }))
      .mockResolvedValueOnce(jsonResponse({ fine: true }));
    vi.stubGlobal("fetch", fetchSpy);
    const res = await readService("admin", "/x", session, OPTS);
    expect(res.kind).toBe("ok");
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(sleeps[0]).toBeGreaterThanOrEqual(1000);
  });

  it("429 whose Retry-After exceeds the budget does NOT retry", async () => {
    const fetchSpy = vi.fn(async () =>
      jsonResponse({ err: "slow down" }, { status: 429, headers: { "retry-after": "3600" } }),
    );
    vi.stubGlobal("fetch", fetchSpy);
    const res = await readService("admin", "/x", session, OPTS);
    expect(res).toMatchObject({ kind: "failed", reasonCode: "upstream_429", retryable: true });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("ECONNREFUSED → connection_refused, retryable, retried once", async () => {
    const err = new TypeError("fetch failed");
    (err as Error & { cause?: unknown }).cause = { code: "ECONNREFUSED" };
    const fetchSpy = vi.fn(async () => {
      throw err;
    });
    vi.stubGlobal("fetch", fetchSpy);
    const res = await readService("admin", "/x", session, OPTS);
    expect(res).toMatchObject({
      kind: "failed",
      state: "unavailable",
      reasonCode: "connection_refused",
      retryable: true,
    });
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  it("ENOTFOUND → dns_failure", async () => {
    const err = new TypeError("fetch failed");
    (err as Error & { cause?: unknown }).cause = { code: "ENOTFOUND" };
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(err)));
    const res = await readService("admin", "/x", session, OPTS);
    expect(res).toMatchObject({ kind: "failed", reasonCode: "dns_failure", retryable: true });
  });

  it("attempt timeout → timeout, retryable", async () => {
    const err = new Error("The operation was aborted due to timeout");
    err.name = "TimeoutError";
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(err)));
    const res = await readService("admin", "/x", session, OPTS);
    expect(res).toMatchObject({ kind: "failed", reasonCode: "timeout", retryable: true });
  });

  it("caller abort → request_aborted, NOT retried", async () => {
    const err = new Error("aborted");
    err.name = "AbortError";
    const fetchSpy = vi.fn(async () => Promise.reject(err));
    vi.stubGlobal("fetch", fetchSpy);
    const res = await readService("admin", "/x", session, OPTS);
    expect(res).toMatchObject({ kind: "failed", reasonCode: "request_aborted", retryable: false });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("2xx with a non-JSON content type → invalid_content_type, not retryable", async () => {
    const fetchSpy = vi.fn(
      async () => new Response("<html>gateway splash</html>", { status: 200, headers: { "content-type": "text/html" } }),
    );
    vi.stubGlobal("fetch", fetchSpy);
    const res = await readService("admin", "/x", session, OPTS);
    expect(res).toMatchObject({ kind: "failed", reasonCode: "invalid_content_type", retryable: false });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("2xx with unparseable JSON → invalid_json, not retryable", async () => {
    const fetchSpy = vi.fn(
      async () => new Response("{nope", { status: 200, headers: { "content-type": "application/json" } }),
    );
    vi.stubGlobal("fetch", fetchSpy);
    const res = await readService("admin", "/x", session, OPTS);
    expect(res).toMatchObject({ kind: "failed", reasonCode: "invalid_json", retryable: false });
  });
});

describe("readService — correlation & hygiene", () => {
  it("sends x-request-id + traceparent + bearer auth; ok result carries ids and duration", async () => {
    let seenHeaders: Record<string, string> = {};
    const fetchSpy = vi.fn(async (_url: string, init?: RequestInit) => {
      seenHeaders = Object.fromEntries(
        Object.entries((init?.headers ?? {}) as Record<string, string>).map(([k, v]) => [k.toLowerCase(), v]),
      );
      return jsonResponse({ ok: true });
    });
    vi.stubGlobal("fetch", fetchSpy);
    const res = await readService<{ ok: boolean }>("admin", "/x", session, OPTS);
    expect(res.kind).toBe("ok");
    expect(seenHeaders["x-request-id"]).toMatch(/[0-9a-f-]{16,}/);
    expect(seenHeaders["traceparent"]).toMatch(/^00-[0-9a-f]{32}-[0-9a-f]{16}-01$/);
    expect(seenHeaders["authorization"]).toMatch(/^Bearer /);
    if (res.kind === "ok") {
      expect(res.requestId).toBe(seenHeaders["x-request-id"]);
      expect(typeof res.durationMs).toBe("number");
      expect(res.status).toBe(200);
    }
  });

  it("both attempts of one read share ONE request id (one root incident identity)", async () => {
    const ids: string[] = [];
    const fetchSpy = vi.fn(async (_url: string, init?: RequestInit) => {
      const h = (init?.headers ?? {}) as Record<string, string>;
      ids.push(h["x-request-id"] ?? h["X-Request-Id"] ?? "");
      return jsonResponse({ e: 1 }, { status: 503 });
    });
    vi.stubGlobal("fetch", fetchSpy);
    await readService("admin", "/x", session, OPTS);
    expect(ids).toHaveLength(2);
    expect(ids[0]).toBe(ids[1]);
    expect(ids[0]).toBeTruthy();
  });

  it("failure results never contain the bearer token", async () => {
    const fetchSpy = vi.fn(async () => jsonResponse({ err: 1 }, { status: 500 }));
    vi.stubGlobal("fetch", fetchSpy);
    const res = await readService("admin", "/x", session, OPTS);
    expect(JSON.stringify(res)).not.toContain(session.accessToken as string);
  });
});

describe("failedSource projection", () => {
  it("carries class, retryability, requestId and supportReference onto the card result", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({}, { status: 404 })));
    const read = await readService("admin", "/x", session, OPTS);
    expect(read.kind).toBe("failed");
    if (read.kind !== "failed") return;
    const card = failedSource(read, { source: "admin-svc · test", readAt: "2026-08-24T00:00:00.000Z" });
    // Deployment-defect classes present as an outage on the card (failure-
    // model redesign); the machine class + non-retryability are preserved.
    expect(card).toMatchObject({
      state: "unavailable",
      data: null,
      reasonCode: "capability_missing",
      retryable: false,
    });
    expect(card.requestId).toBe(read.requestId);
    expect(card.supportReference).toMatch(/^AIVO-[0-9A-F]{8}$/);
  });
});

// ---------------------------------------------------------------------------
// Consumer contract (P0-E): the district source reader validates the
// admin-svc payload BEFORE projection.
// ---------------------------------------------------------------------------

const VALID_OVERVIEW = {
  districtId: "d1",
  districtName: "Unified District",
  orgKind: "district",
  seatLimit: null,
  generatedAt: "2026-08-24T00:00:00.000Z",
  windowDays: 7,
  sources: {
    organizationSummary: { state: "ok", readAt: "2026-08-24T00:00:00.000Z" },
    schools: { state: "ok", readAt: "2026-08-24T00:00:00.000Z" },
    learners: { state: "empty", readAt: "2026-08-24T00:00:00.000Z" },
  },
  schools: { total: 3, delta30d: 1 },
  learners: { total: 0, delta30d: 0 },
  pilots: null,
  compliance: {
    state: "not_configured",
    score: null,
    calculationVersion: "district-evidence-v1",
    controlModel: ["c1"],
    includedControls: [],
    excludedControls: [],
    weights: {},
    missingEvidence: ["c1"],
    reasonCode: "evidence_model_not_configured",
    remediationPath: "/admin/district/settings",
  },
  setupSignals: null,
  trend: [],
  trendDays: null,
  hasTrend: false,
  observedTrendDays: 0,
  learnersBySchool: null,
  spedSummary: null,
  recentActivity: null,
  schoolsNotRostered: null,
};

describe("readDistrictSources — response contract validation (consumer)", () => {
  it("valid payload projects per-source envelopes normally", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse(VALID_OVERVIEW)));
    const bag = await readDistrictSources(session, "d1", ["organizationSummary", "schools", "learners"], "7d");
    expect(bag.organizationSummary?.state).toBe("ok");
    expect(bag.schools?.state).toBe("ok");
    expect(bag.learners?.state).toBe("empty");
  });

  it("contract mismatch is classified as contract_mismatch — never a generic outage — and is visible in telemetry", async () => {
    // A breaking shape change: sources missing entirely + windowDays retyped.
    const broken = { districtId: "d1", windowDays: "seven" };
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse(broken)));
    const bag = await readDistrictSources(session, "d1", ["organizationSummary", "schools"], "7d");
    for (const key of ["organizationSummary", "schools"] as const) {
      const card = bag[key]!;
      expect(card.state).toBe("unavailable");
      expect(card.reasonCode).toBe("contract_mismatch");
      expect(card.retryable).toBe(false);
      expect(card.requestId).toBeTruthy();
      expect(card.supportReference).toMatch(/^AIVO-[0-9A-F]{8}$/);
    }
    // Release gate 9: the mismatch surfaces in telemetry as ITSELF.
    const { exportMetrics } = await import("@aivo/observability");
    expect(exportMetrics()).toMatch(/admin_source_contract_mismatch_total\{svc="admin"\} [1-9]/);
  });

  it("typed 503 feature_disabled degrades every overview-backed source as a NON-RETRYABLE outage", async () => {
    // Failure-model redesign: a deployment-level disable is an operational
    // incident to the customer (state unavailable, one banner, support
    // reference), never a per-card "set up needed" — while reasonCode keeps
    // the machine truth and retryability stays firmly off.
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        jsonResponse(
          { error: "feature_disabled", code: "feature_disabled", capability: "district_enterprise", retryable: false },
          { status: 503 },
        ),
      ),
    );
    const bag = await readDistrictSources(session, "d1", ["organizationSummary", "schools"], "7d");
    for (const key of ["organizationSummary", "schools"] as const) {
      expect(bag[key]!.state).toBe("unavailable");
      expect(bag[key]!.reasonCode).toBe("feature_disabled");
      expect(bag[key]!.retryable).toBe(false);
    }
  });
});

describe("overview scope and independent source validation", () => {
  const campus = { ...session, tenantId: "d1", schoolId: "a", availableSchoolIds: ["a", "b"] };
  const readAt = "2026-12-10T10:00:00.000Z";
  const ok = { state: "ok", readAt };
  const school = {
    schoolId: "b",
    sources: { staff: ok, learners: ok, classes: ok },
    counts: { learners: 9, teachers: 3, classes: 2 },
    newLearners30d: 1,
    supportBreakdown: [],
    newClasses30d: 0,
  };
  const respond = (value: unknown) => vi.stubGlobal("fetch", vi.fn(async () => jsonResponse(value)));

  it("rejects an otherwise valid district response for another tenant", async () => {
    respond(VALID_OVERVIEW);
    const bag = await readDistrictSources(session, "d2", ["schools"]);
    expect(bag.schools).toMatchObject({ state: "unavailable", reasonCode: "contract_mismatch", data: null });
  });

  it("makes no request for an unassigned campus", async () => {
    const send = vi.fn();
    vi.stubGlobal("fetch", send);
    expect(await readSchoolSources(campus, "outside", ["staff"], "school")).toEqual({});
    expect(send).not.toHaveBeenCalled();
  });

  it.each([null, {}, school])("rejects incomplete and cross-campus overview responses", async (value) => {
    respond(value);
    const bag = await readSchoolSources(campus, "a", ["staff"], "school");
    expect(bag.staff).toMatchObject({ state: "unavailable", reasonCode: "contract_mismatch", data: null });
    expect(bag.staff?.supportReference).toMatch(/^AIVO-[0-9A-F]{8}$/);
    expect(bag.learners).toBeUndefined();
  });

  it("accepts service-resolved legacy campus aliases only when the session has no campus claim", async () => {
    respond(school);
    const bag = await readSchoolSources({ ...session, tenantId: "d1" }, "d1", ["staff"], "school");
    expect(bag.staff?.data?.total).toBe(3);
  });

  it("isolates malformed counts, keeps a genuine zero and discards permission-limited data", async () => {
    respond({
      ...school,
      counts: { learners: "0", teachers: 0, classes: 21 },
      sources: { learners: ok, staff: { state: "empty", readAt }, classes: { state: "permission_limited", readAt } },
    });
    const bag = await readSchoolSources(campus, "b", ["learners", "staff", "classes"], "school");
    expect(bag.learners).toMatchObject({ state: "unavailable", data: null });
    expect(bag.staff).toMatchObject({ state: "empty", data: { total: 0 } });
    expect(bag.classes).toMatchObject({ state: "permission_limited", data: null });
  });

  it("keeps a verified snapshot timestamp and rejects stale values without one", async () => {
    const snapshotAt = "2026-12-09T10:00:00.000Z";
    respond({ ...school, sources: { staff: { ...ok, state: "stale", snapshotAt }, learners: { ...ok, state: "stale" } } });
    const bag = await readSchoolSources(campus, "b", ["staff", "learners"], "school");
    expect(bag.staff).toMatchObject({ state: "stale", snapshotAt, data: { total: 3 } });
    expect(bag.learners).toMatchObject({ state: "unavailable", data: null });
  });

  it("passes through authorized review windows and withholds them under suppression", async () => {
    const review = {
      ...school,
      sources: { schoolIep: ok },
      activeIepGoals: 0,
      upcomingIepReviews: [],
      iepWindows: { activeIeps: 4, reviewsOverdue: 1, reviewsDue7: 0, reviewsDue30: 2, reviewsDue120: 2, windowDays: 120 },
    };
    respond(review);
    const bag = await readSchoolSources(campus, "b", ["schoolIep"], "school");
    const view = buildSchoolViewModel(bag, {
      tenantId: "d1", schoolId: "b", orgKind: "district", kind: "school", displayName: null,
    });
    expect(view.kpis.find((k) => k.id === "iep-reviews")?.reviewWindows).toEqual({
      overdue: 1, due30: 2, reviewMethod: "schoolIep",
    });
    expect(reviewWindows(null, 12, "districtIep.canonical")).toEqual({});
    expect(reviewWindows(0, -1, "districtIep")).toEqual({});
  });

  it("validates the canonical suppression contract without inventing a count for a missing window", () => {
    const response = {
      districtId: "d1", byLifecycle: {}, overdueAnnualReviews: { count: null },
      reviewsDueIn30Days: { count: 15 }, unsignedActiveVersions: { count: 0 },
    };
    expect(canonicalDistrictSummary.safeParse(response).success).toBe(true);
    for (const overdueAnnualReviews of [undefined, { count: 1 }, { count: -1 }]) {
      expect(canonicalDistrictSummary.safeParse({ ...response, overdueAnnualReviews }).success).toBe(false);
    }
  });
});
