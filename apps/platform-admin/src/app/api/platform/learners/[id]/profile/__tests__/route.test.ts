import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { createTranslator } from "next-intl";
import messages from "../../../../../../../../messages/de.json";
import { GET } from "../route";
import { serviceBaseUrl } from "@/lib/platform-api/service-registry";
import { readPlatformSession } from "@/lib/auth/session";
import { can } from "@/lib/auth/rbac";
import { emitPlatformAudit } from "@/lib/auth/audit";

vi.mock("next-intl/server", () => ({ getTranslations: vi.fn(async () => createTranslator({ locale: "de", messages, namespace: "platformB.learners" })) }));
vi.mock("@/lib/auth/session", () => ({ readPlatformSession: vi.fn(async () => ({ userId: "op", role: "platform_super_admin", assuranceLevel: "mfa", tenantId: null, accessToken: "token" })) }));
vi.mock("@/lib/auth/claims", () => ({ validatePlatformClaims: vi.fn(() => ({ ok: true })) }));
vi.mock("@/lib/auth/rbac", () => ({ actorFromSession: vi.fn(() => ({})), can: vi.fn(() => true), Permission: { LearnerRead: "learner:read" } }));
vi.mock("@/lib/auth/audit", () => ({ buildHighRiskAuditEvent: vi.fn(value => value), emitPlatformAudit: vi.fn(async () => {}) }));
vi.mock("@/lib/auth/mint", () => ({ isJwtExpired: vi.fn(() => false), mintPlatformServiceToken: vi.fn() }));
vi.mock("@/lib/platform-api/service-registry", () => ({ serviceBaseUrl: vi.fn(() => null) }));
vi.mock("@/lib/env", () => ({ SESSION: { audience: "test", issuer: "test" } }));
afterEach(() => { vi.clearAllMocks(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
const request = () => new NextRequest("http://localhost/api/platform/learners/learner-1/profile");
const params = { params: Promise.resolve({ id: "learner-1" }) };
describe("localized audited learner profile route", () => {
  it("localizes fixture display data but retains names, IDs and wire statuses", async () => {
    vi.stubEnv("NEXT_PUBLIC_PLATFORM_FIXTURES", "true");
    const response = await GET(request(), params);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ id: "learner-1", name: "Jordan P.", grade: messages.platformB.learners.grade4, brainCloneSummary: messages.platformB.learners.fixtureLearningSummary, tutors: [{ name: "Nova", subject: messages.platformB.learners.math }, { name: "Atlas", subject: messages.platformB.learners.reading }], iepGoals: [{ area: messages.platformB.learners.readingFluency, description: messages.platformB.learners.fixtureReadingGoal, status: "on track" }, { area: messages.platformB.learners.selfRegulation, status: "needs support" }] });
    expect(emitPlatformAudit).toHaveBeenCalledWith(expect.objectContaining({ action: "learner.profile.view", result: "ok" }));
  });
  it("localizes absent live fields while retaining unavailable signals and backend content", async () => {
    vi.mocked(serviceBaseUrl).mockReturnValueOnce("http://admin");
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ unavailable: ["mastery", "tutors", "brainCloneSummary"], iepGoals: [{ area: "Backend goal", description: "Backend description", progress: 50, status: "needs support" }] })));
    const response = await GET(request(), params);
    expect(response.headers.get("cache-control")).toBe("no-store, private");
    expect(await response.json()).toMatchObject({ name: messages.platformB.learners.learner, grade: messages.platformB.learners.ungraded, mastery: null, tutors: [], brainCloneSummary: null, unavailable: ["mastery", "tutors", "brainCloneSummary"], iepGoals: [{ area: "Backend goal", description: "Backend description", status: "needs support" }] });
  });
  it("localizes the live default summary", async () => {
    vi.mocked(serviceBaseUrl).mockReturnValueOnce("http://admin");
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ name: "Real learner", grade: "Backend grade" })));
    expect(await (await GET(request(), params)).json()).toMatchObject({ name: "Real learner", grade: "Backend grade", brainCloneSummary: messages.platformB.learners.defaultLearningSummary });
  });
  it("retains unauthorized and forbidden API codes", async () => {
    vi.mocked(readPlatformSession).mockResolvedValueOnce(null);
    const unauthorized = await GET(request(), params);
    expect(unauthorized.status).toBe(401);
    expect(await unauthorized.json()).toEqual({ error: "UNAUTHORIZED" });
    vi.mocked(can).mockReturnValueOnce(false);
    const forbidden = await GET(request(), params);
    expect(forbidden.status).toBe(403);
    expect(await forbidden.json()).toEqual({ error: "FORBIDDEN" });
  });
  it("does not fabricate a profile when the source is unconfigured", async () => {
    vi.stubEnv("NEXT_PUBLIC_PLATFORM_FIXTURES", "false");
    const response = await GET(request(), params);
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "SERVICE_UNCONFIGURED" });
  });
  it("retains upstream and network error codes", async () => {
    vi.mocked(serviceBaseUrl).mockReturnValue("http://admin");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(new Response("", { status: 503 })).mockRejectedValueOnce(new Error("network")));
    const unavailable = await GET(request(), params);
    expect(unavailable.status).toBe(503);
    expect(await unavailable.json()).toEqual({ error: "UPSTREAM_503" });
    const network = await GET(request(), params);
    expect(network.status).toBe(502);
    expect(await network.json()).toEqual({ error: "SERVICE_UNREACHABLE" });
  });

  it("D18 T9 (OPS-3): records the operator's actual x-support-reason instead of a fixed string", async () => {
    vi.mocked(serviceBaseUrl).mockReturnValueOnce("http://admin");
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ name: "Real learner", grade: "4" })));
    const reqWithReason = new NextRequest("http://localhost/api/platform/learners/learner-1/profile", {
      headers: { "x-support-reason": encodeURIComponent("Ticket #4821 parent login check") },
    });
    const response = await GET(reqWithReason, params);
    expect(response.status).toBe(200);
    expect(emitPlatformAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "learner.profile.view",
        reason: "Ticket #4821 parent login check",
        result: "ok",
      }),
    );
  });
});
