/**
 * Platform-promise follow-up (Oct 2026) — source-level regressions for
 * PF01/PF02/PF03/PF05 (Q01, Q02, Q03, Q06, Q07, Q08, Q09). The route and
 * real-database cases (Q04, Q05, Q10, Q11, Q12) live in
 * `pf-evidence-lifecycle.db.test.ts`. Synthetic learners only.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  adaptiveStateDigestSchemeOf,
  ADAPTIVE_STATE_DIGEST_SCHEME_LEGACY,
  type TutorAdaptiveStateV2,
  type TutorLearningPlanV2,
  type TutorMasteryEvidence,
} from "@aivo/aivo-intelligence-contracts";
import type { ContentPack } from "@aivo/content-pack";
import {
  ADAPTIVE_STATE_DIGEST_SCHEME,
  AdaptiveStateDigestError,
  adaptiveStateDigest,
  buildAdaptiveStateV2,
} from "../src/agent/adaptive-state.js";
import {
  compatibleResponseMethods,
  composeLearningPlan,
  graphsForDefinition,
  PlannerError,
} from "../src/agent/planner.js";
import { applyPlanRevision, composePlanRevision } from "../src/agent/replan.js";
import {
  composeOutcomeRecord,
  summarizeMastery,
  type SegmentObservationInput,
} from "../src/agent/outcome-updater.js";
import { novaPedagogyPack } from "../src/agent/pedagogy/nova.pedagogy.js";
import { mathTutor } from "../src/modes/mathTutor.js";
import { FIXTURE_OTHER_SKILL, FIXTURE_SKILL, objectiveFixturePack } from "./helpers/objective-fixture-pack.js";

const TENANT = "33333333-3333-4333-8333-333333333333";
const LEARNER = "11111111-1111-4111-8111-111111111111";
const SESSION = "22222222-2222-4222-8222-222222222222";
const NOW = () => new Date("2026-10-19T12:00:00Z");
const AT = "2026-10-19T12:30:00Z";

function state(brain: Record<string, unknown>, level: "STANDARD" | "SUPPORTED" | "NON_VERBAL" = "STANDARD", consent = true) {
  return buildAdaptiveStateV2({
    brainContext: { grade_band: "K", functioning_level_profile: { level }, ...brain },
    functioningLevel: level,
    def: mathTutor,
    aiPersonalizationConsent: consent,
    now: NOW,
  });
}

function plan(opts: { adaptiveState?: TutorAdaptiveStateV2; pack?: ContentPack; objective?: string[] } = {}): TutorLearningPlanV2 {
  let n = 0;
  return composeLearningPlan({
    tutorKey: "nova",
    def: mathTutor,
    pedagogyPack: novaPedagogyPack,
    contentPack: opts.pack ?? objectiveFixturePack(),
    adaptiveState: opts.adaptiveState ?? state({}),
    tenantId: TENANT,
    learnerId: LEARNER,
    tutorProfileVersion: "1.0.0",
    objectiveSkillIds: opts.objective,
    now: NOW,
    idFactory: () => `pf-${++n}`,
  });
}

/** A route-shaped, verified observation on one activity of a phase's segment. */
function linked(
  p: TutorLearningPlanV2,
  phase: string,
  receipt: string,
  over: Partial<SegmentObservationInput> & { activityIndex?: number; activityRef?: string } = {},
): SegmentObservationInput {
  const seg = p.segments.find((s) => s.phase === phase)!;
  const { activityIndex, activityRef, ...rest } = over;
  return {
    segmentId: seg.segmentId,
    origin: "deterministic_scorer",
    receiptId: receipt,
    isCorrect: true,
    observationDigest: receipt,
    observedAt: AT,
    linkage: {
      linkStatus: "verified",
      unverifiedReasons: [],
      activityRef: activityRef ?? seg.activityRefs[activityIndex ?? 0]!,
      contentPackRef: { packId: "test-fixture-nova-k-objective", version: "1.0.0-fixture" },
      supportRecord: "server_recorded",
      answerExposed: false,
      receiptKey: `surface_submit:${receipt}`,
    },
    ...rest,
  };
}

/* ------------------------------- Q01 ---------------------------------- */

describe("Q01 — nested fingerprint mutation (PF01)", () => {
  const base = () => state({
    mastery_levels: { [FIXTURE_SKILL]: 0.4 },
    language_profile: { preferred_instruction_language: "en-US" },
    extra_thinking_time_ms: 4000,
    active_accommodations: ["read_aloud", "extended_time"],
  });
  /** The legacy one-liner, kept here only to prove the defect existed. */
  const legacyDigest = (s: TutorAdaptiveStateV2) =>
    createHash("sha256").update(JSON.stringify(s, Object.keys(s).sort())).digest("hex");

  it("reproduces the original defect: nested changes did not move the legacy digest", () => {
    const a = base();
    const b = base();
    b.skillMastery[FIXTURE_SKILL] = 0.9;
    b.consent.aiPersonalization = false;
    b.languageProfile!.instructionLanguage = "es";
    b.processingPattern!.extraThinkingTimeMs = 9000;
    assert.equal(legacyDigest(a), legacyDigest(b), "the legacy replacer dropped nested fields");
    assert.notEqual(adaptiveStateDigest(a), adaptiveStateDigest(b));
  });

  it("key insertion order never matters; every nested fact does", () => {
    const a = base();
    const reordered = JSON.parse(JSON.stringify(a), (_k, v) =>
      v && typeof v === "object" && !Array.isArray(v)
        ? Object.fromEntries(Object.entries(v).reverse())
        : v,
    ) as TutorAdaptiveStateV2;
    assert.equal(adaptiveStateDigest(a), adaptiveStateDigest(reordered));
    const mutations: Array<(s: TutorAdaptiveStateV2) => void> = [
      (s) => { s.skillMastery[FIXTURE_SKILL] = 0.41; },
      (s) => { s.consent.aiPersonalization = false; s.interests = []; },
      (s) => { s.languageProfile = { instructionLanguage: "fr" }; },
      (s) => { s.accessProfile!.accommodations = s.accessProfile!.accommodations.filter((x) => x.code !== "read_aloud"); },
      (s) => { s.processingPattern = { extraThinkingTimeMs: 1 }; },
      (s) => { s.fieldProvenance.skillMastery = { ...s.fieldProvenance.skillMastery!, sourceVersion: "brain:x:v99" }; },
    ];
    for (const [i, mutate] of mutations.entries()) {
      const m = base();
      mutate(m);
      assert.notEqual(adaptiveStateDigest(m), adaptiveStateDigest(a), `mutation ${i} must move the digest`);
    }
  });

  it("fetch/build times are not facts; sets are unordered, sequences are ordered", () => {
    const a = base();
    const later = base();
    later.builtAt = "2030-01-01T00:00:00.000Z";
    later.fieldProvenance.skillMastery = { ...later.fieldProvenance.skillMastery!, capturedAt: "2030-01-01T00:00:00.000Z", fetchedAt: "2030-01-01T00:00:00.000Z" };
    assert.equal(adaptiveStateDigest(a), adaptiveStateDigest(later));
    const shuffled = base();
    shuffled.accommodations = [...shuffled.accommodations].reverse();
    assert.equal(adaptiveStateDigest(a), adaptiveStateDigest(shuffled), "accommodations are a set");
    const reprioritized = base();
    reprioritized.responseMethods = [...reprioritized.responseMethods].reverse();
    assert.notEqual(adaptiveStateDigest(a), adaptiveStateDigest(reprioritized), "method preference order is a fact");
  });

  it("rejects values the canonical form cannot represent", () => {
    const bad = base();
    bad.skillMastery[FIXTURE_SKILL] = Number.NaN;
    assert.throws(() => adaptiveStateDigest(bad), AdaptiveStateDigestError);
  });

  it("plans record the scheme; legacy plans keep their legacy meaning", () => {
    const p = plan();
    assert.equal(p.provenance.adaptiveStateDigestScheme, ADAPTIVE_STATE_DIGEST_SCHEME);
    const legacy = { ...p.provenance };
    delete legacy.adaptiveStateDigestScheme;
    assert.equal(adaptiveStateDigestSchemeOf(legacy), ADAPTIVE_STATE_DIGEST_SCHEME_LEGACY);
  });
});

/* ------------------------------- Q02 ---------------------------------- */

describe("Q02 — instructional accommodation preservation (PF02)", () => {
  it("keeps read-aloud from a structured entry AND from clinical-text-bearing free text", () => {
    const s = state({
      active_accommodations: [{ accommodation: "read_aloud", required: true }, "Read aloud for dyslexia", "Dyslexia support"],
    });
    assert.deepEqual(s.accessProfile!.accommodations, [{ code: "read_aloud", label: "Read aloud", required: true }]);
    assert.deepEqual(s.accommodations, ["Read aloud"]);
    assert.ok(!/dyslex/i.test(JSON.stringify(s)), "no diagnostic text crosses the boundary");
    // Clinical text with no recognizable support is REPORTED for review.
    assert.deepEqual(s.accessProfile!.unresolvedFields, [
      { field: "accommodations", reason: "clinical_text_needs_review", index: 2 },
    ]);
  });

  it("unknown source-assessment age stays unknown; a new session does not re-assess", () => {
    const first = state({ mastery_levels: { [FIXTURE_SKILL]: 0.5 } });
    const prov = first.fieldProvenance.skillMastery!;
    assert.equal(prov.assessedAt, null);
    assert.equal(prov.validity, "unknown_age");
    assert.equal(prov.staleAfter, undefined);
    assert.equal(prov.fetchedAt, NOW().toISOString());
  });

  it("distinguishes none / unmapped / unavailable for gaps and goals", () => {
    const withList = state({ prerequisite_gaps: [] , active_accommodations: [] });
    assert.equal(withList.accessProfile!.fieldStatus.prerequisiteGaps, "none");
    assert.equal(withList.accessProfile!.fieldStatus.accommodations, "none");
    assert.equal(withList.accessProfile!.fieldStatus.goalRefs, "unmapped");
    const noList = state({});
    assert.equal(noList.accessProfile!.fieldStatus.prerequisiteGaps, "unmapped");
    const empty = buildAdaptiveStateV2({ brainContext: {}, functioningLevel: "STANDARD", def: mathTutor, aiPersonalizationConsent: false, now: NOW });
    assert.equal(empty.accessProfile!.fieldStatus.skillMastery, "unavailable");
    assert.equal(empty.accessProfile!.fieldStatus.goalRefs, "unavailable");
  });
});

/* ------------------------------- Q03 ---------------------------------- */

describe("Q03 — individual response compatibility (PF02/PF03)", () => {
  it("a selection-only learner never gets verbal by union", () => {
    const pack = objectiveFixturePack();
    const voice = pack.activities.find((a) => a.id === "fx-voice-01")!;
    assert.deepEqual(compatibleResponseMethods(voice, "STANDARD", ["selection"]), []);
    const s = state({ functioning_level_profile: { level: "STANDARD", response_modes: ["touch"] } });
    assert.deepEqual(s.responseMethods, ["selection"]);
    assert.equal(s.accessProfile!.responseMethodsSource, "individual");
    const p = plan({ adaptiveState: s });
    for (const seg of p.segments) {
      assert.ok(!seg.responseMethodOptions.includes("verbal"), `${seg.segmentId} offered verbal`);
      assert.ok(!seg.activityRefs.includes("fx-voice-01"), `${seg.segmentId} served a verbal-only item`);
    }
  });

  it("verbal-only content for a required phase is an honest refusal, never a union", () => {
    const pack = objectiveFixturePack();
    pack.activities = pack.activities.filter(
      (a) => !(a.skillId === FIXTURE_SKILL && a.phase === "independent_practice" && a.id !== "fx-voice-01"),
    );
    const s = state({ functioning_level_profile: { level: "STANDARD", response_modes: ["touch"] } });
    assert.throws(
      () => plan({ adaptiveState: s, pack }),
      (err: unknown) => err instanceof PlannerError && err.code === "no_usable_content",
    );
  });

  it("a learner who does not speak keeps approved text access; the level default cannot erase it", () => {
    const s = state({ functioning_level_profile: { level: "NON_VERBAL", response_modes: ["typing", "touch"] } }, "NON_VERBAL");
    assert.ok(s.responseMethods.includes("text"));
    assert.ok(!s.responseMethods.includes("verbal"));
    assert.ok(
      s.accessProfile!.conflicts.some((c) => c.kind === "individual_method_outside_level_default" && c.method === "text"),
      "the conflict with the level default is typed and visible",
    );
  });

  it("required accommodations survive a replan; options are recomputed for the new item", () => {
    const s = state({ active_accommodations: [{ accommodation: "read_aloud", required: true }] });
    const p = plan({ adaptiveState: s });
    assert.deepEqual(p.learnerAccess?.requiredAccommodations, ["read_aloud"]);
    const concept = p.segments.find((x) => x.phase === "concept")!;
    const request = {
      requestId: "r1",
      planId: p.planId,
      basePlanVersion: p.planVersion,
      targetSegmentId: concept.segmentId,
      reason: "representation_ineffective" as const,
      requestedBy: "learner" as const,
    };
    const revision = composePlanRevision({
      plan: p,
      request,
      contentPack: objectiveFixturePack(),
      pedagogyPack: novaPedagogyPack,
      graphs: graphsForDefinition(mathTutor),
      now: NOW,
    });
    assert.notEqual(revision.disposition, "refused", revision.refusalReason);
    const seg = revision.newSegments![0]!;
    assert.ok(seg.supports.includes("accommodation:read_aloud"));
    assert.equal(seg.skillId, FIXTURE_SKILL, "remediation stays on the segment's own skill");
    assert.ok(!seg.activityRefs.some((ref) => concept.activityRefs.includes(ref)), "a fresh item");
    assert.ok(seg.responseMethodOptions.every((m) => p.learnerAccess!.responseMethods.includes(m)));
  });

  it("an access barrier routes to an access alternative, not a concept reteach", () => {
    const p = plan();
    const independent = p.segments.find((x) => x.phase === "independent_practice")!;
    const revision = composePlanRevision({
      plan: p,
      request: {
        requestId: "r2",
        planId: p.planId,
        basePlanVersion: p.planVersion,
        targetSegmentId: independent.segmentId,
        reason: "access_barrier",
        requestedBy: "deterministic_engine",
      },
      contentPack: objectiveFixturePack(),
      pedagogyPack: novaPedagogyPack,
      graphs: graphsForDefinition(mathTutor),
      now: NOW,
    });
    if (revision.disposition === "refused") {
      assert.match(revision.refusalReason!, /access gap, not a concept gap/);
    } else {
      assert.equal(revision.newSegments![0]!.phase, "independent_practice");
      assert.equal(revision.newSegments![0]!.evidenceChannel, independent.evidenceChannel);
    }
  });
});

/* ------------------------------- Q06 ---------------------------------- */

describe("Q06 — objective and activity agree (PF03)", () => {
  it("a mixed-skill pack whose first items teach another skill still yields only objective content", () => {
    const p = plan({ objective: [FIXTURE_SKILL] });
    for (const seg of p.segments) {
      assert.equal(seg.skillId, FIXTURE_SKILL);
      assert.ok(seg.activityRefs.every((ref) => !ref.startsWith("fx-other")));
    }
  });

  it("an explicit objective the pack cannot teach is refused, naming the gap", () => {
    assert.throws(
      () => plan({ objective: [FIXTURE_OTHER_SKILL] }),
      (err: unknown) => err instanceof PlannerError && err.code === "no_usable_content",
    );
  });

  it("prerequisite-bridge evidence never counts toward the target skill", () => {
    const p = plan();
    // Insert a bridge on the other skill (as a prerequisite_gap replan would).
    const target = p.segments.find((s) => s.phase === "concept")!;
    const bridged: TutorLearningPlanV2 = {
      ...p,
      segments: [
        ...p.segments,
        {
          ...target,
          segmentId: "bridge-1",
          skillId: FIXTURE_OTHER_SKILL,
          activityRefs: ["fx-other-inst"],
          objectiveRole: "prerequisite_bridge",
          returnToSegmentId: target.segmentId,
          evidenceChannel: "supported",
        },
      ],
    };
    const record = composeOutcomeRecord({
      plan: bridged,
      sessionId: SESSION,
      observations: [{ ...linked(bridged, "concept", "rb", { activityRef: "fx-other-inst" }), segmentId: "bridge-1" }],
      misconceptions: [],
      supportsUsed: [],
      contentPack: objectiveFixturePack(),
      now: NOW,
    });
    const summary = summarizeMastery(record, bridged, { now: NOW() });
    assert.ok(summary.excludedEvidence.some((e) => e.reason === "skill_outside_objective" || e.reason === "prerequisite_evidence_not_target"));
    assert.equal(summary.skills[0]!.performance.immediateIndependent, 0);
  });
});

/* --------------------------- Q07 / Q08 / Q09 -------------------------- */

describe("Q07 — labels never establish representations or novelty (PF05)", () => {
  it("the same rendered task relabelled earns one representation; real variants earn two", () => {
    const p = plan();
    const sameTwice = composeOutcomeRecord({
      plan: p,
      sessionId: SESSION,
      contentPack: objectiveFixturePack(),
      observations: [
        linked(p, "independent_practice", "a1", { activityIndex: 0 }),
        linked(p, "application", "a2", { activityRef: p.segments.find((s) => s.phase === "independent_practice")!.activityRefs[0]! }),
      ],
      misconceptions: [],
      supportsUsed: [],
      now: NOW,
    });
    const one = summarizeMastery(sameTwice, p, { now: NOW() }).skills[0]!.criteria.representations;
    assert.equal(one.observed, 1);
    assert.notEqual(one.status, "met");
    const distinct = composeOutcomeRecord({
      plan: p,
      sessionId: SESSION,
      contentPack: objectiveFixturePack(),
      observations: [
        linked(p, "independent_practice", "b1", { activityIndex: 0 }),
        linked(p, "independent_practice", "b2", { activityIndex: 1 }),
      ],
      misconceptions: [],
      supportsUsed: [],
      now: NOW,
    });
    assert.equal(summarizeMastery(distinct, p, { now: NOW() }).skills[0]!.criteria.representations.status, "met");
  });

  it("transfer novelty needs unexposed reviewed context, not a different string", () => {
    const p = plan();
    const transfer = linked(p, "transfer", "t1");
    const fresh = composeOutcomeRecord({ plan: p, sessionId: SESSION, contentPack: objectiveFixturePack(), observations: [transfer], misconceptions: [], supportsUsed: [], now: NOW });
    assert.equal(fresh.transferEvidence[0]!.novelty?.verified, true);
    const exposed = composeOutcomeRecord({
      plan: p,
      sessionId: SESSION,
      contentPack: objectiveFixturePack(),
      observations: [transfer],
      misconceptions: [],
      supportsUsed: [],
      priorExposedActivityIds: [transfer.linkage!.activityRef!],
      now: NOW,
    });
    assert.deepEqual(exposed.transferEvidence[0]!.novelty, { verified: false, basis: "activity_previously_exposed" });
    const noPack = composeOutcomeRecord({ plan: p, sessionId: SESSION, observations: [transfer], misconceptions: [], supportsUsed: [], now: NOW });
    assert.deepEqual(noPack.transferEvidence[0]!.novelty, { verified: false, basis: "activity_metadata_unavailable" });
    assert.equal(summarizeMastery(noPack, p, { now: NOW() }).skills[0]!.criteria.transfer.status, "unavailable");
  });
});

describe("Q08 — criteria are complete and skill-specific (PF05)", () => {
  it("reports exactly which criteria are unmet or pending, then updates only on real evidence", () => {
    const p = plan();
    p.transferCriteria.minTransferItems = 2;
    const record = composeOutcomeRecord({
      plan: p,
      sessionId: SESSION,
      contentPack: objectiveFixturePack(),
      observations: [
        linked(p, "independent_practice", "i1", { activityIndex: 0 }),
        linked(p, "independent_practice", "i2", { activityIndex: 1 }),
        linked(p, "transfer", "t1", { activityIndex: 0 }),
      ],
      misconceptions: [],
      supportsUsed: [],
      now: NOW,
    });
    const before = summarizeMastery(record, p, { now: NOW() }).skills[0]!.criteria;
    assert.equal(before.independentSuccesses.status, "met");
    assert.equal(before.transfer.status, "unmet");
    assert.equal(before.transfer.reason, "fewer_transfer_items_than_configured");
    assert.equal(before.explanation.status, "pending");
    assert.equal(before.retrieval.status, "pending");

    // Nonverbal reasoning (a scored selection response) satisfies explanation.
    const withReasoning = composeOutcomeRecord({
      plan: p,
      sessionId: SESSION,
      contentPack: objectiveFixturePack(),
      observations: [
        linked(p, "independent_practice", "i1", { activityIndex: 0 }),
        linked(p, "independent_practice", "i2", { activityIndex: 1 }),
        linked(p, "transfer", "t1", { activityIndex: 0 }),
        linked(p, "transfer", "t2", { activityIndex: 1 }),
        linked(p, "reflection", "r1", { responseMethod: "selection" }),
      ],
      misconceptions: [],
      supportsUsed: [],
      now: NOW,
    });
    const mid = summarizeMastery(withReasoning, p, { now: NOW() });
    assert.equal(mid.skills[0]!.criteria.explanation.status, "met");
    assert.equal(mid.skills[0]!.criteria.transfer.status, "met");
    assert.equal(mid.criteriaMet, false, "retrieval is still pending");
    const retrieval: TutorMasteryEvidence = {
      evidenceId: "later",
      skillId: FIXTURE_SKILL,
      planId: p.planId,
      planVersion: p.planVersion,
      segmentId: "review",
      phase: "retrieval",
      evidenceChannel: "independent",
      representation: "abstract",
      responseMethod: "selection",
      result: "demonstrated",
      signalSources: ["deterministic_scorer", "receipt:later"],
      observedAt: "2026-10-22T09:00:00Z",
      linkage: { linkStatus: "verified", unverifiedReasons: [], objectiveRole: "target", supportRecord: "server_recorded", answerExposed: false },
    };
    const done = summarizeMastery(withReasoning, p, { laterEvidence: [retrieval], now: new Date("2026-10-22T10:00:00Z") });
    assert.equal(done.criteriaMet, true);
  });

  it("other-skill and unrecorded-support successes never satisfy the target", () => {
    const p = plan();
    const record = composeOutcomeRecord({
      plan: p,
      sessionId: SESSION,
      contentPack: objectiveFixturePack(),
      observations: [
        { ...linked(p, "independent_practice", "u1", { activityIndex: 0 }), linkage: { ...linked(p, "independent_practice", "u1").linkage!, supportRecord: "unrecorded" } },
        { ...linked(p, "independent_practice", "u2", { activityIndex: 1 }), linkage: { ...linked(p, "independent_practice", "u2").linkage!, supportRecord: "unrecorded" } },
      ],
      misconceptions: [],
      supportsUsed: [],
      now: NOW,
    });
    record.masteryEvidence.push({ ...record.masteryEvidence[0]!, evidenceId: "other", skillId: FIXTURE_OTHER_SKILL });
    const summary = summarizeMastery(record, p, { now: NOW() });
    assert.equal(summary.skills[0]!.criteria.independentSuccesses.status, "unavailable");
    assert.equal(summary.skills[0]!.criteria.independentSuccesses.reason, "support_use_unrecorded");
    assert.ok(summary.excludedEvidence.some((e) => e.evidenceId === "other" && e.reason === "skill_outside_objective"));
  });
});

describe("Q09 — progress wording matches evidence (PF05)", () => {
  it("hinted completion is supported progress; the review stays pending; modality notes are qualified", () => {
    const p = plan();
    const record = composeOutcomeRecord({
      plan: p,
      sessionId: SESSION,
      contentPack: objectiveFixturePack(),
      observations: [
        linked(p, "independent_practice", "h1", { hintsUsed: 1 }),
        linked(p, "guided_practice", "h2", { hintsUsed: 2 }),
      ],
      misconceptions: [],
      supportsUsed: [],
      now: NOW,
    });
    const summary = summarizeMastery(record, p, { now: NOW() });
    assert.equal(summary.progress, "supported_progress");
    assert.equal(summary.skills[0]!.criteria.retrieval.reason, "scheduled_review_not_yet_due");
    assert.ok(summary.modalityObservations.every((m) => m.qualifier === "provisional_sparse"));
    assert.ok(record.modalityEffectiveness.every((m) => m.effect === "neutral"));
    assert.ok(!record.adultRecommendations.some((r) => r.kind === "representation_change"), "sparse data never recommends a change");
  });

  it("a modality comparison, when made, is worded as an observation that keeps every method", () => {
    const p = plan();
    const obs: SegmentObservationInput[] = [];
    for (let i = 0; i < 3; i += 1) obs.push(linked(p, "independent_practice", `x${i}`, { activityIndex: 0 }));
    for (let i = 0; i < 3; i += 1) obs.push(linked(p, "independent_practice", `y${i}`, { activityIndex: 1, isCorrect: i === 0 }));
    const record = composeOutcomeRecord({ plan: p, sessionId: SESSION, contentPack: objectiveFixturePack(), observations: obs, misconceptions: [], supportsUsed: [], now: NOW });
    const rec = record.adultRecommendations.find((r) => r.kind === "representation_change");
    assert.ok(rec);
    assert.match(rec!.summary, /observation to review, not evidence that one way works better/);
    assert.match(rec!.summary, /keep offering every way/);
    assert.equal(rec!.requiresHumanApproval, true);
  });
});

void applyPlanRevision;
