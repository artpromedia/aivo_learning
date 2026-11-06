/**
 * RT D1 typed adapters (design IMPLEMENTATION-MAP §3) — the pure mapping
 * from REAL backend states to the design vocabulary. Pins:
 *
 *  1. sync state is honest outbox truth: "synced" ONLY over an empty queue
 *     while online; offline is offline whatever is queued;
 *  2. lesson readiness maps 1:1 from PrepareStatus without inventing any
 *     state: baseline_required → not_assessed, empty_curriculum →
 *     curriculum_missing, tutor_unavailable → model_outage(retryable),
 *     everything codebase-specific passes through as "gated";
 *  3. safe_practice derives ONLY from a ready lesson whose agent profile
 *     state is genuinely non-usable — profileState "usable" (or unknown)
 *     never produces it, and non-usable NEVER reads as personalized;
 *  4. curriculum context claims exist only when the server said something:
 *     an absent block is null, degraded carries the server's own reason.
 */
import { describe, expect, it } from "vitest";
import {
  deriveCurriculumContext,
  deriveLessonReadiness,
  deriveSyncState,
  parseAgentProfileState,
} from "../readiness";

describe("deriveSyncState", () => {
  it("is synced only when online with an empty outbox", () => {
    expect(deriveSyncState(true, 0)).toBe("synced");
    expect(deriveSyncState(true, 1)).toBe("syncing");
    expect(deriveSyncState(true, 42)).toBe("syncing");
  });

  it("offline wins regardless of queue size — nothing is moving", () => {
    expect(deriveSyncState(false, 0)).toBe("offline");
    expect(deriveSyncState(false, 7)).toBe("offline");
  });
});

describe("parseAgentProfileState", () => {
  it("accepts only the closed vocabulary", () => {
    for (const s of ["usable", "stale", "not_assessed", "unauthorized", "unavailable"] as const) {
      expect(parseAgentProfileState(s)).toBe(s);
    }
  });

  it("anything else is null (unknown), never an invented state", () => {
    expect(parseAgentProfileState("USABLE")).toBeNull();
    expect(parseAgentProfileState("personalized")).toBeNull();
    expect(parseAgentProfileState(undefined)).toBeNull();
    expect(parseAgentProfileState(3)).toBeNull();
    expect(parseAgentProfileState({})).toBeNull();
  });
});

describe("deriveLessonReadiness", () => {
  const resume = { sessionId: "s1", stepIndex: 3, lessonTitle: "Equivalent fractions", savedAt: "2026-09-18" };

  it("ready + usable profile is the personalized-ready state", () => {
    expect(deriveLessonReadiness({ status: "ready" }, "usable")).toEqual({
      kind: "ready",
      profileState: "usable",
    });
  });

  it("ready + UNKNOWN profile stays ready but never claims usable", () => {
    expect(deriveLessonReadiness({ status: "ready" }, null)).toEqual({
      kind: "ready",
      profileState: null,
    });
  });

  it.each([
    ["unavailable", "profile_unavailable"],
    ["unauthorized", "profile_unauthorized"],
    ["stale", "profile_stale"],
    ["not_assessed", "profile_not_assessed"],
  ] as const)("ready + %s profile is safe_practice(%s) — never silent personalization", (state, reason) => {
    expect(deriveLessonReadiness({ status: "ready" }, state)).toEqual({
      kind: "safe_practice",
      reason,
    });
  });

  it("resume carries the saved-session facts (restore, never restart)", () => {
    expect(deriveLessonReadiness({ status: "resume", resume }, null)).toEqual({
      kind: "resume",
      progress: resume,
    });
  });

  it("a resume offer WITHOUT its facts is refused as gated, not invented", () => {
    expect(deriveLessonReadiness({ status: "resume" }, null)).toEqual({
      kind: "gated",
      status: "resume",
    });
  });

  it("maps the designed not-ready states from the existing vocabulary", () => {
    expect(deriveLessonReadiness({ status: "baseline_required" }, null)).toEqual({ kind: "not_assessed" });
    expect(deriveLessonReadiness({ status: "empty_curriculum" }, null)).toEqual({ kind: "curriculum_missing" });
    expect(deriveLessonReadiness({ status: "tutor_unavailable" }, null)).toEqual({
      kind: "model_outage",
      retryable: true,
    });
  });

  it("placement_deferred is a served lesson of its own kind, never 'ready' and never 'not_assessed'", () => {
    const deferral = {
      state: "deferred" as const,
      reason: "bank_cannot_measure_grade" as const,
      enrolledGrade: "Grade 9",
      entryLevel: "9",
      retry: "when_bank_covers_grade" as const,
      deferredAt: "2026-11-05T10:00:00.000Z",
    };
    expect(deriveLessonReadiness({ status: "placement_deferred", placementDeferral: deferral }, "usable")).toEqual({
      kind: "placement_deferred",
      profileState: "usable",
      deferral,
    });
    // The server's block is carried, never invented when absent.
    expect(deriveLessonReadiness({ status: "placement_deferred" }, null)).toEqual({
      kind: "placement_deferred",
      profileState: null,
      deferral: null,
    });
  });

  it("codebase-specific gates pass through unrelabeled", () => {
    for (const status of [
      "missing_brain",
      "subscription_needed",
      "weekly_limit_reached",
      "learner_inactive",
      "content_variant_unavailable",
    ] as const) {
      expect(deriveLessonReadiness({ status }, null)).toEqual({ kind: "gated", status });
    }
  });
});

describe("deriveCurriculumContext", () => {
  it("absent block ⇒ null: no claim either way", () => {
    expect(deriveCurriculumContext(undefined)).toBeNull();
    expect(deriveCurriculumContext(null)).toBeNull();
  });

  it("resolved ⇒ grounded with the source named", () => {
    expect(
      deriveCurriculumContext({
        schoolingMode: "school",
        deliveryMode: "aligned",
        curriculumSource: "district_curriculum",
        resolutionState: "resolved",
        degradation: null,
      }),
    ).toEqual({ status: "grounded", reason: null, retryable: false, source: "district_curriculum" });
  });

  it("degraded ⇒ general practice with the server's OWN reason, never a guess", () => {
    expect(
      deriveCurriculumContext({
        schoolingMode: null,
        deliveryMode: "general",
        curriculumSource: null,
        resolutionState: "degraded",
        degradation: { code: "no_school_pacing_plan", retryable: false, messageKey: "x" },
      }),
    ).toEqual({ status: "general", reason: "no_school_pacing_plan", retryable: false, source: null });
  });

  it("unavailable ⇒ unavailable, retryable only when the server said so", () => {
    expect(
      deriveCurriculumContext({
        schoolingMode: null,
        deliveryMode: "general",
        curriculumSource: null,
        resolutionState: "unavailable",
        degradation: { code: "resolver_unavailable", retryable: true, messageKey: "x" },
      }),
    ).toEqual({ status: "unavailable", reason: "resolver_unavailable", retryable: true, source: null });
  });
});
