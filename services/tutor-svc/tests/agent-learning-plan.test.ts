/**
 * 14-Tutor Agentic Completeness — foundation unit tests.
 *
 * Proves the three-layer architecture behaves, not merely that it exists:
 * the adaptive-state adapter is allowlist-only and consent-gated; the
 * planner composes a contract-valid, loop-complete plan from reviewed
 * content and refuses unproven bands; the replan composer stays
 * server-authoritative (structural remediation, honest refusals, cursor
 * pinned); and the outcome updater separates supported from independent
 * evidence and never counts insufficient signals as mastery.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  transferSatisfiesMastery,
  validateTutorLearningPlanV2,
  type TutorLearningPlanV2,
  type TutorReplanRequest,
} from "@aivo/aivo-intelligence-contracts";
import {
  ADAPTIVE_STATE_POLICY_ID,
  AdaptiveStateError,
  adaptiveStateDigest,
  buildAdaptiveStateV2,
  deriveResponseMethods,
} from "../src/agent/adaptive-state.js";
import { composeLearningPlan, PlannerError } from "../src/agent/planner.js";
import { applyPlanRevision, composePlanRevision } from "../src/agent/replan.js";
import {
  composeOutcomeRecord,
  effectiveChannel,
  summarizeMastery,
  OutcomeError,
} from "../src/agent/outcome-updater.js";
import { renderPedagogyContext } from "../src/agent/pedagogy-context.js";
import { novaPedagogyPack } from "../src/agent/pedagogy/nova.pedagogy.js";
import { mathTutor } from "../src/modes/mathTutor.js";
import { getStarterContentPack } from "../src/content-packs/index.js";
import {
  draftTutorContentDecision,
  withDraftSupplements,
  type DraftSupplementProvenance,
} from "../src/content-packs/draft-supplements.js";
import { getSeededPack, type ContentPack } from "@aivo/content-pack";
import { getPedagogyPack } from "../src/agent/pedagogy/registry.js";
import { elaTutor } from "../src/modes/elaTutor.js";
import { objectiveFixturePack, FIXTURE_SKILL } from "./helpers/objective-fixture-pack.js";

const TENANT = "33333333-3333-4333-8333-333333333333";
const LEARNER = "11111111-1111-4111-8111-111111111111";
const SESSION = "22222222-2222-4222-8222-222222222222";
const NOW = () => new Date("2026-09-01T12:00:00Z");

function makeBrainContext(): Record<string, unknown> {
  return {
    grade_band: "K",
    functioning_level_profile: { level: "SUPPORTED", processing_speed_ms: 4000 },
    mastery_levels: { "ccss-math.K.CC.B.4": 0.3, "ccss-math.K.CC.A.1": 0.9 },
    preferred_modality: "visual",
    extra_thinking_time_ms: 5000,
    accommodations: ["extra thinking time", "ADHD support plan"],
    language_profile: { preferred_instruction_language: "en-US" },
  };
}

function makeState(consent = true) {
  return buildAdaptiveStateV2({
    brainContext: makeBrainContext(),
    functioningLevel: "SUPPORTED",
    def: mathTutor,
    aiPersonalizationConsent: consent,
    interests: consent ? [{ label: "space missions", provenance: "learner-stated" }] : [],
    now: NOW,
  });
}

function makePlan(): TutorLearningPlanV2 {
  let n = 0;
  return composeLearningPlan({
    tutorKey: "nova",
    def: mathTutor,
    pedagogyPack: novaPedagogyPack,
    contentPack: objectiveFixturePack(),
    adaptiveState: makeState(),
    tenantId: TENANT,
    learnerId: LEARNER,
    tutorProfileVersion: "1.0.0",
    now: NOW,
    idFactory: () => `id-${++n}`,
  });
}

describe("buildAdaptiveStateV2", () => {
  it("builds an allowlisted, provenance-stamped, contract-valid state", () => {
    const state = makeState();
    assert.equal(state.policyId, ADAPTIVE_STATE_POLICY_ID);
    assert.equal(state.functioningLevel, "SUPPORTED");
    assert.equal(state.enrolledGradeBand, "K");
    assert.equal(state.skillMastery["ccss-math.K.CC.B.4"], 0.3);
    assert.ok(state.responseMethods.length > 0);
    // The preferred visual modality leads the method order.
    assert.equal(state.responseMethods[0], "selection");
    assert.ok(state.fieldProvenance.skillMastery?.source === "brain-svc");
    // PF02: a session fetch never makes old evidence newly assessed — the
    // brain row carries no assessment time, so the age stays unknown and no
    // staleness horizon is invented from the session clock.
    assert.equal(state.fieldProvenance.skillMastery?.assessedAt, null);
    assert.equal(state.fieldProvenance.skillMastery?.validity, "unknown_age");
    assert.equal(state.fieldProvenance.skillMastery?.staleAfter, undefined);
    assert.equal(state.fieldProvenance.skillMastery?.fetchedAt, NOW().toISOString());
  });

  it("maps accommodations to canonical instructional meaning; unmappable clinical text is reported, never forwarded", () => {
    const state = makeState();
    assert.deepEqual(state.accommodations, ["Extra time"]);
    assert.deepEqual(state.accessProfile?.accommodations, [
      { code: "extended_time", label: "Extra time", required: true },
    ]);
    assert.deepEqual(state.accessProfile?.unresolvedFields, [
      { field: "accommodations", reason: "clinical_text_needs_review", index: 1 },
    ]);
    assert.ok(!JSON.stringify(state).includes("ADHD"));
  });

  it("strips personalization fields without consent", () => {
    const state = makeState(false);
    assert.equal(state.consent.aiPersonalization, false);
    assert.deepEqual(state.interests, []);
    assert.deepEqual(state.scaffoldHistory, { effective: [], ineffective: [] });
  });

  it("is allowlist-only: consent-gated inputs are STRIPPED, never forwarded", () => {
    // Even when a caller supplies personalization inputs without consent,
    // the adapter drops them at the boundary — the contract validator is a
    // second net, not the first line.
    const state = buildAdaptiveStateV2({
      brainContext: makeBrainContext(),
      functioningLevel: "SUPPORTED",
      def: mathTutor,
      aiPersonalizationConsent: false,
      interests: [{ label: "space", provenance: "learner-stated" }],
      scaffoldHistory: { effective: ["worked example"], ineffective: [] },
      now: NOW,
    });
    assert.deepEqual(state.interests, []);
    assert.deepEqual(state.scaffoldHistory, { effective: [], ineffective: [] });
    assert.equal(typeof AdaptiveStateError, "function");
  });

  it("digest is stable for identical states and moves when state moves", () => {
    const a = adaptiveStateDigest(makeState());
    const b = adaptiveStateDigest(makeState());
    assert.equal(a, b);
    const other = makeState(false);
    assert.notEqual(a, adaptiveStateDigest(other));
  });

  it("derives level-appropriate response methods", () => {
    const nonVerbal = deriveResponseMethods("NON_VERBAL", mathTutor);
    assert.ok(!nonVerbal.includes("verbal"));
    assert.ok(nonVerbal.includes("pointing"));
    const preSymbolic = deriveResponseMethods("PRE_SYMBOLIC", mathTutor);
    assert.ok(preSymbolic.includes("partner_assisted"));
  });
});

describe("composeLearningPlan", () => {
  it("composes a loop-complete, contract-valid plan from reviewed content", () => {
    const plan = makePlan();
    assert.equal(validateTutorLearningPlanV2(plan).length, 0);
    const phases = new Set(plan.segments.map((s) => s.phase));
    for (const phase of [
      "prerequisite_check",
      "concept",
      "context",
      "guided_practice",
      "independent_practice",
      "transfer",
      "reflection",
    ]) {
      assert.ok(phases.has(phase as never), `plan missing ${phase}`);
    }
    // Every segment references reviewed activities from the pack.
    const pack = objectiveFixturePack();
    const activityIds = new Set(pack.activities.map((a) => a.id));
    for (const segment of plan.segments) {
      for (const ref of segment.activityRefs) {
        assert.ok(activityIds.has(ref), `segment references unknown activity ${ref}`);
      }
    }
    // Provenance pins the exact versions consumed.
    assert.equal(plan.provenance.plannerVersion, "tutor-learning-planner@3.0.0");
    assert.equal(plan.provenance.adaptiveStateDigestScheme, "adaptive-state-digest/2");
    // PF03: every segment serves the objective skill (the probe may sit on a
    // prerequisite) — never the other skill listed first in the pack.
    for (const segment of plan.segments) {
      assert.equal(segment.skillId, FIXTURE_SKILL, `${segment.segmentId} drifted to ${segment.skillId}`);
      assert.equal(segment.representationSource, "activity_metadata");
    }
    assert.equal(plan.provenance.pedagogyPackVersion, novaPedagogyPack.packVersion);
    assert.equal(plan.provenance.contentPackRefs[0]!.packId, pack.id);
    assert.ok(plan.provenance.adaptiveStateDigest.length === 64);
  });

  it("targets the least-mastered skill the pack can teach through the WHOLE loop", () => {
    const plan = makePlan();
    // The other skill is less mastered (absent = 0) and listed first, but the
    // pack cannot take it through guided → independent → transfer → reflection.
    assert.deepEqual(plan.objective.skillIds, [FIXTURE_SKILL]);
  });

  it("PF03/Q06: refuses honestly when the pack cannot teach the objective (no unrelated filler)", () => {
    // The starter Nova pack is a skill sampler — no single skill has a full loop.
    assert.throws(
      () =>
        composeLearningPlan({
          tutorKey: "nova",
          def: mathTutor,
          pedagogyPack: novaPedagogyPack,
          contentPack: getStarterContentPack("nova")!,
          adaptiveState: makeState(),
          tenantId: TENANT,
          learnerId: LEARNER,
          tutorProfileVersion: "1.0.0",
          now: NOW,
        }),
      (err: unknown) => err instanceof PlannerError && err.code === "no_usable_content",
    );
    // An explicit objective the pack cannot teach names exactly what is missing.
    assert.throws(
      () =>
        composeLearningPlan({
          tutorKey: "nova",
          def: mathTutor,
          pedagogyPack: novaPedagogyPack,
          contentPack: objectiveFixturePack(),
          adaptiveState: makeState(),
          tenantId: TENANT,
          learnerId: LEARNER,
          tutorProfileVersion: "1.0.0",
          objectiveSkillIds: ["ccss-math.K.OA.A.2"],
          now: NOW,
        }),
      (err: unknown) =>
        err instanceof PlannerError &&
        err.code === "no_usable_content" &&
        err.issues.some((i) => i.code === "objective_content_gap" && i.detail.includes("guided_practice")),
    );
  });

  it("drafts: reviewed-only Nova content still refuses; with draft supplements allowed the plan binds and pins draft provenance", () => {
    // K12-7: the math-1 and math-2 drafts were promoted into the sealed 2.1.0
    // packs, so the pack that still needs its draft to close a loop is math-k.
    const mathK = getSeededPack("math-k-fall-2026")!;
    const compose = (contentPack: ContentPack, draftSupplement?: DraftSupplementProvenance | null) =>
      composeLearningPlan({
        tutorKey: "nova",
        def: mathTutor,
        pedagogyPack: novaPedagogyPack,
        contentPack,
        adaptiveState: makeState(),
        tenantId: TENANT,
        learnerId: LEARNER,
        tutorProfileVersion: "1.0.0",
        draftSupplement,
        now: NOW,
      });
    // Reviewed only (drafts denied): the starter and the sealed kindergarten pack close no loop.
    for (const pack of [getStarterContentPack("nova")!, mathK]) {
      const reviewedOnly = withDraftSupplements(pack, draftTutorContentDecision({ NODE_ENV: "production" }));
      assert.equal(reviewedOnly.draft, null);
      assert.throws(
        () => compose(reviewedOnly.pack, reviewedOnly.draft),
        (err: unknown) => err instanceof PlannerError && err.code === "no_usable_content",
      );
    }
    // Drafts allowed: the pending-review supplement closes the K.CC.B.5 loop.
    const { pack, draft } = withDraftSupplements(mathK, draftTutorContentDecision({ AIVO_DRAFT_TUTOR_CONTENT: "allow" }));
    assert.ok(draft);
    const plan = compose(pack, draft);
    assert.deepEqual(validateTutorLearningPlanV2(plan), []);
    assert.deepEqual(plan.objective.skillIds, ["ccss-math.K.CC.B.5"]);
    const ref = plan.provenance.contentPackRefs[0]!;
    assert.equal(ref.contentDigest, mathK.review!.contentDigest, "the review digest attests the base content only");
    assert.deepEqual(ref.draftSupplement, draft, "the plan pins the exact draft supplement");
    const cited = plan.segments.flatMap((s) => s.activityRefs);
    assert.ok(cited.some((id) => draft!.activityIds.includes(id)), "the plan actually cites draft content");
    // Draft content only fills phases reviewed content cannot: every
    // reviewed-backed phase keeps its reviewed items.
    const transfer = plan.segments.find((s) => s.phase === "transfer")!;
    assert.ok(transfer.activityRefs.every((id) => id.startsWith("draft-")));
    // (For math-k the concept segment is itself the draft instruction; guided
    // practice is the reviewed-backed phase.)
    const guided = plan.segments.find((s) => s.phase === "guided_practice")!;
    assert.ok(guided.activityRefs.every((id) => !id.startsWith("draft-")));
    // A draft cited without its provenance is refused, never silently carried.
    assert.throws(
      () => compose(pack, null),
      (err: unknown) =>
        err instanceof PlannerError &&
        err.code === "plan_invalid" &&
        err.issues.some((i) => i.code === "draft_without_provenance"),
    );
  });

  it("drafts: a plan that cites only reviewed content records no draft provenance", () => {
    const writingK = getSeededPack("writing-k-fall-2026")!;
    const { pack, draft } = withDraftSupplements(writingK, { serve: true });
    assert.ok(draft);
    const state = buildAdaptiveStateV2({
      brainContext: { grade_band: "K", functioning_level_profile: { level: "STANDARD" } },
      functioningLevel: "STANDARD",
      def: elaTutor,
      aiPersonalizationConsent: false,
      now: NOW,
    });
    const plan = composeLearningPlan({
      tutorKey: "sage",
      def: elaTutor,
      pedagogyPack: getPedagogyPack("sage")!,
      contentPack: pack,
      adaptiveState: state,
      tenantId: TENANT,
      learnerId: LEARNER,
      tutorProfileVersion: "1.0.0",
      objectiveSkillIds: ["ccss-writing.K.W.1"],
      draftSupplement: draft,
      now: NOW,
    });
    assert.equal(plan.provenance.contentPackRefs[0]!.draftSupplement, undefined);
    assert.ok(plan.segments.every((s) => s.activityRefs.every((id) => !id.startsWith("draft-"))));
  });

  it("derives adaptations from the adaptive state, each citing its source", () => {
    const plan = makePlan();
    const kinds = plan.plannedAdaptations.map((a) => a.kind);
    assert.ok(kinds.includes("extra_processing_time"));
    assert.ok(kinds.includes("chunked_instructions"));
    for (const adaptation of plan.plannedAdaptations) {
      assert.ok(adaptation.sourceField.length > 0);
    }
  });

  it("PF03: promises an interest example only when reviewed content actually carries it", () => {
    // No interest-tagged content → no interest claim, honest adult note.
    const plain = makePlan();
    assert.ok(!plain.plannedAdaptations.some((a) => a.kind === "interest_context"));
    assert.ok(!plain.whyThis.learnerExplanation.includes("space missions"));
    assert.ok(plain.whyThis.adultExplanation.includes("no interest example is claimed"));
    // Interest-tagged context content → the claim names the real segment.
    const pack = objectiveFixturePack();
    for (const a of pack.activities) if (a.id === "fx-inst-02") a.tags = [...(a.tags ?? []), "interest:space missions"];
    const tagged = composeLearningPlan({
      tutorKey: "nova",
      def: mathTutor,
      pedagogyPack: novaPedagogyPack,
      contentPack: pack,
      adaptiveState: makeState(),
      tenantId: TENANT,
      learnerId: LEARNER,
      tutorProfileVersion: "1.0.0",
      now: NOW,
    });
    const interest = tagged.plannedAdaptations.find((a) => a.kind === "interest_context");
    assert.ok(interest);
    const target = tagged.segments.find((s) => s.segmentId === interest!.segmentIds[0]);
    assert.ok(target?.activityRefs.includes("fx-inst-02"));
  });

  it("refuses to plan a scaffold band without the explicit affordance", () => {
    // Pin the honest-coverage posture on a synthetic scaffold band: nova's
    // real PRE_K cell became authored in K12-5 (owner-approved PreK graph +
    // production PreK items), so the test declares its own scaffold cell.
    const pack = { ...getStarterContentPack("nova")!, gradeBand: "PRE_K" as const };
    const scaffoldDef = { ...mathTutor, coverageMatrix: { ...mathTutor.coverageMatrix, PRE_K: "scaffold" as const } };
    assert.throws(
      () =>
        composeLearningPlan({
          tutorKey: "nova",
          def: scaffoldDef,
          pedagogyPack: novaPedagogyPack,
          contentPack: pack,
          adaptiveState: makeState(),
          tenantId: TENANT,
          learnerId: LEARNER,
          tutorProfileVersion: "1.0.0",
          now: NOW,
        }),
      (err: unknown) => err instanceof PlannerError && err.code === "band_not_authored",
    );
  });

  it("two learners with the same objective get different accessible plans", () => {
    const standardState = buildAdaptiveStateV2({
      brainContext: { ...makeBrainContext(), functioning_level_profile: { level: "STANDARD" } },
      functioningLevel: "STANDARD",
      def: mathTutor,
      aiPersonalizationConsent: false,
      now: NOW,
    });
    let n = 0;
    const standardPlan = composeLearningPlan({
      tutorKey: "nova",
      def: mathTutor,
      pedagogyPack: novaPedagogyPack,
      contentPack: objectiveFixturePack(),
      adaptiveState: standardState,
      tenantId: TENANT,
      learnerId: "44444444-4444-4444-8444-444444444444",
      tutorProfileVersion: "1.0.0",
      now: NOW,
      idFactory: () => `p2-${++n}`,
    });
    const supportedPlan = makePlan();
    // Same learning target…
    assert.equal(standardPlan.objective.skillIds[0], supportedPlan.objective.skillIds[0]);
    // …different accessible path.
    assert.notDeepEqual(
      standardPlan.plannedAdaptations.map((a) => a.kind),
      supportedPlan.plannedAdaptations.map((a) => a.kind),
    );
  });

  it("C8: prefers unseen prerequisite_check items first and marks reexposure=true only when exhausted", () => {
    const pack = objectiveFixturePack();
    const extraCheck = {
      ...pack.activities.find((a) => a.id === "fx-form-01")!,
      id: "fx-form-02",
      title: "Second formative check",
    };
    pack.activities.push(extraCheck);

    let n = 0;
    const planFresh = composeLearningPlan({
      tutorKey: "nova",
      def: mathTutor,
      pedagogyPack: novaPedagogyPack,
      contentPack: pack,
      adaptiveState: makeState(),
      tenantId: TENANT,
      learnerId: LEARNER,
      tutorProfileVersion: "1.0.0",
      priorExposedActivityIds: ["fx-form-01"],
      now: NOW,
      idFactory: () => `c8a-${++n}`,
    });
    const probeFresh = planFresh.segments.find((s) => s.phase === "prerequisite_check")!;
    assert.deepEqual(probeFresh.activityRefs, ["fx-form-02"], "unseen check leads and already-exposed check is excluded");
    assert.notEqual(probeFresh.reexposure, true);

    const planExhausted = composeLearningPlan({
      tutorKey: "nova",
      def: mathTutor,
      pedagogyPack: novaPedagogyPack,
      contentPack: pack,
      adaptiveState: makeState(),
      tenantId: TENANT,
      learnerId: LEARNER,
      tutorProfileVersion: "1.0.0",
      priorExposedActivityIds: ["fx-form-01", "fx-form-02"],
      now: NOW,
      idFactory: () => `c8b-${++n}`,
    });
    const probeExhausted = planExhausted.segments.find((s) => s.phase === "prerequisite_check")!;
    assert.equal(probeExhausted.reexposure, true, "repeat check is marked reexposure=true when no unseen check exists");
  });
});

describe("composePlanRevision", () => {
  const pack = () => objectiveFixturePack();

  function makeRequest(plan: TutorLearningPlanV2, overrides: Partial<TutorReplanRequest> = {}): TutorReplanRequest {
    const guided = plan.segments.find((s) => s.phase === "guided_practice")!;
    return {
      requestId: "req-1",
      planId: plan.planId,
      basePlanVersion: plan.planVersion,
      targetSegmentId: guided.segmentId,
      reason: "misconception_confirmed",
      misconceptionId: novaPedagogyPack.misconceptionTaxonomy[0]!.id,
      requestedBy: "turn_agent",
      ...overrides,
    };
  }

  it("composes a structural, version-bumping revision from the taxonomy", () => {
    const plan = makePlan();
    const request = makeRequest(plan);
    const revision = composePlanRevision({
      plan,
      request,
      contentPack: pack(),
      pedagogyPack: novaPedagogyPack,
      now: NOW,
    });
    assert.notEqual(revision.disposition, "refused");
    assert.equal(revision.newPlanVersion, plan.planVersion + 1);
    assert.ok(revision.newSegments!.length > 0);
    assert.equal(revision.cursorSegmentId, revision.newSegments![0]!.segmentId);
    // Remediation carries the taxonomy scaffold, not a bare hint.
    const remediation = novaPedagogyPack.misconceptionTaxonomy[0]!.remediation;
    assert.ok(revision.newSegments![0]!.supports.includes(remediation.scaffold));

    // Applying keeps the plan loop-complete and contract-valid.
    const revised = applyPlanRevision(plan, revision, request);
    assert.equal(revised.planVersion, plan.planVersion + 1);
    assert.equal(validateTutorLearningPlanV2(revised).length, 0);
  });

  it("refuses a stale base version instead of desynchronizing", () => {
    const plan = makePlan();
    const revision = composePlanRevision({
      plan,
      request: makeRequest(plan, { basePlanVersion: plan.planVersion + 5 }),
      contentPack: pack(),
      pedagogyPack: novaPedagogyPack,
      now: NOW,
    });
    assert.equal(revision.disposition, "refused");
    assert.ok(revision.refusalReason!.includes("version"));
  });

  it("refuses a misconception outside the tutor's taxonomy", () => {
    const plan = makePlan();
    const revision = composePlanRevision({
      plan,
      request: makeRequest(plan, { misconceptionId: "sage.not_math" }),
      contentPack: pack(),
      pedagogyPack: novaPedagogyPack,
      now: NOW,
    });
    assert.equal(revision.disposition, "refused");
  });

  it("C8: refuses a target-skill reteach when triggered from a prerequisite_check segment", () => {
    const plan = makePlan();
    const prereqCheck = plan.segments.find((s) => s.phase === "prerequisite_check")!;
    const revision = composePlanRevision({
      plan,
      request: makeRequest(plan, {
        targetSegmentId: prereqCheck.segmentId,
        reason: "misconception_confirmed",
      }),
      contentPack: pack(),
      pedagogyPack: novaPedagogyPack,
      now: NOW,
    });
    assert.equal(revision.disposition, "refused");
    assert.match(String(revision.refusalReason), /prerequisite_check.*never triggers a reteach/);
  });
});

describe("composeOutcomeRecord", () => {
  // Observations arrive at the composer already server-derived (F13): the
  // route resolves receipts and stamps origin + receiptId.
  function observationsFor(plan: TutorLearningPlanV2) {
    const at = "2026-09-01T12:30:00Z";
    const seg = (phase: string) => plan.segments.find((s) => s.phase === phase)!;
    const scored = { origin: "deterministic_scorer" as const };
    return [
      { segmentId: seg("guided_practice").segmentId, ...scored, receiptId: "r1", isCorrect: true, hintsUsed: 1, observationDigest: "d1", observedAt: at },
      { segmentId: seg("independent_practice").segmentId, ...scored, receiptId: "r2", isCorrect: true, observationDigest: "d2", observedAt: at },
      { segmentId: seg("independent_practice").segmentId, ...scored, receiptId: "r3", isCorrect: true, observationDigest: "d3", observedAt: at },
      { segmentId: seg("application").segmentId, ...scored, receiptId: "r4", isCorrect: true, observationDigest: "d4", observedAt: at },
      { segmentId: seg("transfer").segmentId, ...scored, receiptId: "r5", isCorrect: true, observationDigest: "d5", observedAt: at },
    ];
  }

  it("separates supported from independent evidence at capture time", () => {
    const plan = makePlan();
    const independent = plan.segments.find((s) => s.phase === "independent_practice")!;
    // Hints on an independent segment downgrade to supported — never up.
    assert.equal(
      effectiveChannel(independent, {
        segmentId: independent.segmentId,
        origin: "deterministic_scorer",
        receiptId: "r-x",
        isCorrect: true,
        hintsUsed: 2,
        observationDigest: "d",
        observedAt: "2026-09-01T12:00:00Z",
      }),
      "supported",
    );
    const record = composeOutcomeRecord({
      plan,
      sessionId: SESSION,
      observations: observationsFor(plan),
      misconceptions: [],
      supportsUsed: ["worked example first"],
      now: NOW,
      idFactory: (() => { let n = 0; return () => `o-${++n}`; })(),
    });
    const guidedRow = record.masteryEvidence.find((e) => e.phase === "guided_practice")!;
    assert.equal(guidedRow.evidenceChannel, "supported");
    const independentRows = record.masteryEvidence.filter((e) => e.phase === "independent_practice");
    assert.ok(independentRows.every((e) => e.evidenceChannel === "independent"));
  });

  it("never meets criteria from unlinked observations (PF04/PF05)", () => {
    const plan = makePlan();
    // observationsFor() carries no server linkage — the raw evidence is
    // recorded, but no skill-specific criterion may count it.
    const full = composeOutcomeRecord({
      plan,
      sessionId: SESSION,
      observations: observationsFor(plan),
      misconceptions: [],
      supportsUsed: [],
      now: NOW,
    });
    const summary = summarizeMastery(full, plan, { now: NOW() });
    assert.equal(summary.criteriaMet, false);
    assert.equal(summary.transferDemonstrated, false);
    assert.ok(summary.excludedEvidence.length > 0);
    assert.ok(summary.excludedEvidence.every((e) => e.reason.startsWith("unverified_link")));
  });

  it("keeps transfer honest: supported or same-context transfer never counts", () => {
    const plan = makePlan();
    const transferSeg = plan.segments.find((s) => s.phase === "transfer")!;
    const record = composeOutcomeRecord({
      plan,
      sessionId: SESSION,
      observations: [
        {
          segmentId: transferSeg.segmentId,
          origin: "deterministic_scorer",
          receiptId: "r-t",
          isCorrect: true,
          hintsUsed: 3, // supported → cannot satisfy transfer criteria
          observationDigest: "d",
          observedAt: "2026-09-01T12:30:00Z",
        },
      ],
      misconceptions: [],
      supportsUsed: [],
      now: NOW,
    });
    assert.equal(record.transferEvidence.length, 1);
    assert.equal(transferSatisfiesMastery(record.transferEvidence[0]!), false);
  });

  it("anchors the retention schedule and proposes human-gated recommendations", () => {
    const plan = makePlan();
    const record = composeOutcomeRecord({
      plan,
      sessionId: SESSION,
      observations: observationsFor(plan),
      misconceptions: [
        {
          misconceptionId: novaPedagogyPack.misconceptionTaxonomy[0]!.id,
          skillId: plan.objective.skillIds[0]!,
          origin: "adult_observation",
          observationDigest: "d",
          confidence: 0.9,
          status: "confirmed",
          observedAt: "2026-09-01T12:15:00Z",
        },
      ],
      supportsUsed: [],
      now: NOW,
    });
    assert.equal(record.retentionSchedule.anchoredAt, NOW().toISOString());
    assert.ok(record.adultRecommendations.length > 0);
    assert.ok(record.adultRecommendations.every((r) => r.requiresHumanApproval === true));
  });

  it("throws fabricated_scorer_label for a deterministic origin without a receipt", () => {
    const plan = makePlan();
    const seg = plan.segments.find((s) => s.phase === "independent_practice")!;
    assert.throws(
      () =>
        composeOutcomeRecord({
          plan,
          sessionId: SESSION,
          observations: [
            {
              segmentId: seg.segmentId,
              origin: "deterministic_scorer",
              // no receiptId — the label would be fabricated provenance
              isCorrect: true,
              observationDigest: "d",
              observedAt: "2026-09-01T12:30:00Z",
            },
          ],
          misconceptions: [],
          supportsUsed: [],
          now: NOW,
        }),
      (err: unknown) =>
        err instanceof OutcomeError && err.issues[0]?.code === "fabricated_scorer_label",
    );
  });

  it("adult observations land supported, cite adult_observation, and never certify mastery", () => {
    const plan = makePlan();
    const at = "2026-09-01T12:30:00Z";
    const seg = (phase: string) => plan.segments.find((s) => s.phase === phase)!;
    const adult = (phase: string, digest: string) => ({
      segmentId: seg(phase).segmentId,
      origin: "adult_observation" as const,
      isCorrect: true,
      observationDigest: digest,
      observedAt: at,
    });
    const record = composeOutcomeRecord({
      plan,
      sessionId: SESSION,
      observations: [
        adult("independent_practice", "a1"),
        adult("independent_practice", "a2"),
        adult("application", "a3"),
        adult("transfer", "a4"),
      ],
      misconceptions: [],
      supportsUsed: [],
      now: NOW,
    });
    // Adult reports are supported-channel by definition and never become
    // transfer evidence — transfer stays receipt-backed by construction.
    assert.ok(record.masteryEvidence.every((e) => e.evidenceChannel === "supported"));
    assert.ok(
      record.masteryEvidence.every((e) => e.signalSources.includes("adult_observation")),
    );
    assert.equal(record.transferEvidence.length, 0);
    const summary = summarizeMastery(record, plan);
    assert.equal(summary.independentSuccesses, 0);
    assert.equal(summary.criteriaMet, false);
  });

  it("clamps model-hypothesis misconceptions to suspected", () => {
    const plan = makePlan();
    const record = composeOutcomeRecord({
      plan,
      sessionId: SESSION,
      observations: observationsFor(plan),
      misconceptions: [
        {
          misconceptionId: novaPedagogyPack.misconceptionTaxonomy[0]!.id,
          skillId: plan.objective.skillIds[0]!,
          origin: "model_hypothesis",
          observationDigest: "d",
          confidence: 0.95,
          status: "confirmed", // a hypothesis cannot self-confirm
          observedAt: "2026-09-01T12:15:00Z",
        },
      ],
      supportsUsed: [],
      now: NOW,
    });
    assert.equal(record.misconceptionEvidence[0]!.status, "suspected");
  });
});

describe("renderPedagogyContext", () => {
  it("renders a bounded block with register, taxonomy watch-list, and boundaries", () => {
    const plan = makePlan();
    const block = renderPedagogyContext({
      pack: novaPedagogyPack,
      gradeBand: "K",
      plan,
    });
    assert.ok(block);
    assert.ok(block!.length <= 1_800);
    assert.ok(block!.includes("Domain pedagogy (nova pack"));
    assert.ok(block!.includes("Session objective:"));
  });
});

describe("Activity.scoring on outcomes (CC6, DV5)", () => {
  it("an observational activity yields no accuracy figure and no mastery from accuracy", () => {
    const plan = makePlan();
    const pack = objectiveFixturePack();
    const seg = plan.segments.find((s) => s.phase === "independent_practice")!;
    const ref = seg.activityRefs[0]!;
    const observational: ContentPack = {
      ...pack,
      activities: pack.activities.map((a) => (a.id === ref ? { ...a, scoring: "observational" as const } : a)),
    };
    const input = {
      plan,
      sessionId: SESSION,
      observations: [
        {
          segmentId: seg.segmentId,
          origin: "deterministic_scorer" as const,
          receiptId: "r-obs",
          isCorrect: true,
          observationDigest: "d",
          observedAt: "2026-09-01T12:30:00Z",
          linkage: { linkStatus: "verified" as const, unverifiedReasons: [], activityRef: ref, supportRecord: "server_recorded" as const, answerExposed: false },
        },
      ],
      misconceptions: [],
      supportsUsed: [],
      now: NOW,
    };
    const observed = composeOutcomeRecord({ ...input, contentPack: observational });
    assert.equal(observed.masteryEvidence.length, 0, "no mastery evidence from an observational activity");
    assert.ok(observed.supportedContextObservations.some((o) => o.signalSources.includes("scoring:observational")));
    const scored = composeOutcomeRecord({ ...input, contentPack: pack });
    assert.equal(scored.masteryEvidence.length, 1, "an accuracy-scored activity still records mastery evidence");
  });
});
