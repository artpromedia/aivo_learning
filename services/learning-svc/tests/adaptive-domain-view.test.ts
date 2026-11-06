/**
 * Workstream 8 adult read models — pure builders. Pins the design
 * invariants: evidence class on every value, target ≠ bridge, no mastery
 * percentage (an evidence-VOLUME meter only), nothing inferred across
 * domains, exact grade equivalents never shown without a pinned scale,
 * regression visible and causal, missing data rendered as absence.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildLessonInstructionContract, PROGRESSION_POLICY, type AccessPlan } from "@aivo/pedagogy";
import {
  buildDomainDetail,
  buildDomainSummary,
  buildSessionAdaptiveSummary,
  summarizeConformance,
  type DomainInputs,
} from "../src/services/adaptive-domain-view.js";
import { deriveSkillEvidenceState } from "../src/services/skill-evidence-state.js";

const NOW = new Date("2026-10-15T12:00:00Z");
const PLAN: AccessPlan = {
  languageComplexity: "4", readingDemand: "4", visualSupport: "moderate", audioSupport: true, responseMode: "touch",
  choiceCount: 3, stepSize: "small", examplesRequired: 2, hintPolicy: "after_first_error", promptHierarchy: ["model"],
  breakPolicy: "frequent", estimatedSessionLengthMinutes: 15, scaffoldLevel: "moderate",
};

function contract(status: "validated" | "bridge_only") {
  const target = status === "validated"
    ? { subjectId: "Math", targetGrade: "6", framework: "CCSS", standardCode: "6.RP.A.3", standardDescription: "Use ratio and rate reasoning.", unit: "Ratios", lessonObjective: "Use ratio and rate reasoning to solve real-world problems", prerequisiteSkills: ["ccss-math.4.NF.A.1"], targetSkillId: "ccss-math.6.RP.A.3", curriculumSource: "teacher_plan" as const, objectiveGradeBand: "6", targetStatus: "validated" as const, creditsTargetGrade: true, remediation: null }
    : { subjectId: "Math", targetGrade: "6", framework: "CCSS-Math", standardCode: "4.NF.A.1", standardDescription: "Equivalent fractions", unit: "Math", lessonObjective: "Explain equivalent fractions", prerequisiteSkills: [], targetSkillId: "ccss-math.4.NF.A.1", curriculumSource: "aivo_default" as const, objectiveGradeBand: "4", targetStatus: "bridge_only" as const, creditsTargetGrade: false, remediation: "pin_canonical_objective_or_sequence_on_grade_skill" as const };
  return buildLessonInstructionContract({
    builtAt: "2026-10-14T10:00:00.000Z",
    scope: { tenantId: "t", learnerId: "l", tutorSlug: "nova", subject: "Math", subjectKey: "math", mode: "lesson", profileRevisionId: "rev-4", profileVersion: 4, profileReviewStatus: "approved", brainStateId: "b", brainVersion: 1, brainApprovalStatus: "approved", consentEffective: null },
    curriculum: { target, enrolledGrade: "6", targetGrade: "6", deliveryLevel: "4", gradeTargetSource: "alignment", curriculumVersionId: "cv-2024.2", objectiveId: "obj-1", sourceType: "teacher_uploaded_plan" },
    skills: {
      targetSkill: { id: target.targetSkillId, title: status === "validated" ? "Ratio & rate reasoning" : "Equivalent fractions", gradeBand: target.objectiveGradeBand!, standardCode: target.standardCode },
      bridgeSkills: status === "validated" ? [{ id: "ccss-math.4.NF.A.1", title: "Equivalent fractions", gradeBand: "4", standardCode: "4.NF.A.1", reason: "needed for ratios" }] : [],
    },
    access: { plan: PLAN, requiredAccommodations: ["read_aloud"], scaffoldRung: 2 },
    language: { instructionLanguage: "en" },
    sequence: { scoringMode: "graded" },
    provenance: { plannerVersion: "p", sequencerVersion: "s", selectionReasonCodes: [], scriptMode: "authored_only" },
  });
}

const SESSIONS = [
  { id: "s-2291", startedAt: "2026-10-14T10:00:00Z", completedAt: "2026-10-14T10:22:00Z", contentSource: "generated", fallbackReason: null, qualityGateResult: { instructionContract: { digest: "sha256:x", servedRole: "target", targetStatus: "validated" }, contractConformance: { fullyVerified: false, hardFailure: false } }, masteryAfter: { "ccss-math.6.RP.A.3": 72, "ccss-math.4.NF.A.1": 40 } },
  { id: "s-2275", startedAt: "2026-10-12T10:00:00Z", completedAt: "2026-10-12T10:20:00Z", contentSource: "authored", fallbackReason: null, qualityGateResult: null, masteryAfter: { "ccss-math.6.NS.B.2": 85, "ccss-math.4.NF.A.1": 85 } },
  { id: "s-2260", startedAt: "2026-10-09T10:00:00Z", completedAt: "2026-10-09T10:20:00Z", contentSource: "authored", fallbackReason: null, qualityGateResult: null, masteryAfter: { "ccss-math.6.NS.B.2": 80, "ccss-math.4.NF.A.1": 80 } },
];
const ROWS = [
  { id: "m1", skillId: "ccss-math.6.RP.A.3", standardCode: "6.RP.A.3", outcome: "mastered_with_support", attempted: 4, correct: 3, hintsUsed: 1, supportLevel: 2, inputMode: "tap", lessonSessionId: "s-2291", createdAt: "2026-10-14T10:22:00Z", modelVersion: "adaptive-planner/1" },
  { id: "m2", skillId: "ccss-math.4.NF.A.1", standardCode: null, outcome: "emerging", attempted: 2, correct: 1, hintsUsed: 0, supportLevel: 2, inputMode: "tap", lessonSessionId: "s-2291", createdAt: "2026-10-14T10:22:00Z", modelVersion: "adaptive-planner/1" },
  { id: "m3", skillId: "ccss-math.6.NS.B.2", standardCode: "6.NS.B.2", outcome: "mastered_independent", attempted: 4, correct: 4, hintsUsed: 0, supportLevel: 1, inputMode: "tap", lessonSessionId: "s-2275", createdAt: "2026-10-12T10:20:00Z", modelVersion: "adaptive-planner/1" },
];

function inputs(over: Partial<DomainInputs> = {}): DomainInputs {
  return {
    tutorSlug: "nova", subject: "Math", subjectKey: "math", scoringMode: "graded",
    latestPlan: { lessonSessionId: "s-2291", createdAt: "2026-10-14T10:00:00Z", contract: contract("validated"), conformance: { contractVersion: "lesson-instruction-contract/1", contractDigest: "sha256:x", servedRole: "target", checks: [], hardFailure: false, fullyVerified: false }, targetStandard: null, contentSource: "generated" },
    masteryRows: ROWS,
    skillEvidence: deriveSkillEvidenceState(SESSIONS, { now: NOW }),
    academic: { state: "provisional", independentBand: "4", supportedBand: "5", instructionalBand: "4", sufficiency: "provisional", assessedAt: "2026-10-01T00:00:00Z" },
    sessions: SESSIONS,
    explanations: [],
    now: NOW,
    ...over,
  };
}

test("D: independent and supported tiles are separate; the bridge skill is labelled a bridge and never credits a standard", () => {
  const d = buildDomainDetail(inputs());
  assert.deepEqual(d.independent.map((t) => t.skillId), ["ccss-math.6.NS.B.2"]);
  const bridge = d.supported.find((t) => t.skillId === "ccss-math.4.NF.A.1")!;
  assert.equal(bridge.isBridge, true);
  assert.equal(bridge.standardCode, null);
  assert.equal(d.target!.targetStatus, "validated");
  assert.equal(d.target!.bridgeSkills[0]!.id, "ccss-math.4.NF.A.1");
});

test("D: the estimate is a sentence + volume meter, never a mastery %, and exact grade equivalents are withheld without a pinned scale", () => {
  const d = buildDomainDetail(inputs());
  assert.match(d.estimate.text, /grade-6 target/);
  assert.match(d.estimate.text, /Equivalent fractions bridge/);
  assert.equal(d.estimate.volume.required, PROGRESSION_POLICY.estimateConfidentMinIndependentItems);
  assert.equal(d.estimate.volume.independentItems, 0, "volume counts independent items on the BOUND skills only (6.NS.B.2 is not bound)");
  assert.equal(d.estimate.confidenceTier, "none");
  assert.equal(d.estimate.exactGradeEquivalent.shown, false);
  assert.equal(d.estimate.exactGradeEquivalent.reason, "no_validated_scale_pinned");
  assert.ok(!("masteryPercent" in d.estimate));
});

test("D: a bridge_only plan says nothing counts toward the target grade", () => {
  const d = buildDomainDetail(inputs({ latestPlan: { lessonSessionId: "s-1", createdAt: null, contract: contract("bridge_only"), conformance: null, targetStandard: null, contentSource: "authored" } }));
  assert.equal(d.target!.creditsTargetGrade, false);
  assert.match(d.estimate.text, /nothing here counts toward grade 6/);
});

test("D: a domain with no baseline, no plan and no evidence is not assessed — and not guessed from another domain", () => {
  const empty = inputs({ tutorSlug: "cadence", subject: "Music", subjectKey: "music", latestPlan: null, masteryRows: [], academic: null, sessions: [], skillEvidence: new Map() });
  const s = buildDomainSummary(empty);
  assert.equal(s.evidenceClass, "not_assessed");
  assert.equal(s.evidenceBasis, "none");
  // entryCheck is an availability object (P2): no registered policy for a
  // non-covered domain → available:false, reason 'no_policy' — never a guess.
  assert.deepEqual(s.entryCheck, { available: false, reason: "no_policy", sessionId: null, status: null });
  const d = buildDomainDetail(empty);
  assert.equal(d.estimate.confidenceTier, "none");
  assert.match(d.estimate.text, /No lesson plan/);
  // A no-policy domain has no runnable entry check — it must never appear in
  // nextChecks as if it were startable.
  assert.equal(d.nextChecks.some((c) => c.kind === "entry_check"), false);
});

test("D: next checks come from the policy retention plan and are explicitly NOT scheduled", () => {
  const d = buildDomainDetail(inputs());
  const retention = d.nextChecks.find((c) => c.kind === "retention")!;
  assert.equal(retention.scheduled, false);
  assert.equal(retention.dueAt, new Date(Date.parse("2026-10-14T10:22:00Z") + PROGRESSION_POLICY.retentionCheckAfterDays * 86_400_000).toISOString());
});

test("F: independent vs supported vs uncertain, with the regression visible and causal", () => {
  const f = buildSessionAdaptiveSummary({
    session: { ...SESSIONS[0]!, tutorSlug: "nova", subject: "Math" },
    plan: inputs().latestPlan,
    sessionRows: ROWS.filter((r) => r.lessonSessionId === "s-2291"),
    skillEvidence: deriveSkillEvidenceState(SESSIONS, { now: NOW }),
    sessionExplanations: [{ id: "e1", decision: "scaffold rung change", parentFacingSummary: "Hide the worked example next time.", teacherFacingSummary: "Scaffold rung 2 → 1 PROPOSED (evidence-based fade)", learnerFacingSummary: "", confidence: 0.8, createdAt: "2026-10-14T10:22:00Z", lessonSessionId: "s-2291" }],
    recentExplanations: [],
    sessionsCompleted: 3,
  });
  assert.equal(f.durationMinutes, 22);
  assert.equal(f.independent.length, 0);
  assert.equal(f.supported.find((s) => s.skillId === "ccss-math.6.RP.A.3")!.reason, "hint_or_scaffold");
  const bridgeUncertain = f.uncertain.find((u) => u.skillId === "ccss-math.4.NF.A.1")!;
  assert.equal(bridgeUncertain.status, "regressed");
  assert.ok(f.recentChanges.some((c) => c.kind === "regression" && /older high score did not hide/.test(c.text)));
  const kinds = f.nextChanges.map((c) => c.kind);
  assert.deepEqual(kinds, ["keep", "fade_reversible", "check", "unchanged"]);
  assert.equal(f.lastingVsDone.retentionChecks.tracked, false);
});

test("Admin 2: conformance counts read the persisted contract/conformance facts and never claim what is not observable", () => {
  const c = summarizeConformance(
    [
      { contentSource: "generated", fallbackReason: null, qualityGateResult: { instructionContract: { digest: "d", servedRole: "target" }, contractConformance: { fullyVerified: true, hardFailure: false }, groundingReceipt: { cacheProvenance: { groundingKey: "k" } } } },
      { contentSource: "authored", fallbackReason: null, qualityGateResult: { instructionContract: { digest: "d", servedRole: "unbound" }, contractConformance: { fullyVerified: false, hardFailure: true } } },
      { contentSource: "authored_fallback", fallbackReason: "cached_inputs_mismatch", qualityGateResult: null },
    ],
    7,
  );
  assert.equal(c.sessionsServed, 3);
  assert.equal(c.contractBound, 2);
  assert.equal(c.servedRoleTarget, 1);
  assert.equal(c.servedRoleUnbound, 1);
  assert.equal(c.hardFailures, 1);
  assert.equal(c.cacheHitsWithOriginalReceipt, 1);
  assert.equal(c.byFallbackReason.cached_inputs_mismatch, 1);
  assert.equal(c.webLocalPrepareUses.observable, false);
  assert.equal(c.crossTenantCacheReads.byConstruction, 0);
});

test("WS4: pinned unexpired validated artifact passes the exact-grade-equivalent claim through", () => {
  const d = buildDomainDetail(inputs({
    scaleClaim: {
      kind: "point", value: 4.5, resolution: 0.5, artifactId: "cal-math/1",
      expiresAt: "2027-01-01T00:00:00Z", withdrawnAt: null, approved: true, now: "2026-10-15T12:00:00Z",
    },
  }));
  assert.deepEqual(d.estimate.exactGradeEquivalent, {
    shown: true, value: 4.5, precision: 0.5, artifactId: "cal-math/1", expiresAt: "2027-01-01T00:00:00Z",
  });
});

test("WS4: an expired pinned artifact reports scale_expired with expiredAt", () => {
  const d = buildDomainDetail(inputs({
    scaleClaim: {
      kind: "point", value: 4.5, resolution: 0.5, artifactId: "cal-math/1",
      expiresAt: "2026-01-01T00:00:00Z", withdrawnAt: null, approved: true, now: "2026-10-15T12:00:00Z",
    },
  }));
  assert.deepEqual(d.estimate.exactGradeEquivalent, {
    shown: false, reason: "scale_expired", expiredAt: "2026-01-01T00:00:00Z",
  });
});

test("WS4: no claim / unapproved / withdrawn stays no_validated_scale_pinned", () => {
  assert.equal(buildDomainDetail(inputs()).estimate.exactGradeEquivalent.reason, "no_validated_scale_pinned");
  for (const sc of [
    { kind: "policy_band", value: null, resolution: null, artifactId: null, expiresAt: null, withdrawnAt: null, approved: true, now: "2026-10-15T12:00:00Z" },
    { kind: "point", value: 4.5, resolution: 0.5, artifactId: "cal-math/1", expiresAt: null, withdrawnAt: "2026-10-01T00:00:00Z", approved: true, now: "2026-10-15T12:00:00Z" },
    { kind: "point", value: 4.5, resolution: 0.5, artifactId: "cal-math/1", expiresAt: null, withdrawnAt: null, approved: false, now: "2026-10-15T12:00:00Z" },
  ]) {
    const d = buildDomainDetail(inputs({ scaleClaim: sc }));
    assert.equal(d.estimate.exactGradeEquivalent.shown, false);
    assert.equal(d.estimate.exactGradeEquivalent.reason, "no_validated_scale_pinned");
  }
});

/* ---------------- BK-F2: readable catalogue fields on D ------------------ */

test("BK-F2: tiles and ledger rows carry the catalogue label, subject, subDomain, gradeBand and frameworkRefs", async () => {
  const { getSkillCatalogue } = await import("../src/services/skill-catalogue.js");
  const d = buildDomainDetail(inputs({ catalogue: getSkillCatalogue() }));
  assert.equal(d.skillCatalogue, "available");
  const ratio = d.supported.find((t) => t.skillId === "ccss-math.6.RP.A.3")!;
  assert.equal(ratio.label, "Use ratio and rate reasoning");
  assert.equal(ratio.subject, "math");
  assert.equal(ratio.subDomain, "ratios-proportional-relationships");
  assert.equal(ratio.gradeBand, "6");
  assert.deepEqual(ratio.frameworkRefs, [{ framework: "CCSS-Math", code: "6.RP.A.3" }]);
  // The old tile fields are untouched.
  assert.equal(ratio.standardCode, "6.RP.A.3");
  assert.equal(ratio.state, "mastered_with_support");
  for (const row of d.ledger) {
    assert.equal(typeof row.label, "string", row.skillId);
    assert.equal(row.subject, "math");
    assert.ok(row.subDomain, row.skillId);
  }
  // The domain summary is unchanged by the catalogue.
  assert.deepEqual(buildDomainSummary(inputs({ catalogue: getSkillCatalogue() })), buildDomainSummary(inputs()));
});

test("BK-F2: a skill the catalogue does not know keeps its fields and gets nulls; no catalogue → nulls + unavailable", async () => {
  const { getSkillCatalogue } = await import("../src/services/skill-catalogue.js");
  const rows = [...ROWS, { ...ROWS[0]!, id: "m9", skillId: "nova.legacy.unknown", standardCode: "AIVO.MATH.6.X" }];
  const d = buildDomainDetail(inputs({ masteryRows: rows, catalogue: getSkillCatalogue() }));
  const unknown = d.supported.find((t) => t.skillId === "nova.legacy.unknown")!;
  assert.equal(unknown.standardCode, "AIVO.MATH.6.X");
  assert.deepEqual(
    { label: unknown.label, subject: unknown.subject, subDomain: unknown.subDomain, gradeBand: unknown.gradeBand, frameworkRefs: unknown.frameworkRefs },
    { label: null, subject: null, subDomain: null, gradeBand: null, frameworkRefs: null },
  );
  const bare = buildDomainDetail(inputs());
  assert.equal(bare.skillCatalogue, "unavailable");
  assert.ok([...bare.independent, ...bare.supported].every((t) => t.label === null && t.frameworkRefs === null));
  assert.ok(bare.ledger.every((r) => r.label === null && r.subDomain === null));
});
