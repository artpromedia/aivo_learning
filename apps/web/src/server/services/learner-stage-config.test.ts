import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/learner/stage-config/route";
import { getServiceSession } from "@/lib/services/auth";
import { learnerExperienceV2Enabled, learnerStageEnabled } from "./learner-stage-config";

import { logEvent } from "@/server/core/observability";

vi.mock("@/server/core/observability", () => ({ logEvent: vi.fn() }));
vi.mock("@/lib/services/auth", () => ({ getServiceSession: vi.fn() }));
vi.mock("@aivo/security", async (original) => ({
  ...await original<typeof import("@aivo/security")>(),
  internalServiceToken: () => "test-internal",
}));

const learner = { userId: "learner-1", role: "learner", tenantId: "a" } as const;
const bearer = { ...learner, accessToken: "verified-session-token" };
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("IDENTITY_SVC_URL", "http://identity.test");
  vi.stubEnv("AIVO_KILL_LEARNER_STAGE_V1", "false");
  vi.stubEnv("AIVO_KILL_LEARNER_EXPERIENCE_V2", "false");
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
describe("server learner stage configuration", () => {
  it("does not admit anonymous, adult or unscoped requests", async () => {
    vi.stubEnv("AIVO_FEATURE_LEARNER_STAGE_V1", "true");
    expect(await learnerStageEnabled(null)).toBe(false);
    expect(await learnerStageEnabled({ ...learner, role: "parent" })).toBe(false);
    expect(await learnerStageEnabled({ ...learner, userId: "" })).toBe(false);
    expect(await learnerStageEnabled({ ...bearer, tenantId: undefined })).toBe(false);
    expect(await learnerStageEnabled({ ...learner, impSessionId: "expired" })).toBe(false);
    vi.mocked(getServiceSession).mockResolvedValueOnce(null);
    expect((await GET()).status).toBe(401);
  });
  it("logs the branch that returned false (provider, lti, impersonation, status, timeout) without user data", async () => {
    const logSpy = vi.mocked(logEvent);
    logSpy.mockClear();

    expect(await learnerStageEnabled({ ...learner, provider: "clerk" })).toBe(false);
    expect(await learnerStageEnabled({ ...learner, lti: { issuer: "https://lms.example" } } as never)).toBe(false);
    expect(await learnerStageEnabled({ ...learner, impSessionId: "imp-secret-1" })).toBe(false);

    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce({ ok: false, status: 503 }));
    expect(await learnerStageEnabled(bearer)).toBe(false);

    const timeoutErr = Object.assign(new Error("timed out"), { name: "TimeoutError" });
    vi.stubGlobal("fetch", vi.fn().mockRejectedValueOnce(timeoutErr));
    expect(await learnerStageEnabled(bearer)).toBe(false);

    const branches = logSpy.mock.calls.map((call) => (call[0] as { branch?: string }).branch);
    expect(branches).toEqual(
      expect.arrayContaining(["provider", "lti", "impersonation", "status", "timeout"]),
    );

    const serialized = JSON.stringify(logSpy.mock.calls);
    expect(serialized).not.toContain("learner-1");
    expect(serialized).not.toContain("verified-session-token");
    expect(serialized).not.toContain("imp-secret-1");
  });
  it("serves the effective identity decision on first render and refresh for a verified PIN session", async () => {
    const fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ tenantId: "a", overrides: {}, flags: { learnerStageV1: true } }),
    });
    vi.stubGlobal("fetch", fetch);
    vi.mocked(getServiceSession).mockResolvedValueOnce(learner);
    expect(await learnerStageEnabled(learner)).toBe(true);
    const response = await GET();
    expect(await response.json()).toEqual({ learnerStageV1: true, learnerExperienceV2: false });
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(fetch).toHaveBeenCalledWith("http://identity.test/api/internal/tenants/a/flags",
      expect.objectContaining({ headers: { "x-internal-key": "test-internal" } }));
    vi.stubEnv("AIVO_KILL_LEARNER_STAGE_V1", "true");
    expect(await learnerStageEnabled(learner)).toBe(false);
  });
  it("keeps PIN sessions on the safe fallback for a refused, mismatched or unavailable decision", async () => {
    vi.stubEnv("AIVO_FEATURE_LEARNER_STAGE_V1", "true");
    const fetch = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ tenantId: "a", flags: { learnerStageV1: false } }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ tenantId: "b", flags: { learnerStageV1: true } }) })
      .mockResolvedValueOnce({ ok: false, status: 503 });
    vi.stubGlobal("fetch", fetch);
    expect(await learnerStageEnabled(learner)).toBe(false);
    expect(await learnerStageEnabled(learner)).toBe(false);
    expect(await learnerStageEnabled(learner)).toBe(false);
  });
  it("uses tenant-resolved authority and never lets tenant true bypass the kill", async () => {
    const fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ flags: { learnerStageV1: true } }) });
    vi.stubGlobal("fetch", fetch);
    expect(await learnerStageEnabled(bearer)).toBe(true);
    expect(fetch).toHaveBeenCalledWith("http://identity.test/api/users/me/flags",
      expect.objectContaining({ headers: { Authorization: `Bearer ${bearer.accessToken}` } }));
    vi.stubEnv("AIVO_KILL_LEARNER_STAGE_V1", "true");
    expect(await learnerStageEnabled(bearer)).toBe(false);
  });
  it("fails closed on unavailable identity and malformed flags", async () => {
    vi.stubEnv("AIVO_FEATURE_LEARNER_STAGE_V1", "true");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    expect(await learnerStageEnabled(bearer)).toBe(false);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) }));
    expect(await learnerStageEnabled(bearer)).toBe(false);
  });
  it("never lets the local default resurrect a tenant refusal or a non-OK identity response", async () => {
    vi.stubEnv("AIVO_FEATURE_LEARNER_STAGE_V1", "true");
    for (const response of [{ ok: true, json: async () => ({ flags: { learnerStageV1: false } }) }, { ok: false }]) {
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response));
      expect(await learnerStageEnabled(bearer)).toBe(false);
    }
  });
  it("D7-B1: resolves learnerExperienceV2 per learner tenant and fails closed on kill, error, or non-learner", async () => {
    vi.stubEnv("AIVO_FEATURE_LEARNER_EXPERIENCE_V2", "true");
    expect(await learnerExperienceV2Enabled(null)).toBe(false);
    expect(await learnerExperienceV2Enabled({ ...learner, role: "parent" })).toBe(false);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({ flags: { learnerStageV1: true, learnerExperienceV2: true } }) }));
    expect(await learnerExperienceV2Enabled(bearer)).toBe(true);
    vi.mocked(getServiceSession).mockResolvedValueOnce(bearer);
    const res = await GET();
    expect(await res.json()).toEqual({ learnerStageV1: true, learnerExperienceV2: true });
    expect(res.headers.get("cache-control")).toBe("no-store");
    vi.stubEnv("AIVO_KILL_LEARNER_EXPERIENCE_V2", "true");
    expect(await learnerExperienceV2Enabled(bearer)).toBe(false);
    vi.stubEnv("AIVO_KILL_LEARNER_EXPERIENCE_V2", "false");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 500 }));
    expect(await learnerExperienceV2Enabled(bearer)).toBe(false);
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("timeout")));
    expect(await learnerExperienceV2Enabled(bearer)).toBe(false);
  });
});
