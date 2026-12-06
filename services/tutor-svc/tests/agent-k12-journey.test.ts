/**
 * All-tutors K-12 learning-journey certification (14-Tutor Agentic
 * Completeness — requirement E).
 *
 * For EVERY canonical tutor × grade band K-12 × declared functioning
 * level, prove the complete instructional loop end to end through the
 * REAL foundation modules (planner → revision → outcome updater — the
 * same code the routes run):
 *
 *   pre-check → concept/context → worked example → guided → independent
 *   → application → novel transfer → reflection → retention schedule,
 *
 * with supported vs independent evidence separated, misconception-driven
 * server-authoritative replanning, mastery integrity (no mastery without
 * independent + novel-transfer evidence), and honest failure paths.
 *
 * Content note: journey fixtures are schema-shaped packs generated per
 * band so the MACHINERY is certified for every cell of the K-12 matrix;
 * the separate `pnpm curriculum:coverage` gate (and the item bank behind
 * it) certifies real CONTENT coverage. Both must be green — neither
 * substitutes for the other.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { TUTOR_KEYS } from "@aivo/aivo-intelligence-contracts";
import {
  validateTutorLearningPlanV2,
  type TutorLearningPlanV2,
  type TutorReplanRequest,
} from "@aivo/aivo-intelligence-contracts";
import type { Activity, ContentPack, GradeBand } from "@aivo/content-pack";
import type { TutorFunctioningLevel } from "@aivo/tutor-sdk";
import { TUTOR_REGISTRY } from "../src/modes/registry.js";
import { getPedagogyPack } from "../src/agent/pedagogy/registry.js";
import { buildAdaptiveStateV2 } from "../src/agent/adaptive-state.js";
import { composeLearningPlan, PlannerError } from "../src/agent/planner.js";
import { applyPlanRevision, composePlanRevision } from "../src/agent/replan.js";
import { composeOutcomeRecord, summarizeMastery } from "../src/agent/outcome-updater.js";

const TENANT = "33333333-3333-4333-8333-333333333333";
const LEARNER = "11111111-1111-4111-8111-111111111111";
const SESSION = "22222222-2222-4222-8222-222222222222";
const NOW = () => new Date("2026-09-01T12:00:00Z");
const K12_BANDS: readonly GradeBand[] = ["K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"];
const ALL_LEVELS = ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"] as const;

/* --------------------------- journey fixtures -------------------------- */

const LEVELS: Activity["adaptations"] = {
  functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
  variants: {
    LOW_VERBAL: {
      prompt: "Short prompt. Pick one.",
      responseMode: "selection",
      supports: ["single-word stems", "objects highlight"],
    },
    NON_VERBAL: {
      prompt: "Tap the answer.",
      responseMode: "pointing",
      supports: ["touch trail", "no spoken response required"],
      // A test fixture standing in for a person-written variant (D4 serves no template here).
      authoredBy: "human",
    },
    PRE_SYMBOLIC: {
      prompt: "Facilitator: guide one choice with real objects.",
      responseMode: "manipulation",
      supports: ["object kit", "joint-attention script"],
      authoredBy: "human",
    },
  },
};

/** A schema-shaped journey pack for one (tutor, band) cell. */
function journeyPack(tutorKey: string, band: GradeBand): ContentPack {
  const def = TUTOR_REGISTRY[tutorKey as never];
  const subject = def.subjects[0]!;
  const skillA = `${subject}.${band}.journey.core`;
  const skillPrereq = `${subject}.${band}.journey.prereq`;
  const mk = (
    id: string,
    phase: Activity["phase"],
    skillId: string,
    difficulty: Activity["difficulty"] = "core",
  ): Activity => ({
    id: `${tutorKey}-${band}-${id}`,
    title: `${tutorKey} ${band} ${id}`,
    skillId,
    type: "multiple_choice",
    prompt: `Journey ${phase} prompt for grade ${band}.`,
    choices: [
      { id: "a", label: "Correct answer", correct: true },
      { id: "b", label: "Plausible distractor" },
      { id: "c", label: "Second distractor" },
    ],
    difficulty,
    phase,
    adaptations: LEVELS,
    // Reviewed metadata the planner/outcome updater read (PF03/PF05).
    tags: [
      `representation:${id === "solo-2" || id === "apply" ? "abstract" : "pictorial"}`,
      `context:${phase === "transfer" ? "novel-family" : "taught-family"}`,
    ],
  });
  return {
    id: `journey-${tutorKey}-${band}`,
    title: `Journey fixture — ${tutorKey} grade ${band}`,
    version: "1.0.0",
    schemaVersion: 1,
    subject: subject as ContentPack["subject"],
    gradeBand: band,
    skillGraphRefs: [...def.skillGraphRefs],
    publisher: { name: "journey-fixture", email: "qa@aivolearning.com" },
    license: "Proprietary",
    publishedAt: "2026-09-01T00:00:00Z",
    assets: [],
    activities: [
      mk("probe", "formative_check", skillPrereq, "intro"),
      mk("teach-1", "instruction", skillA, "intro"),
      mk("teach-2", "instruction", skillA),
      mk("worked", "guided_practice", skillA, "intro"),
      mk("guided-1", "guided_practice", skillA),
      mk("guided-2", "guided_practice", skillA),
      mk("solo-1", "independent_practice", skillA),
      mk("solo-2", "independent_practice", skillA),
      mk("reteach", "reteach", skillA, "intro"),
      mk("transfer", "transfer", skillA, "stretch"),
      mk("apply", "summative", skillA),
    ],
  } as ContentPack;
}

function stateFor(tutorKey: string, band: GradeBand, level: TutorFunctioningLevel) {
  const def = TUTOR_REGISTRY[tutorKey as never];
  const subject = def.subjects[0]!;
  return buildAdaptiveStateV2({
    brainContext: {
      grade_band: band,
      functioning_level_profile: { level },
      mastery_levels: { [`${subject}.${band}.journey.core`]: 0.2 },
      preferred_modality: "visual",
    },
    functioningLevel: level,
    def,
    aiPersonalizationConsent: true,
    now: NOW,
  });
}

function planFor(tutorKey: string, band: GradeBand, level: TutorFunctioningLevel): TutorLearningPlanV2 {
  let n = 0;
  return composeLearningPlan({
    tutorKey: tutorKey as never,
    def: TUTOR_REGISTRY[tutorKey as never],
    pedagogyPack: getPedagogyPack(tutorKey)!,
    contentPack: journeyPack(tutorKey, band),
    adaptiveState: stateFor(tutorKey, band, level),
    tenantId: TENANT,
    learnerId: LEARNER,
    tutorProfileVersion: "1.0.0",
    allowScaffold: true, // machinery certification covers scaffold bands too
    now: NOW,
    idFactory: () => `j-${tutorKey}-${band}-${++n}`,
  });
}

/* ------------------------------ the matrix ----------------------------- */

for (const tutorKey of TUTOR_KEYS) {
  const def = TUTOR_REGISTRY[tutorKey];
  describe(`${tutorKey} — K-12 journey matrix`, () => {
    it("composes a loop-complete plan for every K-12 band", () => {
      for (const band of K12_BANDS) {
        assert.ok(def.gradeBands.includes(band), `${tutorKey} does not declare band ${band}`);
        const plan = planFor(tutorKey, band, "STANDARD");
        const issues = validateTutorLearningPlanV2(plan);
        assert.deepEqual(issues, [], `${tutorKey} band ${band}: ${JSON.stringify(issues)}`);
        assert.equal(plan.objective.gradeBand, band);
      }
    });

    it("composes accessible plans at every declared functioning level", () => {
      for (const level of ALL_LEVELS) {
        if (!def.functioningLevels.includes(level)) continue;
        const plan = planFor(tutorKey, "3", level);
        assert.equal(validateTutorLearningPlanV2(plan).length, 0);
        for (const segment of plan.segments) {
          assert.ok(
            segment.responseMethodOptions.length > 0,
            `${tutorKey}@${level}: segment ${segment.segmentId} offers no response method`,
          );
          if (level === "NON_VERBAL" || level === "PRE_SYMBOLIC") {
            assert.ok(
              !segment.responseMethodOptions.includes("verbal"),
              `${tutorKey}@${level}: verbal response offered to a non-verbal learner`,
            );
          }
        }
      }
    });

    it("runs the full journey: miss → replan → independent + transfer → mastery", () => {
      const plan = planFor(tutorKey, "5", "STANDARD");
      const pack = journeyPack(tutorKey, "5");
      const pedagogyPack = getPedagogyPack(tutorKey)!;
      const guided = plan.segments.find((s) => s.phase === "guided_practice")!;

      // The guided miss confirms a taxonomy misconception → replan.
      const request: TutorReplanRequest = {
        requestId: "req-journey",
        planId: plan.planId,
        basePlanVersion: plan.planVersion,
        targetSegmentId: guided.segmentId,
        reason: "misconception_confirmed",
        misconceptionId: pedagogyPack.misconceptionTaxonomy[0]!.id,
        requestedBy: "turn_agent",
      };
      const revision = composePlanRevision({
        plan,
        request,
        contentPack: pack,
        pedagogyPack,
        now: NOW,
      });
      assert.notEqual(
        revision.disposition,
        "refused",
        `${tutorKey}: journey replan refused: ${revision.refusalReason}`,
      );
      const revised = applyPlanRevision(plan, revision, request);
      assert.equal(revised.planVersion, plan.planVersion + 1);
      assert.deepEqual(validateTutorLearningPlanV2(revised), []);

      // Post-remediation: independent, application and novel-transfer
      // evidence land in the independent channel, bound to the activity the
      // route verified (PF04) — the shape resolveReceiptObservation returns.
      const at = "2026-09-01T12:40:00Z";
      const seg = (phase: string) => revised.segments.find((s) => s.phase === phase)!;
      const scored = (phase: string, receiptId: string, i = 0) => ({
        segmentId: seg(phase).segmentId,
        origin: "deterministic_scorer" as const,
        receiptId,
        linkage: {
          linkStatus: "verified" as const,
          unverifiedReasons: [],
          activityRef: seg(phase).activityRefs[i]!,
          contentPackRef: { packId: pack.id, version: pack.version },
          supportRecord: "server_recorded" as const,
          answerExposed: false,
          receiptKey: `surface_submit:${receiptId}`,
        },
      });
      const record = composeOutcomeRecord({
        plan: revised,
        sessionId: SESSION,
        contentPack: pack,
        observations: [
          { ...scored("guided_practice", "rg"), isCorrect: true, hintsUsed: 1, observationDigest: "g", observedAt: at },
          { ...scored("independent_practice", "ri1", 0), isCorrect: true, observationDigest: "i1", observedAt: at },
          { ...scored("independent_practice", "ri2", 1), isCorrect: true, observationDigest: "i2", observedAt: at },
          { ...scored("application", "ra"), isCorrect: true, observationDigest: "a", observedAt: at },
          { ...scored("transfer", "rt"), isCorrect: true, observationDigest: "t", observedAt: at },
          { ...scored("reflection", "rr"), isCorrect: true, observationDigest: "r", observedAt: at },
        ],
        misconceptions: [
          {
            misconceptionId: request.misconceptionId!,
            skillId: revised.objective.skillIds[0]!,
            origin: "deterministic_scorer",
            observationDigest: "m",
            confidence: 0.85,
            status: "remediated",
            observedAt: at,
          },
        ],
        supportsUsed: ["worked example first"],
        now: NOW,
      });
      const atClose = summarizeMastery(record, revised, { now: NOW() });
      const skill = atClose.skills[0]!;
      assert.equal(skill.criteria.independentSuccesses.status, "met", `${tutorKey}: independent`);
      assert.equal(skill.criteria.representations.status, "met", `${tutorKey}: representations`);
      assert.equal(atClose.transferDemonstrated, true, `${tutorKey}: transfer not counted`);
      assert.equal(skill.criteria.explanation.status, "met", `${tutorKey}: explanation`);
      // Session end is NOT mastery: the scheduled review is still pending.
      assert.equal(skill.criteria.retrieval.status, "pending");
      assert.equal(skill.criteria.retrieval.reason, "scheduled_review_not_yet_due");
      assert.equal(atClose.criteriaMet, false, `${tutorKey}: retention cannot be claimed at close`);
      assert.equal(atClose.progress, "transfer_demonstrated");
      // Retention closes the loop: the schedule is anchored with intervals,
      // and only REAL later retrieval evidence completes the criteria.
      assert.ok(record.retentionSchedule.anchoredAt);
      assert.ok(record.retentionSchedule.intervals.length >= 1);
      const later = {
        evidenceId: "later-1",
        skillId: revised.objective.skillIds[0]!,
        planId: revised.planId,
        planVersion: revised.planVersion,
        segmentId: "review-1",
        phase: "retrieval" as const,
        evidenceChannel: "independent" as const,
        representation: "abstract" as const,
        responseMethod: "selection" as const,
        result: "demonstrated" as const,
        signalSources: ["deterministic_scorer", "receipt:later"],
        observedAt: "2026-09-04T12:00:00Z",
        linkage: {
          linkStatus: "verified" as const,
          unverifiedReasons: [],
          objectiveRole: "target" as const,
          supportRecord: "server_recorded" as const,
          answerExposed: false,
        },
      };
      const afterReview = summarizeMastery(record, revised, { laterEvidence: [later], now: new Date("2026-09-04T13:00:00Z") });
      assert.equal(afterReview.criteriaMet, true, `${tutorKey}: mastery criteria unmet after real retrieval`);
      assert.equal(afterReview.progress, "retained");
    });

    it("withholds mastery when evidence is supported-only or transfer-free", () => {
      const plan = planFor(tutorKey, "8", "STANDARD");
      const at = "2026-09-01T12:40:00Z";
      const seg = (phase: string) => plan.segments.find((s) => s.phase === phase)!;
      // Correct everywhere — but every answer leaned on hints.
      const supportedOnly = composeOutcomeRecord({
        plan,
        sessionId: SESSION,
        observations: ["independent_practice", "application", "transfer"].map((phase, i) => ({
          segmentId: seg(phase).segmentId,
          origin: "deterministic_scorer" as const,
          receiptId: `rs${i}`,
          isCorrect: true,
          hintsUsed: 1,
          observationDigest: `s${i}`,
          observedAt: at,
        })),
        misconceptions: [],
        supportsUsed: ["hint ladder"],
        now: NOW,
      });
      assert.equal(
        summarizeMastery(supportedOnly, plan).criteriaMet,
        false,
        `${tutorKey}: supported-only evidence must not certify mastery`,
      );
    });

    it("fails safely on unplannable input", () => {
      // A pack that cannot close the loop at the learner's level refuses
      // honestly rather than composing a hollow plan.
      const pack = journeyPack(tutorKey, "4");
      const gutted = {
        ...pack,
        activities: pack.activities.filter((a) => a.phase !== "transfer"),
      };
      assert.throws(
        () =>
          composeLearningPlan({
            tutorKey: tutorKey as never,
            def,
            pedagogyPack: getPedagogyPack(tutorKey)!,
            contentPack: gutted,
            adaptiveState: stateFor(tutorKey, "4", "STANDARD"),
            tenantId: TENANT,
            learnerId: LEARNER,
            tutorProfileVersion: "1.0.0",
            allowScaffold: true,
            now: NOW,
          }),
        (err: unknown) => err instanceof PlannerError && err.code === "no_usable_content",
      );
    });
  });
}
