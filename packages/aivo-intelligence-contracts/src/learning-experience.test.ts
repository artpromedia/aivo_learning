import { describe, expect, it } from "vitest";
import {
  DEFAULT_OFFLINE_VALIDITY_POLICY,
  classroomCommandDisposition,
  coLearningHelpEffect,
  coLearningPracticeFor,
  coLearningTransition,
  detectSupportRequestConflicts,
  effectiveClassroomState,
  evaluateDeviceReadiness,
  evaluateOfflineValidity,
  evaluatePackageReadiness,
  feedbackCurrency,
  groupNameIsNeutral,
  qualifyArtifactEvidence,
  resolveRevisionWrite,
  signalFreshness,
  type OfflineAsset,
} from "./learning-experience.js";

const CV = "cv1:" + "a".repeat(64);
const lessonAsset: OfflineAsset = {
  assetId: "lesson",
  kind: "lesson_json",
  mime: "application/json",
  bytes: 1200,
  sha256: "b".repeat(64),
  required: true,
  servesAccessModes: ["standard"],
  language: null,
};

describe("E1 co-learning evidence effects", () => {
  it("ranks help: exposure beats assistance beats access support", () => {
    expect(coLearningHelpEffect([])).toBe("none");
    expect(coLearningHelpEffect(["waited"])).toBe("none");
    expect(coLearningHelpEffect(["read_aloud"])).toBe("access_support");
    expect(coLearningHelpEffect(["read_aloud", "gave_hint"])).toBe("assisted");
    expect(coLearningHelpEffect(["gave_hint", "not_sure"])).toBe("unconfirmed");
    expect(coLearningHelpEffect(["not_sure", "showed_answer"])).toBe("exposed");
  });

  it("never lets an exposed or unconfirmed item count independently, even after hand-back", () => {
    expect(coLearningPracticeFor({ status: "handed_back", itemEffect: "exposed" }).independentEligible).toBe(false);
    expect(coLearningPracticeFor({ status: "handed_back", itemEffect: "unconfirmed" }).independentEligible).toBe(false);
    expect(coLearningPracticeFor({ status: "active", itemEffect: "none" })).toEqual({
      independentEligible: false,
      reason: "adult_coaching_active",
    });
    // A fresh item after hand-back, and read-aloud access support, stay eligible.
    expect(coLearningPracticeFor({ status: "handed_back", itemEffect: "none" }).independentEligible).toBe(true);
    expect(coLearningPracticeFor({ status: "handed_back", itemEffect: "access_support" }).independentEligible).toBe(true);
  });

  it("refuses illegal transitions", () => {
    expect(coLearningTransition("invited", "join")).toBe("active");
    expect(coLearningTransition("active", "hand_back")).toBe("handed_back");
    expect(coLearningTransition("ended", "resume")).toBeNull();
    expect(coLearningTransition("expired", "join")).toBeNull();
  });
});

describe("E2 projects", () => {
  it("preserves both versions when the base is not the head", () => {
    expect(resolveRevisionWrite({ headRevisionId: null, baseRevisionId: null, artifactStatus: "active" })).toBe("fast_forward");
    expect(resolveRevisionWrite({ headRevisionId: "r1", baseRevisionId: "r1", artifactStatus: "active" })).toBe("fast_forward");
    expect(resolveRevisionWrite({ headRevisionId: "r2", baseRevisionId: "r1", artifactStatus: "active" })).toBe("conflict");
    expect(resolveRevisionWrite({ headRevisionId: "r2", baseRevisionId: "r2", artifactStatus: "conflicted" })).toBe("conflict");
    expect(resolveRevisionWrite({ headRevisionId: "r2", baseRevisionId: "r2", artifactStatus: "archived" })).toBe("refused_archived");
  });

  it("marks feedback on an older revision as stale", () => {
    expect(feedbackCurrency("r1", "r1")).toBe("current");
    expect(feedbackCurrency("r1", "r2")).toBe("stale");
  });

  it("never confers independence for adult-completed or suggestion-laden work", () => {
    const base = { rubricReviewStatus: "reviewed" as const, criterionSubjectKey: "science", objectiveRef: "MS-LS1-2", reviewerRelationship: "teacher" };
    expect(qualifyArtifactEvidence({ ...base, provenance: { contributions: [{ kind: "learner_authored", blockIds: ["b1"] }], accessSupports: [] } }).evidenceClass).toBe("independent");
    expect(
      qualifyArtifactEvidence({
        ...base,
        provenance: { contributions: [{ kind: "learner_authored", blockIds: ["b1"] }, { kind: "ai_suggestion_accepted", blockIds: ["b2"] }], accessSupports: [] },
      }).evidenceClass,
    ).toBe("supported");
    expect(qualifyArtifactEvidence({ ...base, provenance: { contributions: [{ kind: "adult_entered_for_learner", blockIds: ["b1"] }], accessSupports: [] } })).toEqual({
      evidenceClass: "not_eligible",
      reasons: ["adult_completed_work"],
    });
    expect(qualifyArtifactEvidence({ ...base, rubricReviewStatus: "draft_pending_review", provenance: { contributions: [], accessSupports: [] } }).reasons).toContain(
      "rubric_not_reviewed",
    );
    expect(qualifyArtifactEvidence({ ...base, reviewerRelationship: "guardian", provenance: { contributions: [], accessSupports: [] } }).reasons).toContain(
      "reviewer_not_qualified",
    );
  });
});

describe("E3 classroom", () => {
  const base = {
    sessionStatus: "live" as const,
    classMode: "individual" as const,
    groupInstructionGroupId: null,
    learnerGroupIds: [] as string[],
    joinStatus: "joined" as const,
    personalState: "working" as const,
  };
  it("teacher resume never overrides a personal break or access hold", () => {
    expect(effectiveClassroomState({ ...base, personalState: "personal_break" })).toBe("personal_break");
    expect(effectiveClassroomState({ ...base, personalState: "access_hold", classMode: "class_paused" })).toBe("access_hold");
    expect(effectiveClassroomState({ ...base, classMode: "class_paused" })).toBe("class_paused");
    expect(effectiveClassroomState(base)).toBe("working");
  });
  it("group instruction only reaches members", () => {
    expect(effectiveClassroomState({ ...base, classMode: "group_instruction", groupInstructionGroupId: "g1", learnerGroupIds: ["g1"] })).toBe("group_instruction");
    expect(effectiveClassroomState({ ...base, classMode: "group_instruction", groupInstructionGroupId: "g1", learnerGroupIds: ["g2"] })).toBe("working");
  });
  it("a delayed command cannot affect a later session", () => {
    const now = new Date("2026-10-20T10:00:00Z");
    expect(classroomCommandDisposition({ commandSessionId: "s1", currentSessionId: "s2", sessionStatus: "live", expiresAt: new Date("2026-10-20T11:00:00Z"), now })).toBe("stale_session");
    expect(classroomCommandDisposition({ commandSessionId: "s1", currentSessionId: "s1", sessionStatus: "ended", expiresAt: new Date("2026-10-20T11:00:00Z"), now })).toBe("stale_session");
    expect(classroomCommandDisposition({ commandSessionId: "s1", currentSessionId: "s1", sessionStatus: "live", expiresAt: new Date("2026-10-20T09:59:00Z"), now })).toBe("expired");
  });
  it("labels freshness rather than guessing confusion", () => {
    const now = new Date("2026-10-20T10:00:00Z");
    expect(signalFreshness(null, now)).toBe("unavailable");
    expect(signalFreshness(new Date("2026-10-20T09:59:30Z"), now)).toBe("fresh");
    expect(signalFreshness(new Date("2026-10-20T09:58:00Z"), now)).toBe("aging");
    expect(signalFreshness(new Date("2026-10-20T09:50:00Z"), now)).toBe("stale");
  });
  it("keeps support labels out of learner-visible group names", () => {
    expect(groupNameIsNeutral("Blue table")).toBe(true);
    expect(groupNameIsNeutral("IEP group")).toBe(false);
    expect(groupNameIsNeutral("Struggling readers")).toBe(false);
    expect(groupNameIsNeutral("  ")).toBe(false);
  });
});

describe("E4 offline packages", () => {
  it("is not ready while a required accessible asset is missing", () => {
    const r = evaluatePackageReadiness({ accessModes: ["standard", "read_aloud"], languages: ["en"], assets: [lessonAsset], contentVersion: CV, objectives: [{}] });
    expect(r.ready).toBe(false);
    expect(r.missing).toContain("access_asset:read_aloud:en");
    const withAudio = evaluatePackageReadiness({
      accessModes: ["standard", "read_aloud"],
      languages: ["en"],
      assets: [lessonAsset, { ...lessonAsset, assetId: "narration", kind: "audio", mime: "audio/mp4", servesAccessModes: ["read_aloud"], language: "en" }],
      contentVersion: CV,
      objectives: [{}],
    });
    expect(withAudio).toEqual({ ready: true, missing: [] });
  });
  it("device is not ready after an interrupted download or full storage", () => {
    expect(evaluateDeviceReadiness({ manifestAssets: [lessonAsset], verified: [], freeBytes: 10 }).storage).toBe("insufficient");
    expect(evaluateDeviceReadiness({ manifestAssets: [lessonAsset], verified: [{ assetId: "lesson", sha256: "c".repeat(64), bytes: 1200 }], freeBytes: null }).mismatched).toEqual(["lesson"]);
    expect(evaluateDeviceReadiness({ manifestAssets: [lessonAsset], verified: [{ assetId: "lesson", sha256: lessonAsset.sha256, bytes: 1200 }], freeBytes: null }).ready).toBe(true);
  });
  it("detects clock rollback and bounds offline use by monotonic time", () => {
    const policy = DEFAULT_OFFLINE_VALIDITY_POLICY;
    const lastServerTime = new Date("2026-10-20T10:00:00Z");
    const notAfter = new Date("2026-10-27T10:00:00Z");
    expect(evaluateOfflineValidity({ grantStatus: "ready", notAfter, lastServerTime, deviceNow: new Date("2026-10-19T10:00:00Z"), monotonicElapsedSinceContactMs: 0, policy })).toEqual({ valid: false, reason: "clock_rollback" });
    expect(evaluateOfflineValidity({ grantStatus: "ready", notAfter, lastServerTime, deviceNow: new Date("2026-10-20T12:00:00Z"), monotonicElapsedSinceContactMs: 73 * 3_600_000, policy })).toEqual({ valid: false, reason: "offline_window_exceeded" });
    // Wall clock set back but still after last server time: monotonic time still advances validity's "now".
    expect(evaluateOfflineValidity({ grantStatus: "ready", notAfter: new Date("2026-10-21T10:00:00Z"), lastServerTime, deviceNow: new Date("2026-10-20T10:01:00Z"), monotonicElapsedSinceContactMs: 25 * 3_600_000, policy })).toEqual({ valid: false, reason: "expired" });
    expect(evaluateOfflineValidity({ grantStatus: "recalled", notAfter, lastServerTime, deviceNow: lastServerTime, monotonicElapsedSinceContactMs: 0, policy })).toEqual({ valid: false, reason: "recalled" });
    expect(evaluateOfflineValidity({ grantStatus: "ready", notAfter, lastServerTime, deviceNow: new Date("2026-10-20T11:00:00Z"), monotonicElapsedSinceContactMs: 3_600_000, policy }).valid).toBe(true);
  });
});

describe("E5 learner voice", () => {
  it("flags a request that would remove a required accommodation", () => {
    const conflicts = detectSupportRequestConflicts({ requests: ["no_timer", "use_pictures"], requiredAccommodations: ["extended_time"], requiresAdultInvolvement: false });
    expect(conflicts).toEqual([{ requestKey: "no_timer", kind: "would_remove_required_accommodation", detail: "extended_time" }]);
    expect(detectSupportRequestConflicts({ requests: ["no_timer"], requiredAccommodations: [], requiresAdultInvolvement: true })).toEqual([
      { requestKey: null, kind: "policy_requires_adult_involvement", detail: "age_policy" },
    ]);
  });
});
