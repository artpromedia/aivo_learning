import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET } from "../route";
import { serviceBaseUrl } from "@/lib/platform-api/service-registry";
import { readPlatformSession } from "@/lib/auth/session";
import { can } from "@/lib/auth/rbac";
import { emitPlatformAudit } from "@/lib/auth/audit";

vi.mock("@/lib/auth/session", () => ({ readPlatformSession: vi.fn(async () => ({ userId: "op", role: "platform_super_admin", assuranceLevel: "mfa", tenantId: null, accessToken: "token" })) }));
vi.mock("@/lib/auth/claims", () => ({ validatePlatformClaims: vi.fn(() => ({ ok: true })) }));
vi.mock("@/lib/auth/rbac", () => ({ actorFromSession: vi.fn(() => ({})), can: vi.fn(() => true), Permission: { LearnerProfileReview: "learner:profile_review" } }));
vi.mock("@/lib/auth/audit", () => ({ buildHighRiskAuditEvent: vi.fn((value) => value), emitPlatformAudit: vi.fn(async () => {}) }));
vi.mock("@/lib/auth/mint", () => ({ isJwtExpired: vi.fn(() => false), mintPlatformServiceToken: vi.fn() }));
vi.mock("@/lib/platform-api/service-registry", () => ({ serviceBaseUrl: vi.fn(() => "http://assessment") }));
vi.mock("@/lib/env", () => ({ SESSION: { audience: "test", issuer: "test" } }));
afterEach(() => { vi.clearAllMocks(); vi.unstubAllGlobals(); });

const REASON = "Família pede revisão";
const request = (reason: string | null = encodeURIComponent(REASON)) =>
  new NextRequest("http://localhost/api/platform/learners/learner-1/profile-revisions", {
    headers: reason === null ? {} : { "x-support-reason": reason },
  });
const params = { params: Promise.resolve({ id: "learner-1" }) };

const summary = { id: "rev-2", profileVersion: 2, revisionReason: "evidence_synthesis", reviewStatus: "pending_review", createdAt: "2026-11-01T10:00:00.000Z", reviewedAt: null, evidenceIds: ["secret"] };
const pendingRow = {
  ...summary,
  synthesisVersion: "s1",
  accommodations: [{ accommodation: "Extra time", required: true }, { accommodation: " " }],
  synthesisProfile: {
    strengths: ["Pattern spotting", ""],
    interestsAndMotivators: ["Trains"],
    regulationSupports: [],
    sensoryAccessNeeds: ["Quiet space"],
    contradictions: [{ summary: "Fluency differs by setting" }],
    hypotheses: [{ text: "Benefits from visuals" }],
    limitations: ["Two sessions only"],
    parentReportedContext: "never leaves the server",
  },
};

function upstream(routes: Record<string, Response>) {
  const fetchMock = vi.fn(async (url: string, _init?: RequestInit) => {
    const path = url.replace("http://assessment/api/assessments/learner/learner-1/profile/revisions", "");
    const res = routes[path];
    if (!res) throw new Error(`unexpected upstream ${path}`);
    return res.clone();
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("audited learner profile-revisions read route", () => {
  it("merges list, pending and governing revisions into a field-minimised projection", async () => {
    const fetchMock = upstream({
      "?limit=20": Response.json({ revisions: [summary, { id: "rev-1", profileVersion: 1, revisionReason: "baseline", reviewStatus: "approved", createdAt: "2026-10-01T10:00:00.000Z", reviewedAt: "2026-10-02T10:00:00.000Z" }] }),
      "/latest?status=pending_review": Response.json({ revision: pendingRow }),
      "/latest?status=approved": Response.json({ revision: { id: "rev-1", profileVersion: 1, effectiveAt: "2026-10-02T10:00:00.000Z" } }),
    });
    const response = await GET(request(), params);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store, private");
    const body = await response.json();
    expect(body.revisions).toHaveLength(2);
    expect(body.revisions[0]).toEqual({ id: "rev-2", profileVersion: 2, revisionReason: "evidence_synthesis", reviewStatus: "pending_review", createdAt: "2026-11-01T10:00:00.000Z", reviewedAt: null });
    expect(body.pending).toMatchObject({
      id: "rev-2",
      strengths: ["Pattern spotting"],
      interests: ["Trains"],
      sensoryAccessNeeds: ["Quiet space"],
      accommodations: [{ accommodation: "Extra time", required: true }],
      contradictions: ["Fluency differs by setting"],
      hypotheses: ["Benefits from visuals"],
      limitations: ["Two sessions only"],
    });
    expect(JSON.stringify(body)).not.toContain("never leaves the server");
    expect(JSON.stringify(body)).not.toContain("secret");
    expect(body.governing).toEqual({ id: "rev-1", profileVersion: 1, effectiveAt: "2026-10-02T10:00:00.000Z" });

    expect(fetchMock).toHaveBeenCalledTimes(3);
    for (const [, init] of fetchMock.mock.calls) {
      const headers = init?.headers as Record<string, string>;
      expect(headers["x-support-reason"]).toBe(encodeURIComponent(REASON));
      expect(headers.authorization).toBe("Bearer token");
    }
    expect(emitPlatformAudit).toHaveBeenCalledWith(expect.objectContaining({ action: "learner.profile_revisions.view", reason: REASON, result: "ok" }));
  });

  it("treats a missing pending or governing revision as none", async () => {
    upstream({
      "?limit=20": Response.json({ revisions: [] }),
      "/latest?status=pending_review": Response.json({ error: "no_revision" }, { status: 404 }),
      "/latest?status=approved": Response.json({ error: "no_revision" }, { status: 404 }),
    });
    const response = await GET(request(), params);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ revisions: [], pending: null, governing: null });
  });

  it("refuses unauthenticated, unpermitted and reasonless reads before calling upstream", async () => {
    const fetchMock = upstream({});
    vi.mocked(readPlatformSession).mockResolvedValueOnce(null);
    const unauthorized = await GET(request(), params);
    expect(unauthorized.status).toBe(401);
    expect(await unauthorized.json()).toEqual({ error: "UNAUTHORIZED" });

    vi.mocked(can).mockReturnValueOnce(false);
    const forbidden = await GET(request(), params);
    expect(forbidden.status).toBe(403);
    expect(await forbidden.json()).toEqual({ error: "FORBIDDEN" });

    const reasonless = await GET(request("   "), params);
    expect(reasonless.status).toBe(400);
    expect(await reasonless.json()).toEqual({ error: "SUPPORT_REASON_REQUIRED" });

    expect(fetchMock).not.toHaveBeenCalled();
    expect(emitPlatformAudit).toHaveBeenCalledTimes(2);
    expect(emitPlatformAudit).toHaveBeenCalledWith(expect.objectContaining({ result: "blocked" }));
  });

  it("maps upstream refusals and outages to stable codes", async () => {
    upstream({
      "?limit=20": Response.json({ code: "admin_requires_reason" }, { status: 403 }),
      "/latest?status=pending_review": Response.json({}, { status: 404 }),
      "/latest?status=approved": Response.json({}, { status: 404 }),
    });
    const refused = await GET(request(), params);
    expect(refused.status).toBe(403);
    expect(await refused.json()).toEqual({ error: "SUPPORT_REASON_REQUIRED" });

    upstream({
      "?limit=20": Response.json({}, { status: 200 }),
      "/latest?status=pending_review": Response.json({ code: "not_assigned" }, { status: 403 }),
      "/latest?status=approved": Response.json({}, { status: 404 }),
    });
    const foreign = await GET(request(), params);
    expect(foreign.status).toBe(403);
    expect(await foreign.json()).toEqual({ error: "FORBIDDEN_UPSTREAM" });

    upstream({
      "?limit=20": Response.json({ error: "learner_not_found" }, { status: 404 }),
      "/latest?status=pending_review": Response.json({}, { status: 404 }),
      "/latest?status=approved": Response.json({}, { status: 404 }),
    });
    const missing = await GET(request(), params);
    expect(missing.status).toBe(404);
    expect(await missing.json()).toEqual({ error: "NOT_FOUND" });

    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("network"); }));
    const network = await GET(request(), params);
    expect(network.status).toBe(502);
    expect(await network.json()).toEqual({ error: "SERVICE_UNREACHABLE" });

    vi.mocked(serviceBaseUrl).mockReturnValueOnce(null);
    const unconfigured = await GET(request(), params);
    expect(unconfigured.status).toBe(503);
    expect(await unconfigured.json()).toEqual({ error: "SERVICE_UNCONFIGURED" });
  });
});
