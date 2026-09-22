/**
 * C01 verifier probe (round 0) — kept as a REGRESSION suite after fix round 1:
 * the restricted adult's OTHER family reads.
 *
 * family-read-policy-bff.test.ts pins that listReports / listSessions /
 * getActivityFeed carry an authoritative policy denial (expired / revoked /
 * sensitivity) through to the caller instead of flattening it into an empty
 * success. The caregiver / therapist / teacher surfaces also read the learner
 * through `api.getIEPForLearner` (CaregiverViews) and `api.getLearner`
 * (CaregiverScope, useLearnerPresentation). This probe drives those two with
 * the same stubbed BFF answers and asks whether the contract the C01 report
 * promises for D01 (`isAuthoritativePolicyDenial(res)`) holds for them too.
 */
import { describe, it, expect, afterEach, vi } from "vitest";
import { isAuthoritativePolicyDenial } from "@/lib/api/policy-denial";

const LEARNER = "e50facc4-06d4-4837-9d45-4c6862310ded";

const DENIED = (code: string) =>
  new Response(JSON.stringify({ error: "Access denied", code }), { status: 403, headers: { "content-type": "application/json" } });
const LOCAL_NOT_FOUND = () =>
  new Response(JSON.stringify({ status: "error", error: { code: "NOT_FOUND", message: "Learner not found", ref: "AIVO-404" } }), {
    status: 404,
    headers: { "content-type": "application/json" },
  });

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("C01 probe — authoritative denials on the remaining restricted-adult reads", () => {
  it("preserves a profile-only IEP denial even when progress is readable", async () => {
    vi.stubGlobal("fetch", vi.fn(async (input: unknown) =>
      String(input).endsWith("/profile")
        ? DENIED("policy.denied_sensitivity")
        : new Response(JSON.stringify({ goals: [] }), { status: 200 }),
    ));
    const api = await import("../../lib/api/index");
    const result = await api.getIEPForLearner(LEARNER);
    expect(result).toMatchObject({ status: "error", error: { details: { policy: "policy.denied_sensitivity" } } });
  });

  it("preserves a revoked brain-profile denial without invoking the local fallback", async () => {
    const fetchMock = vi.fn(async () => DENIED("policy.denied_status_revoked"));
    vi.stubGlobal("fetch", fetchMock);
    const api = await import("../../lib/api/index");
    const result = await api.getBrainProfile(LEARNER);
    expect(result).toMatchObject({ status: "error", error: { details: { policy: "policy.denied_status_revoked" } } });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("getIEPForLearner: an expired-grant denial is an error carrying the policy reason, not an empty IEP", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: unknown) => {
        const p = String(input);
        if (p.endsWith(`/api/bff/family/api/family/iep/${LEARNER}/progress`)) return DENIED("policy.denied_status_expired");
        if (p.endsWith(`/api/bff/family/api/family/iep/${LEARNER}/profile`)) return DENIED("policy.denied_status_expired");
        return LOCAL_NOT_FOUND();
      }),
    );
    const api = await import("../../lib/api/index");
    const res = await api.getIEPForLearner(LEARNER);
    expect(res.status).toBe("error");
    if (res.status !== "error" || !res.error) throw new Error("expected an error result");
    expect(res.error.details?.policy).toBe("policy.denied_status_expired");
    expect(isAuthoritativePolicyDenial(res)).toBe(true);
  });

  it("getLearner: a revoked-grant denial keeps the policy reason instead of being replaced by the local guardian fallback", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: unknown) => {
        const p = String(input);
        if (p.endsWith(`/api/bff/family/api/family/learners/${LEARNER}/detail`)) return DENIED("policy.denied_status_revoked");
        return LOCAL_NOT_FOUND();
      }),
    );
    const api = await import("../../lib/api/index");
    const res = await api.getLearner(LEARNER);
    expect(res.status).toBe("error");
    if (res.status !== "error" || !res.error) throw new Error("expected an error result");
    expect(res.error.details?.policy).toBe("policy.denied_status_revoked");
    expect(isAuthoritativePolicyDenial(res)).toBe(true);
  });
});
