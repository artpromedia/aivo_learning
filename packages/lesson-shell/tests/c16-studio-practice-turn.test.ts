/**
 * C16 (studio-practice-turn/v1): the compiled studio practice lesson's
 * independent try takes the learner's own work, and stays practice.
 *
 * Pure tests on the compiler, the contract and the shared reader:
 *   - every one of the 128 compiled lessons carries the turn and passes the
 *     practice guarantee, and a planted scored element is refused;
 *   - every manifest tutor keeps an operable, explicit reflection and
 *     completion action, and the lesson walks to its end on any of them;
 *   - the reader: a genuine artifact, an unchanged starter, a paper
 *     self-report, AAC input, a skip, an observation, an older client;
 *   - no outcome can be classified as independent or counted;
 *   - the frame copy a reviewer signed off is unchanged, and the strings
 *     this contract adds are listed in one place;
 *   - the before/after fixtures: the lesson as it compiled before the
 *     contract stays readable, and the after fixture (the compiled lesson and
 *     the replay of every case) is what the code produces. Set
 *     UPDATE_STUDIO_PRACTICE_TURN_FIXTURE=1 to rewrite the after fixture.
 *
 * The real routes are driven in
 * services/learning-svc/tests/c16-studio-practice-turn-routes.test.ts.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { projectLessonForClient } from "../src/answer-key.js";
import { composeLesson } from "../src/compose.js";
import { carrierRenderProblem } from "../src/generated-activity.js";
import {
  LEARNER_WORK_CONTRACT_VERSION,
  LEARNER_WORK_PART_KINDS,
  LEARNER_WORK_RESPONSE_MODES,
  LEARNER_WORK_STATUSES,
  classifyLearnerWork,
  learnerWorkSchema,
  type LearnerWork,
  type LearnerWorkInput,
} from "../src/learner-work.js";
import { applyAnswer, initShellState } from "../src/machine.js";
import { getTutorShell } from "../src/registry.js";
import { isGradedStep, scoreAnswer } from "../src/score.js";
import { selectLesson, type SelectionObjective } from "../src/select.js";
import {
  compileStudioPracticeSet,
  compileStudioPracticeTemplate,
  getAllStudioPracticeTemplates,
  studioPracticeFrameCopy,
  studioPracticeGuaranteeProblems,
  studioPracticeTemplateId,
} from "../src/studio-practice.js";
import {
  PRACTICE_OBSERVATION_LEVELS,
  PRACTICE_TURN_ACTIONS,
  PRACTICE_TURN_REASON_CODES,
  PRACTICE_TURN_STATUSES,
  STUDIO_PRACTICE_STEP_IDS,
  STUDIO_PRACTICE_TURN_ACTION_LABELS,
  STUDIO_PRACTICE_TURN_CONTRACT_VERSION,
  STUDIO_PRACTICE_TURN_CUES,
  STUDIO_PRACTICE_TURN_STARTER,
  independentTryTurn,
  practiceTurnOwnParts,
  practiceTurnReceiptFacts,
  practiceTurnStamp,
  practiceTurnVerdict,
  readPracticeTurnSubmission,
  selfReportTurn,
  studioPracticeTurnCopy,
  studioPracticeTurnSchema,
  type PracticeTurnReading,
  type PracticeTurnStatus,
} from "../src/studio-practice-turn.js";
import { STUDIO_PRACTICE_MANIFEST } from "../src/templates/studio-practice-manifest.js";
import { lessonSchema, type LessonTemplate, type Step, type TutorAdaptationProfile } from "../src/types.js";
import type { TutorKey } from "@aivo/billing-entitlements";

const HERE = dirname(fileURLToPath(import.meta.url));
const BEFORE_PATH = resolve(HERE, "./fixtures/studio-practice-wrapper-before.json");
const AFTER_PATH = resolve(HERE, "../fixtures/studio-practice-turn.json");
const UPDATE = process.env.UPDATE_STUDIO_PRACTICE_TURN_FIXTURE === "1";

const TRY = STUDIO_PRACTICE_STEP_IDS.try;
const TURN = independentTryTurn(TRY);
const WORK = TURN.work!;
const STARTER = { kind: "typed_step" as const, id: STUDIO_PRACTICE_TURN_STARTER.id, text: STUDIO_PRACTICE_TURN_STARTER.text };

const FORBIDDEN_LEARNER_COPY = /\b(iep|diagnos|adhd|autis|dyslex|disabilit|deficit|percentile|functioning level|low.verbal|non.verbal|pre.symbolic|remedial|below grade)\b/i;
const GRADE_WORDS = /\b(grade|kindergarten|pre-?k)\b/i;
/** A cue never says the work is right or wrong, and never names a score. */
const VERDICT_WORDS = /\b(correct|incorrect|wrong|right answer|score|scored|points?|mastery|pass(ed)?|fail(ed)?|great|perfect|well done)\b/i;

const envelope = (parts: LearnerWorkInput["parts"], over: Partial<LearnerWorkInput> = {}): LearnerWork =>
  learnerWorkSchema.parse({ contractVersion: LEARNER_WORK_CONTRACT_VERSION, parts, ...over });
const typed = (id: string, text: string) => ({ kind: "typed_step" as const, id, text });
const selection = (id: string, surfaceId: string, ids: string[]) => ({ kind: "selection" as const, id, surfaceId, ids });
const INK = { kind: "ink" as const, scratchPadSessionId: "pad-synthetic", artifactId: "art-synthetic", artifactRevision: 1 };

function adaptationFor(tutorSlug: string): TutorAdaptationProfile {
  return {
    learnerTenantId: "t", tutorSlug: tutorSlug as TutorKey, subject: "x", gradeLevel: null, targetGradeLevel: null,
    currentAbilityLevel: "on_grade", difficultyBand: "on_grade", masteryBySkill: {}, confidenceBySkill: {}, strengths: [], needs: [],
    accommodations: [], preferredScaffolds: [], pacing: "moderate", renderProfile: {} as TutorAdaptationProfile["renderProfile"],
    provenance: { model: { name: "t", version: "1" }, brainStateVersion: null, baselineAssessmentId: null, baselineCompletedAt: null, informantAssessments: [] },
  };
}

/** The receipt a runtime classifies a reading into (the facts the practice step supplies, over a clean ledger). */
function receiptOf(reading: PracticeTurnReading, submitted: LearnerWork | null) {
  const facts = practiceTurnReceiptFacts(reading);
  return classifyLearnerWork({
    ...facts,
    hintsUsed: 0,
    priorAttempts: 0,
    answerExposed: false,
    disposition: facts.skipReason ? "skipped" : submitted?.disposition ?? "response",
  });
}

/* ------------------------------ Replay cases ------------------------------ */

interface ReplayCase {
  name: string;
  /** Which acceptance case of the order this is. */
  covers: string;
  role?: "self_rating" | "exit_preference";
  submittedBy: "learner" | "adult";
  submitted: LearnerWork | null;
  saved?: LearnerWork | null;
  expect: { status?: PracticeTurnStatus; advance?: boolean; form?: string | null; receipt?: string; refused?: string };
}

const CASES: ReplayCase[] = [
  {
    name: "ink-artifact", covers: "a genuine artifact", submittedBy: "learner",
    submitted: envelope([{ kind: "artifact", id: "my-drawing", ref: INK, interpretation: { status: "confirmed", text: "three rows of four squares" } }], { responseMode: "draw" }),
    expect: { status: "work_received", advance: true, form: "draft", receipt: "unassessed" },
  },
  {
    name: "typed-explanation", covers: "a genuine artifact (a short explanation)", submittedBy: "learner",
    submitted: envelope([typed("why", "I counted the squares in one row and added the rows.")], { responseMode: "type" }),
    expect: { status: "work_received", advance: true, form: "explanation", receipt: "unassessed" },
  },
  {
    name: "edited-starter", covers: "a genuine artifact (the learner's own draft)", submittedBy: "learner",
    submitted: envelope([{ kind: "edit", id: "my-edit", targetId: STARTER.id, text: `${STARTER.text} drawing rows of squares.` }]),
    expect: { status: "work_received", advance: true, form: "draft", receipt: "unassessed" },
  },
  {
    name: "directed-action", covers: "a genuine artifact (a directed action)", submittedBy: "learner",
    submitted: envelope([{ kind: "placement", id: "tiles", surfaceId: WORK.surfaceId, operations: [{ kind: "place", objectId: "tile-1", targetId: "row-1" }] }], { responseMode: "tap" }),
    expect: { status: "work_received", advance: true, form: "action", receipt: "unassessed" },
  },
  {
    name: "unchanged-starter", covers: "an unchanged starter", submittedBy: "learner",
    submitted: envelope([STARTER]),
    expect: { status: "starter_unchanged", advance: false, form: null, receipt: "unassessed" },
  },
  {
    name: "starter-respaced", covers: "an unchanged starter (spacing and case only)", submittedBy: "learner",
    submitted: envelope([typed(STARTER.id, `  ${STARTER.text.toUpperCase()}  `)]),
    expect: { status: "starter_unchanged", advance: false, form: null, receipt: "unassessed" },
  },
  {
    name: "empty-envelope", covers: "an unchanged starter (nothing sent)", submittedBy: "learner",
    submitted: envelope([]),
    expect: { status: "starter_unchanged", advance: false, form: null, receipt: "unassessed" },
  },
  {
    name: "paper-self-report", covers: "a paper self-report", submittedBy: "learner",
    submitted: envelope([STARTER, selection("way-out", WORK.actions.surfaceId, ["practiced_offscreen"])]),
    expect: { status: "practiced_offscreen", advance: true, form: null, receipt: "unassessed" },
  },
  {
    name: "paper-work-shown", covers: "a paper self-report (with the work shown by reference)", submittedBy: "learner",
    submitted: envelope([{ kind: "artifact", id: "paper", ref: INK, interpretation: { status: "confirmed", text: null } }, selection("way-out", WORK.actions.surfaceId, ["practiced_offscreen"])], { responseMode: "pen" }),
    expect: { status: "work_received", advance: true, form: "draft", receipt: "unassessed" },
  },
  {
    name: "aac-symbols", covers: "AAC input", submittedBy: "learner",
    submitted: envelope([selection("aac-board", WORK.surfaceId, ["symbol:first", "symbol:count", "symbol:rows"])], { responseMode: "aac" }),
    expect: { status: "work_received", advance: true, form: "action", receipt: "unassessed" },
  },
  {
    name: "skip-disposition", covers: "a skip", submittedBy: "learner",
    submitted: envelope([STARTER], { disposition: "skipped" }),
    expect: { status: "deferred", advance: true, form: null, receipt: "skipped" },
  },
  {
    name: "skip-not-now", covers: "a skip (the explicit not-now action)", submittedBy: "learner",
    submitted: envelope([selection("way-out", WORK.actions.surfaceId, ["defer"])]),
    expect: { status: "deferred", advance: true, form: null, receipt: "skipped" },
  },
  {
    name: "saved-then-acknowledged", covers: "a retry after save (a client that sends no work settles the saved draft)", submittedBy: "learner",
    submitted: null, saved: envelope([typed("why", "I counted the squares in one row and added the rows.")]),
    expect: { status: "work_received", advance: true, form: "explanation", receipt: "unassessed" },
  },
  {
    name: "saved-starter-then-acknowledged", covers: "an old client (a saved starter does not block the acknowledgement)", submittedBy: "learner",
    submitted: null, saved: envelope([STARTER]),
    expect: { status: "acknowledged", advance: true, form: null, receipt: "unassessed" },
  },
  {
    name: "plain-acknowledgement", covers: "an old client", submittedBy: "learner",
    submitted: null,
    expect: { status: "acknowledged", advance: true, form: null, receipt: "unassessed" },
  },
  {
    name: "adult-observation-independent", covers: "an authorized observation", submittedBy: "adult",
    submitted: envelope([selection("seen", WORK.observation.surfaceId, ["independent"])], { responseMode: "partner" }),
    expect: { status: "observed", advance: true, form: "observation", receipt: "supported" },
  },
  {
    name: "adult-observation-prompted", covers: "an authorized observation", submittedBy: "adult",
    submitted: envelope([selection("seen", WORK.observation.surfaceId, ["prompted"])]),
    expect: { status: "observed", advance: true, form: "observation", receipt: "supported" },
  },
  {
    name: "adult-not-observed", covers: "an authorized observation (nothing seen)", submittedBy: "adult",
    submitted: envelope([selection("seen", WORK.observation.surfaceId, ["not_observed"])]),
    expect: { status: "not_observed", advance: false, form: null, receipt: "unassessed" },
  },
  {
    name: "adult-observation-declined", covers: "an authorized observation (declined, never a miss)", submittedBy: "adult",
    submitted: envelope([selection("seen", WORK.observation.surfaceId, ["declined"])]),
    expect: { status: "observation_declined", advance: false, form: null, receipt: "unassessed" },
  },
  {
    name: "learner-claims-observation", covers: "an observation is accepted only from an adult", submittedBy: "learner",
    submitted: envelope([selection("seen", WORK.observation.surfaceId, ["independent"])]),
    expect: { refused: "practice_observation_requires_adult" },
  },
  {
    name: "observation-off-the-ladder", covers: "an observation names a level on the ladder", submittedBy: "adult",
    submitted: envelope([selection("seen", WORK.observation.surfaceId, ["mastered"])]),
    expect: { refused: "practice_observation_invalid" },
  },
  {
    name: "self-rating", covers: "self-rating creates no checked attempt", role: "self_rating", submittedBy: "learner",
    submitted: null,
    expect: { status: "self_rating_recorded", advance: true, form: null, receipt: "unassessed" },
  },
  {
    name: "self-rating-with-work-attached", covers: "self-rating creates no checked attempt (whatever rides with it)", role: "self_rating", submittedBy: "adult",
    submitted: envelope([typed("why", "It worked."), selection("seen", WORK.observation.surfaceId, ["independent"])]),
    expect: { status: "self_rating_recorded", advance: true, form: null, receipt: "unassessed" },
  },
  {
    name: "exit-preference", covers: "the exit preference", role: "exit_preference", submittedBy: "learner",
    submitted: null,
    expect: { status: "preference_recorded", advance: true, form: null, receipt: "unassessed" },
  },
];

function replay(c: ReplayCase) {
  const turn = c.role ? selfReportTurn(c.role) : TURN;
  const read = readPracticeTurnSubmission({ turn, submitted: c.submitted, saved: c.saved ?? null, submittedBy: c.submittedBy });
  const input = { name: c.name, covers: c.covers, role: turn.role, submittedBy: c.submittedBy, submitted: c.submitted, saved: c.saved ?? null };
  if (read.refused) return { ...input, refused: { status: read.status, error: read.error } };
  const keptWork = read.workKept ? c.submitted ?? c.saved ?? null : null;
  return {
    ...input,
    reading: read,
    // The stored verdict names the kept work by revision and digest only.
    verdict: practiceTurnVerdict(read, keptWork ? { revision: 1, workDigest: "sha256:<digest of the kept work>" } : null),
    stamp: practiceTurnStamp(read),
    receipt: receiptOf(read, c.submitted),
  };
}

/* ---------------------------------- Tests --------------------------------- */

describe("the compiled lesson carries the turn and stays practice", () => {
  const templates = getAllStudioPracticeTemplates();

  it("every one of the 128 lessons passes the practice guarantee and compiles its four practice turns", () => {
    expect(templates).toHaveLength(128);
    for (const template of templates) {
      expect(studioPracticeGuaranteeProblems(template), template.id).toEqual([]);
      const parsed = lessonSchema.parse(template.lesson);
      const turns = Object.fromEntries(parsed.steps.filter((step) => step.practiceTurn).map((step) => [step.id, step.practiceTurn!.role]));
      expect(turns, template.id).toEqual({ "sp-together": "self_rating", "sp-try": "independent_try", "sp-show": "self_rating", "sp-reflect": "exit_preference" });
      for (const step of parsed.steps) {
        if (!step.practiceTurn) continue;
        expect(studioPracticeTurnSchema.safeParse(step.practiceTurn).success, `${template.id}/${step.id}`).toBe(true);
        expect(step.practiceTurn.evidence).toBe("practice");
        expect(step.practiceTurn.independentCheck).toBeNull();
      }
      expect(parsed.steps.find((step) => step.id === TRY)!.practiceTurn).toEqual(TURN);
      expect(template.evidenceRole).toBe("practice_only");
    }
  });

  it("serves the turn to the client, takes work in learner-work/v1 only, and puts no key on the wire", () => {
    for (const template of templates.slice(0, 12)) {
      const wire = projectLessonForClient(template.lesson);
      const step = wire.steps.find((s) => s.id === TRY)!;
      expect(step.kind).toBe("teach");
      expect(step.practiceTurn).toEqual(TURN);
      expect(JSON.stringify(wire)).not.toMatch(/"correct"\s*:/);
    }
    expect(WORK.contractVersion).toBe(LEARNER_WORK_CONTRACT_VERSION);
    expect(WORK.partKinds).toEqual([...LEARNER_WORK_PART_KINDS]);
    expect(WORK.modes).toEqual([...LEARNER_WORK_RESPONSE_MODES]);
    expect(WORK.forms).toEqual(["draft", "explanation", "action", "observation"]);
    expect(WORK.observation.levels).toEqual([...PRACTICE_OBSERVATION_LEVELS]);
    expect(WORK.skip).toBe(true);
    // The starter is a valid envelope part and is not the learner's work.
    expect(learnerWorkSchema.safeParse({ contractVersion: LEARNER_WORK_CONTRACT_VERSION, parts: WORK.starter.parts }).success).toBe(true);
    expect(practiceTurnOwnParts(envelope(WORK.starter.parts), WORK)).toEqual([]);
    // The three surfaces are distinct, so a way out or an observation is never mistaken for work.
    expect(new Set([WORK.surfaceId, WORK.actions.surfaceId, WORK.observation.surfaceId]).size).toBe(3);
  });

  it("survives composition for its bound skill: the served lesson still carries the turn", () => {
    for (const template of templates.slice(0, 30)) {
      const { lesson } = composeLesson({ template, adaptation: adaptationFor(template.tutorSlug), mode: "lesson", objective: { skillId: template.graphSkillIds![0]!, role: "target" } });
      expect(lesson.steps.find((step) => step.id === TRY)!.practiceTurn, template.id).toEqual(TURN);
      expect(lesson.steps.filter((step) => step.practiceTurn).map((step) => step.id), template.id).toEqual(["sp-together", "sp-try", "sp-show", "sp-reflect"]);
    }
  });

  it("is still what bound practice-only selection serves, and only when no authored lesson teaches the skill", () => {
    const skill = (id: string) => ({ id, title: id, gradeBand: "K", standardCode: null });
    for (const entry of STUDIO_PRACTICE_MANIFEST.filter((row, index) => index % 9 === 0)) {
      const objective: SelectionObjective = { targetStatus: "validated", targetSkill: skill(entry.skillId), bridgeSkills: [] };
      const grade = entry.gradeBand === "PRE_K" ? "K" : entry.gradeBand;
      const picked = selectLesson({ tutorSlug: entry.tutor, mode: "lesson", adaptation: adaptationFor(entry.tutor), objective, studioPractice: true, gradeContext: { targetGrade: grade, deliveryLevel: grade } });
      if (!picked || !picked.template.studioPractice) continue; // a grade with no authored lesson is the empty-grade rule's case
      expect(picked.template.id).toBe(studioPracticeTemplateId(entry));
      expect(picked.template.evidenceRole).toBe("practice_only");
      expect(picked.context.rationale).toContain("practice_only");
      expect(studioPracticeGuaranteeProblems(picked.template)).toEqual([]);
      // Gate off: the same request never serves it.
      const off = selectLesson({ tutorSlug: entry.tutor, mode: "lesson", adaptation: adaptationFor(entry.tutor), objective, studioPractice: false, gradeContext: { targetGrade: grade, deliveryLevel: grade } });
      expect(off?.template.studioPractice).toBeUndefined();
    }
  });
});

describe("a studio is never promoted to scored teaching", () => {
  const base = compileStudioPracticeTemplate(STUDIO_PRACTICE_MANIFEST[0]!);
  const withStep = (id: string, edit: (step: Step) => Step): LessonTemplate => ({ ...base, lesson: { ...base.lesson, steps: base.lesson.steps.map((step) => (step.id === id ? edit(step) : step)) } });

  it("refuses every planted scored element", () => {
    const planted: Array<[string, LessonTemplate, RegExp]> = [
      ["graph evidence role", { ...base, evidenceRole: "graph" }, /not practice_only/],
      ["no evidence role", { ...base, evidenceRole: undefined }, /not practice_only/],
      ["a keyed exit", withStep("sp-reflect", (s) => ({ ...s, choices: s.choices!.map((c) => ({ ...c, correct: true })) })), /sp-reflect holds a keyed choice/],
      ["a keyed self-rating", withStep("sp-show", (s) => ({ ...s, choices: s.choices!.map((c, i) => ({ ...c, correct: i === 0 })) })), /sp-show holds a keyed choice/],
      ["a mastery weight", withStep("sp-reflect", (s) => ({ ...s, masteryDelta: 8 })), /sp-reflect carries a mastery weight/],
      ["a check flag", withStep("sp-show", (s) => ({ ...s, isCheck: true })), /sp-show is marked as a check/],
      ["a keyed order", withStep(TRY, (s) => ({ ...s, answer: [0, 1] })), /sp-try holds a keyed response/],
      ["a banked item", withStep(TRY, (s) => ({ ...s, domainTask: { schema: "NOVA-WP@v1", construct: "x", scored: true, payload: {} } })), /sp-try holds a keyed response/],
      ["the try as a graded step", withStep(TRY, (s) => ({ ...s, kind: "mcq", choices: [{ t: "a", correct: true }, { t: "b" }] })), /sp-try holds a keyed choice[\s\S]*sp-try is not an acknowledgeable card/],
      ["the try without its turn", withStep(TRY, ({ practiceTurn: _turn, ...s }) => s as Step), /sp-try takes a response and is not a practice turn[\s\S]*0 independent tries/],
      ["a self-rating without its turn", withStep("sp-show", ({ practiceTurn: _turn, ...s }) => s as Step), /sp-show takes a response and is not a practice turn/],
      ["a way out removed", withStep(TRY, (s) => ({ ...s, practiceTurn: { ...s.practiceTurn!, work: { ...s.practiceTurn!.work!, actions: { ...s.practiceTurn!.work!.actions, options: s.practiceTurn!.work!.actions.options.slice(0, 1) } } } })), /sp-try carries a practice turn that is not valid[\s\S]*does not offer both ways out/],
      ["a closing preference with one choice", withStep("sp-reflect", (s) => ({ ...s, choices: s.choices!.slice(0, 1) })), /sp-reflect is a self-report with no explicit choice to finish on/],
      ["a reflection with nothing to press", withStep("sp-show", ({ choices: _choices, ...s }) => s as Step), /sp-show is a self-report with no explicit choice to finish on/],
      ["no closing preference", withStep("sp-reflect", (s) => ({ ...s, practiceTurn: selfReportTurn("self_rating") })), /no closing preference/],
      ["a second try", withStep("sp-show", (s) => ({ ...s, kind: "teach", practiceTurn: independentTryTurn("sp-show") })), /2 independent tries/],
      ["a turn that leads to a check", withStep(TRY, (s) => ({ ...s, practiceTurn: { ...s.practiceTurn!, independentCheck: { stepId: "sp-show", fresh: true } as never } })), /sp-try carries a practice turn that is not valid/],
      ["a turn with scored evidence", withStep(TRY, (s) => ({ ...s, practiceTurn: { ...s.practiceTurn!, evidence: "review" as never } })), /sp-try carries a practice turn that is not valid/],
    ];
    expect(studioPracticeGuaranteeProblems(base)).toEqual([]);
    for (const [name, template, why] of planted) expect(studioPracticeGuaranteeProblems(template).join("\n"), name).toMatch(why);
  });

  it("the contract has no value for scored evidence, a check, or work on a self-report", () => {
    const turn = independentTryTurn(TRY);
    expect(studioPracticeTurnSchema.safeParse(turn).success).toBe(true);
    for (const evidence of ["observed", "review", "scored", "graph"]) expect(studioPracticeTurnSchema.safeParse({ ...turn, evidence }).success, evidence).toBe(false);
    expect(studioPracticeTurnSchema.safeParse({ ...turn, independentCheck: { stepId: "sp-show", fresh: true } }).success).toBe(false);
    expect(studioPracticeTurnSchema.safeParse({ ...turn, scoring: "keyed" }).success).toBe(false);
    expect(studioPracticeTurnSchema.safeParse({ ...turn, work: { ...turn.work!, skip: false } }).success).toBe(false);
    expect(studioPracticeTurnSchema.safeParse({ ...turn, work: { ...turn.work!, contractVersion: "learner-work/v2" } }).success).toBe(false);
    expect(studioPracticeTurnSchema.safeParse({ ...turn, work: { ...turn.work!, observation: { ...turn.work!.observation, observer: "learner" } } }).success).toBe(false);
    expect(studioPracticeTurnSchema.safeParse({ ...selfReportTurn("self_rating"), work: turn.work }).success).toBe(false);
    expect(studioPracticeTurnSchema.safeParse({ ...turn, work: undefined }).success).toBe(false);
  });

  it("a row that would break the guarantee is not compiled, and no other lesson is offered in its place", () => {
    // The compiler runs the guarantee on what it built; every manifest row holds, so nothing is refused.
    const set = compileStudioPracticeSet(STUDIO_PRACTICE_MANIFEST);
    expect(set.refused).toEqual([]);
    expect([...set.byTutor.values()].flat()).toHaveLength(128);
  });

  it("no step of the lesson is graded for any tutor, and the closing preference returns no verdict and no star", () => {
    for (const template of getAllStudioPracticeTemplates()) {
      const shell = getTutorShell(template.tutorSlug)!;
      for (const step of template.lesson.steps) {
        expect(isGradedStep(step, shell), `${template.id}/${step.id}`).toBe(false);
        const answers = step.choices?.length ? step.choices.map((_, choiceIndex) => ({ choiceIndex })) : [{ acknowledged: true }];
        for (const answer of answers) {
          const outcome = scoreAnswer({ step, shell, answer, priorAttempts: 0, hintsUsed: 0 });
          expect(outcome.result, `${template.id}/${step.id}`).toBe("accepted");
          expect(outcome.masteryDelta).toBe(0);
          expect(outcome.starsDelta).toBe(0);
          expect(outcome.advance).toBe(true);
        }
      }
    }
  });
});

describe("every manifest tutor keeps an operable explicit reflection and completion action", () => {
  const byTutor = new Map<string, LessonTemplate[]>();
  for (const template of getAllStudioPracticeTemplates()) byTutor.set(template.tutorSlug, [...(byTutor.get(template.tutorSlug) ?? []), template]);

  it("covers the 14 tutors of the manifest", () => {
    expect([...byTutor.keys()].sort()).toEqual([...new Set(STUDIO_PRACTICE_MANIFEST.map((entry) => entry.tutor))].sort());
    expect(byTutor.size).toBe(14);
  });

  it("serves, for every lesson of every tutor, a control both clients render for the try, the reflection and the close", () => {
    for (const [tutor, templates] of byTutor) {
      for (const template of templates) {
        const where = `${tutor}: ${template.id}`;
        const steps = new Map(template.lesson.steps.map((step) => [step.id, step]));
        // The try: a card with an acknowledgement, plus two labelled ways out, all reachable by keyboard.
        const attempt = steps.get(TRY)!;
        expect(attempt.kind, where).toBe("teach");
        expect(attempt.practiceTurn!.work!.keyboardOperable, where).toBe(true);
        expect(attempt.practiceTurn!.work!.actions.options.map((option) => option.id), where).toEqual([...PRACTICE_TURN_ACTIONS]);
        for (const option of attempt.practiceTurn!.work!.actions.options) expect(option.label.trim().length, where).toBeGreaterThan(0);
        // The reflection and the close: choice grids with at least two choices.
        const show = steps.get("sp-show")!;
        expect(show.kind, where).toBe("checkin");
        expect(show.stage, where).toBe("show");
        expect(show.choices!.length, where).toBeGreaterThanOrEqual(2);
        const close = steps.get("sp-reflect")!;
        expect(close.kind, where).toBe("exit");
        expect(close.stage, where).toBe("reflect");
        expect(close.choices!.length, where).toBeGreaterThanOrEqual(2);
        expect(template.lesson.steps[template.lesson.steps.length - 1]!.id, where).toBe("sp-reflect");
        for (const step of template.lesson.steps) expect(carrierRenderProblem(step), `${where}/${step.id}`).toBeNull();
      }
    }
  });

  it("walks every lesson to its end on each way of finishing the try and on every reflection and closing chip", () => {
    const T0 = new Date("2026-11-24T12:00:00Z");
    const ways: Array<[string, LearnerWork | null]> = [
      ["acknowledgement", null],
      ["done away from the screen", envelope([selection("way-out", WORK.actions.surfaceId, ["practiced_offscreen"])])],
      ["not now", envelope([selection("way-out", WORK.actions.surfaceId, ["defer"])])],
      ["the skipped disposition", envelope([], { disposition: "skipped" })],
      ["the learner's own work", envelope([typed("why", "I tried it by counting rows.")])],
    ];
    let walked = 0;
    for (const [tutor, templates] of byTutor) {
      for (const [index, template] of templates.entries()) {
        const shell = getTutorShell(template.tutorSlug)!;
        const [wayName, way] = ways[index % ways.length]!;
        let state = initShellState({ now: T0, mode: "lesson", masteryStart: 40 });
        let completed = false;
        for (const step of template.lesson.steps) {
          if (step.practiceTurn) {
            const read = readPracticeTurnSubmission({ turn: step.practiceTurn, submitted: step.id === TRY ? way : null, submittedBy: "learner" });
            expect(read.refused, `${tutor}/${template.id}/${step.id}`).toBeFalsy();
            expect((read as PracticeTurnReading).advance, `${tutor}/${template.id}/${step.id} (${wayName})`).toBe(true);
          }
          const answer = step.choices?.length ? { choiceIndex: index % step.choices.length } : { acknowledged: true };
          const outcome = scoreAnswer({ step, shell, answer, priorAttempts: 0, hintsUsed: 0 });
          const applied = applyAnswer({
            state, lesson: template.lesson, step, clientEventId: `c16-${step.id}`, now: T0,
            outcome: { result: outcome.result, masteryDelta: outcome.masteryDelta, starsDelta: outcome.starsDelta, advance: outcome.advance },
            response: answer, hintsUsedThisStep: 0, skillCode: template.skillCode,
          });
          state = applied.state;
          completed = applied.completedLesson;
        }
        expect(completed, `${tutor}/${template.id} (${wayName})`).toBe(true);
        expect(state.masteryEst, template.id).toBe(40);
        expect(state.stars, template.id).toBe(0);
        expect(state.outcomes.some((outcome) => outcome.result === "correct" || outcome.result === "incorrect"), template.id).toBe(false);
        walked += 1;
      }
    }
    expect(walked).toBe(128);
  });
});

describe("the reader", () => {
  it("reads every case as the order states it", () => {
    for (const c of CASES) {
      const result = replay(c);
      if (c.expect.refused) {
        expect("refused" in result ? result.refused.error : null, c.name).toBe(c.expect.refused);
        continue;
      }
      expect("reading" in result, c.name).toBe(true);
      if (!("reading" in result)) continue;
      expect(result.reading.status, c.name).toBe(c.expect.status);
      expect(result.reading.advance, c.name).toBe(c.expect.advance);
      expect(result.reading.form, c.name).toBe(c.expect.form);
      expect(result.receipt.status, c.name).toBe(c.expect.receipt);
    }
    // The cases name every outcome the contract has.
    const seen = new Set(CASES.map((c) => c.expect.status).filter(Boolean));
    expect([...PRACTICE_TURN_STATUSES].filter((status) => !seen.has(status))).toEqual([]);
  });

  it("an unchanged starter is not learner work, however it is sent back", () => {
    const unchanged = [
      envelope([STARTER]),
      envelope([{ kind: "edit", id: "e", targetId: STARTER.id, text: STARTER.text }]),
      envelope([typed("another-id", STARTER.text)]),
      envelope([typed(STARTER.id, "")]),
      envelope([selection("pick", WORK.surfaceId, [])]),
      envelope([{ kind: "placement", id: "p", surfaceId: WORK.surfaceId, operations: [] }]),
      envelope([{ kind: "capture_denied", id: "c", mode: "ink", reason: "unsupported" }]),
    ];
    for (const work of unchanged) {
      expect(practiceTurnOwnParts(work, WORK), JSON.stringify(work.parts)).toEqual([]);
      const read = readPracticeTurnSubmission({ turn: TURN, submitted: work, submittedBy: "learner" }) as PracticeTurnReading;
      expect(read.status).toBe("starter_unchanged");
      expect(read.advance).toBe(false);
      expect(read.workKept).toBe(false);
      expect(practiceTurnVerdict(read, { revision: 1, workDigest: "sha256:x" }).returnedWork).toBeNull();
    }
    // One word of the learner's own is enough.
    const changed = readPracticeTurnSubmission({ turn: TURN, submitted: envelope([typed(STARTER.id, `${STARTER.text} counting`)]), submittedBy: "learner" }) as PracticeTurnReading;
    expect(changed.status).toBe("work_received");
  });

  it("a way out or an observation is never read as the learner's work, and an observation is never read from a saved draft", () => {
    const wayOut = envelope([selection("w", WORK.actions.surfaceId, ["practiced_offscreen"])]);
    const seen = envelope([selection("s", WORK.observation.surfaceId, ["independent"])]);
    expect(practiceTurnOwnParts(wayOut, WORK)).toEqual([]);
    expect(practiceTurnOwnParts(seen, WORK)).toEqual([]);
    // A draft that holds an observation, settled by an acknowledgement from anyone: no observation is recorded.
    for (const submittedBy of ["learner", "adult"] as const) {
      const read = readPracticeTurnSubmission({ turn: TURN, submitted: null, saved: seen, submittedBy }) as PracticeTurnReading;
      expect(read.status, submittedBy).toBe("acknowledged");
      expect(read.observation, submittedBy).toBeNull();
    }
    // An adult's observation with the learner's work beside it: observed, and the work is kept.
    const both = readPracticeTurnSubmission({ turn: TURN, submitted: envelope([typed("why", "my own words"), selection("s", WORK.observation.surfaceId, ["prompted"])]), submittedBy: "adult" }) as PracticeTurnReading;
    expect(both).toMatchObject({ status: "observed", observation: "prompted", workKept: true });
    // Two levels at once is not an observation.
    expect(readPracticeTurnSubmission({ turn: TURN, submitted: envelope([selection("s", WORK.observation.surfaceId, ["independent", "prompted"])]), submittedBy: "adult" })).toMatchObject({ refused: true, status: 409 });
  });

  it("the same work is the same outcome in every response mode", () => {
    const outcomes = LEARNER_WORK_RESPONSE_MODES.map((responseMode) => {
      const read = readPracticeTurnSubmission({ turn: TURN, submitted: envelope([selection("board", WORK.surfaceId, ["symbol:rows"])], { responseMode }), submittedBy: "learner" }) as PracticeTurnReading;
      return JSON.stringify({ read, receipt: receiptOf(read, null) });
    });
    expect(new Set(outcomes).size).toBe(1);
  });

  it("no outcome is independent, counted or checked, whatever a caller adds to the facts", () => {
    for (const status of PRACTICE_TURN_STATUSES) {
      const reading: PracticeTurnReading = { role: "independent_try", status, advance: true, form: null, observation: null, workKept: false };
      const facts = practiceTurnReceiptFacts(reading);
      expect(facts.countsTowardMastery, status).toBe(false);
      expect(facts.practiceOnly, status).toBe(true);
      expect(facts.masteryDelta, status).toBe(0);
      expect(facts.reasonCode, status).toBe(PRACTICE_TURN_REASON_CODES[status]);
      expect(facts.reasonCode, status).toMatch(/^practice_/);
      // Every ledger the classifier reads, at its most favourable.
      for (const disposition of ["response", "skipped"] as const) {
        const receipt = classifyLearnerWork({ ...facts, hintsUsed: 0, priorAttempts: 0, answerExposed: false, disposition: facts.skipReason ? "skipped" : disposition });
        expect(receipt.status, status).not.toBe("independent");
        expect(receipt.countsTowardMastery, status).toBe(false);
        expect(["unassessed", "skipped", "supported"], status).toContain(receipt.status);
        expect((LEARNER_WORK_STATUSES as readonly string[]).includes(receipt.status)).toBe(true);
      }
      expect(practiceTurnStamp(reading)).toEqual({ validity: "unscored", reasonCode: PRACTICE_TURN_REASON_CODES[status], countsTowardMastery: false });
      const verdict = practiceTurnVerdict(reading, null);
      expect(verdict).toMatchObject({ evidence: "practice", checked: false, countsTowardMastery: false, independentCheck: null });
      expect(["practice", "observed"]).toContain(verdict.disposition);
    }
    // Only an adult's observation is `supported`, and only a pass is `skipped`.
    const statusOf = (status: PracticeTurnStatus) => receiptOf({ role: "independent_try", status, advance: true, form: null, observation: null, workKept: false }, null).status;
    expect(PRACTICE_TURN_STATUSES.filter((status) => statusOf(status) === "supported")).toEqual(["observed"]);
    expect(PRACTICE_TURN_STATUSES.filter((status) => statusOf(status) === "skipped")).toEqual(["deferred"]);
  });

  it("the independent try is answered with exactly one cue, and a self-report with none", () => {
    for (const c of CASES) {
      const result = replay(c);
      if (!("verdict" in result)) continue;
      if (result.role === "independent_try") {
        expect(result.verdict.feedbackCue, c.name).toEqual(STUDIO_PRACTICE_TURN_CUES[result.reading.status as keyof typeof STUDIO_PRACTICE_TURN_CUES]);
        expect(typeof result.verdict.feedbackCue!.text).toBe("string");
      } else {
        expect(result.verdict.feedbackCue, c.name).toBeNull();
        expect(result.verdict.returnedWork, c.name).toBeNull();
      }
      // Work is handed back exactly when it was kept.
      expect(result.verdict.returnedWork !== null, c.name).toBe(result.reading.workKept);
    }
  });
});

describe("learner copy", () => {
  const before = JSON.parse(readFileSync(BEFORE_PATH, "utf8")) as { frame: unknown; template: LessonTemplate; entry: { tutor: string; kind: string }; manifestRows: number };

  it("leaves the frame a reviewer signed off exactly as it was", () => {
    expect(studioPracticeFrameCopy()).toEqual(before.frame);
  });

  it("lists every string the contract adds, and each is plain, ungraded and not a verdict", () => {
    const copy = studioPracticeTurnCopy();
    expect(copy.contractVersion).toBe(STUDIO_PRACTICE_TURN_CONTRACT_VERSION);
    expect(copy.starter).toBe(STUDIO_PRACTICE_TURN_STARTER.text);
    expect(copy.actions).toEqual(PRACTICE_TURN_ACTIONS.map((id) => ({ id, label: STUDIO_PRACTICE_TURN_ACTION_LABELS[id] })));
    expect(copy.cues.map((cue) => cue.id)).toEqual([...new Set(Object.values(STUDIO_PRACTICE_TURN_CUES).map((cue) => cue.id))]);
    const strings = [copy.starter, ...copy.actions.map((action) => action.label), ...copy.cues.map((cue) => cue.text)];
    expect(strings).toHaveLength(10);
    expect(new Set(strings).size).toBe(strings.length);
    for (const text of strings) {
      expect(FORBIDDEN_LEARNER_COPY.test(text), text).toBe(false);
      expect(GRADE_WORDS.test(text), text).toBe(false);
      expect(VERDICT_WORDS.test(text), text).toBe(false);
      expect(text.length, text).toBeLessThanOrEqual(120);
    }
    // Everything the compiled lesson serves on the try is in that list: nothing else was added to a step.
    const template = compileStudioPracticeTemplate(STUDIO_PRACTICE_MANIFEST[0]!);
    const served = JSON.stringify(template.lesson.steps.map((step) => step.practiceTurn ?? null));
    expect(served).toContain(copy.starter);
    for (const action of copy.actions) expect(served).toContain(action.label);
    // The cues are the runtime's to serve with the verdict; they are not on the step.
    for (const cue of copy.cues) expect(served).not.toContain(cue.text);
  });
});

describe("before and after", () => {
  const before = JSON.parse(readFileSync(BEFORE_PATH, "utf8")) as { frame: unknown; template: LessonTemplate; entry: { tutor: string; kind: string }; manifestRows: number; wrapperVersion: number };
  const entry = STUDIO_PRACTICE_MANIFEST.find((row) => row.tutor === before.entry.tutor && row.kind === before.entry.kind)!;
  const after = compileStudioPracticeTemplate(entry);

  it("the lesson as it compiled before the contract is still a readable lesson, with no turn and a keyed close", () => {
    expect(before.manifestRows).toBe(128);
    const parsed = lessonSchema.safeParse(before.template.lesson);
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expect(parsed.data.steps.every((step) => step.practiceTurn === undefined)).toBe(true);
    expect(parsed.data.steps.find((step) => step.id === "sp-reflect")!.choices!.every((choice) => choice.correct === true)).toBe(true);
    // A stored step of that shape is not a practice turn: a runtime leaves it exactly as it was.
    expect(parsed.data.steps.find((step) => step.id === TRY)!.practiceTurn).toBeUndefined();
    // It is the same template: same id, version, role and wording.
    expect(before.template.id).toBe(after.id);
    expect(before.template.version).toBe(after.version);
    expect(before.wrapperVersion).toBe(after.version);
    expect(before.template.evidenceRole).toBe("practice_only");
  });

  it("the compiled lesson changed in exactly two ways: four steps gained their turn, and the closing preference lost its keys", () => {
    const strip = (template: LessonTemplate) => ({
      ...template,
      lesson: {
        ...template.lesson,
        steps: template.lesson.steps.map(({ practiceTurn: _turn, ...step }) => ({ ...step, ...(step.choices ? { choices: step.choices.map(({ correct: _correct, ...choice }) => choice) } : {}) })),
      },
    });
    expect(strip(after)).toEqual(strip(before.template));
    expect(after.lesson.steps.filter((step) => step.practiceTurn).map((step) => step.id)).toEqual(["sp-together", "sp-try", "sp-show", "sp-reflect"]);
    expect(before.template.lesson.steps.filter((step) => (step.choices ?? []).some((choice) => choice.correct !== undefined)).map((step) => step.id)).toEqual(["sp-reflect"]);
    expect(after.lesson.steps.filter((step) => (step.choices ?? []).some((choice) => choice.correct !== undefined))).toEqual([]);
  });

  it("the after fixture is what the compiler and the reader produce (packages/lesson-shell/fixtures/studio-practice-turn.json)", () => {
    const expected = {
      note: "studio-practice-turn/v1 (C16). `compiled` is the practice lesson of one manifest row as the compiler produces it now (compare tests/fixtures/studio-practice-wrapper-before.json). `copy` is every learner-facing string the contract adds. `replay` runs each case through the shared reader and the shared receipt classifier: what was sent, how it was read, the stored verdict block, the verdict stamp and the receipt. Synthetic work only.",
      contractVersion: STUDIO_PRACTICE_TURN_CONTRACT_VERSION,
      workContract: LEARNER_WORK_CONTRACT_VERSION,
      entry: { tutor: entry.tutor, kind: entry.kind, skillId: entry.skillId, gradeBand: entry.gradeBand },
      compiled: JSON.parse(JSON.stringify(after)) as unknown,
      copy: studioPracticeTurnCopy(),
      reasonCodes: PRACTICE_TURN_REASON_CODES,
      replay: JSON.parse(JSON.stringify(CASES.map(replay))) as unknown,
    };
    if (UPDATE) writeFileSync(AFTER_PATH, `${JSON.stringify(expected, null, 2)}\n`);
    expect(JSON.parse(readFileSync(AFTER_PATH, "utf8"))).toEqual(expected);
  });
});
