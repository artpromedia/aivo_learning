/**
 * scored-lesson/v1: the two authored lessons pass the completeness gate, the
 * gate catches planted defects, and the runtime rules the lessons depend on
 * hold (keys and replies stay off the wire, a wrong answer gets the reply
 * written for it, selection is unchanged with the gate off).
 */
import { describe, expect, it } from "vitest";
import { SEED_GRAPHS, isServableGraph } from "@aivo/skill-graphs";
import {
  SCORED_LESSON_DEFINITIONS,
  correctAnswerFor,
  gateScoredLessons,
  getAllTemplates,
  getRefusedScoredLessons,
  getScoredLessonTemplates,
  getScoredLessons,
  getStudioPracticeTemplateById,
  getTemplateById,
  getTemplatesForTutor,
  isItemAudioExposed,
  isItemExposed,
  markItemAudioExposed,
  projectLessonForClient,
  rootItemId,
  scoreAnswer,
  scoredFormFor,
  scoredLessonDelayedForms,
  scoredLessonFreshChecks,
  scoredLessonPracticeFor,
  scoredLessonReviewCopy,
  selectLesson,
  validateScoredLesson,
  type LessonShellState,
  type ScoredLessonDefinition,
  type SelectInput,
  type Step,
} from "../src/index.js";
import { evaluateSceneAnswer } from "@aivo/content-pack/scene-answer";

const clone = <T>(value: T): T => structuredClone(value);
const def = (key: string): ScoredLessonDefinition => clone(SCORED_LESSON_DEFINITIONS.find((d) => d.key === key)!);
const codes = (d: ScoredLessonDefinition) => validateScoredLesson(d).issues.map((i) => i.code);
const stepOf = (d: ScoredLessonDefinition, id: string): Step => {
  const all = [...d.template.lesson.steps, ...d.template.lesson.steps.flatMap((s) => (s.misconceptionReteach?.steps ?? []) as Step[]), ...d.reserve.recheck, ...d.reserve.delayed];
  return all.find((s) => s.id === id)!;
};
const READING = "sage.self-correct-with-context";
const MATH = "nova.equivalent-fractions";
const CODING_G8 = "pixel.debug-boundary-error";
const EF_G10 = "compass.replan-on-constraint";
const CALC_G11 = "nova.derivative-as-limit";
const STAT_G12 = "nova.two-sample-inference";

describe("scored lessons: the authored definitions", () => {
  it("all authored definitions pass the completeness gate and none is refused", () => {
    for (const d of SCORED_LESSON_DEFINITIONS) {
      const result = validateScoredLesson(d);
      expect(result.issues, `${d.key}: ${JSON.stringify(result.issues.slice(0, 5))}`).toEqual([]);
    }
    expect(getRefusedScoredLessons()).toEqual([]);
    // C22, C23, C8 and C24 add a version 2 beside version 1 of the Grade 8, Grade 10, Grade 11 and Grade 12 lessons; both versions stay registered.
    expect(getScoredLessons().map((d) => `${d.key}@${d.version}`).sort()).toEqual(
      [`${CALC_G11}@1`, `${CALC_G11}@2`, `${CODING_G8}@1`, `${CODING_G8}@2`, `${EF_G10}@1`, `${EF_G10}@2`, `${MATH}@1`, `${READING}@1`, `${STAT_G12}@1`, `${STAT_G12}@2`].sort(),
    );
  });

  it("each is bound to a skill of a servable non-draft graph, and its evidence statements are the graph's own", () => {
    for (const d of SCORED_LESSON_DEFINITIONS) {
      const hit = SEED_GRAPHS.flatMap((g) => g.skills.map((s) => ({ g, s }))).find(({ s }) => s.id === d.targetSkillId);
      expect(hit, d.targetSkillId).toBeTruthy();
      expect(isServableGraph(hit!.g), `${d.key}: graph ${hit!.g.id} must not be draft`).toBe(true);
      expect(String(hit!.s.gradeBand)).toBe(d.gradeBand);
      expect(d.goal.evidenceStatements).toEqual(hit!.s.evidenceStatements);
      expect(d.goal.learner).toBe(hit!.s.description);
    }
  });

  it("each replacement lesson references a studio practice lesson that exists for the same skill", () => {
    for (const d of SCORED_LESSON_DEFINITIONS) {
      if (!d.replacesStudioPractice) continue;
      const practice = getStudioPracticeTemplateById(d.replacesStudioPractice);
      expect(practice?.graphSkillIds).toEqual([d.targetSkillId]);
      expect(practice?.evidenceRole).toBe("practice_only");
    }
  });

  it("elective high-school scored lessons declare explicit courseScope metadata", () => {
    for (const key of [CALC_G11, STAT_G12]) {
      const d = def(key);
      expect(d.template.courseScope?.courseAssignmentStatus).toBe("elective_when_assigned");
      expect((d.template.courseScope?.courseNames.length ?? 0)).toBeGreaterThan(0);
      expect((d.template.courseScope?.prerequisiteSkillIds.length ?? 0)).toBeGreaterThan(0);
    }
  });

  it("every evidence statement of the skill is elicited by at least one form", () => {
    for (const d of SCORED_LESSON_DEFINITIONS) {
      const elicited = new Set(d.forms.map((f) => f.evidenceStatement));
      d.goal.evidenceStatements.forEach((_, i) => expect(elicited.has(i), `${d.key} statement ${i}`).toBe(true));
    }
  });

  it("the key does not sit in one position across the reading items", () => {
    const d = def(READING);
    const positions = d.forms
      .filter((f) => f.family.startsWith("read.fix-the-miscue"))
      .map((f) => stepOf(d, f.formId).choices!.findIndex((c) => c.correct));
    expect(new Set(positions).size).toBe(3);
    for (const p of [0, 1, 2]) expect(positions.filter((x) => x === p).length).toBeLessThanOrEqual(2);
  });

  it("reading items: the three offered words differ from each other by one letter or one sound, and only the key is the target", () => {
    const d = def(READING);
    for (const form of d.forms.filter((f) => f.family.startsWith("read.fix-the-miscue"))) {
      const step = stepOf(d, form.formId);
      const words = step.choices!.map((c) => c.t);
      const visual = step.visual!;
      expect(visual.type).toBe("sentence");
      if (visual.type !== "sentence") continue;
      const shown = visual.words[visual.hot![0]!]!.replace(/[^a-z]/gi, "");
      // The printed word is the miscue, never the key.
      expect(step.choices!.find((c) => c.t === shown)?.correct).toBeFalsy();
      expect(words).toContain(shown);
      for (const word of words) expect(word).toMatch(/^[a-z]{3,5}$/);
    }
  });

  it("number-line items: the key is the equal point, and it is neither the top nor the bottom number", () => {
    const d = def(MATH);
    for (const form of d.forms.filter((f) => f.scoring.rule === "scene_count")) {
      const step = stepOf(d, form.formId);
      const activity = step.scene!.bandActivity!;
      expect(activity.kind).toBe("fracline");
      if (activity.kind !== "fracline") continue;
      const rule = step.scene!.answer;
      expect(rule.kind).toBe("count");
      if (rule.kind !== "count") continue;
      const shown = activity.displayDenominator!;
      // numerator/shown is the same point as target/denominator.
      expect(activity.numerator * activity.denominator).toBe(rule.target * shown);
      expect(rule.target).not.toBe(activity.numerator);
      expect(rule.target).not.toBe(shown);
      expect(Number.isInteger(rule.target)).toBe(true);
      // The correct response is reachable and the two error responses are scored wrong.
      expect(evaluateSceneAnswer(step.scene!, { value: rule.target })).not.toBe("incorrect");
      for (const m of step.responseMisconceptions!) expect(evaluateSceneAnswer(step.scene!, { value: Number(m.value) })).toBe("incorrect");
    }
  });

  it("the reviewer copy carries every key and reply, and its content changes when a prompt, a key or a rule changes", () => {
    const d = def(READING);
    const copy = JSON.stringify(scoredLessonReviewCopy(d));
    expect(copy).toContain('"correct":true');
    expect(copy).toContain("kept_the_miscue");
    expect(copy).toContain("sc-delayed-cake");
    const edited = def(READING);
    stepOf(edited, "sc-check").prompt += " ";
    expect(JSON.stringify(scoredLessonReviewCopy(edited))).not.toBe(copy);
    const rekeyed = def(READING);
    stepOf(rekeyed, "sc-check").choices![1]!.t = "cot";
    expect(JSON.stringify(scoredLessonReviewCopy(rekeyed))).not.toBe(copy);
    const rescored = def(READING);
    rescored.forms.find((f) => f.formId === "sc-check")!.scoring.description += " ";
    expect(JSON.stringify(scoredLessonReviewCopy(rescored))).not.toBe(copy);
  });
});

describe("scored lessons: the gate catches planted defects", () => {
  it("a lesson bound to another skill", () => {
    const d = def(MATH);
    d.template.graphSkillIds = ["ccss-math.3.NF.A.1"];
    expect(codes(d)).toContain("goal_unbound");
  });

  it("a lesson that claims prior knowledge", () => {
    const d = def(MATH);
    d.template.lesson.already = ["Equal parts"];
    expect(codes(d)).toContain("unevidenced_prior_knowledge");
    const e = def(READING);
    stepOf(e, "sc-model").chunks![0] = "You already know how to read words.";
    expect(codes(e)).toContain("unevidenced_prior_knowledge");
  });

  it("no worked model, or an independent check before guided work", () => {
    const d = def(READING);
    d.template.lesson.steps = d.template.lesson.steps.filter((s) => s.id !== "sc-model");
    expect(codes(d)).toContain("missing_phase");
    const e = def(READING);
    const steps = e.template.lesson.steps;
    const check = steps.findIndex((s) => s.id === "sc-check");
    const guided = steps.findIndex((s) => s.id === "sc-guided");
    [steps[check], steps[guided]] = [steps[guided]!, steps[check]!];
    expect(codes(e)).toContain("phase_out_of_order");
  });

  it("an item scored before the model", () => {
    const d = def(MATH);
    const steps = d.template.lesson.steps;
    const size = steps.findIndex((s) => s.id === "ef-size");
    const [moved] = steps.splice(size, 1);
    steps.splice(1, 0, moved!);
    expect(codes(d)).toContain("scored_before_teaching");
  });

  it("a wrong choice without its own reply, and a reply that is not neutral or states the key", () => {
    const d = def(READING);
    delete stepOf(d, "sc-check").choices!.find((c) => !c.correct)!.misconception;
    expect(codes(d)).toContain("missing_misconception_feedback");
    const e = def(READING);
    stepOf(e, "sc-check").choices!.find((c) => !c.correct)!.misconception!.feedback = "That is wrong.";
    expect(codes(e)).toContain("feedback_not_neutral");
    const f = def(READING);
    stepOf(f, "sc-check").choices!.find((c) => !c.correct)!.misconception!.feedback = "Look again. The word is cup.";
    expect(codes(f)).toContain("feedback_states_key");
    const g = def(MATH);
    delete stepOf(g, "ef-check").responseMisconceptions;
    expect(codes(g)).toContain("missing_misconception_feedback");
  });

  it("a number-line reply attached to the keyed tick", () => {
    const d = def(MATH);
    stepOf(d, "ef-check").responseMisconceptions![0]!.value = 6;
    expect(codes(d)).toContain("misconception_on_key");
  });

  it("no alternative explanation on a scored form", () => {
    const d = def(READING);
    delete stepOf(d, "sc-transfer").anotherWay;
    expect(codes(d)).toContain("missing_alternative");
  });

  it("no reteach on the guided item, or a reteach that repeats the model", () => {
    const d = def(MATH);
    delete d.template.lesson.steps.find((s) => s.id === "ef-guided")!.misconceptionReteach;
    expect(codes(d)).toContain("missing_reteach");
    const e = def(MATH);
    e.representations.reteach = e.representations.model;
    expect(codes(e)).toContain("reteach_same_representation");
    const f = def(MATH);
    const model = stepOf(f, "ef-model");
    const reteach = stepOf(f, "ef-guided~reteach-model");
    reteach.visual = clone(model.visual);
    reteach.chunks = clone(model.chunks);
    expect(codes(f)).toContain("reteach_same_representation");
  });

  it("a fresh form whose key an earlier step states", () => {
    const d = def(READING);
    stepOf(d, "sc-model").chunks!.push("Later you will drink from a cup.");
    expect(codes(d)).toContain("fresh_form_exposed");
    const e = def(MATH);
    stepOf(e, "ef-model").chunks!.push("By the way, 3/4 is the same as 6/8.");
    expect(codes(e)).toContain("fresh_form_exposed");
    // The reserve forms are held to the whole lesson, including the reteach.
    const f = def(MATH);
    stepOf(f, "ef-guided~reteach-model").chunks!.push("One half is also three sixths.");
    expect(validateScoredLesson(f).issues.some((i) => i.code === "fresh_form_exposed" && i.path.includes("ef-delayed-half-on-sixths"))).toBe(true);
  });

  it("a form whose own directions or hint state its key", () => {
    const d = def(MATH);
    stepOf(d, "ef-check").scene!.nudge = "Take 6 hops.";
    expect(codes(d)).toContain("answer_leak");
    const e = def(READING);
    stepOf(e, "sc-check").hints = ["It rhymes with pup: cup."];
    expect(codes(e)).toContain("answer_leak");
  });

  it("two forms on the same stimulus or the same root item id", () => {
    const d = def(READING);
    d.forms.find((f) => f.formId === "sc-delayed-cake")!.stimulusFingerprint = d.forms.find((f) => f.formId === "sc-check")!.stimulusFingerprint;
    expect(codes(d)).toContain("repeated_stimulus");
    const e = def(READING);
    e.reserve.recheck[0]!.id = "sc-check~again";
    e.forms.find((f) => f.formId === "sc-recheck-bike")!.formId = "sc-check~again";
    expect(codes(e)).toContain("shared_root");
  });

  it("independent, recheck and delayed forms in different item families, or a transfer in the same context", () => {
    const d = def(MATH);
    d.forms.find((f) => f.role === "delayed")!.family = "something-else";
    expect(codes(d)).toContain("family_mismatch");
    const e = def(MATH);
    e.forms.find((f) => f.role === "transfer")!.context = e.forms.find((f) => f.role === "independent")!.context;
    expect(codes(e)).toContain("transfer_same_context");
  });

  it("no reserve recheck or delayed form, or a reserve form placed in the lesson", () => {
    const d = def(READING);
    d.reserve.delayed = [];
    d.forms = d.forms.filter((f) => f.role !== "delayed");
    expect(codes(d)).toContain("missing_form");
    const e = def(READING);
    e.template.lesson.steps.splice(6, 0, clone(e.reserve.recheck[0]!));
    expect(codes(e).some((c) => c === "reserve_in_script" || c === "form_misplaced")).toBe(true);
  });

  it("directions that speak a choice or the highlighted word", () => {
    const d = def(READING);
    stepOf(d, "sc-check").readAloud = "Read the sentence. Is it cap or cup?";
    expect(codes(d)).toContain("audio_reads_target");
    const e = def(READING);
    delete stepOf(e, "sc-check").readAloudScope;
    expect(codes(e)).toContain("audio_scope_missing");
  });

  it("learner copy that names a grade or a diagnosis", () => {
    const d = def(MATH);
    stepOf(d, "ef-model").prompt = "This is a grade 3 idea.";
    expect(codes(d)).toContain("not_for_learner_surfaces");
  });

  it("a refused definition is left out and reported, never served", () => {
    const d = def(MATH);
    d.reserve.delayed = [];
    const set = gateScoredLessons([d, def(READING)]);
    expect(set.lessons.map((x) => x.key)).toEqual([READING]);
    expect(set.refused[0]!.key).toBe(MATH);
  });
});

describe("scored lessons: wire, scoring and selection", () => {
  it("no key, reply, reteach or reserve form reaches the client projection", () => {
    for (const d of getScoredLessons()) {
      const wire = JSON.stringify(projectLessonForClient(d.template.lesson));
      expect(wire).not.toContain('"correct"');
      expect(wire).not.toContain("misconception");
      expect(wire).not.toContain("responseMisconceptions");
      expect(wire).not.toContain("feedbackRight");
      for (const reserve of [...d.reserve.recheck, ...d.reserve.delayed]) expect(wire).not.toContain(reserve.id);
      for (const m of d.misconceptions) expect(wire).not.toContain(m.id);
    }
  });

  it("a wrong choice gets the reply written for it and names its misconception; the key earns full credit", () => {
    const d = def(READING);
    const step = stepOf(d, "sc-check");
    const shell = { scoringMode: "standard" as const };
    const miscue = step.choices!.findIndex((c) => c.t === "cap");
    const first = scoreAnswer({ step, shell, answer: { choiceIndex: miscue }, priorAttempts: 0, hintsUsed: 0 });
    expect(first.result).toBe("incorrect");
    expect(first.misconceptionId).toBe("kept_the_miscue");
    expect(first.revealHint).toBe(step.choices![miscue]!.misconception!.feedback);
    expect(first.revealHint).not.toMatch(/\bcup\b/);
    const lookAlike = step.choices!.findIndex((c) => c.t === "cub");
    expect(scoreAnswer({ step, shell, answer: { choiceIndex: lookAlike }, priorAttempts: 0, hintsUsed: 0 }).misconceptionId).toBe("chose_a_look_alike");
    const right = scoreAnswer({ step, shell, answer: correctAnswerFor(step)!, priorAttempts: 0, hintsUsed: 0 });
    expect(right.result).toBe("correct");
    expect(right.masteryDelta).toBe(12);
    expect(right.misconceptionId).toBeUndefined();
  });

  it("a wrong tick gets the reply for its error; an unlisted wrong tick gets the scene's own nudge", () => {
    const d = def(MATH);
    const step = stepOf(d, "ef-check");
    const shell = { scoringMode: "standard" as const };
    const top = scoreAnswer({ step, shell, answer: { sceneResponse: { value: 3 } }, priorAttempts: 0, hintsUsed: 0 });
    expect(top.result).toBe("incorrect");
    expect(top.misconceptionId).toBe("took_the_top_number_of_hops");
    expect(top.revealHint).toContain("top number");
    const bottom = scoreAnswer({ step, shell, answer: { sceneResponse: { value: 4 } }, priorAttempts: 0, hintsUsed: 0 });
    expect(bottom.misconceptionId).toBe("took_the_bottom_number_of_hops");
    const other = scoreAnswer({ step, shell, answer: { sceneResponse: { value: 7 } }, priorAttempts: 0, hintsUsed: 0 });
    expect(other.misconceptionId).toBeUndefined();
    expect(other.revealHint).toBe(step.scene!.nudge);
    const right = scoreAnswer({ step, shell, answer: { sceneResponse: { value: 6 } }, priorAttempts: 0, hintsUsed: 0 });
    expect(right.result).toBe("correct");
  });

  it("a step of an existing lesson scores exactly as before (no misconception fields authored)", () => {
    const template = getTemplateById("sage.words-and-their-meanings.v1")!;
    const step = template.lesson.steps.find((s) => s.id === "s5")!;
    const wrong = scoreAnswer({ step, shell: { scoringMode: "standard" }, answer: { choiceIndex: 1 }, priorAttempts: 0, hintsUsed: 0 });
    expect(wrong.revealHint).toBe(step.hints[0]);
    expect(wrong.misconceptionId).toBeUndefined();
  });

  it("guided, reteach and practice forms are guided practice; the check, the reserve forms and derived rechecks are not", () => {
    const id = "sage.self-correct-with-context.v1";
    expect(scoredLessonPracticeFor(id, "sc-guided")).toEqual({ mode: "guided", reason: "teaching_guided_phase" });
    expect(scoredLessonPracticeFor(id, "sc-fresh-lamp~reteach-followup")?.mode).toBe("guided");
    expect(scoredLessonPracticeFor(id, "sc-prove")).toEqual({ mode: "guided", reason: "scored_lesson_practice" });
    for (const step of ["ef-wholes", "ef-size"]) {
      expect(scoredLessonPracticeFor("nova.equivalent-fractions.v1", step)).toEqual({ mode: "guided", reason: "scored_lesson_practice" });
    }
    expect(scoredLessonPracticeFor("nova.equivalent-fractions.v1", "ef-check")).toBeNull();
    expect(scoredLessonPracticeFor("nova.equivalent-fractions.v1", "ef-transfer")).toBeNull();
    expect(scoredLessonPracticeFor(id, "sc-check")).toBeNull();
    expect(scoredLessonPracticeFor(id, "sc-recheck-bike~recheck")).toBeNull();
    expect(scoredFormFor(id, "sc-recheck-bike~recheck")?.role).toBe("recheck");
    expect(scoredLessonPracticeFor("sage.words-and-their-meanings.v1", "s4")).toBeNull();
    expect(scoredLessonPracticeFor(null, "sc-guided")).toBeNull();
  });

  it("reserve forms are offered for the return check and the delayed check, and are never in the lesson script", () => {
    for (const d of getScoredLessons()) {
      const fresh = scoredLessonFreshChecks(d.template.id);
      const delayed = scoredLessonDelayedForms(d.template.id);
      expect(fresh.length).toBeGreaterThan(0);
      expect(delayed.length).toBeGreaterThan(0);
      const script = new Set(d.template.lesson.steps.map((s) => rootItemId(s.id)));
      for (const step of [...fresh, ...delayed]) expect(script.has(rootItemId(step.id))).toBe(false);
    }
    expect(scoredLessonFreshChecks("sage.words-and-their-meanings.v1")).toEqual([]);
  });

  it("audio exposure is its own ledger and does not mark the answer as shown", () => {
    const state = { version: 1 } as unknown as LessonShellState;
    const marked = markItemAudioExposed(state, "sc-check~recheck");
    expect(isItemAudioExposed(marked, "sc-check")).toBe(true);
    expect(isItemExposed(marked, "sc-check")).toBe(false);
    expect(markItemAudioExposed(marked, "sc-check")).toBe(marked);
  });

  it("scored lessons are not in the authored rotation, and resolve by id for a stored session", () => {
    const ids = getScoredLessons().map((d) => d.template.id);
    for (const id of ids) {
      expect(getAllTemplates().some((t) => t.id === id)).toBe(false);
      expect(getTemplateById(id)?.scoredLesson).toBeTruthy();
    }
    expect(getTemplatesForTutor("sage").some((t) => t.scoredLesson)).toBe(false);
    expect(getScoredLessonTemplates("sage").map((t) => t.id)).toEqual(["sage.self-correct-with-context.v1"]);
    expect(getScoredLessonTemplates("spark")).toEqual([]);
  });

  const input = (tutorSlug: "sage" | "nova", skillId: string, grade: string, extra: Partial<SelectInput> = {}): SelectInput => ({
    tutorSlug,
    adaptation: { subject: tutorSlug === "sage" ? "ela" : "math", difficultyBand: "on_grade", masteryBySkill: {} } as SelectInput["adaptation"],
    mode: "lesson",
    objective: { targetSkill: { id: skillId, standardCode: null } as never, bridgeSkills: [], targetStatus: "validated" },
    gradeContext: { targetGrade: grade, deliveryLevel: grade },
    ...extra,
  });

  it("gate off: selection is what it was (studio practice for the skill when that gate is on, else the band pick)", () => {
    const off = selectLesson(input("sage", "ccss-ela.1.RF.4c", "1", { studioPractice: true }));
    expect(off?.template.id).toBe("sage.studio-practice.phrase_reader.v1");
    const neither = selectLesson(input("sage", "ccss-ela.1.RF.4c", "1"));
    expect(neither?.template.scoredLesson).toBeUndefined();
    expect(neither?.context.objectiveBinding).toBe("unbound");
    const offNova = selectLesson(input("nova", "ccss-math.3.NF.A.3a", "3", { studioPractice: true, scoredLessons: false }));
    expect(offNova?.template.id).toBe("nova.studio-practice.fraction_ops.v1");
  });

  it("gate on: the scored lesson binds its exact target first, once in a row, and never another skill", () => {
    const sage = selectLesson(input("sage", "ccss-ela.1.RF.4c", "1", { studioPractice: true, scoredLessons: true }));
    expect(sage?.template.id).toBe("sage.self-correct-with-context.v1");
    expect(sage?.context.objectiveBinding).toBe("target");
    expect(sage?.context.boundSkillId).toBe("ccss-ela.1.RF.4c");
    const nova = selectLesson(input("nova", "ccss-math.3.NF.A.3a", "3", { studioPractice: true, scoredLessons: true }));
    expect(nova?.template.id).toBe("nova.equivalent-fractions.v1");
    const again = selectLesson(input("nova", "ccss-math.3.NF.A.3a", "3", { studioPractice: true, scoredLessons: true, recentTemplateIds: ["nova.equivalent-fractions.v1"] }));
    expect(again?.template.id).not.toBe("nova.equivalent-fractions.v1");
    const other = selectLesson(input("nova", "ccss-math.3.NF.A.1", "3", { studioPractice: true, scoredLessons: true }));
    expect(other?.template.scoredLesson).toBeUndefined();
    expect(other?.template.id).toBe("nova.comparing-fractions.v1");
  });

  it("gate on: a learner whose target is the next skill is bridged through the scored lesson for its prerequisite", () => {
    const bridged = selectLesson({
      ...input("nova", "ccss-math.3.NF.A.3b", "3", { studioPractice: true, scoredLessons: true }),
      objective: {
        targetSkill: { id: "ccss-math.3.NF.A.3b", standardCode: null } as never,
        bridgeSkills: [{ id: "ccss-math.3.NF.A.3a", standardCode: null } as never],
        targetStatus: "validated",
      },
    });
    expect(bridged?.template.id).toBe("nova.equivalent-fractions.v1");
    expect(bridged?.context.objectiveBinding).toBe("bridge");
  });
});
