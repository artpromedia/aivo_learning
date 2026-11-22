/**
 * 409 → waiting-screen mapping (mission 9d) + topology target resolution.
 */
import { describe, it, expect } from "vitest";
import {
  ADULT_BASELINE_UNSUPPORTED,
  BASELINE_ACCESS_CONTEXT_UNAVAILABLE,
  BASELINE_BANK_INSUFFICIENT,
  BASELINE_BANK_UNAVAILABLE,
  BASELINE_PREREQUISITES_INCOMPLETE,
} from "@/lib/api/baseline-new";
import {
  baselineTargetPath,
  baselineTargetUrl,
  classifyBaselineStartError,
  resolveBaselineTarget,
} from "./baseline-routing";

describe("classifyBaselineStartError", () => {
  it("maps the ADR-0014 prerequisite gate to the child-safe waiting screen", () => {
    expect(classifyBaselineStartError(BASELINE_PREREQUISITES_INCOMPLETE)).toBe("waiting_for_grown_ups");
    expect(classifyBaselineStartError("baseline_prerequisites_incomplete")).toBe("waiting_for_grown_ups");
  });

  it("never routes the readiness gate to the legacy quiz (that would bypass the server gate)", () => {
    expect(classifyBaselineStartError(BASELINE_PREREQUISITES_INCOMPLETE)).not.toBe("service_unavailable");
  });

  it("maps 409 COPPA_CONSENT_REQUIRED (action record_consent) to the consent step, never a retry", () => {
    expect(classifyBaselineStartError("COPPA_CONSENT_REQUIRED")).toBe("consent_required");
    expect(classifyBaselineStartError("COPPA_CONSENT_REQUIRED")).not.toBe("error");
  });

  it("maps 503 access_context_unavailable to its dedicated recoverable state, never offline or unsupported", () => {
    expect(classifyBaselineStartError(BASELINE_ACCESS_CONTEXT_UNAVAILABLE)).toBe("access_context_unavailable");
    expect(classifyBaselineStartError("access_context_unavailable")).toBe("access_context_unavailable");
    expect(classifyBaselineStartError(BASELINE_ACCESS_CONTEXT_UNAVAILABLE)).not.toBe("service_unavailable");
    expect(classifyBaselineStartError(BASELINE_ACCESS_CONTEXT_UNAVAILABLE)).not.toBe("grade_unsupported");
  });

  it("maps the content-capability refusals to the honest grade_unsupported state", () => {
    // 503 bank_insufficient (AIVO-P0-06 adequacy gate — e.g. the approved v1
    // bank refusing "Grade 7"/"Grade 10" learners) and the adult-instrument
    // 409: deterministic refusals that a retry can never clear.
    expect(classifyBaselineStartError(BASELINE_BANK_INSUFFICIENT)).toBe("grade_unsupported");
    expect(classifyBaselineStartError(ADULT_BASELINE_UNSUPPORTED)).toBe("grade_unsupported");
    // K12-7: 503 bank_unavailable (no frozen, review-approved bank imported
    // at all) is the same non-retryable family, typed since assessment-svc
    // stopped answering it with an untyped 500.
    expect(classifyBaselineStartError(BASELINE_BANK_UNAVAILABLE)).toBe("grade_unsupported");
  });

  it("never routes a capability refusal to the retry card or the legacy quiz", () => {
    for (const code of [BASELINE_BANK_INSUFFICIENT, BASELINE_BANK_UNAVAILABLE, ADULT_BASELINE_UNSUPPORTED]) {
      expect(classifyBaselineStartError(code)).not.toBe("error");
      expect(classifyBaselineStartError(code)).not.toBe("service_unavailable");
    }
  });

  it("keeps the topology-fallback codes as service_unavailable", () => {
    for (const code of ["SERVICE_UNCONFIGURED", "SERVICE_UNREACHABLE", "ADAPTIVE_BASELINE_UNAVAILABLE"]) {
      expect(classifyBaselineStartError(code)).toBe("service_unavailable");
    }
  });

  it("everything else is a plain retryable error", () => {
    expect(classifyBaselineStartError("SVC_500")).toBe("error");
    expect(classifyBaselineStartError(undefined)).toBe("error");
  });
});

describe("baselineTargetPath — unchanged topology semantics", () => {
  it("adaptive by default (null probe / probe failure)", () => {
    expect(baselineTargetPath(null)).toBe("/onboarding/baseline-adaptive");
    expect(baselineTargetPath({})).toBe("/onboarding/baseline-adaptive");
  });
  it("legacy only when adaptive is off AND legacy allowed", () => {
    expect(baselineTargetPath({ adaptive: false, allowLegacy: true })).toBe("/onboarding/baseline");
    expect(baselineTargetPath({ adaptive: false, allowLegacy: false })).toBe("/onboarding/baseline-adaptive");
    expect(baselineTargetPath({ adaptive: true, allowLegacy: true })).toBe("/onboarding/baseline-adaptive");
  });
});

describe("resolveBaselineTarget", () => {
  it("uses the probe response", async () => {
    const fetchImpl = (async () =>
      new Response(JSON.stringify({ data: { adaptive: false, allowLegacy: true } }), {
        headers: { "content-type": "application/json" },
      })) as unknown as typeof fetch;
    expect(await resolveBaselineTarget(fetchImpl)).toBe("/onboarding/baseline");
  });
  it("keeps the adaptive default when the probe throws", async () => {
    const fetchImpl = (async () => {
      throw new Error("offline");
    }) as unknown as typeof fetch;
    expect(await resolveBaselineTarget(fetchImpl)).toBe("/onboarding/baseline-adaptive");
  });
});

describe("baselineTargetUrl", () => {
  it("encodes learner + name", () => {
    expect(baselineTargetUrl("/onboarding/baseline-adaptive", "l 1", "Zoë")).toBe(
      "/onboarding/baseline-adaptive?learnerId=l%201&name=Zo%C3%AB",
    );
  });
});
