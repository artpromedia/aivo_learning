/**
 * Adaptive-profile writer — composition guarantees (Correction Initiative §2):
 *
 *   - targetGrade is ALWAYS the enrolled band; no θ, however low, lowers it;
 *   - currentIndependentLevel comes from the independent θ only;
 *   - currentSupportedLevel == independent unless ≥ 2 helped successes whose
 *     median difficulty projects to a HIGHER band (then that band, capped at
 *     the target) — the automatic one-band boost is gone (contract §5.6);
 *   - confidence is null on new rows; the measurement record, claim,
 *     operational projection, sufficiency, supported evidence, item count,
 *     assessedAt and source ride on every measured placement;
 *   - SEL / Speech never get an academic placement; science is tagged
 *     out_of_blueprint;
 *   - carry-forward copies an unmeasured subject verbatim, marked
 *     carried_forward with its original assessedAt;
 *   - a re-baseline carries from the prior governing revision everything the
 *     baseline does not measure (accommodations, synthesis, adult /
 *     recommendation access + cognitive fields), adds supports but never
 *     removes one, and lets the learner's own response mode win;
 *   - unresolvable enrolled grade ⇒ null (the target is never guessed);
 *   - access facts are baseline-honest: reading difficulty ⇒ read-aloud,
 *     but AAC / sensory needs are NEVER inferred from a placement score.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  carryForwardPlacements,
  carryForwardUnmeasured,
  composeAdaptiveProfileRow,
  composeDomainPlacement,
  readingAccessFromPlacements,
  supportedLevelFor,
  type ComposeProfileInput,
} from "../src/services/adaptive-profile-writer.js";
import {
  buildSubjectMeasurements,
  type MeasuredSubject,
} from "../src/services/subject-measurement.js";
import {
  ESTIMATION_KERNEL_VERSION,
  SGD_ESTIMATOR_VERSION,
  type BaselineResult,
  type SubjectEstimate,
} from "@aivo/adaptive-baseline";
import { subjectMeasurementSchema } from "@aivo/aivo-intelligence-contracts/schema";
import type { GradeBand } from "@aivo/scoring";

const NOW = "2026-07-04T12:00:00.000Z";
const ASSESSED = "2026-07-04T11:40:00.000Z";

/** A kernel estimate as `estimateSubjects` reports an estimated subject. */
function estimate(subjectKey: string, theta: number, n = 8): SubjectEstimate {
  return {
    subjectKey,
    basis: "estimated",
    mode: "sgd",
    theta,
    standardError: 0.7,
    information: 2,
    independentCount: n,
    supportedCount: 0,
    distinctSkills: 3,
    floorBound: false,
    ceilingBound: false,
    converged: true,
    kernelVersion: ESTIMATION_KERNEL_VERSION,
    estimatorVersion: SGD_ESTIMATOR_VERSION,
  };
}

/** Measurement records for {subject: θ}, with optional helped-success difficulties. */
function measured(
  thetas: Record<string, number>,
  opts: { enrolled?: GradeBand; helped?: Record<string, number[]> } = {},
): Record<string, MeasuredSubject> {
  const estimates: Record<string, SubjectEstimate> = {};
  for (const [k, t] of Object.entries(thetas)) estimates[k] = estimate(k, t);
  const retestEvidence: Record<string, any> = {};
  for (const [k, bs] of Object.entries(opts.helped ?? {})) {
    retestEvidence[k] = {
      attempted: bs.length,
      helped: bs.length,
      promptTypes: ["hint"],
      conditionKeys: ["hint_given"],
      helpedDifficulties: bs,
    };
  }
  return buildSubjectMeasurements({
    estimates,
    retestEvidence,
    enrolledBand: opts.enrolled ?? "4",
    artifacts: new Map(),
    bank: { bankId: "baseline-core", bankVersion: "v2.0.0", bankContentHash: null, contentLanguage: "en" },
    mode: "sgd",
    now: new Date(NOW),
  });
}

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
    subjectMeasurements: measured({ math: -1.2 }),
    retestSummaries: {},
    readingDifficulty: false,
    now: NOW,
    assessedAt: ASSESSED,
    ...over,
  };
}

test("the canonical scenario: grade-4 learner, grade-2 independent math; helped successes above the band ⇒ grade-3 supported", () => {
  // θ=-0.6 ∈ [-1.0, -0.3) against enrolled grade 4 ⇒ offset 2 ⇒ independent grade 2.
  // Two helped successes, median b = -0.1 ⇒ offset 1 ⇒ grade 3.
  const row = composeAdaptiveProfileRow(
    inputWith({
      subjectMeasurements: measured({ math: -0.6 }, { helped: { math: [-0.2, 0.0] } }),
      retestSummaries: { math: { attempted: 4, helped: 2, supportBoost: false } },
    }),
  )!;
  const math = row.academicPlacements["math"]!;
  assert.equal(math.targetGrade, "4"); // NEVER lowered
  assert.equal(math.currentIndependentLevel, "2");
  assert.equal(math.currentSupportedLevel, "3"); // earned by the helped evidence
  assert.equal(math.currentInstructionalLevel, "3"); // instruction at the frontier
  assert.deepEqual(math.evidenceSources, ["baseline_adaptive", "supported_retest"]);
});

test("the automatic one-band boost is gone: a supportBoost with no helped evidence above the band moves nothing", () => {
  // The old writer lifted supported one band whenever the retest summary
  // said supportBoost — here 3 of 4 helped, but on items AT the independent
  // band (median b = -0.8 ⇒ grade 2), so nothing is earned.
  const row = composeAdaptiveProfileRow(
    inputWith({
      subjectMeasurements: measured({ math: -0.6 }, { helped: { math: [-0.9, -0.8, -0.7] } }),
      retestSummaries: { math: { attempted: 4, helped: 3, supportBoost: true } },
    }),
  )!;
  const math = row.academicPlacements["math"]!;
  assert.equal(math.currentIndependentLevel, "2");
  assert.equal(math.currentSupportedLevel, "2");
  assert.equal(math.currentInstructionalLevel, "2");
  // A supportBoost summary alone (no ledger evidence) moves nothing either.
  const bare = composeAdaptiveProfileRow(
    inputWith({
      subjectMeasurements: measured({ math: -0.6 }),
      retestSummaries: { math: { attempted: 3, helped: 3, supportBoost: true } },
    }),
  )!;
  assert.equal(bare.academicPlacements["math"]!.currentSupportedLevel, "2");
});

test("one helped success above the band is not enough (≥ 2 required)", () => {
  assert.equal(supportedLevelFor({ independent: "2", enrolledBand: "4", helpedDifficulties: [1.5] }), "2");
  assert.equal(supportedLevelFor({ independent: "2", enrolledBand: "4", helpedDifficulties: [1.5, 1.5] }), "4");
  // Capped at the target, and never below independent.
  assert.equal(supportedLevelFor({ independent: "4", enrolledBand: "4", helpedDifficulties: [3, 3] }), "4");
  assert.equal(supportedLevelFor({ independent: "3", enrolledBand: "4", helpedDifficulties: [-3, -3] }), "3");
});

test("no helped evidence ⇒ supported == independent; no ability is invented", () => {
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

test("new rows: confidence null; measurement, claim, operational, sufficiency, evidence, count, assessedAt, source persisted", () => {
  const row = composeAdaptiveProfileRow(inputWith())!;
  const math = row.academicPlacements["math"]!;
  assert.equal(math.confidence, null);
  assert.equal(math.source, "baseline");
  assert.equal(math.assessedAt, ASSESSED);
  assert.equal(math.independentItemCount, 8);
  assert.equal(math.baselineScope, "in_blueprint");
  // The server-side measurement record is a valid contracts SubjectMeasurement.
  assert.equal(subjectMeasurementSchema.safeParse(math.measurement).success, true);
  assert.equal(math.measurement.theta, -1.2);
  assert.equal(math.claim.kind, "policy_band"); // no artifact pinned
  assert.equal(math.claim.reason, "no_artifact");
  assert.deepEqual(math.claim, math.measurement.claim);
  assert.equal(math.operational.band, math.currentIndependentLevel);
  assert.equal(math.operational.policyVersion, "delivery-policy/1");
  assert.equal(math.operational.shadow?.policyVersion, "delivery-policy/2");
  assert.equal(math.evidenceSufficiency.version, "evidence-sufficiency/1");
  assert.deepEqual(math.supportedEvidence, { attempted: 0, helped: 0, promptTypes: [], conditionKeys: [] });
  // 1.0 fields still populated in the 1.0 vocabulary.
  assert.equal(math.calibration, "band");
  assert.match(String(math.bandLabel), /^(K|\d+)(-(\d+))?$/);
  assert.equal(math.exactGradeEquivalent, null);
  assert.equal(math.precisionMethod, "grade-precision/2.0.0");
  // Revision-level measurement provenance.
  assert.equal(row.assessedAt?.toISOString(), ASSESSED);
});

test("SEL / Speech never get an academic placement; science is kept but out of blueprint", () => {
  const row = composeAdaptiveProfileRow(
    inputWith({ subjectMeasurements: measured({ math: -0.6, science: 0.1 }) }),
  )!;
  // buildSubjectMeasurements drops social / speech before the writer sees them…
  const withSel = measured({ math: -0.6, social: 1.0, speech: 1.0 });
  assert.deepEqual(Object.keys(withSel).sort(), ["math"]);
  // …and the writer refuses them even if a caller forged a record.
  const forged: Record<string, MeasuredSubject> = {
    ...measured({ math: -0.6 }),
    social: { ...measured({ math: 0.5 }).math!, record: { ...measured({ math: 0.5 }).math!.record, subjectKey: "social" } },
  };
  const forgedRow = composeAdaptiveProfileRow(inputWith({ subjectMeasurements: forged }))!;
  assert.equal(forgedRow.academicPlacements["social"], undefined);
  assert.equal(row.academicPlacements["science"]!.baselineScope, "out_of_blueprint");
  assert.equal(row.academicPlacements["math"]!.baselineScope, "in_blueprint");
});

test("a subject without an estimated θ is not placed", () => {
  const records = buildSubjectMeasurements({
    estimates: {
      math: { ...estimate("math", 0), basis: "insufficient", theta: null, standardError: null, information: null, independentCount: 2, estimatorVersion: null },
    },
    retestEvidence: {},
    enrolledBand: "4",
    artifacts: new Map(),
    bank: { bankId: "baseline-core", bankVersion: "v2.0.0", bankContentHash: null, contentLanguage: "en" },
    mode: "sgd",
    now: new Date(NOW),
  });
  assert.equal(records.math!.record.operational, null);
  assert.equal(records.math!.record.claim.kind, "unmeasured");
  assert.equal(records.math!.record.sufficiency.level, "insufficient");
  const row = composeAdaptiveProfileRow(inputWith({ subjectMeasurements: records }))!;
  assert.deepEqual(row.academicPlacements, {});
});

test("carry-forward copies an unmeasured subject verbatim with its ORIGINAL assessedAt; never SEL / Speech / all", () => {
  const priorReading = { currentIndependentLevel: "3", assessedAt: "2026-01-02T00:00:00.000Z", source: "baseline" };
  const priorWriting = { currentIndependentLevel: "2" }; // legacy placement: no own date
  const out = carryForwardPlacements(
    { math: { currentIndependentLevel: "4" } },
    {
      id: "rev-prior",
      assessedAt: new Date("2025-12-01T00:00:00.000Z"),
      academicPlacements: {
        math: { currentIndependentLevel: "1" },
        reading: priorReading,
        writing: priorWriting,
        social: { currentIndependentLevel: "4" },
        speech: { currentIndependentLevel: "4" },
        all: { currentInstructionalLevel: "3" },
      },
    },
  );
  assert.deepEqual(out.math, { currentIndependentLevel: "4" }); // measured now: untouched
  assert.deepEqual(out.reading, {
    ...priorReading,
    source: "carried_forward",
    carriedFromRevisionId: "rev-prior",
    assessedAt: "2026-01-02T00:00:00.000Z",
  });
  assert.equal((out.writing as any).assessedAt, "2025-12-01T00:00:00.000Z"); // the prior revision's date
  assert.equal((out.writing as any).source, "carried_forward");
  assert.equal(out.social, undefined);
  assert.equal(out.speech, undefined);
  assert.equal(out.all, undefined);
  // Carried again: keeps where it was first carried from.
  const again = carryForwardPlacements({}, { id: "rev-2", assessedAt: null, academicPlacements: out });
  assert.equal((again.reading as any).carriedFromRevisionId, "rev-prior");
  assert.equal((again.reading as any).assessedAt, "2026-01-02T00:00:00.000Z");
  // A synthesis base names the baseline it was measured from.
  const viaSynthesis = carryForwardPlacements(
    {},
    { id: "rev-synth", measuredFromRevisionId: "rev-base", assessedAt: null, academicPlacements: { writing: priorWriting } },
  );
  assert.equal((viaSynthesis.writing as any).carriedFromRevisionId, "rev-base");
  assert.equal((viaSynthesis.writing as any).assessedAt, null); // unknown stays unknown
});

test("carry-forward credits an adult override to the revision that recorded it, never to the baseline it was measured from", () => {
  // A recommendation_effect revision (measured from rev-base) holds a
  // parent-approved override of geography's instructional level.
  const override = {
    currentIndependentLevel: "2",
    currentInstructionalLevel: "3",
    assessedAt: "2026-01-02T00:00:00.000Z",
    source: "parent_approved_recommendation",
  };
  const measured = { currentIndependentLevel: "3", assessedAt: "2026-01-02T00:00:00.000Z", source: "baseline" };
  const out = carryForwardPlacements(
    {},
    {
      id: "rev-rec",
      measuredFromRevisionId: "rev-base",
      assessedAt: new Date("2026-01-02T00:00:00.000Z"),
      academicPlacements: { geography: override, reading: measured },
    },
  );
  assert.deepEqual(out.geography, {
    ...override,
    source: "carried_forward",
    carriedSource: "parent_approved_recommendation",
    carriedFromRevisionId: "rev-rec",
    assessedAt: "2026-01-02T00:00:00.000Z",
  });
  // The measured subject beside it still names its baseline.
  assert.equal((out.reading as any).carriedFromRevisionId, "rev-base");
  assert.equal((out.reading as any).carriedSource, undefined);
  // Carried again: the decision's revision and source are kept.
  const again = carryForwardPlacements({}, { id: "rev-next", measuredFromRevisionId: "rev-base-2", assessedAt: null, academicPlacements: out });
  assert.equal((again.geography as any).carriedFromRevisionId, "rev-rec");
  assert.equal((again.geography as any).carriedSource, "parent_approved_recommendation");
});

test("no retest pass at all ⇒ evidence is baseline-only", () => {
  const row = composeAdaptiveProfileRow(inputWith())!;
  assert.deepEqual(row.academicPlacements["math"]!.evidenceSources, ["baseline_adaptive"]);
});

test("supported level clamps to the target band — never above the enrolled grade", () => {
  // High θ ⇒ independent AT the enrolled band; helped evidence cannot push past it.
  const p = composeDomainPlacement({
    measured: measured({ math: 1.0 }, { helped: { math: [2.5, 3] } }).math!,
    enrolledBand: "4",
    retest: { attempted: 3, helped: 3, supportBoost: true },
    now: NOW,
    assessedAt: ASSESSED,
  })!;
  assert.equal(p.currentIndependentLevel, "4");
  assert.equal(p.currentSupportedLevel, "4");
});

test("a very low θ NEVER lowers the target grade", () => {
  const p = composeDomainPlacement({
    measured: measured({ math: -3.5 }, { enrolled: "6" }).math!,
    enrolledBand: "6",
    retest: undefined,
    now: NOW,
    assessedAt: ASSESSED,
  })!;
  assert.equal(p.targetGrade, "6");
  assert.equal(p.currentIndependentLevel, "3"); // offset 3, floor of the ladder walk
});

test("unresolvable enrolled grade ⇒ null (the target is never guessed)", () => {
  assert.equal(composeAdaptiveProfileRow(inputWith({ enrolledGradeRaw: null })), null);
  assert.equal(composeAdaptiveProfileRow(inputWith({ enrolledGradeRaw: "unknown" })), null);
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

test("slow processing records a bounded pacing hypothesis without fabricating a processingTimeMultiplier accommodation (T01)", () => {
  const row = composeAdaptiveProfileRow(
    inputWith({ result: resultWith({ processingSpeedMs: 25_000 }) }),
  )!;
  const access = row.accessProfile as Record<string, unknown>;
  assert.equal(access.processingTimeMultiplier, 1);
  assert.equal(access.observedResponseLatencyMs, 25_000);
  assert.equal(access.pacingHypothesis, "may_benefit_from_extended_pacing");
});

test("placements are keyed by the canonical subject; provenance records the dynamic pass", () => {
  const row = composeAdaptiveProfileRow(
    inputWith({
      subjectMeasurements: measured({ math: -0.5, reading: -1.4 }, { helped: { reading: [-0.9, -0.5] } }),
      retestSummaries: { reading: { attempted: 2, helped: 2, supportBoost: true } },
    }),
  )!;
  assert.ok(row.academicPlacements["math"]);
  assert.ok(row.academicPlacements["reading"]);
  // θ=-1.4 vs enrolled 4 ⇒ independent grade 1; helped median b = -0.7 ⇒ grade 2.
  assert.equal(row.academicPlacements["reading"]!.currentIndependentLevel, "1");
  assert.equal(row.academicPlacements["reading"]!.currentSupportedLevel, "2");
  assert.equal(row.evidenceProvenance.length, 2);
  assert.match(row.evidenceProvenance[1]!.detail, /supported-retest/);
});

test("reading placement drives readingAccessLevel; the global θ band is recorded as baselineLanguageLevel, never as a language cap (D7)", () => {
  const row = composeAdaptiveProfileRow(
    inputWith({
      result: resultWith({}, -0.1), // global: -0.1 ∈ [-0.3, 0.4) ⇒ offset 1 ⇒ grade 3
      subjectMeasurements: measured({ reading: -1.4 }), // reading: -1.4 < -1.0 ⇒ offset 3 ⇒ grade 1
    }),
  )!;
  const access = row.accessProfile as Record<string, unknown>;
  assert.equal(access.readingAccessLevel, row.academicPlacements["reading"]!.currentIndependentLevel);
  assert.equal(access.baselineLanguageLevel, "3");
  // The access resolver reads languageComplexityLevel as an ADULT cap; a
  // global θ band stored there froze every subject's language at it.
  assert.equal(access.languageComplexityLevel, undefined);
  assert.equal(access.languageComplexitySource, undefined);
  assert.ok(row.measuredAccessFields.includes("baselineLanguageLevel"));
  assert.ok(!row.measuredAccessFields.includes("languageComplexityLevel"), "an adult cap is not something a baseline measures");
});

test("no reading placement ⇒ no readingAccessLevel: the global θ band is not a reading-access measure (D7)", () => {
  const row = composeAdaptiveProfileRow(
    inputWith({ result: resultWith({}, -1.4), subjectMeasurements: measured({ math: -0.1 }) }),
  )!;
  const access = row.accessProfile as Record<string, unknown>;
  assert.equal(row.academicPlacements["reading"], undefined);
  assert.equal(access.readingAccessLevel, undefined, "a global band would floor every subject's reading demand");
  assert.equal(access.baselineLanguageLevel, "1");
});

test("readingAccessFromPlacements: a carried reading placement keeps its reading access; none ⇒ none (D7)", () => {
  const carriedReading = { reading: { currentIndependentLevel: "2", source: "carried_forward" }, math: { currentIndependentLevel: "4" } };
  assert.deepEqual(readingAccessFromPlacements({ responseMode: "touch" }, carriedReading), {
    responseMode: "touch",
    readingAccessLevel: "2",
  });
  // This run's own reading measure is never replaced.
  assert.deepEqual(readingAccessFromPlacements({ readingAccessLevel: "3" }, carriedReading), { readingAccessLevel: "3" });
  // No reading placement at all ⇒ nothing is invented.
  assert.deepEqual(readingAccessFromPlacements({}, { math: { currentIndependentLevel: "4" } }), {});
});

test("carry-forward: a pre-D7 baseline language level is retired; an ADULT language cap survives a re-baseline (D7)", () => {
  const row = composeAdaptiveProfileRow(inputWith({ result: resultWith({}, -0.1) }))!;
  // PRIOR_GOVERNING's languageComplexityLevel "1" carries no source — a
  // pre-D7 baseline wrote it from its global θ band. It is not an adult cap.
  const legacy = carryForwardUnmeasured(row, PRIOR_GOVERNING, NOW);
  assert.equal(legacy.accessProfile.languageComplexityLevel, undefined);
  assert.equal(legacy.accessProfile.languageComplexitySource, undefined);
  assert.equal(legacy.accessProfile.baselineLanguageLevel, "3", "this run's global measure");

  const adultPrior = {
    ...PRIOR_GOVERNING,
    accessProfile: {
      ...PRIOR_GOVERNING.accessProfile,
      languageComplexityLevel: "2",
      languageComplexitySource: "iep",
      baselineLanguageLevel: "1",
    },
    fieldProvenance: {
      ...PRIOR_GOVERNING.fieldProvenance,
      "accessProfile.languageComplexityLevel": { evidenceIds: ["ev-iep-simplified"] },
    },
  };
  const adult = carryForwardUnmeasured(row, adultPrior, NOW);
  assert.equal(adult.accessProfile.languageComplexityLevel, "2", "the adult cap is not re-measured by a baseline");
  assert.equal(adult.accessProfile.languageComplexitySource, "iep");
  assert.equal(adult.accessProfile.baselineLanguageLevel, "3", "the baseline's own measure is re-measured");
  assert.deepEqual(adult.fieldProvenance["accessProfile.languageComplexityLevel"], { evidenceIds: ["ev-iep-simplified"] });

  // A legacy entry's provenance does not travel without its value.
  const legacyWithProvenance = carryForwardUnmeasured(
    row,
    { ...PRIOR_GOVERNING, fieldProvenance: { "accessProfile.languageComplexityLevel": { evidenceIds: ["ev-x"] } } },
    NOW,
  );
  assert.equal(legacyWithProvenance.fieldProvenance["accessProfile.languageComplexityLevel"], undefined);
});

test("the profile row is a baseline revision anchored to the enrolled band", () => {
  const row = composeAdaptiveProfileRow(inputWith({ enrolledGradeRaw: "grade 4" }))!;
  assert.equal(row.enrolledGrade, "4");
  assert.equal(row.targetCurriculumGrade, "4");
  assert.equal(row.revisionReason, "baseline");
  assert.deepEqual(row.accommodations, []);
  assert.deepEqual(row.prerequisiteGaps, []);
});

// ---- Carry-forward of what the baseline does not measure (D-J) -------------

const PRIOR_GOVERNING = {
  id: "rev-gov",
  profileVersion: 4,
  revisionReason: "recommendation_effect",
  assessedAt: null,
  academicPlacements: {},
  accessProfile: {
    readingAccessLevel: "1",
    languageComplexityLevel: "1",
    processingTimeMultiplier: 2,
    visualSupportLevel: "high",
    responseMode: "partner_assisted",
    choiceCountMax: 3,
    requiresAAC: true,
    requiresSensoryBreaks: true,
    requiresReadAloud: false,
    preferredSurfaces: ["tablet"],
    instructionalOverride: { instructionalLevel: "2", source: "parent_approved_recommendation", recommendationId: "rec-1" },
  },
  cognitiveProfile: { attentionEnduranceMinutes: 8, workingMemorySupport: "high", functioningLevel: "emerging" },
  accommodations: [
    { source: "iep", accommodation: "Extended time", required: true, confidence: 0.9 },
    { token: "fidget_tool", source: "parent_approved_recommendation", required: false, recommendationId: "rec-2" },
  ],
  synthesisProfile: { strengths: ["Visual memory"], regulationSupports: ["Movement breaks"] },
  fieldProvenance: {
    academicPlacements: { evidenceIds: ["ev-p"] },
    "accessProfile.readingAccessLevel": { evidenceIds: ["ev-r"] },
    accessProfile: { evidenceIds: ["ev-a"] },
    accommodations: { evidenceIds: ["ev-acc"] },
    "recommendation:preferred_surface_change": { recommendationId: "rec-3" },
  },
};

test("carry-forward of the unmeasured: no prior ⇒ the composed row stands, nothing cited", () => {
  const row = composeAdaptiveProfileRow(inputWith())!;
  const out = carryForwardUnmeasured(row, null, NOW);
  assert.deepEqual(out.accessProfile, row.accessProfile);
  assert.deepEqual(out.cognitiveProfile, row.cognitiveProfile);
  assert.deepEqual(out.accommodations, []);
  assert.deepEqual(out.synthesisProfile, {});
  assert.deepEqual(out.fieldProvenance, {});
  assert.equal(out.provenance, null);
});

test("carry-forward of the unmeasured: every accommodation (required ones above all), synthesis and adult fields survive a re-baseline", () => {
  const row = composeAdaptiveProfileRow(inputWith({ result: resultWith({ processingSpeedMs: 25_000 }) }))!;
  const out = carryForwardUnmeasured(row, PRIOR_GOVERNING, NOW);
  assert.deepEqual(out.accommodations, PRIOR_GOVERNING.accommodations);
  assert.deepEqual(out.synthesisProfile, PRIOR_GOVERNING.synthesisProfile);
  // Cognitive: the baseline measures none of it.
  assert.deepEqual(out.cognitiveProfile, { ...row.cognitiveProfile, ...PRIOR_GOVERNING.cognitiveProfile });
  const access = out.accessProfile;
  // Measured by this run: θ-derived levels and latency telemetry.
  assert.equal(access.readingAccessLevel, (row.accessProfile as Record<string, unknown>).readingAccessLevel);
  assert.equal(access.languageComplexityLevel, (row.accessProfile as Record<string, unknown>).languageComplexityLevel);
  assert.equal(access.observedResponseLatencyMs, 25_000);
  assert.equal(access.pacingHypothesis, "may_benefit_from_extended_pacing");
  // Not measured by baseline: the governing record's adult/IEP values (including processingTimeMultiplier).
  assert.equal(access.processingTimeMultiplier, 2);
  assert.equal(access.visualSupportLevel, "high");
  assert.equal(access.choiceCountMax, 3);
  assert.deepEqual(access.preferredSurfaces, ["tablet"]);
  assert.equal(access.responseMode, "partner_assisted", "no self-report ⇒ the governing record's response mode");
  assert.equal(access.requiresAAC, true);
  assert.equal(access.requiresSensoryBreaks, true);
  // The subject-less override is retired by a new baseline, never carried.
  assert.equal(access.instructionalOverride, undefined);
  // Provenance travels with the carried assertions, never with what was re-measured.
  assert.deepEqual(Object.keys(out.fieldProvenance).sort(), [
    "accessProfile",
    "accommodations",
    "recommendation:preferred_surface_change",
  ]);
  assert.ok(out.provenance, "the carry is cited");
  assert.match(out.provenance!.detail, /rev-gov \(v4, recommendation_effect\)/);
  assert.match(out.provenance!.detail, /2 accommodation\(s\) \(1 required\)/);
});

test("carry-forward of the unmeasured: a baseline may ADD a support, never remove one; the learner's own response mode wins", () => {
  const row = composeAdaptiveProfileRow(
    inputWith({ readingDifficulty: true, accessPreferences: { responseMode: "speech" } }),
  )!;
  const out = carryForwardUnmeasured(row, PRIOR_GOVERNING, NOW);
  assert.equal(out.accessProfile.requiresReadAloud, true, "the run's read-aloud need is added over the prior false");
  assert.equal(out.accessProfile.requiresAAC, true, "the prior AAC support is kept although this run did not record it");
  assert.equal(out.accessProfile.responseMode, "speech", "self-advocacy wins over the file");
});

test("carry-forward of the unmeasured: a baseline's own accommodation is appended once, a prior one is never replaced", () => {
  const row = {
    ...composeAdaptiveProfileRow(inputWith())!,
    accommodations: [
      { source: "baseline", accommodation: "extended time", required: false, confidence: 0.5 },
      { source: "baseline", accommodation: "Breaks on request", required: false, confidence: 0.5 },
    ],
  };
  const out = carryForwardUnmeasured(row, PRIOR_GOVERNING, NOW);
  assert.deepEqual(out.accommodations, [
    ...PRIOR_GOVERNING.accommodations,
    { source: "baseline", accommodation: "Breaks on request", required: false, confidence: 0.5 },
  ]);
  assert.ok(
    out.accommodations.some((a: any) => a.accommodation === "Extended time" && a.required === true && a.source === "iep"),
    "the required IEP entry is kept as recorded",
  );
});
