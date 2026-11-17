import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("@/lib/services/registry", () => ({ serviceBaseUrl: () => "http://identity.test", buildUpstreamUrl: () => "http://identity.test/api/users/me/flags" }));
import { learnerStageEnabled } from "./learner-stage-config";
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
describe("server learner stage configuration", () => {
  it("does not admit anonymous, adult or missing-token requests", async () => {
    vi.stubEnv("AIVO_FEATURE_LEARNER_STAGE_V1", "true");
    expect(await learnerStageEnabled(null)).toBe(false);
    expect(await learnerStageEnabled({ role: "parent", tenantId: "a" })).toBe(false);
    expect(await learnerStageEnabled({ role: "learner", tenantId: "a" })).toBe(false);
    expect(await learnerStageEnabled({ role: "learner", accessToken: "token" })).toBe(false);
  });
  it("uses tenant-resolved authority and never lets tenant true bypass the kill", async () => {
    const fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ flags: { learnerStageV1: true } }) });
    vi.stubGlobal("fetch", fetch);
    expect(await learnerStageEnabled({ role: "learner", tenantId: "a", accessToken: "verified-session-token" })).toBe(true);
    vi.stubEnv("AIVO_KILL_LEARNER_STAGE_V1", "true");
    expect(await learnerStageEnabled({ role: "learner", tenantId: "a", accessToken: "verified-session-token" })).toBe(false);
  });
  it("fails closed on unavailable identity and malformed flags", async () => {
    vi.stubEnv("AIVO_FEATURE_LEARNER_STAGE_V1", "true");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    expect(await learnerStageEnabled({ role: "learner", tenantId: "a", accessToken: "token" })).toBe(false);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) }));
    expect(await learnerStageEnabled({ role: "learner", tenantId: "a", accessToken: "token" })).toBe(false);
  });
  it("never lets the local default resurrect a tenant refusal or a non-OK identity response", async () => {
    vi.stubEnv("AIVO_FEATURE_LEARNER_STAGE_V1", "true");
    for (const response of [{ ok: true, json: async () => ({ flags: { learnerStageV1: false } }) }, { ok: false }]) {
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response));
      expect(await learnerStageEnabled({ role: "learner", tenantId: "a", accessToken: "token" })).toBe(false);
    }
  });
});
