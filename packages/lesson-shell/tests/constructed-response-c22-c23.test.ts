/**
 * C22 and C23 on the constructed-response/v1 contract: the Grade 8
 * debugging test table and the Grade 10 revised project plan, read by their
 * registered definitions, and the scored lessons that serve them as version
 * 2 beside the version 1 selections they replace.
 *
 * Synthetic responses only. No model is consulted anywhere.
 */
import { describe, expect, it } from "vitest";
import {
  CONSTRUCTED_RESPONSE_DEFINITIONS,
  CONSTRUCTED_RESPONSE_DEFINITIONS_BY_OBJECTIVE,
  constructedResponseDefinitionsForObjective,
  constructedResponseProblems,
  constructedResponseRegistry,
  projectEvidenceForm,
  scoreConstructedResponse,
  type ConstructedResponseDefinition,
} from "../src/constructed-response-scoring.js";
import { evidenceFormTag, type EvidenceFormValue } from "../src/constructed-response.js";
import {
  CODES_HAS_REPEAT,
  DEBUG_TEST_TABLE_DEFINITIONS,
  HEIGHTS_IN_ORDER,
  LEVELS_FIRST_DROP,
  LOANS_ANY_OVERDUE,
  PIXEL_DEBUG_TEST_TABLE,
  PIXEL_DEBUG_TEST_TABLE_TRANSFER,
  readListCell,
  readResultCell,
} from "../src/constructed-response-debug-test-table.js";
import {
  CLUB_YEARBOOK,
  COMPASS_REPLAN_SCHEDULE,
  COMPASS_REPLAN_SCHEDULE_TRANSFER,
  REPLAN_DEFINITIONS,
  listedLetters,
  readTaskCell,
  replanStimulus,
} from "../src/constructed-response-replan.js";
import {
  SCORED_LESSON_DEFINITIONS,
  getScoredLessonByKey,
  getTemplateById,
  projectLessonForClient,
  scoredFormFor,
  scoredLessonPracticeFor,
  scoredLessonRendererNeeds,
  scoredLessonReviewCopy,
  selectLesson,
  servableScoredLessonTemplates,
  validateScoredLesson,
  clientCapabilitiesSchema,
  clientRendersEvidenceForm,
  lessonSchema,
  type ScoredLessonDefinition,
  type SelectInput,
  type Step,
} from "../src/index.js";

type Values = Record<string, EvidenceFormValue>;
const text = (value: string): EvidenceFormValue => ({ kind: "text", value });
const table = (...rows: string[][]): EvidenceFormValue => ({ kind: "table", cells: rows });
const score = (definition: ConstructedResponseDefinition, values: Values) => scoreConstructedResponse(definition, { values });
const outcomes = (result: ReturnType<typeof score>) => Object.fromEntries(result.criteria.map((c) => [c.id, c.detail ? `${c.outcome}:${c.detail}` : c.outcome]));

/* ------------------------------ C22 debugging ------------------------------ */

const DEBUG_KEY = "pixel.debug-boundary-error";
/** A learner-designed table for `in_order(heights)`: an empty, a one-value and an ordinary list. */
const HEIGHTS_TABLE = table(["[]", "True", "True"], ["[4]", "True", "error"], ["[2, 5, 9]", "True", "error"], ["", "", ""], ["", "", ""]);

describe("C22: the debugging test table definition", () => {
  it("each program's observed behaviour is what its printed lines do", () => {
    // The pure functions the criteria are computed from, against the printed program.
    expect(HEIGHTS_IN_ORDER.program.join("\n")).toContain("while i < len(heights):");
    expect([HEIGHTS_IN_ORDER.observed([]), HEIGHTS_IN_ORDER.observed([4]), HEIGHTS_IN_ORDER.observed([9, 3]), HEIGHTS_IN_ORDER.observed([2, 5])]).toEqual([true, "error", false, "error"]);
    expect([HEIGHTS_IN_ORDER.intended([]), HEIGHTS_IN_ORDER.intended([4]), HEIGHTS_IN_ORDER.intended([9, 3])]).toEqual([true, true, false]);
    expect([LOANS_ANY_OVERDUE.observed([20]), LOANS_ANY_OVERDUE.intended([20]), LOANS_ANY_OVERDUE.observed([3, 30])]).toEqual([false, true, true]);
    expect([LEVELS_FIRST_DROP.observed([]), LEVELS_FIRST_DROP.observed([5, 3]), LEVELS_FIRST_DROP.observed([1, 2])]).toEqual([-1, 1, "error"]);
    expect([CODES_HAS_REPEAT.observed([4, 4]), CODES_HAS_REPEAT.observed([4])]).toEqual([true, "error"]);
  });

  it("an empty, a singleton and an ordinary case with expected and observed results and the repair is met", () => {
    const result = score(PIXEL_DEBUG_TEST_TABLE, { tests: HEIGHTS_TABLE, repair: text("while i < len(heights) - 1:") });
    expect(outcomes(result)).toEqual({ "test-inputs": "met", "expected-results": "met", "observed-as-reported": "met", "exposes-defect": "met", repair: "met" });
    expect(result.outcome).toBe("met");
    expect(result.feedback).toBeNull();
  });

  it("a correct alternative: other inputs written another way, and the start-at-the-second-value repair", () => {
    const result = score(PIXEL_DEBUG_TEST_TABLE, {
      tests: table(["empty list", "true", "true"], ["7", "yes", "IndexError"], ["9 3", "False", "False"], ["[1, 1]", "T", "it stops with an error"], ["", "", ""]),
      repair: text("i = 1 and while i < len(heights): if heights[i - 1] > heights[i]: return False"),
    });
    expect(result.outcome).toBe("met");
  });

  it("identifying the faulty line alone cannot prove test design: the repair with no table is incomplete, never met", () => {
    const result = score(PIXEL_DEBUG_TEST_TABLE, { repair: text("while i < len(heights) - 1:") });
    expect(result.outcome).toBe("incomplete");
    expect(result.criteria.find((c) => c.id === "repair")?.outcome).toBe("met");
    expect(result.feedback?.criterionId).toBe("test-inputs");
  });

  it("only ordinary inputs, or no input the program gets wrong, is not yet, with the cue for that criterion", () => {
    const ordinary = score(PIXEL_DEBUG_TEST_TABLE, { tests: table(["[9, 3]", "False", "False"], ["[5, 1, 2]", "False", "False"], ["[8, 2]", "False", "False"]), repair: text("while i < len(heights) - 1:") });
    expect(ordinary).toMatchObject({ outcome: "not_yet", feedback: { criterionId: "test-inputs", fieldIds: ["tests"], detail: "no_boundary_input" } });
    expect(ordinary.feedback?.cue).toMatch(/edge/);
    const hidden = score(PIXEL_DEBUG_TEST_TABLE, { tests: table(["[]", "True", "True"], ["[5, 1]", "False", "False"], ["[3, 2, 1]", "False", "False"]), repair: text("while i < len(heights) - 1:") });
    expect(hidden).toMatchObject({ outcome: "not_yet", feedback: { criterionId: "exposes-defect" } });
  });

  it("wrong but plausible: the observed column copies the rule, and the cue names the row to trace again", () => {
    const result = score(PIXEL_DEBUG_TEST_TABLE, { tests: table(["[]", "True", "True"], ["[4]", "True", "True"], ["[2, 5, 9]", "True", "error"]), repair: text("while i < len(heights) - 1:") });
    expect(result).toMatchObject({ outcome: "not_yet", feedback: { criterionId: "observed-as-reported", detail: "row_2" } });
    expect(result.feedback?.cue).toMatch(/row 2/);
    expect(result.feedback?.cue).not.toMatch(/error|True|False/);
  });

  it("an unchanged line or a known unsound repair is not yet; a next diagnostic step in words is kept for review", () => {
    const unchanged = score(PIXEL_DEBUG_TEST_TABLE, { tests: HEIGHTS_TABLE, repair: text("while i < len(heights):") });
    expect(unchanged).toMatchObject({ outcome: "not_yet", feedback: { criterionId: "repair", detail: "unchanged_line" } });
    const unsound = score(PIXEL_DEBUG_TEST_TABLE, { tests: HEIGHTS_TABLE, repair: text("while i <= len(heights):") });
    expect(unsound).toMatchObject({ outcome: "not_yet", feedback: { criterionId: "repair" } });
    const diagnostic = score(PIXEL_DEBUG_TEST_TABLE, { tests: HEIGHTS_TABLE, repair: text("Next I would trace [4] by hand and print i before line 3, because the one-value row is where it stops.") });
    expect(diagnostic.outcome).toBe("outside_rubric");
    expect(diagnostic.feedback).toBeNull();
  });

  it("a cell the reader cannot parse is kept for review, never a miss", () => {
    const result = score(PIXEL_DEBUG_TEST_TABLE, { tests: table(["a list of my friends' heights", "True", "True"], ["[4]", "True", "error"], ["[2, 5, 9]", "True", "error"]), repair: text("while i < len(heights) - 1:") });
    expect(result.outcome).toBe("outside_rubric");
    expect(readListCell("2, 5, 9")).toEqual({ status: "ok", value: [2, 5, 9] });
    expect(readResultCell("no error", "boolean")).toEqual({ status: "unreadable" });
  });

  it("an unfinished row is incomplete, not wrong", () => {
    const result = score(PIXEL_DEBUG_TEST_TABLE, { tests: table(["[]", "True", ""], ["[4]", "True", "error"], ["[2, 5, 9]", "True", "error"]), repair: text("while i < len(heights) - 1:") });
    expect(result).toMatchObject({ outcome: "incomplete", feedback: { criterionId: "test-inputs", detail: "row_unfinished" } });
  });

  it("the fresh transfer item has a different boundary defect (it skips the first value) and its own repair", () => {
    expect(LOANS_ANY_OVERDUE.program[0]).toContain("i = 1");
    const met = score(PIXEL_DEBUG_TEST_TABLE_TRANSFER, { tests: table(["[]", "False", "False"], ["[20]", "True", "False"], ["[3, 30]", "True", "True"]), repair: text("i = 0") });
    expect(met.outcome).toBe("met");
    // The independent check's repair does not fix this program.
    const carried = score(PIXEL_DEBUG_TEST_TABLE_TRANSFER, { tests: table(["[]", "False", "False"], ["[20]", "True", "False"], ["[3, 30]", "True", "True"]), repair: text("while i < len(days) - 1:") });
    expect(carried.outcome).not.toBe("met");
  });

  it("the observed column is labelled the learner's report in its criterion, never a verified run", () => {
    for (const definition of DEBUG_TEST_TABLE_DEFINITIONS) {
      const observed = definition.criteria.find((c) => c.id === "observed-as-reported")!;
      expect(observed.statement).toMatch(/^REPORTED BY THE LEARNER, NOT VERIFIED BY A RUN/);
      expect(definition.review.reviewerNote).toMatch(/observed column is the learner's report, not a run/);
    }
  });
});

/* ------------------------------ C23 planning ------------------------------ */

const PLAN_KEY = "compass.replan-on-constraint";
const NONE = ["", ""];
const RIVER = {
  goal: text("Tell the town council whether the river is safe for the summer swim program."),
  affected: text("K, M"),
  tradeoff: text("We will not have our own samples, so we rely on the county's measurements, but the briefing still has data and an expert."),
};

describe("C23: the revised plan definition", () => {
  it("removes one source and accepts two different feasible resequencings that meet the deadline", () => {
    const first = score(COMPASS_REPLAN_SCHEDULE, { ...RIVER, schedule: table(["Q", ""], ["R", "I"], ["M", ""], ["B", ""], ["P", ""], NONE) });
    expect(first.outcome).toBe("met");
    expect(outcomes(first)).toEqual({ goal: "met", affected: "met", "tasks-kept": "met", "lost-source-unused": "met", dependencies: "met", deadline: "met", tradeoff: "met" });
    const second = score(COMPASS_REPLAN_SCHEDULE, { ...RIVER, affected: text("k and m and b"), schedule: table(["", "Q"], ["R", ""], ["I", "M"], ["B", ""], ["", "P"], NONE) });
    expect(second.outcome).toBe("met");
  });

  it("rejects a plan that still uses the lost source", () => {
    const result = score(COMPASS_REPLAN_SCHEDULE, { ...RIVER, schedule: table(["Q", ""], ["K", "R"], ["M", "I"], ["B", ""], ["P", ""], NONE) });
    expect(result).toMatchObject({ outcome: "not_yet", feedback: { criterionId: "lost-source-unused", fieldIds: ["schedule"] } });
    expect(result.feedback?.cue).toMatch(/the school kit/);
  });

  it("wrong but plausible: a dependency on the same day, pointed at that day; a plan past the deadline", () => {
    const sameDay = score(COMPASS_REPLAN_SCHEDULE, { ...RIVER, schedule: table(["Q", ""], ["R", ""], ["M", ""], ["B", "I"], ["P", ""], NONE) });
    expect(sameDay).toMatchObject({ outcome: "not_yet", feedback: { criterionId: "dependencies", detail: "day_4" } });
    expect(sameDay.feedback?.cue).toBe("Look at Day 4. Is every task it needs finished on an earlier day?");
    const late = score(COMPASS_REPLAN_SCHEDULE, { ...RIVER, schedule: table(["Q", ""], ["R", ""], ["M", ""], ["I", ""], ["B", ""], ["P", ""]) });
    expect(late).toMatchObject({ outcome: "not_yet", feedback: { criterionId: "deadline" } });
    const dropped = score(COMPASS_REPLAN_SCHEDULE, { ...RIVER, schedule: table(["Q", ""], ["R", ""], ["M", ""], ["B", ""], ["P", ""], NONE) });
    expect(dropped).toMatchObject({ outcome: "not_yet", feedback: { criterionId: "tasks-kept", detail: "task_missing" } });
  });

  it("an unaffected task named as affected, or a missed one, is not yet with its own cue", () => {
    expect(score(COMPASS_REPLAN_SCHEDULE, { ...RIVER, affected: text("K, M, R"), schedule: table(["Q", ""], ["R", "I"], ["M", ""], ["B", ""], ["P", ""], NONE) })).toMatchObject({ outcome: "not_yet", feedback: { criterionId: "affected", detail: "unaffected_listed" } });
    expect(score(COMPASS_REPLAN_SCHEDULE, { ...RIVER, affected: text("K"), schedule: table(["Q", ""], ["R", "I"], ["M", ""], ["B", ""], ["P", ""], NONE) })).toMatchObject({ outcome: "not_yet", feedback: { criterionId: "affected", detail: "affected_missing" } });
  });

  it("returns an uncertain but possibly valid alternative for review: a task the list does not have, a split task, a trade-off in other words", () => {
    const newSource = score(COMPASS_REPLAN_SCHEDULE, { ...RIVER, schedule: table(["Q", ""], ["R", "Borrow the river club's test strips"], ["M", "I"], ["B", ""], ["P", ""], NONE) });
    expect(newSource.outcome).toBe("outside_rubric");
    const split = score(COMPASS_REPLAN_SCHEDULE, { ...RIVER, schedule: table(["Q", ""], ["R", "I"], ["M", "M"], ["B", ""], ["P", ""], NONE) });
    expect(split.outcome).toBe("outside_rubric");
    const otherWords = score(COMPASS_REPLAN_SCHEDULE, { ...RIVER, tradeoff: text("The chart will look plainer, but it is ready on time."), schedule: table(["Q", ""], ["R", "I"], ["M", ""], ["B", ""], ["P", ""], NONE) });
    expect(otherWords.outcome).toBe("outside_rubric");
    expect(otherWords.criteria.find((c) => c.id === "tradeoff")?.outcome).toBe("outside_rubric");
    // "No trade-off" is readable and not a cost.
    expect(score(COMPASS_REPLAN_SCHEDULE, { ...RIVER, tradeoff: text("Nothing."), schedule: table(["Q", ""], ["R", "I"], ["M", ""], ["B", ""], ["P", ""], NONE) })).toMatchObject({ outcome: "not_yet", feedback: { criterionId: "tradeoff" } });
  });

  it("is graded independently of speed and communication mode: the same plan in other spellings reads the same", () => {
    const typed = score(COMPASS_REPLAN_SCHEDULE, { ...RIVER, schedule: table(["Q", ""], ["R", "I"], ["M", ""], ["B", ""], ["P", ""], NONE) });
    const spoken = score(COMPASS_REPLAN_SCHEDULE, {
      goal: text("tell the council if the river is safe to swim"),
      affected: text("task k and task m"),
      schedule: table(["task q", ""], ["r", "Task I"], ["M - make the chart", ""], ["b.", ""], ["p", ""], NONE),
      tradeoff: text("we dont have our own samples"),
    });
    expect(spoken.outcome).toBe(typed.outcome);
    expect(outcomes(spoken)).toEqual(outcomes(typed));
    expect(listedLetters("K & M", new Set(["K", "M"]))).toEqual(["K", "M"]);
    expect(readTaskCell("A new photo shoot", CLUB_YEARBOOK)).toEqual({ status: "unlisted" });
    expect(readTaskCell("R, I", { tasks: [{ id: "R", label: "r", needs: [] }, { id: "I", label: "i", needs: [] }] })).toEqual({ status: "several" });
  });

  it("the fresh transfer item has a different constraint (an earlier deadline), and the river plan's answer does not carry over", () => {
    expect(COMPASS_REPLAN_SCHEDULE_TRANSFER.criteria.map((c) => c.id)).not.toContain("lost-source-unused");
    const met = score(COMPASS_REPLAN_SCHEDULE_TRANSFER, {
      goal: text("Make a video asking students to bring cans to the food drive."),
      affected: text("T"),
      schedule: table(["G", ""], ["S", "B"], ["F", "M"], ["E", ""], NONE),
      tradeoff: text("We skip the test group, so we get no feedback before it is shown."),
    });
    expect(met.outcome).toBe("met");
    const kept = score(COMPASS_REPLAN_SCHEDULE_TRANSFER, {
      goal: text("Make a video asking students to bring cans to the food drive."),
      affected: text("T"),
      schedule: table(["G", ""], ["S", "B"], ["F", "M"], ["E", ""], ["T", ""]),
      tradeoff: text("We skip the test group, so we get no feedback before it is shown."),
    });
    expect(kept).toMatchObject({ outcome: "not_yet", feedback: { criterionId: "deadline" } });
  });

  it("the stimulus fits a passage and names every task, its needs, the old plan and the deadline", () => {
    const lines = replanStimulus(CLUB_YEARBOOK);
    expect(lines.length).toBeLessThanOrEqual(8);
    for (const task of CLUB_YEARBOOK.tasks) expect(lines.join(" ")).toContain(`${task.id}: ${task.label}`);
    expect(lines.join(" ")).toContain("end of Day 5");
  });
});

/* ------------------------------- Registration ------------------------------ */

describe("C22 and C23: registered and versioned", () => {
  it("every definition is registered, has no problems, and is mapped from its objective", () => {
    for (const definition of [...DEBUG_TEST_TABLE_DEFINITIONS, ...REPLAN_DEFINITIONS]) {
      expect(constructedResponseProblems(definition), definition.formId).toEqual([]);
      expect(constructedResponseRegistry().get(definition.formId, definition.version)).toBe(definition);
    }
    expect(constructedResponseDefinitionsForObjective("csta.2-AP-17")).toEqual(DEBUG_TEST_TABLE_DEFINITIONS.map(evidenceFormTag));
    expect(constructedResponseDefinitionsForObjective("aivo.executive-function.10.replan-on-constraint")).toEqual(REPLAN_DEFINITIONS.map(evidenceFormTag));
    expect(constructedResponseDefinitionsForObjective("nobody.unknown")).toEqual([]);
    // Every tag the map names is registered.
    const registered = new Set(CONSTRUCTED_RESPONSE_DEFINITIONS.map(evidenceFormTag));
    for (const tags of Object.values(CONSTRUCTED_RESPONSE_DEFINITIONS_BY_OBJECTIVE)) for (const tag of tags) expect(registered.has(tag), tag).toBe(true);
  });

  const v = (key: string, version: number): ScoredLessonDefinition => getScoredLessonByKey(key, version)!;
  const allSteps = (d: ScoredLessonDefinition): Step[] => [...d.template.lesson.steps, ...d.reserve.recheck, ...d.reserve.delayed];

  it("version 2 passes the completeness gate; version 1 stays registered and resolves by template id", () => {
    for (const key of [DEBUG_KEY, PLAN_KEY]) {
      expect(validateScoredLesson(v(key, 2)).issues).toEqual([]);
      expect(getTemplateById(`${key}.v1`)?.scoredLesson).toEqual({ key, version: 1 });
      expect(getTemplateById(`${key}.v2`)?.scoredLesson).toEqual({ key, version: 2 });
      expect(SCORED_LESSON_DEFINITIONS.filter((d) => d.key === key).map((d) => d.version)).toEqual([1, 2]);
      expect(scoredLessonRendererNeeds(v(key, 1))).toEqual([]);
      expect(scoredLessonRendererNeeds(v(key, 2))).toEqual(["evidence_form"]);
    }
  });

  it("the independent check, the transfer and both reserve forms serve the projection of their definition and hold no key", () => {
    for (const key of [DEBUG_KEY, PLAN_KEY]) {
      const d = v(key, 2);
      const forms = d.forms.filter((f) => f.scoring.rule === "constructed_response");
      expect(forms.map((f) => f.role).sort()).toEqual(["delayed", "independent", "recheck", "transfer"]);
      for (const form of forms) {
        const step = allSteps(d).find((s) => s.id === form.formId)!;
        const definition = constructedResponseRegistry().get(step.evidenceForm!.formId, step.evidenceForm!.version)!;
        expect(step.evidenceForm).toEqual(projectEvidenceForm(definition));
        expect(step.choices ?? []).toEqual([]);
        expect(step.hints).toEqual([]);
        expect(step.anotherWay).toBeUndefined();
        // Only fresh unaided forms: none is guided practice.
        expect(scoredLessonPracticeFor(d.template.id, step.id)).toBeNull();
        expect(scoredFormFor(d.template.id, step.id)?.formId).toBe(step.id);
      }
      expect(lessonSchema.safeParse(d.template.lesson).success).toBe(true);
    }
  });

  it("the gate refuses a version 2 whose check serves a choice key, a hint, an unregistered form or a different projection", () => {
    const withCheck = (edit: (step: any) => void): string[] => {
      const d = structuredClone(v(DEBUG_KEY, 2));
      const step = d.template.lesson.steps.find((s) => s.purpose === "independent_check")!;
      edit(step);
      return validateScoredLesson(d).issues.map((i) => i.code);
    };
    expect(withCheck((s) => (s.hints = ["Try an empty list."]))).toContain("constructed_response_assisted");
    expect(withCheck((s) => (s.choices = [{ t: "Change line 2", correct: true }, { t: "Change line 3" }]))).toContain("constructed_response_keyed");
    expect(withCheck((s) => (s.evidenceForm.version = 9))).toContain("constructed_response_unregistered");
    expect(withCheck((s) => (s.evidenceForm.fields[1].label = "Write the corrected line."))).toContain("constructed_response_projection");
    // With neither a keyed choice nor a form, the lesson schema itself refuses the step.
    expect(withCheck((s) => delete s.evidenceForm)).toContain("schema");
    expect(withCheck((s) => { delete s.evidenceForm; s.choices = [{ t: "Change line 2", correct: true }, { t: "Change line 3" }]; })).toContain("scoring_rule_mismatch");
  });

  it("nothing server-held reaches the client projection of version 2", () => {
    for (const key of [DEBUG_KEY, PLAN_KEY]) {
      const d = v(key, 2);
      const wire = JSON.stringify(projectLessonForClient(d.template.lesson));
      for (const held of ['"criteria"', '"accept"', '"reject"', '"statement"', '"reviewerNote"', '"feedbackRight"', '"correct":true']) expect(wire, held).not.toContain(held);
      for (const definition of [...DEBUG_TEST_TABLE_DEFINITIONS, ...REPLAN_DEFINITIONS]) {
        for (const criterion of definition.criteria) expect(wire).not.toContain(criterion.statement.slice(0, 40));
      }
      expect(wire).toContain("\"evidenceForm\"");
    }
  });

  it("the review copy of version 2 carries every criterion; version 1's review copy is unchanged in shape", () => {
    for (const key of [DEBUG_KEY, PLAN_KEY]) {
      const copy = scoredLessonReviewCopy(v(key, 2)) as any;
      expect(copy.constructedResponses.map((c: any) => c.tag).sort()).toEqual(
        (key === DEBUG_KEY ? DEBUG_TEST_TABLE_DEFINITIONS : REPLAN_DEFINITIONS).map(evidenceFormTag).sort(),
      );
      for (const entry of copy.constructedResponses) expect(entry.criteria.every((c: any) => c.statement && c.cue)).toBe(true);
      expect("constructedResponses" in scoredLessonReviewCopy(v(key, 1))).toBe(false);
    }
  });
});

/* -------------------------------- Selection -------------------------------- */

describe("C22 and C23: selection by renderer support", () => {
  const input = (tutorSlug: "pixel" | "compass", skillId: string, grade: string, extra: Partial<SelectInput> = {}): SelectInput => ({
    tutorSlug,
    adaptation: { subject: tutorSlug === "pixel" ? "coding" : "executive_function", difficultyBand: "on_grade", masteryBySkill: {} } as SelectInput["adaptation"],
    mode: "lesson",
    objective: { targetSkill: { id: skillId, standardCode: null } as never, bridgeSkills: [], targetStatus: "validated" },
    gradeContext: { targetGrade: grade, deliveryLevel: grade },
    scoredLessons: true,
    ...extra,
  });
  const cases = [
    { tutor: "pixel" as const, skill: "csta.2-AP-17", grade: "8", key: DEBUG_KEY },
    { tutor: "compass" as const, skill: "aivo.executive-function.10.replan-on-constraint", grade: "10", key: PLAN_KEY },
  ];

  it("a client that declares evidence forms is selected version 2; a client without the capability is selected version 1", () => {
    for (const c of cases) {
      expect(selectLesson(input(c.tutor, c.skill, c.grade, { evidenceForms: true }))?.template.id).toBe(`${c.key}.v2`);
      expect(selectLesson(input(c.tutor, c.skill, c.grade))?.template.id).toBe(`${c.key}.v1`);
      expect(selectLesson(input(c.tutor, c.skill, c.grade, { evidenceForms: false }))?.template.id).toBe(`${c.key}.v1`);
      expect(servableScoredLessonTemplates(c.tutor, { evidenceForms: false }).map((t) => t.id)).toEqual([`${c.key}.v1`]);
    }
  });

  it("once in a row is per lesson across versions", () => {
    for (const c of cases) {
      const after = selectLesson(input(c.tutor, c.skill, c.grade, { evidenceForms: true, recentTemplateIds: [`${c.key}.v1`] }));
      expect(after?.template.scoredLesson?.key).not.toBe(c.key);
    }
  });

  it("the capability is declared on clientCapabilities and is never a support capability", () => {
    expect(clientCapabilitiesSchema.safeParse({ evidence_form: true }).success).toBe(true);
    expect(clientRendersEvidenceForm({ evidence_form: true })).toBe(true);
    expect(clientRendersEvidenceForm({ evidence_form: false })).toBe(false);
    expect(clientRendersEvidenceForm(undefined)).toBe(false);
    expect(clientRendersEvidenceForm({ evidence_form: "yes" })).toBe(false);
  });
});
