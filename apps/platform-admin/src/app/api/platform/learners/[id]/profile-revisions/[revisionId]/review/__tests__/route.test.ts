import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { POST } from "../route";
import { readPlatformSession } from "@/lib/auth/session";
import { can } from "@/lib/auth/rbac";
import { emitPlatformAudit } from "@/lib/auth/audit";
import { isJwtExpired, mintPlatformServiceToken } from "@/lib/auth/mint";

vi.mock("@/lib/auth/session", () => ({ readPlatformSession: vi.fn(async () => ({ userId: "op", role: "platform_super_admin", assuranceLevel: "mfa", tenantId: null, accessToken: "token" })) }));
vi.mock("@/lib/auth/claims", () => ({ validatePlatformClaims: vi.fn(() => ({ ok: true })) }));
vi.mock("@/lib/auth/rbac", () => ({ actorFromSession: vi.fn(() => ({})), can: vi.fn(() => true), Permission: { LearnerProfileReview: "learner:profile_review" } }));
vi.mock("@/lib/auth/audit", () => ({ buildHighRiskAuditEvent: vi.fn((value) => value), emitPlatformAudit: vi.fn(async () => {}) }));
vi.mock("@/lib/auth/mint", () => ({ isJwtExpired: vi.fn(() => false), mintPlatformServiceToken: vi.fn() }));
vi.mock("@/lib/platform-api/service-registry", () => ({ serviceBaseUrl: vi.fn(() => "http://assessment") }));
vi.mock("@/lib/env", () => ({ SESSION: { audience: "test", issuer: "test" } }));
afterEach(() => { vi.clearAllMocks(); vi.unstubAllGlobals(); });

const UPSTREAM = "http://assessment/api/assessments/learner/learner-1/profile/revisions/rev-2/review";
const STEP_UP_CHALLENGE = { error: "step_up_required", code: "step_up_required", scope: "config:update", operation: "learner.profile_review" };
const params = { params: Promise.resolve({ id: "learner-1", revisionId: "rev-2" }) };
const request = (
  body: unknown = { action: "approve", note: "  Evidence is consistent  " },
  headers: Record<string, string> = { "x-support-reason": encodeURIComponent("Family request"), "x-step-up-token": "grant" },
) =>
  new NextRequest("http://localhost/api/platform/learners/learner-1/profile-revisions/rev-2/review", {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

function upstream(response: Response) {
  const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => response.clone());
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("step-up-gated learner profile revision review route", () => {
  it("forwards the step-up grant, reason and trimmed note, and audits the approved revision", async () => {
    const fetchMock = upstream(Response.json({ revision: { id: "rev-2", profileVersion: 2, revisionReason: "evidence_synthesis", reviewStatus: "approved", createdAt: "2026-11-01T10:00:00.000Z", reviewedAt: "2026-11-02T10:00:00.000Z", reviewNote: "internal" } }));
    const response = await POST(request(), params);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store, private");
    expect(await response.json()).toEqual({ revision: { id: "rev-2", profileVersion: 2, revisionReason: "evidence_synthesis", reviewStatus: "approved", createdAt: "2026-11-01T10:00:00.000Z", reviewedAt: "2026-11-02T10:00:00.000Z" } });

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe(UPSTREAM);
    expect(init?.method).toBe("POST");
    const headers = init?.headers as Record<string, string>;
    expect(headers["x-step-up-token"]).toBe("grant");
    expect(headers["x-support-reason"]).toBe(encodeURIComponent("Family request"));
    expect(headers.authorization).toBe("Bearer token");
    expect(JSON.parse(String(init?.body))).toEqual({ action: "approve", note: "Evidence is consistent" });
    expect(emitPlatformAudit).toHaveBeenCalledWith(expect.objectContaining({
      action: "learner.profile_revision.approve",
      targetResource: "learner:learner-1/profile_revision:rev-2",
      result: "ok",
      afterState: { reviewStatus: "approved", profileVersion: 2 },
    }));
  });

  it("validates the session, permission, action, note, reason and step-up before calling upstream", async () => {
    const fetchMock = upstream(Response.json({}));
    vi.mocked(readPlatformSession).mockResolvedValueOnce(null);
    expect((await POST(request(), params)).status).toBe(401);

    vi.mocked(can).mockReturnValueOnce(false);
    const forbidden = await POST(request(), params);
    expect(forbidden.status).toBe(403);
    expect(await forbidden.json()).toEqual({ error: "FORBIDDEN" });

    const badAction = await POST(request({ action: "promote", note: "x" }), params);
    expect(badAction.status).toBe(400);
    expect(await badAction.json()).toEqual({ error: "INVALID_ACTION" });

    const noNote = await POST(request({ action: "reject", note: "   " }), params);
    expect(noNote.status).toBe(400);
    expect(await noNote.json()).toEqual({ error: "NOTE_REQUIRED" });

    const longNote = await POST(request({ action: "reject", note: "x".repeat(2001) }), params);
    expect(await longNote.json()).toEqual({ error: "NOTE_REQUIRED" });

    const noReason = await POST(request(undefined, { "x-step-up-token": "grant" }), params);
    expect(noReason.status).toBe(400);
    expect(await noReason.json()).toEqual({ error: "SUPPORT_REASON_REQUIRED" });

    const noGrant = await POST(request(undefined, { "x-support-reason": "Family request" }), params);
    expect(noGrant.status).toBe(401);
    expect(await noGrant.json()).toEqual(STEP_UP_CHALLENGE);

    expect(fetchMock).not.toHaveBeenCalled();
    expect(emitPlatformAudit).toHaveBeenCalledTimes(6);
  });

  it("asks for a fresh grant when assessment-svc refuses or detects a replayed one", async () => {
    for (const code of ["STEP_UP_REQUIRED", "STEP_UP_REPLAYED"]) {
      upstream(Response.json({ error: "Step-up required", code, scope: "config:update" }, { status: 401 }));
      const response = await POST(request(), params);
      expect(response.status).toBe(401);
      expect(await response.json()).toEqual(STEP_UP_CHALLENGE);
    }
    expect(emitPlatformAudit).toHaveBeenCalledWith(expect.objectContaining({ result: "blocked" }));
  });

  it("maps upstream outcomes to stable codes", async () => {
    upstream(Response.json({ error: "already_reviewed", reviewStatus: "approved" }, { status: 409 }));
    const stale = await POST(request(), params);
    expect(stale.status).toBe(409);
    expect(await stale.json()).toEqual({ error: "ALREADY_REVIEWED", reviewStatus: "approved" });

    upstream(Response.json({ error: "forbidden" }, { status: 403 }));
    expect(await (await POST(request(), params)).json()).toEqual({ error: "FORBIDDEN_UPSTREAM" });

    upstream(Response.json({ error: "revision_not_found" }, { status: 404 }));
    expect(await (await POST(request(), params)).json()).toEqual({ error: "NOT_FOUND" });

    upstream(Response.json({}, { status: 500 }));
    const failed = await POST(request(), params);
    expect(failed.status).toBe(500);
    expect(await failed.json()).toEqual({ error: "UPSTREAM_500" });

    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("network"); }));
    const network = await POST(request(), params);
    expect(network.status).toBe(502);
    expect(await network.json()).toEqual({ error: "SERVICE_UNREACHABLE" });
  });

  it("re-mints an expired session token and reports an unrecoverable session", async () => {
    vi.mocked(isJwtExpired).mockReturnValue(true);
    vi.mocked(mintPlatformServiceToken).mockResolvedValueOnce("fresh");
    const fetchMock = upstream(Response.json({ revision: { id: "rev-2", profileVersion: 2, reviewStatus: "superseded" } }));
    expect((await POST(request({ action: "reject", note: "Insufficient evidence" }), params)).status).toBe(200);
    expect((fetchMock.mock.calls[0]![1]?.headers as Record<string, string>).authorization).toBe("Bearer fresh");

    vi.mocked(mintPlatformServiceToken).mockResolvedValueOnce(null);
    const expired = await POST(request(), params);
    expect(expired.status).toBe(401);
    expect(await expired.json()).toEqual({ error: "session_expired", code: "SESSION_EXPIRED" });
    vi.mocked(isJwtExpired).mockReturnValue(false);
  });
});
