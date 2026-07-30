/**
 * Adaptive-profile writer — composition guarantees (Correction Initiative §2):
 *
 *   - targetGrade is ALWAYS the enrolled band; no θ, however low, lowers it;
 *   - currentIndependentLevel comes from the independent θ only;
 *   - currentSupportedLevel rises ONE band above independent when the
 *     supported-retest pass showed a boost, clamped to the target band;
 *   - without a boost, supported == independent (no invented ability);
 *   - unresolvable enrolled grade ⇒ null (the target is never guessed);
 *   - access facts are baseline-honest: reading difficulty ⇒ read-aloud,
 *     but AAC / sensory needs are NEVER inferred from a placement score.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  composeAdaptiveProfileRow,
  composeDomainPlacement,
  placementConfidence,
  type ComposeProfileInput,
} from "../src/services/adaptive-profile-writer.js";
import type { BaselineResult } from "@aivo/adaptive-baseline";

const NOW = "2026-07-04T12:00:00.000Z";

function resultWith(over: Partial<BaselineResult["profile"]> = {}, finalTheta = -1.2): BaselineResult {
  return {
    finalTheta,
    itemsAdministered: 18,
    profile: {
      modalityFit: [{ modality: "visual", accuracy: 0.8, n: 10 }],
      processingSpeedMs: 8000,
      frustrationRate: 0.1,
      attentionRunLength: 12,
      thetaPlacement: Math.round(finalTheta * 10) / 10,
      frustrationTolerance: "high",
      ...over,
    },
  };
}

function inputWith(over: Partial<ComposeProfileInput> = {}): ComposeProfileInput {
  return {
    learnerId: "learner-1",
    tenantId: "tenant-1",
    enrolledGradeRaw: "4",
    result: resultWith(),
    subjectThetas: { math: -1.2 },
    retestSummaries: {},
    subjectItemCounts: { math: 8 },
    readingDifficulty: false,
    now: NOW,
    ...over,
  };
}

test("the canonical scenario: grade-4 learner, grade-2 independent math, boost ⇒ grade-3 supported", () => {
  // θ=-0.6 ∈ [-1.0, -0.3) against enrolled grade 4 ⇒ offset 2 ⇒ independent grade 2.
  const row = composeAdaptiveProfileRow(
    inputWith({
      subjectThetas: { math: -0.6 },
      retestSummaries: { math: { attempted: 4, helped: 3, supportBoost: true } },
    }),
  )!;
  const math = row.academicPlacements["math"]!;
  assert.equal(math.targetGrade, "4"); // NEVER lowered
  assert.equal(math.currentIndependentLevel, "2");
  assert.equal(math.currentSupportedLevel, "3"); // one band up with the boost
  assert.equal(math.currentInstructionalLevel, "3"); // instruction at the frontier
  assert.deepEqual(math.evidenceSources, ["baseline_adaptive", "supported_retest"]);
});

test("no boost ⇒ supported == independent; no ability is invented", () => {
  const row = composeAdaptiveProfileRow(
    inputWith({
      retestSummaries: { math: { attempted: 4, helped: 1, supportBoost: false } },
    }),
  )!;
  const math = row.academicPlacements["math"]!;
  assert.equal(math.currentSupportedLevel, math.currentIndependentLevel);
  // The retest still ran, so it is still cited as evidence.
  assert.ok(math.evidenceSources.includes("supported_retest"));
});

test("no retest pass at all ⇒ evidence is baseline-only", () => {
  const row = composeAdaptiveProfileRow(inputWith())!;
  assert.deepEqual(row.academicPlacements["math"]!.evidenceSources, ["baseline_adaptive"]);
});

test("supported level clamps to the target band — never above the enrolled grade", () => {
  // High θ ⇒ independent AT the enrolled band; a boost cannot push past it.
  const p = composeDomainPlacement({
    theta: 1.0,
    enrolledBand: "4",
    retest: { attempted: 3, helped: 3, supportBoost: true },
    itemCount: 8,
    now: NOW,
  });
  assert.equal(p.currentIndependentLevel, "4");
  assert.equal(p.currentSupportedLevel, "4");
});

test("a very low θ NEVER lowers the target grade", () => {
  const p = composeDomainPlacement({
    theta: -3.5,
    enrolledBand: "6",
    retest: undefined,
    itemCount: 8,
    now: NOW,
  });
  assert.equal(p.targetGrade, "6");
  assert.equal(p.currentIndependentLevel, "3"); // offset 3, floor of the ladder walk
});

test("unresolvable enrolled grade ⇒ null (the target is never guessed)", () => {
  assert.equal(composeAdaptiveProfileRow(inputWith({ enrolledGradeRaw: null })), null);
  assert.equal(composeAdaptiveProfileRow(inputWith({ enrolledGradeRaw: "unknown" })), null);
});

test("confidence ramps with independent evidence volume", () => {
  assert.equal(placementConfidence(0), 0.25);
  assert.equal(placementConfidence(3), 0.25); // below the 4-item floor
  assert.equal(placementConfidence(4), 0.25);
  assert.equal(placementConfidence(6), 0.63);
  assert.equal(placementConfidence(8), 1);
  assert.equal(placementConfidence(50), 1);
});

test("reading difficulty ⇒ read-aloud + audio; but AAC/sensory are NEVER inferred from θ", () => {
  const row = composeAdaptiveProfileRow(inputWith({ readingDifficulty: true }))!;
  const access = row.accessProfile as Record<string, unknown>;
  assert.equal(access.requiresReadAloud, true);
  assert.equal(access.audioSupportRequired, true);
  // Adult-sourced facts stay at their least-assuming defaults.
  assert.equal(access.requiresAAC, false);
  assert.equal(access.requiresSensoryBreaks, false);
  assert.equal(access.requiresVisualSchedule, false);
  assert.equal(access.responseMode, "touch");
});

/**
 * REGRESSION (P0 — AIVO-P0-03): the learner's OWN access-check answers must
 * reach the finalized profile.
 *
 * The web and mobile runners asked the learner how they wanted to respond
 * (touch / keyboard / speech / partner) and whether they wanted read-aloud,
 * then called start with no arguments at all — so the answers never left the
 * browser. The server could not honour them while choosing items, and this
 * composer stamped a hardcoded `responseMode: "touch"` over whatever the
 * learner had actually said. A learner who told us they answer with a partner
 * was recorded as a touch responder.
 *
 * Learner self-report is first-party evidence about HOW a learner responds. It
 * is not a placement signal, so it may set these access dimensions directly —
 * while still never touching θ (asserted below).
 */
test("the learner's chosen response mode is recorded, not overwritten with the default", () => {
  const row = composeAdaptiveProfileRow(
    inputWith({ accessPreferences: { responseMode: "partner", readAloud: "onRequest" } }),
  )!;
  const access = row.accessProfile as Record<string, unknown>;
  assert.equal(access.responseMode, "partner");
  // Partner-assisted response is NOT an AAC assertion — that stays adult-sourced.
  assert.equal(access.requiresAAC, false);
});

test("read-aloud 'always' ⇒ read-aloud + audio support, even with no reading difficulty", () => {
  const row = composeAdaptiveProfileRow(
    inputWith({ readingDifficulty: false, accessPreferences: { readAloud: "always" } }),
  )!;
  const access = row.accessProfile as Record<string, unknown>;
  assert.equal(access.requiresReadAloud, true);
  assert.equal(access.audioSupportRequired, true);
});

test("read-aloud 'off'/'onRequest' does not assert a read-aloud requirement", () => {
  for (const readAloud of ["off", "onRequest"] as const) {
    const row = composeAdaptiveProfileRow(
      inputWith({ readingDifficulty: false, accessPreferences: { readAloud } }),
    )!;
    const access = row.accessProfile as Record<string, unknown>;
    assert.equal(access.requiresReadAloud, false, readAloud);
    assert.equal(access.audioSupportRequired, false, readAloud);
  }
});

test("no access check answers ⇒ the neutral defaults still stand", () => {
  const row = composeAdaptiveProfileRow(inputWith({ accessPreferences: undefined }))!;
  const access = row.accessProfile as Record<string, unknown>;
  assert.equal(access.responseMode, "touch");
  assert.equal(access.requiresReadAloud, false);
});

test("adult/official access context sets AAC + read-aloud, cites its sources, and yields to self-report", () => {
  const ctx = {
    requiresReadAloud: true,
    requiresAAC: true,
    responseMode: "keyboard",
    sources: { profileRevisionId: "rev-1", profileVersion: 2, iepProfileIds: ["iep-1", "iep-2"] },
  };
  const row = composeAdaptiveProfileRow(inputWith({ accessContext: ctx }))!;
  const access = row.accessProfile as Record<string, unknown>;
  // requiresAAC is legitimately adult-sourced — the one place it may be set.
  assert.equal(access.requiresAAC, true);
  assert.equal(access.requiresReadAloud, true);
  assert.equal(access.responseMode, "keyboard"); // no self-report → adult record
  // Every adult-sourced fact cites its rows.
  const provenance = row.evidenceProvenance.map((p) => p.detail).join(" | ");
  assert.match(provenance, /rev-1/);
  assert.match(provenance, /iep-1/);
  assert.match(provenance, /iep-2/);

  // Self-advocacy wins over the file: the learner's own choice beats ctx.
  const withPrefs = composeAdaptiveProfileRow(
    inputWith({ accessContext: ctx, accessPreferences: { responseMode: "speech" } }),
  )!;
  assert.equal((withPrefs.accessProfile as Record<string, unknown>).responseMode, "speech");
});

test("access context NEVER moves placement (ADR 0009 Rule A holds for adult evidence too)", () => {
  const base = composeAdaptiveProfileRow(inputWith({}))!;
  const withCtx = composeAdaptiveProfileRow(
    inputWith({
      accessContext: {
        requiresReadAloud: true,
        requiresAAC: true,
        responseMode: "partner",
        sources: { profileRevisionId: "rev-9", profileVersion: 1, iepProfileIds: ["iep-9"] },
      },
    }),
  )!;
  assert.deepEqual(withCtx.academicPlacements, base.academicPlacements);
  assert.equal(withCtx.targetCurriculumGrade, base.targetCurriculumGrade);
});

test("access preferences NEVER move placement (ADR 0009 Rule A)", () => {
  const base = composeAdaptiveProfileRow(inputWith({ accessPreferences: undefined }))!;
  for (const responseMode of ["touch", "keyboard", "speech", "partner"] as const) {
    for (const readAloud of ["always", "onRequest", "off"] as const) {
      const row = composeAdaptiveProfileRow(
        inputWith({ accessPreferences: { responseMode, readAloud } }),
      )!;
      // Presentation changed; measurement did not.
      assert.deepEqual(row.academicPlacements, base.academicPlacements, `${responseMode}/${readAloud}`);
      assert.equal(row.targetCurriculumGrade, base.targetCurriculumGrade);
    }
  }
});

test("frustration/attention proxies NEVER shape access defaults (ADR 0009 §4)", () => {
  // The old writer narrowed choiceCountMax from frustrationTolerance and
  // shortened chunks / minted an endurance figure from attentionRunLength —
  // behavioral claims built on accuracy. Access dimensions now stay at
  // neutral defaults here; adult/therapist EVIDENCE refines them in the
  // synthesized revision with citations.
  const row = composeAdaptiveProfileRow(
    inputWith({
      result: resultWith({ frustrationTolerance: "low", attentionRunLength: 3 }),
    }),
  )!;
  const access = row.accessProfile as Record<string, unknown>;
  assert.equal(access.choiceCountMax, 4);
  assert.equal(access.instructionChunkSize, "medium");
  const cognitive = row.cognitiveProfile as Record<string, unknown>;
  assert.equal(cognitive.attentionEnduranceMinutes, 15); // neutral default
});

test("slow processing raises the time multiplier", () => {
  const row = composeAdaptiveProfileRow(
    inputWith({ result: resultWith({ processingSpeedMs: 25_000 }) }),
  )!;
  assert.equal((row.accessProfile as Record<string, unknown>).processingTimeMultiplier, 1.5);
});

test("subject keys canonicalize; provenance records the dynamic pass", () => {
  const row = composeAdaptiveProfileRow(
    inputWith({
      subjectThetas: { Mathematics: -0.5, ela: -1.4 },
      subjectItemCounts: { math: 6, reading: 5 },
      retestSummaries: { reading: { attempted: 2, helped: 2, supportBoost: true } },
    }),
  )!;
  assert.ok(row.academicPlacements["math"]);
  assert.ok(row.academicPlacements["reading"]);
  // θ=-1.4 vs enrolled 4 ⇒ independent grade 1; the boost lifts one band to 2.
  assert.equal(row.academicPlacements["reading"]!.currentIndependentLevel, "1");
  assert.equal(row.academicPlacements["reading"]!.currentSupportedLevel, "2");
  assert.equal(row.evidenceProvenance.length, 2);
  assert.match(row.evidenceProvenance[1]!.detail, /supported-retest/);
});

test("reading placement drives readingAccessLevel; global θ drives language band", () => {
  const row = composeAdaptiveProfileRow(
    inputWith({
      result: resultWith({}, -0.1), // global: -0.1 ∈ [-0.3, 0.4) ⇒ offset 1 ⇒ grade 3
      subjectThetas: { reading: -1.4 }, // reading: -1.4 < -1.0 ⇒ offset 3 ⇒ grade 1
      subjectItemCounts: { reading: 5 },
    }),
  )!;
  const access = row.accessProfile as Record<string, unknown>;
  assert.equal(access.readingAccessLevel, row.academicPlacements["reading"]!.currentIndependentLevel);
  assert.equal(access.languageComplexityLevel, "3");
});

test("the profile row is a baseline revision anchored to the enrolled band", () => {
  const row = composeAdaptiveProfileRow(inputWith({ enrolledGradeRaw: "grade 4" }))!;
  assert.equal(row.enrolledGrade, "4");
  assert.equal(row.targetCurriculumGrade, "4");
  assert.equal(row.revisionReason, "baseline");
  assert.deepEqual(row.accommodations, []);
  assert.deepEqual(row.prerequisiteGaps, []);
});
