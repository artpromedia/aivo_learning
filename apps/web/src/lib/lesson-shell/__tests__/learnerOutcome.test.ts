import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { LEARNER_OUTCOME_VERSION, registerForGrade, resolveLearnerOutcome } from "../learnerOutcome";
import type { LearnerOutcomeInput, LearnerOutcomeKind } from "../learnerOutcome";
import type { TutorReadinessV2 } from "../../api/tutor-readiness";

const directory = path.resolve(__dirname, "../../../../../../docs/adaptive-learning/fixtures/learner-experience");
const fixtures = readdirSync(directory).filter((name) => name.endsWith(".json")).map((name) => JSON.parse(readFileSync(path.join(directory, name), "utf8")));
const readiness = (state: TutorReadinessV2["state"], reasons: string[] = []): TutorReadinessV2 => ({
  state, reasons, objective: { id: "energy", title: "Energy", version: "v1" },
  nextBasis: "fresh_start", preparation: null, asOf: "2026-11-16T00:00:00.000Z", etag: "v1",
});
const bridge = { goal: "Investigate energy", warmUp: "Compare energy", role: "bridge", supports: [] } as const;

describe("learner outcome fixtures", () => {
  it.each([{ reasons: [] }, { reasons: ["objective_unaligned"] }])("describes practice-only availability without claiming a pending assessment: $reasons", ({ reasons }) => {
    const result = resolveLearnerOutcome({ readiness: readiness("practice_only", reasons) });
    expect(result.learner.messageKey).toBe("learnerOutcome.limited_evidence.practice_available");
    expect(result.learner.primary.action).toBe("practice");
    expect(result.adult.reasonKey).toBe("learnerOutcome.adult.practice_available");
    expect(result.adult.reasons).toEqual(reasons);
  });
  it("allows a service-ready placement probe without an objective", () => {
    expect(resolveLearnerOutcome({ readiness: { ...readiness("ready"), objective: null } })).toMatchObject({
      kind: "ready", learner: { primary: { action: "start_lesson" } },
      adult: { objective: null }, serviceField: "readinessV2.state=ready",
    });
  });
  it.each(fixtures)("$case", (fixture) => {
    expect(fixture.fixtureVersion).toBe("learner-experience/1");
    const result = resolveLearnerOutcome(fixture.input);
    expect(result.version).toBe(LEARNER_OUTCOME_VERSION);
    expect({ kind: result.kind, primary: result.learner.primary.action, evidence: result.adult.evidence, serviceField: result.serviceField }).toEqual(fixture.expected);
    expect(result.register).toBe(fixture.input.register ?? null);
    if (fixture.context) expect(registerForGrade(fixture.context.enrolledGrade)).toBe(result.register);
    expect(result.learner.messageKey).toMatch(/^learnerOutcome\./);
    expect(result.learner.primary.labelKey).toMatch(/^learnerOutcome\.actions\./);
    expect(result.adult.reasonKey).toMatch(/^learnerOutcome\.adult\./);
    expect(JSON.stringify({ messageKey: result.learner.messageKey, values: result.learner.values })).not.toMatch(/grade|\b(?:prek|kindergarten)\b/i);
  });

  it("covers all seven product rows", () => {
    expect(new Set(fixtures.map((fixture) => fixture.expected.kind))).toEqual(new Set<LearnerOutcomeKind>([
      "ready", "bridge", "phase", "limited_evidence", "unavailable", "prek_not_observed", "interrupted",
    ]));
  });
});

describe("registerForGrade uses enrolled grade, never prerequisite grade", () => {
  it.each([
    ["PRE_K", "prek"], ["pre_k", "prek"], ["K", "k2"], [1, "k2"], ["2", "k2"],
    [3, "g38"], [5, "g38"], ["7", "g38"], [8, "g38"], [9, "g912"], ["12", "g912"],
    ["ADULT", null], ["adult", null], [undefined, null], [null, null], ["", null],
    ["unknown", null], ["Grade 7", null], ["PreK", null], [13, null], [0, null], [NaN, null],
  ])("%s → %s", (grade, expected) => expect(registerForGrade(grade)).toBe(expected));
});

describe("precedence and service truth", () => {
  it("interruption wins over gates, no observation, bridge and phase", () => {
    expect(resolveLearnerOutcome({ sync: "syncing", readiness: readiness("locked", ["consent_required"]), prekLevel: "not_observed", lessonGoal: { ...bridge, supports: [] }, step: { purpose: "transfer" } }).kind).toBe("interrupted");
  });
  it("gates win over no observation, bridge and phase", () => {
    expect(resolveLearnerOutcome({ prepareStatus: "support_unavailable", prekLevel: "not_observed", lessonGoal: { ...bridge, supports: [] }, step: { purpose: "practice" } }).kind).toBe("unavailable");
  });
  it("no observation wins over bridge; bridge wins over phase; phase wins over limited evidence", () => {
    const input: LearnerOutcomeInput = { lessonGoal: { ...bridge, supports: [] }, step: { purpose: "practice" }, readiness: readiness("practice_only") };
    expect(resolveLearnerOutcome({ ...input, prekLevel: "not_observed" }).kind).toBe("prek_not_observed");
    expect(resolveLearnerOutcome(input).kind).toBe("bridge");
    expect(resolveLearnerOutcome({ ...input, lessonGoal: null }).kind).toBe("phase");
  });
  it("preserves unknown reasons only in the adult explanation", () => {
    const result = resolveLearnerOutcome({ readiness: readiness("ready", ["unknown_grade_5_diagnostic", "no_inventory"]) });
    expect(result.adult.reasons).toEqual(["unknown_grade_5_diagnostic", "no_inventory"]);
    expect(result.learner.primary.action).toBe("check_later");
    expect(JSON.stringify(result.learner)).not.toContain("unknown_grade_5_diagnostic");
  });
  it.each(["consent_required", "not_entitled"])("%s belongs to family", (reason) => {
    expect(resolveLearnerOutcome({ readiness: readiness("locked", [reason]) }).adult.responsibleRole).toBe("family");
  });
  it.each(["unavailable", "locked"] as const)("%s with placement deferred permits an unmeasured lesson", (state) => {
    expect(resolveLearnerOutcome({ readiness: readiness(state, ["placement_deferred"]) })).toMatchObject({
      kind: "limited_evidence", learner: { primary: { action: "start_lesson" } },
    });
    expect(resolveLearnerOutcome({ readiness: readiness(state, ["placement_deferred", "no_inventory"]) }).kind).toBe("unavailable");
  });
  it.each(["no_inventory", "objective_unaligned", "model_unqualified"])("%s supports practice only when the service permits it", (reason) => {
    expect(resolveLearnerOutcome({ readiness: readiness("practice_only", [reason]) }).learner.primary.action).toBe("practice");
    const unavailable = resolveLearnerOutcome({ readiness: readiness("unavailable", [reason]) });
    expect(unavailable.learner.primary.action).toBe("request_adult_help");
    expect(unavailable.adult.responsibleRole).toBe("educator");
  });
  it.each(["missing_brain", "empty_curriculum", "subscription_needed", "weekly_limit_reached", "tutor_unavailable", "learner_inactive", "content_variant_unavailable", "support_unavailable", "baseline_required", "resume"] as const)("prepare gate %s stays unavailable", (prepareStatus) => {
    expect(resolveLearnerOutcome({ prepareStatus }).kind).toBe("unavailable");
  });
  it.each(["ended", "expired", "not_found", "different_tutor", "different_mode"] as const)("resume refusal %s starts fresh", (reason) => {
    expect(resolveLearnerOutcome({ resume: { status: "unavailable", reason } }).learner.primary.action).toBe("start_fresh");
  });
  it("returns to the goal only on an explicit target after a bridge", () => {
    expect(resolveLearnerOutcome({ prepareStatus: "ready", previousRole: "bridge" }).learner.primary.action).toBe("start_lesson");
    expect(resolveLearnerOutcome({ prepareStatus: "ready", lessonGoal: { ...bridge, supports: [], role: "target" } }).learner.primary.action).toBe("start_lesson");
  });
  it("keeps the service goal but never interpolates grade labels or raw reasons", () => {
    expect(resolveLearnerOutcome({ lessonGoal: { ...bridge, supports: [] } }).learner.values).toEqual({ goal: bridge.goal });
    for (const goal of ["Grade 5 energy", "5th grade energy", "Pre-K play", "Kindergarten counting"]) {
      expect(resolveLearnerOutcome({ lessonGoal: { ...bridge, goal, supports: [] } }).learner.values).toEqual({});
    }
  });
  it("does not infer credit from an independent label, practice, or a receipt", () => {
    expect(resolveLearnerOutcome({ prepareStatus: "ready", answer: { independence: "independent", validity: "valid" } }).adult.countsTowardMastery).toBeNull();
    expect(resolveLearnerOutcome({ answer: { practice: "guided" } }).adult).toMatchObject({ evidence: "guided", countsTowardMastery: false });
    expect(resolveLearnerOutcome({ answer: { independence: "supported", countsTowardMastery: true } }).adult.countsTowardMastery).toBe(false);
  });
  it("retains the objective and service bridge range for adults, never a learner grade", () => {
    const result = resolveLearnerOutcome(fixtures.find((fixture) => fixture.case === "grade7-science-bridge").input);
    expect(result.adult.objective?.id).toBe("science-prerequisite-5");
    expect(result.adult.bridge).toEqual({ kind: "foundation", warmUp: "Compare forms of energy", plannedSessions: { low: 2, high: 3 } });
  });
  it("uses access-barrier recovery even during a bridge or practice-only state", () => {
    for (const extra of [{ lessonGoal: { ...bridge, supports: [] } }, { readiness: readiness("practice_only") }]) {
      expect(resolveLearnerOutcome({ ...extra, answer: { accessBarrier: { supportKeys: ["audio"] } } }).learner.primary.action).toBe("keep_place_and_retry");
    }
  });
  it.each(["entry_check", "teaching", "practice", "independent_check", "retention", "transfer", "reflection"] as const)("preserves the actual purpose %s", (purpose) => {
    expect(resolveLearnerOutcome({ step: { purpose } })).toMatchObject({ kind: "phase", phase: purpose, adult: { evidence: "pending" } });
  });
  it("honors the support readiness block and keeps its reasons adult-only", () => {
    const supports: NonNullable<LearnerOutcomeInput["supports"]> = {
      requirementsVersion: "support-requirements/1", readinessVersion: "support-readiness/1", policyVersion: "support-conformance-policy/1",
      revision: 1, governingProfileStatus: "approved", readiness: { status: "blocked_recoverable", reasonCodes: ["client_capability_missing"], recoveryActions: ["retry"] },
      supports: [], compatibleResponseMethods: [], capabilityReportRequested: [], unmappedRequiredSupport: false,
    };
    expect(resolveLearnerOutcome({ supports, step: { purpose: "practice" } })).toMatchObject({
      kind: "unavailable", learner: { primary: { action: "request_adult_help" } },
      adult: { responsibleRole: "educator", reasons: ["client_capability_missing"] },
    });
  });
  it("does not promote an unscored or inconclusive answer to independent mastery", () => {
    for (const validity of ["unscored", "inconclusive"] as const) {
      const result = resolveLearnerOutcome({ answer: { independence: "independent", validity, countsTowardMastery: true } });
      expect(result.adult.evidence).toBe("none");
      expect(result.adult.countsTowardMastery).not.toBe(true);
    }
  });
  it("exposes the alternate exit/resume actions only on their service states", () => {
    expect(resolveLearnerOutcome({ prekLevel: "not_observed" }).learner.secondary?.action).toBe("end_activity");
    expect(resolveLearnerOutcome(fixtures.find((fixture) => fixture.case === "paused-saved-session").input).learner.secondary?.action).toBe("start_fresh");
    expect(resolveLearnerOutcome({ prepareStatus: "ready" }).learner.secondary).toBeNull();
  });
});
