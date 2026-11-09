/**
 * Care-team learning-profile client — wire contract:
 *   • the read goes through the BFF assessment proxy (never a direct service
 *     URL) and forwards `?role=` only when asked;
 *   • 404 (no governing revision yet) resolves to success(null);
 *   • a 403 carrying a `policy.*` reason is a typed `policy_denied` failure
 *     that purges the learner's cached summaries; a 403 without one is
 *     `forbidden` (purges too); a 503 is the retryable
 *     `authorization_unavailable` state and keeps the cache;
 *   • an echoed role different from the one asked for is refused;
 *   • the cache key is learnerId + revisionId + authorization.fingerprint.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  careTeamProfileCacheKey,
  careTeamProfileFailure,
  getCareTeamLearningProfile,
  shouldPurgeCareTeamProfileCache,
  type RoleScopedPlacementSummary,
} from "./care-team-learning-profile";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function stubFetch(responder: (url: string) => { status: number; body: unknown }) {
  const calls: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: unknown) => {
      const u = String(url);
      calls.push(u);
      const { status, body } = responder(u);
      return { ok: status >= 200 && status < 300, status, json: async () => body } as unknown as Response;
    }),
  );
  return calls;
}

const area = (key: "math" | "ela" | "speech" | "sel") => ({
  key,
  classTarget: key === "math" ? "7" : null,
  instructionalStart: key === "math" ? "6" : null,
  supports: ["read_aloud"],
  evidence: { assessedAt: null, state: "provisional" as const },
});

function summary(role: "teacher" | "therapist" | "caregiver", fingerprint = "0123456789abcdef"): RoleScopedPlacementSummary {
  return {
    role,
    learnerLabel: "Ada",
    revisionId: "rev-1",
    profileVersion: 3,
    approvedAt: "2026-09-02T00:00:00.000Z",
    areas: [area("math"), area("ela"), area("speech"), area("sel")],
    communication: null,
    sel: null,
    readingDemand: null,
    omitted: ["independent_vs_supported", "guardian_notes", "evidence_provenance"],
    authorization: { audience: role, fingerprint },
  };
}

describe("getCareTeamLearningProfile", () => {
  it("reads the BFF care-team-view path, forwarding the requested role", async () => {
    const calls = stubFetch(() => ({ status: 200, body: summary("teacher") }));
    const r = await getCareTeamLearningProfile("l1", "teacher");
    expect(calls[0]).toContain("/api/bff/assessment/api/assessments/learner/l1/profile/care-team-view?role=teacher");
    expect(r.status).toBe("success");
    if (r.status === "success") expect(r.data?.role).toBe("teacher");
    expect(careTeamProfileFailure(r)).toBeNull();
  });

  it("omits ?role= when none is asked for (the server picks among proven audiences)", async () => {
    const calls = stubFetch(() => ({ status: 200, body: summary("caregiver") }));
    await getCareTeamLearningProfile("l1");
    expect(calls[0].endsWith("/profile/care-team-view")).toBe(true);
  });

  it("resolves 404 (no governing revision yet) to success(null)", async () => {
    stubFetch(() => ({ status: 404, body: { error: "no_profile_revision" } }));
    expect(await getCareTeamLearningProfile("l1", "teacher")).toEqual({ status: "success", data: null });
  });

  it("a policy 403 is a typed policy_denied failure that purges the learner's cache", async () => {
    stubFetch(() => ({ status: 403, body: { error: "Access denied", code: "policy.denied_status_revoked" } }));
    const r = await getCareTeamLearningProfile("l1", "teacher");
    expect(careTeamProfileFailure(r)).toEqual({ kind: "policy_denied", code: "policy.denied_status_revoked" });
    expect(shouldPurgeCareTeamProfileCache(r)).toBe(true);
  });

  it("a 403 without a policy reason is forbidden (and purges too)", async () => {
    stubFetch(() => ({ status: 403, body: { error: "Access denied", code: "learner_token_refused" } }));
    const r = await getCareTeamLearningProfile("l1");
    expect(careTeamProfileFailure(r)).toEqual({ kind: "forbidden" });
    expect(shouldPurgeCareTeamProfileCache(r)).toBe(true);
  });

  it("a 503 authorization_unavailable is retryable and keeps the cache", async () => {
    stubFetch(() => ({
      status: 503,
      body: { error: "authorization_unavailable", code: "authorization_unavailable", retryable: true },
    }));
    const r = await getCareTeamLearningProfile("l1", "therapist");
    expect(careTeamProfileFailure(r)).toEqual({ kind: "authorization_unavailable", retryable: true });
    expect(shouldPurgeCareTeamProfileCache(r)).toBe(false);
  });

  it("refuses a response echoing a different role than the one asked for", async () => {
    stubFetch(() => ({ status: 200, body: summary("caregiver") }));
    const r = await getCareTeamLearningProfile("l1", "teacher");
    expect(r.status).toBe("error");
    if (r.status === "error") expect(r.error?.code).toBe("CARE_TEAM_ROLE_MISMATCH");
    expect(careTeamProfileFailure(r)).toEqual({ kind: "unavailable", retryable: false });
  });
});

describe("careTeamProfileCacheKey", () => {
  it("keys on learner + revision + grant fingerprint, so a narrowed grant never hits a wider entry", () => {
    const wide = careTeamProfileCacheKey("l1", summary("therapist", "aaaaaaaaaaaaaaaa"));
    const narrowed = careTeamProfileCacheKey("l1", summary("therapist", "bbbbbbbbbbbbbbbb"));
    expect(wide).toBe("care-team-profile:l1:rev-1:aaaaaaaaaaaaaaaa");
    expect(narrowed).not.toBe(wide);
    expect(careTeamProfileCacheKey("l2", summary("therapist", "aaaaaaaaaaaaaaaa"))).not.toBe(wide);
  });
});
