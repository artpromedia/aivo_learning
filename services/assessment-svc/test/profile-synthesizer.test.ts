/**
 * Deterministic profile synthesizer (ADR 0009 §2) — the non-negotiable data
 * rules, pinned as tests:
 *
 *   A. adult reports NEVER alter placements/theta;
 *   B. adult evidence feeds strengths/supports/access needs;
 *   C. required accommodations + verified categories come only from official
 *      records; reported diagnoses stay unverified;
 *   D. contradictions are retained and published as ranges, never averaged;
 *   E. every assertion cites evidence ids;
 *   plus: AAC/eye-gaze/switch access never lowers placement, knowledge states
 *   become declared coverage gaps, absent evidence → not_assessed (never
 *   fabricated), and the confidence model replaces the binary coverage score.
 *
 * Pure — no DB, no Fastify.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  computeConfidence,
  synthesizeProfileRevision,
  type PersistedEvidence,
} from "../src/services/profile-synthesizer.js";

const NOW = "2026-07-24T00:00:00.000Z";

let idCounter = 0;
function ev(partial: Partial<PersistedEvidence>): PersistedEvidence {
  idCounter += 1;
  return {
    id: `ev-${idCounter}`,
    sourceAssessmentId: partial.sourceAssessmentId ?? `src-${idCounter}`,
    sourceKind: partial.sourceKind ?? "parent_assessment",
    contributorId: partial.contributorId ?? null,
    contributorRole: partial.contributorRole ?? "parent",
    evidenceKind: partial.evidenceKind ?? "informant_report",
    constructId: partial.constructId ?? "STR-01",
    domain: partial.domain ?? "strengths",
    ...partial,
  } as PersistedEvidence;
}

const BASELINE_REVISION = {
  id: "baseline-rev-1",
  profileVersion: 3,
  enrolledGrade: "4",
  targetCurriculumGrade: "4",
  academicPlacements: {
    math: {
      targetGrade: "4",
      currentInstructionalLevel: "3",
      currentIndependentLevel: "3",
      currentSupportedLevel: "4",
      confidence: 0.8,
    },
  },
  accessProfile: { responseMode: "touch", choiceCountMax: 4, requiresAAC: false },
  cognitiveProfile: { attentionEnduranceMinutes: 15 },
  prerequisiteGaps: [{ skillId: "math.g3.fractions", subjectKey: "math" }],
};

function synth(evidence: PersistedEvidence[], baseline: typeof BASELINE_REVISION | null = BASELINE_REVISION) {
  return synthesizeProfileRevision({
    tenantId: "t1",
    learnerId: "l1",
    evidence,
    baselineRevision: baseline,
    enrolledGradeFallback: "4",
    now: NOW,
  });
}

test("rule A: adult reports never alter academic placements", () => {
  const out = synth([
    ev({ constructId: "STR-01", value: ["Solving puzzles"], contributorRole: "parent" }),
    // Even an adult report ABOUT math cannot move the placement.
    ev({ constructId: "APA-01", domain: "academic_participation", value: "rarely", contributorRole: "teacher", evidenceKind: "direct_observation" }),
  ]);
  assert.deepEqual(out.academicPlacements, BASELINE_REVISION.academicPlacements);
  assert.deepEqual(out.prerequisiteGaps, BASELINE_REVISION.prerequisiteGaps);
});

test("independent and supported levels stay separate in the copied placement", () => {
  const out = synth([]);
  const math = out.academicPlacements["math"] as Record<string, string>;
  assert.equal(math.currentIndependentLevel, "3");
  assert.equal(math.currentSupportedLevel, "4");
});

test("AAC / switch / eye-gaze evidence sets access needs but NEVER lowers placement", () => {
  const out = synth([
    ev({ constructId: "COM-01", domain: "communication", value: ["AAC device or app"], contributorRole: "parent", setting: "home" }),
    ev({ constructId: "ACC-RESPONSE", domain: "access", value: "switch_scan", contributorRole: "parent" }),
  ]);
  assert.equal(out.accessProfile.requiresAAC, true);
  assert.equal(out.accessProfile.responseMode, "switch");
  // Placement untouched by access method.
  assert.deepEqual(out.academicPlacements, BASELINE_REVISION.academicPlacements);
});

test("D7: a baseline's global language band is never synthesized into a language cap; an adult cap is kept", () => {
  // Pre-D7 baseline revision: its global θ band sits in languageComplexityLevel
  // with no source. It is the baseline's measure, not an adult cap.
  const legacy = synth([], {
    ...BASELINE_REVISION,
    accessProfile: { ...BASELINE_REVISION.accessProfile, languageComplexityLevel: "2" } as any,
  });
  assert.equal(legacy.accessProfile.languageComplexityLevel, undefined);
  assert.equal(legacy.accessProfile.languageComplexitySource, undefined);
  assert.equal(legacy.accessProfile.baselineLanguageLevel, "2");

  // Current baseline revision: the global band is already baselineLanguageLevel.
  const current = synth([], {
    ...BASELINE_REVISION,
    accessProfile: { ...BASELINE_REVISION.accessProfile, baselineLanguageLevel: "3" } as any,
  });
  assert.equal(current.accessProfile.languageComplexityLevel, undefined);
  assert.equal(current.accessProfile.baselineLanguageLevel, "3");

  // An adult-set cap on the base is honoured as recorded, with its source.
  const adult = synth([], {
    ...BASELINE_REVISION,
    accessProfile: {
      ...BASELINE_REVISION.accessProfile,
      languageComplexityLevel: "2",
      languageComplexitySource: "iep",
      baselineLanguageLevel: "3",
    } as any,
  });
  assert.equal(adult.accessProfile.languageComplexityLevel, "2");
  assert.equal(adult.accessProfile.languageComplexitySource, "iep");
  assert.equal(adult.accessProfile.baselineLanguageLevel, "3");
});

test("rule C: reported diagnoses stay unverified; official categories verified; required accommodations official-only", () => {
  const out = synth([
    ev({ constructId: "HIS-DIAGNOSES", domain: "reported_history", value: ["autism_spectrum"], contributorRole: "parent" }),
    ev({ constructId: "IEP-CATEGORIES", domain: "official_record", value: ["speech_language_impairment"], contributorRole: "official", evidenceKind: "official_iep_504" }),
    ev({ constructId: "ACM-02", domain: "accommodations", value: ["Extended time"], contributorRole: "therapist", evidenceKind: "direct_observation" }),
    ev({ constructId: "IEP-ACCOMMODATIONS", domain: "accommodations", value: ["Read-aloud"], contributorRole: "official", evidenceKind: "official_iep_504" }),
  ]);
  const reported = (out.synthesisProfile as any).reportedContext as Array<Record<string, string>>;
  const diag = reported.find((r) => r.label === "autism_spectrum");
  assert.equal(diag?.verificationStatus, "unverified_report");
  const official = reported.find((r) => r.label === "speech_language_impairment");
  assert.equal(official?.verificationStatus, "verified_official");

  const required = out.accommodations.filter((a) => a.required);
  assert.deepEqual(required.map((a) => a.accommodation), ["Read-aloud"]);
  const therapist = out.accommodations.find((a) => a.accommodation === "Extended time");
  assert.equal(therapist?.required, false);
});

test("rule D: cross-setting frequency conflict is retained as a range, never averaged", () => {
  const out = synth([
    ev({ constructId: "EF-01", domain: "attention", value: "almost_always", contributorRole: "parent", setting: "home", scale: "freq4" }),
    ev({ constructId: "EF-01", domain: "attention", value: "rarely", contributorRole: "teacher", setting: "classroom", scale: "freq4", evidenceKind: "direct_observation" }),
  ]);
  const contradictions = (out.synthesisProfile as any).contradictions as Array<Record<string, unknown>>;
  assert.equal(contradictions.length, 1);
  const c = contradictions[0];
  assert.equal(c.constructId, "EF-01");
  assert.equal(c.rule, "freq_spread_gte_2_publish_range");
  assert.equal((c.positions as unknown[]).length, 2);
  // Also generates a testable hypothesis instead of resolving silently.
  const hypotheses = (out.synthesisProfile as any).hypotheses as unknown[];
  assert.equal(hypotheses.length >= 1, true);
});

test("rule E: every synthesized assertion cites evidence ids", () => {
  const out = synth([
    ev({ constructId: "STR-01", value: ["Solving puzzles"], contributorRole: "parent" }),
    ev({ constructId: "REG-01", domain: "regulation", value: ["Movement breaks"], contributorRole: "therapist", evidenceKind: "direct_observation" }),
  ]);
  const strengths = out.fieldProvenance["synthesisProfile.strengths"];
  assert.ok(strengths);
  assert.equal(strengths.evidenceIds.length >= 1, true);
  const reg = out.fieldProvenance["synthesisProfile.regulationSupports"];
  assert.ok(reg);
  assert.equal(reg.evidenceIds.length >= 1, true);
  assert.ok(out.fieldProvenance["academicPlacements"].evidenceIds.length >= 1);
});

test("declared knowledge states become coverage gaps, not guesses", () => {
  const out = synth([
    ev({ constructId: "EF-01", domain: "attention", knowledgeState: "not_observed", contributorRole: "caregiver" }),
  ]);
  const missing = (out.synthesisProfile as any).missingEvidence as Array<Record<string, unknown>>;
  assert.ok(missing.some((m) => m.constructId === "EF-01" && m.reason === "not_observed"));
});

test("no baseline → placements not_assessed and declared missing, never defaulted", () => {
  const out = synth([ev({ constructId: "STR-01", value: ["Kindness & empathy"] })], null);
  assert.deepEqual(out.academicPlacements, {});
  const missing = (out.synthesisProfile as any).missingEvidence as Array<Record<string, unknown>>;
  assert.ok(missing.some((m) => m.domain === "academic_placement"));
});

test("caregiver attribution is preserved on provenance without implying authority", () => {
  const out = synth([
    ev({ constructId: "STR-01", value: ["Helping others"], contributorRole: "caregiver", contributorRelationship: "after-school caregiver" }),
  ]);
  const prov = out.fieldProvenance["synthesisProfile.strengths"];
  assert.deepEqual(prov.sourceRoles, ["caregiver"]);
  assert.equal(prov.verification, "reported");
});

test("confidence: single adult report capped at 0.5; convergent roles higher; contradiction capped low", () => {
  const single = computeConfidence([ev({ evidenceKind: "informant_report" })], false);
  assert.ok(single <= 0.5, `single informant ${single} must be ≤ 0.5`);

  const convergent = computeConfidence(
    [
      ev({ evidenceKind: "informant_report", contributorRole: "parent", setting: "home" }),
      ev({ evidenceKind: "direct_observation", contributorRole: "teacher", setting: "classroom" }),
    ],
    false,
  );
  assert.ok(convergent > single, "convergent multi-role must beat a single report");

  const contradicted = computeConfidence(
    [
      ev({ evidenceKind: "informant_report", contributorRole: "parent" }),
      ev({ evidenceKind: "direct_observation", contributorRole: "teacher" }),
    ],
    true,
  );
  assert.ok(contradicted <= 0.45, `contradicted ${contradicted} must be ≤ 0.45`);
});

test("evidence sufficiency reports per-domain levels instead of a binary coverage score", () => {
  const out = synth([
    ev({ constructId: "STR-01", value: ["Solving puzzles"], contributorRole: "parent" }),
    ev({ constructId: "STR-01", value: ["Noticing patterns"], contributorRole: "teacher", evidenceKind: "direct_observation" }),
    ev({ constructId: "SEN-01", domain: "sensory", value: ["loudNoises"], contributorRole: "parent" }),
  ]);
  const suff = (out.synthesisProfile as any).evidenceSufficiency as Array<{ domain: string; level: string }>;
  assert.equal(suff.find((s) => s.domain === "strengths")?.level, "sufficient");
  assert.equal(suff.find((s) => s.domain === "sensory")?.level, "provisional");
  // Core domains with nothing at all are surfaced as not_assessed.
  assert.equal(suff.find((s) => s.domain === "regulation")?.level, "not_assessed");
});

test("determinism: same bundle in, same revision out", () => {
  const evidence = [
    ev({ constructId: "STR-01", value: ["Solving puzzles"], contributorRole: "parent" }),
    ev({ constructId: "EF-01", domain: "attention", value: "often", contributorRole: "teacher", scale: "freq4", evidenceKind: "direct_observation" }),
  ];
  const a = synth(evidence);
  const b = synth(evidence);
  assert.deepEqual(a, b);
});
