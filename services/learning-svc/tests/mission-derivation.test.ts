/**
 * Learner mission derivation (D2): the honesty rules, pinned as pure truth
 * conditions.
 *
 * The mission card is the one surface a learner reads before they have done
 * anything, so every field it carries has to be evidence. These tests exist to
 * make the fabrications impossible to reintroduce quietly:
 *
 *   - no progress without a real step cursor,
 *   - no minute estimate at all (the lesson contract carries no timing),
 *   - no due date from an unparseable column and none from the past, where
 *     "still outstanding" cannot be distinguished from "already finished",
 *   - no recommendation reason without a decision row that says so,
 *   - no generated lesson's id (its `-g<band>-d<level>` cell is the child's
 *     level, IX03) as the mission's lesson id,
 *   - and the rung order: a lesson already in flight is never displaced by a
 *     homework nudge.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { RESPONSE_METHODS } from "@aivo/lesson-shell";
import {
  DUE_IMMINENT_HOURS,
  MISSION_WHY_KEYS,
  deriveMission,
  earliestUpcomingDue,
  estimatedMinutesRemainingFor,
  learnerLessonId,
  parseDueValue,
  recommendationReasonCodeFrom,
  sessionClaimsClassGoal,
  type MissionEvidence,
} from "../src/routes/mission.js";
import { getLearnerMissionSchema, setLessonShellResponseMethodSchema } from "../src/routes/schemas.js";

const NOW = new Date("2026-06-23T09:00:00.000Z");

function evidence(patch: Partial<MissionEvidence> = {}): MissionEvidence {
  return { resume: null, due: null, decision: null, lastTutorSlug: null, ...patch };
}

const RESUME = {
  sessionId: "session-1",
  tutorSlug: "nova",
  templateId: "nova-fractions-1",
  title: "Fractions on a number line",
  currentStepIndex: 3,
  totalSteps: 8,
  lastActivityAt: "2026-06-23T08:40:00.000Z",
  estimatedMinutesRemaining: null,
};

function hoursFromNow(h: number): string {
  return new Date(NOW.getTime() + h * 60 * 60 * 1000).toISOString();
}

test("a learner with no history gets the choose-a-tutor rung and no invented fields", () => {
  const mission = deriveMission(evidence(), NOW);
  assert.equal(mission.kind, "chooseTutor");
  assert.equal(mission.nextExpectedAction, "choose_tutor");
  assert.equal(mission.offlineAvailability, "requires_network");
  for (const field of [
    "lessonId",
    "tutorSlug",
    "title",
    "currentStepIndex",
    "totalSteps",
    "estimatedMinutesRemaining",
    "lastActivityAt",
    "resumeSessionId",
    "dueAt",
    "dueSource",
    "recommendationReasonCode",
    "whyParams",
  ] as const) {
    assert.equal(mission[field], null, `${field} must be null without evidence`);
  }
  assert.equal(mission.whyKey, "pickTutor");
});

test("a resumable run yields continue with the real cursor and never an estimate", () => {
  const mission = deriveMission(evidence({ resume: RESUME }), NOW);
  assert.equal(mission.kind, "continue");
  assert.equal(mission.nextExpectedAction, "resume_step");
  assert.equal(mission.resumeSessionId, "session-1");
  assert.equal(mission.currentStepIndex, 3);
  assert.equal(mission.totalSteps, 8);
  assert.equal(mission.lessonId, "nova-fractions-1");
  assert.equal(mission.title, "Fractions on a number line");
  assert.equal(mission.lastActivityAt, "2026-06-23T08:40:00.000Z");
  // The server cannot see a client's cache, so it does not claim one.
  assert.equal(mission.offlineAvailability, "unknown");
  assert.equal(mission.estimatedMinutesRemaining, null);
  assert.equal(mission.whyKey, "resumeSaved");
  assert.deepEqual(mission.whyParams, { step: "4", total: "8" });
});

test("IX03: a generated lesson's cell id never reaches the learner home; an authored template id does", () => {
  const generated = deriveMission(evidence({ resume: { ...RESUME, templateId: "gen-nova-ccss-math-4-nbt-b-4-g4-d3" } }), NOW);
  assert.equal(generated.kind, "continue", "the resume rung still fires");
  assert.equal(generated.resumeSessionId, "session-1");
  assert.equal(generated.lessonId, null);
  assert.doesNotMatch(JSON.stringify(generated), /-g4-d3/);
  assert.equal(learnerLessonId("nova.comparing-fractions.v1"), "nova.comparing-fractions.v1");
  assert.equal(learnerLessonId("nova-fractions-1"), "nova-fractions-1");
  assert.equal(learnerLessonId(null), null);
});

test("a lesson in flight is not displaced by an imminent due item, and the due date still travels", () => {
  const mission = deriveMission(
    evidence({
      resume: RESUME,
      due: { dueAt: hoursFromNow(2), source: "external_classwork" },
    }),
    NOW,
  );
  assert.equal(mission.kind, "continue");
  assert.equal(mission.dueAt, hoursFromNow(2));
  assert.equal(mission.dueSource, "external_classwork");
});

test("nothing in flight plus an imminent due item is the homeworkFirst rung", () => {
  const mission = deriveMission(
    evidence({
      due: { dueAt: hoursFromNow(DUE_IMMINENT_HOURS - 1), source: "teacher_assignment" },
      lastTutorSlug: "nova",
    }),
    NOW,
  );
  assert.equal(mission.kind, "homeworkFirst");
  assert.equal(mission.nextExpectedAction, "open_homework");
  assert.equal(mission.dueSource, "teacher_assignment");
  assert.equal(mission.whyKey, "dueSoon");
  // No lesson is named: nothing has been composed yet.
  assert.equal(mission.title, null);
  assert.equal(mission.totalSteps, null);
});

test("a due item beyond the imminent window informs the card without taking it over", () => {
  const mission = deriveMission(
    evidence({
      due: { dueAt: hoursFromNow(DUE_IMMINENT_HOURS + 1), source: "teacher_assignment" },
      lastTutorSlug: "nova",
    }),
    NOW,
  );
  assert.equal(mission.kind, "start");
  assert.equal(mission.nextExpectedAction, "start_lesson");
  assert.equal(mission.tutorSlug, "nova");
  assert.equal(mission.dueAt, hoursFromNow(DUE_IMMINENT_HOURS + 1));
});

test("a due date already behind us never becomes an urgent nudge", () => {
  const mission = deriveMission(
    evidence({
      due: { dueAt: hoursFromNow(-1), source: "teacher_assignment" },
      lastTutorSlug: "nova",
    }),
    NOW,
  );
  // Without completion evidence, "you are late" is a claim the server cannot
  // support, so the rung stays calm.
  assert.equal(mission.kind, "start");
  assert.notEqual(mission.whyKey, "dueSoon");
});

test("the start rung explains itself only when a decision row says why", () => {
  const noDecision = deriveMission(evidence({ lastTutorSlug: "nova" }), NOW);
  assert.equal(noDecision.whyKey, null);
  assert.equal(noDecision.recommendationReasonCode, null);

  const sequenced = deriveMission(
    evidence({
      lastTutorSlug: "nova",
      decision: {
        actionKind: "lesson",
        selectionMethod: "deterministic-scorer",
        selectionReasonCodes: ["topological-order-first-eligible"],
        selectedSkillId: "math.frac.1",
        usedNearestBandFallback: false,
      },
    }),
    NOW,
  );
  assert.equal(sequenced.recommendationReasonCode, "next_in_sequence");
  assert.equal(sequenced.whyKey, "nextSkill");

  const focus = {
    actionKind: "lesson",
    selectionMethod: "deterministic-scorer",
    selectionReasonCodes: ["canonical-target-focus", "topological-order-first-eligible"],
    selectedSkillId: "math.frac.1",
    usedNearestBandFallback: false,
  };
  const classGoal = deriveMission(evidence({ lastTutorSlug: "nova", decision: { ...focus, classGoalClaimed: true } }), NOW);
  assert.equal(classGoal.recommendationReasonCode, "class_goal_focus");
  assert.equal(classGoal.whyKey, "classGoal");

  // Copy rule (changed from the pin that read canonical-target-focus alone as
  // the class's goal): the sequencer emits that code for ANY focus set — a
  // break-day preview, the BX10 state standard, a holiday item borrowing
  // class codes. Without the session's class-claiming binding it is the next
  // skill, never "This is what your class is working on."
  for (const decision of [focus, { ...focus, classGoalClaimed: false }, { ...focus, selectionReasonCodes: ["canonical-target-focus"] }]) {
    const unclaimed = deriveMission(evidence({ lastTutorSlug: "nova", decision }), NOW);
    assert.equal(unclaimed.recommendationReasonCode, "next_in_sequence", JSON.stringify(decision));
    assert.equal(unclaimed.whyKey, "nextSkill", JSON.stringify(decision));
  }
});

test("copy rule: only a class-plan session whose binding binds or bridges with classClaimAllowed claims the class goal", () => {
  const claiming = { objectiveBinding: { state: "bound", classClaimAllowed: true }, unit: "Fractions" };
  assert.equal(sessionClaimsClassGoal({ curriculumSource: "teacher_uploaded_plan", curriculumProvenance: claiming }), true);
  assert.equal(
    sessionClaimsClassGoal({ curriculumSource: "district_curriculum", curriculumProvenance: { objectiveBinding: { state: "bridge", classClaimAllowed: true } } }),
    true,
  );
  for (const [label, session] of [
    ["no session", null],
    ["no binding", { curriculumSource: "teacher_uploaded_plan", curriculumProvenance: { unit: "Fractions" } }],
    // A break-day skill-graph preview: the planner refuses the class claim.
    ["break preview", { curriculumSource: "teacher_uploaded_plan", curriculumProvenance: { breakTarget: { mode: "holiday_prep" }, objectiveBinding: { state: "bound", classClaimAllowed: false } } }],
    // BX10: a state-standard focus on the ZIP tier is not a class plan.
    ["state standard", { curriculumSource: "jurisdictional_curriculum", curriculumProvenance: { stateStandard: { code: "5.NF.A.1" }, objectiveBinding: { state: "bound", classClaimAllowed: true } } }],
    // A holiday item bound through the class's codes, not the class's objective.
    ["holiday item", { curriculumSource: "teacher_uploaded_plan", curriculumProvenance: { holiday: { itemId: "i" }, objectiveIds: ["obj-1"], objectiveBinding: { state: "bound", classClaimAllowed: true, objectiveId: null } } }],
    ["teacher verdict", { curriculumSource: "teacher_uploaded_plan", curriculumProvenance: { teacherTarget: { steering: false }, objectiveBinding: { state: "bound", classClaimAllowed: true } } }],
  ] as const) {
    assert.equal(sessionClaimsClassGoal(session as never), false, label);
  }
});

test("every whyKey the deriver can emit is in the closed list the client translates", () => {
  const emitted = [
    deriveMission(evidence({ resume: RESUME }), NOW).whyKey,
    deriveMission(evidence({ due: { dueAt: hoursFromNow(1), source: "teacher_assignment" } }), NOW).whyKey,
    deriveMission(evidence({ lastTutorSlug: "nova" }), NOW).whyKey,
    deriveMission(evidence(), NOW).whyKey,
  ];
  for (const key of emitted) {
    assert.ok(key === null || (MISSION_WHY_KEYS as readonly string[]).includes(key), `unknown whyKey ${key}`);
  }
  // whyParams are substitution values only, never sentences.
  const params = deriveMission(evidence({ resume: RESUME }), NOW).whyParams ?? {};
  for (const value of Object.values(params)) {
    assert.match(value, /^[A-Za-z0-9_.:-]{1,40}$/, `whyParams value "${value}" must not be prose`);
  }
});

test("recommendation reason codes map only what the ledger actually recorded", () => {
  assert.equal(recommendationReasonCodeFrom(null), null);
  const base = {
    actionKind: "lesson",
    selectionMethod: "deterministic-scorer",
    selectionReasonCodes: [] as string[],
    selectedSkillId: null,
    usedNearestBandFallback: false,
  };
  // An unrecognized code is not translated into the nearest-looking one.
  assert.equal(recommendationReasonCodeFrom({ ...base, selectionReasonCodes: ["something-new"] }), null);
  assert.equal(
    recommendationReasonCodeFrom({ ...base, selectionMethod: "adult-override" }),
    "adult_choice",
  );
  assert.equal(
    recommendationReasonCodeFrom({ ...base, selectionMethod: "learner-choice" }),
    "learner_choice",
  );
  assert.equal(recommendationReasonCodeFrom({ ...base, actionKind: "review" }), "review_practice");
  assert.equal(
    recommendationReasonCodeFrom({ ...base, usedNearestBandFallback: true }),
    "nearest_band_match",
  );
  assert.equal(
    recommendationReasonCodeFrom({ ...base, selectionReasonCodes: ["recency-rotated"] }),
    "variety_rotation",
  );
  assert.equal(
    recommendationReasonCodeFrom({ ...base, selectionReasonCodes: ["no-eligible-skill"] }),
    "no_eligible_skill",
  );
});

test("an unparseable due value is no due date, never a guessed one", () => {
  assert.equal(parseDueValue("soon"), null);
  assert.equal(parseDueValue(""), null);
  assert.equal(parseDueValue("   "), null);
  assert.equal(parseDueValue(null), null);
  assert.equal(parseDueValue(undefined), null);
  assert.equal(parseDueValue(42), null);
  assert.equal(parseDueValue(new Date("nope")), null);
  assert.equal(parseDueValue("2026-06-25"), "2026-06-25T00:00:00.000Z");
  assert.equal(parseDueValue(new Date("2026-06-25T12:00:00Z")), "2026-06-25T12:00:00.000Z");
});

test("only upcoming due dates are surfaced, earliest first", () => {
  const past = { dueAt: hoursFromNow(-3), source: "teacher_assignment" } as const;
  const soon = { dueAt: hoursFromNow(5), source: "external_classwork" } as const;
  const later = { dueAt: hoursFromNow(40), source: "teacher_assignment" } as const;
  assert.deepEqual(earliestUpcomingDue([later, soon, past], NOW), soon);
  // A past due date alone is not surfaced: with no completion evidence,
  // "late" would be a claim the server cannot support.
  assert.equal(earliestUpcomingDue([past], NOW), null);
  assert.equal(earliestUpcomingDue([], NOW), null);
  assert.equal(earliestUpcomingDue([{ dueAt: "not-a-date", source: "teacher_assignment" }], NOW), null);
});

test("the lesson contract carries no timing, so the estimate stays null", () => {
  const lesson = { steps: [{}, {}, {}, {}, {}, {}, {}, {}] } as never;
  assert.equal(estimatedMinutesRemainingFor(lesson, 3), null);
});

test("the route schemas keep their stable operation ids and open response shapes", () => {
  assert.equal(getLearnerMissionSchema.operationId, "getLearnerMission");
  assert.equal(getLearnerMissionSchema.response[200].additionalProperties, true);
  assert.equal(getLearnerMissionSchema.response[200].properties.mission.additionalProperties, true);
  assert.equal(setLessonShellResponseMethodSchema.operationId, "setLessonShellResponseMethod");
  assert.equal(setLessonShellResponseMethodSchema.response[200].additionalProperties, true);
  // The route validates against @aivo/lesson-shell; the schema must list the
  // same methods or the enum would reject a method the runtime accepts.
  assert.deepEqual(
    [...setLessonShellResponseMethodSchema.body.properties.method.enum],
    [...RESPONSE_METHODS],
  );
});
