/**
 * Harmony "Where feelings show up" (Grade 1 body-outline objective,
 * `casel.g1.self_awareness.body_clues`): what the lesson asks, what it never
 * grades, and that it composes with the tutor's studio for the bound skill.
 *
 *  - every keyed item is about a story character, never the learner;
 *  - the learner's own step offers an explicit pass, in every choice set;
 *  - a personal pick and a pass produce no correctness verdict and no credit.
 */
import { describe, expect, it } from "vitest";
import { READING_DEMAND_TOLERANCE_GRADES, extractProseFromLesson, fleschKincaidGrade } from "@aivo/pedagogy";
import { SEED_GRAPHS, isServableGraph } from "@aivo/skill-graphs";
import { correctAnswerFor, projectLessonForClient } from "../src/answer-key.js";
import { composeLesson } from "../src/compose.js";
import { applyAnswer, initShellState } from "../src/machine.js";
import { getTutorShell } from "../src/registry.js";
import { correctChoiceIndexes, isGradedStep, scoreAnswer } from "../src/score.js";
import { getAllTemplates, getTemplateById, getTemplatesForTutor } from "../src/templates/index.js";
import { HARMONY_BODY_CLUES_TEMPLATES, HARMONY_TEMPLATES } from "../src/templates/harmony.js";
import { lessonSchema, type Step, type TutorAdaptationProfile } from "../src/types.js";

const TEMPLATE_ID = "harmony.body-clues-outline.v1";
const SKILL_ID = "casel.g1.self_awareness.body_clues";
const OBJECTIVE_ID = "u.social.aivo.self-awareness.1.body-outline-feelings";

const template = getTemplateById(TEMPLATE_ID)!;
const steps = template.lesson.steps;
const stepOf = (id: string): Step => steps.find((s) => s.id === id)!;
const shell = getTutorShell("harmony")!;
const keyed = steps.filter((s) => (s.choices ?? []).some((c) => c.correct));
const own = stepOf("hb7");

const adaptation: TutorAdaptationProfile = {
  learnerTenantId: "t1",
  tutorSlug: "harmony",
  subject: "Social-Emotional Learning",
  gradeLevel: "1",
  targetGradeLevel: "1",
  currentAbilityLevel: "on_grade",
  difficultyBand: "on_grade",
  masteryBySkill: {},
  confidenceBySkill: {},
  strengths: [],
  needs: [],
  accommodations: [],
  preferredScaffolds: [],
  pacing: "moderate",
  renderProfile: {} as never,
  provenance: { model: { name: "t", version: "1" }, brainStateVersion: null, baselineAssessmentId: null, baselineCompletedAt: null, informantAssessments: [] },
};

describe("Harmony body-clues lesson: binding", () => {
  it("is a registered Harmony lesson bound to exactly the Grade 1 body-clues skill, whose graph names the body-outline objective", () => {
    expect(template).toBeTruthy();
    expect(lessonSchema.safeParse(template.lesson).success).toBe(true);
    expect(template.tutorSlug).toBe("harmony");
    expect(template.graphSkillIds).toEqual([SKILL_ID]);
    expect(template.gradeBand).toBe("1");
    const hit = SEED_GRAPHS.flatMap((g) => g.skills.map((s) => ({ g, s }))).find(({ s }) => s.id === SKILL_ID)!;
    expect(isServableGraph(hit.g)).toBe(true);
    expect(String(hit.s.gradeBand)).toBe("1");
    expect(hit.s.universeRefs).toContain(OBJECTIVE_ID);
  });

  it("is registered after every existing Harmony template, which keep their order", () => {
    const ids = getTemplatesForTutor("harmony").map((t) => t.id);
    expect(ids).toEqual([
      ...HARMONY_TEMPLATES.map((t) => t.id),
      "harmony.stage-handoff.v1",
      "harmony.all-tutors.v1",
      ...HARMONY_BODY_CLUES_TEMPLATES.map((t) => t.id),
    ]);
    expect(HARMONY_TEMPLATES.map((t) => t.id)).toEqual(["harmony.big-feelings-small-steps.v1", "harmony.how-are-you-feeling.v1"]);
    expect(getAllTemplates().filter((t) => t.id === TEMPLATE_ID)).toHaveLength(1);
  });

  it("no other Harmony template declares the body-clues skill, and this lesson declares no other skill", () => {
    const others = getTemplatesForTutor("harmony").filter((t) => t.id !== TEMPLATE_ID);
    for (const t of others) expect(t.graphSkillIds ?? [], t.id).not.toContain(SKILL_ID);
  });

  it("composes with the tutor's studio for the bound skill on its model step", () => {
    const composed = composeLesson({ template, adaptation, mode: "lesson", objective: { skillId: SKILL_ID, role: "target" } });
    expect(composed.teachingAttachment).toMatchObject({ status: "attached", stepId: "hb3", kind: "support_menu", modelSkillId: SKILL_ID });
    expect(composed.lesson.steps.map((s) => s.id)).toEqual(steps.map((s) => s.id));
  });
});

describe("Harmony body-clues lesson: reading demand", () => {
  it("the served lesson, studio included, reads within the Grade 1 reading demand", () => {
    const composed = composeLesson({ template, adaptation, mode: "lesson", objective: { skillId: SKILL_ID, role: "target" } });
    expect(composed.teachingAttachment.status).toBe("attached");
    // The measure and the line the instruction contract's reading_demand check uses.
    const measured = fleschKincaidGrade(extractProseFromLesson(composed.lesson));
    expect(measured).toBeGreaterThan(0);
    expect(measured).toBeLessThanOrEqual(1 + READING_DEMAND_TOLERANCE_GRADES);
  });
});

describe("Harmony body-clues lesson: the task", () => {
  it("teaches and checks where a feeling shows up on a body outline, and matching body clues to a feeling word", () => {
    const model = stepOf("hb3");
    expect(model.kind).toBe("teach");
    expect((model.chunks ?? []).join(" ")).toMatch(/body outline/);
    // The Show check is the body-outline task itself.
    const check = stepOf("hb6");
    expect(check.isCheck).toBe(true);
    expect(check.prompt).toMatch(/Where does Pip’s sticker go on the body outline\?/);
    expect(stepOf("hb4").prompt).toMatch(/Where does Pip’s sticker go on the body outline\?/);
    expect(stepOf("hb5").prompt).toMatch(/Which feeling word fits Juno’s body clues\?/);
  });

  it("every keyed item is about a story character and never asks for the learner's own feeling", () => {
    expect(keyed.map((s) => s.id)).toEqual(["hb4", "hb5", "hb6"]);
    for (const step of keyed) {
      const asked = [step.prompt, step.simplePrompt ?? ""].join(" ");
      expect(asked, step.id).toMatch(/\b(Pip|Juno)\b/);
      expect(asked, step.id).not.toMatch(/\byou feel\b|\byour (feeling|body|tummy|hands|heart|legs)\b|\bdo you\b/i);
      // A pass is never offered where a key exists, so it can never land as a wrong answer.
      expect((step.choices ?? []).map((c) => c.t), step.id).not.toContain("Pass");
      expect((step.choices ?? []).filter((c) => c.correct), step.id).toHaveLength(1);
      // The reduced set keeps the key.
      expect(step.reduced!.some((i) => step.choices![i]!.correct), step.id).toBe(true);
    }
  });

  it("the learner's own step offers an explicit pass in the full and the reduced choice sets, and has no key", () => {
    expect(own.kind).toBe("checkin");
    const labels = own.choices!.map((c) => c.t);
    expect(labels).toContain("Pass");
    expect(own.reduced!.map((i) => labels[i])).toContain("Pass");
    expect(own.choices!.some((c) => c.correct)).toBe(false);
    expect(own.prompt).toMatch(/You can pass\./);
    expect(own.prompt).toMatch(/only if you want/);
    expect(own.prompt).toMatch(/Pip’s clue/);
    expect(correctChoiceIndexes(own.choices)).toEqual([]);
    // The pass reaches the client; no key does.
    const wire = projectLessonForClient(template.lesson).steps.find((s) => s.id === "hb7")!;
    expect(wire.choices!.map((c) => c.t)).toContain("Pass");
    expect(JSON.stringify(wire)).not.toContain('"correct"');
  });

  it("the copy never says a pick is private or unshared", () => {
    const copy = JSON.stringify(template.lesson);
    expect(copy).not.toMatch(/never shared|private|secret|just between us|no one (will )?see/i);
  });
});

describe("Harmony body-clues lesson: personal disclosure and a pass get no correctness verdict", () => {
  const verdictFree = (step: Step, choiceIndex: number, priorAttempts = 0, hintsUsed = 0) => {
    const outcome = scoreAnswer({ step, shell, answer: { choiceIndex }, priorAttempts, hintsUsed });
    expect(outcome.result, `${step.id}[${choiceIndex}]`).toBe("accepted");
    expect(outcome.masteryDelta).toBe(0);
    expect(outcome.starsDelta).toBe(0);
    expect(outcome.advance).toBe(true);
    expect(outcome.revealHint).toBeNull();
    expect(outcome.revealAnotherWay).toBeNull();
    expect(outcome.misconceptionId).toBeUndefined();
    expect(outcome.creditBasis).toBeUndefined();
    return outcome;
  };

  it("every pick on the learner's own step, a body spot or the pass, is accepted with no verdict and no credit", () => {
    expect(isGradedStep(own, shell)).toBe(false);
    const feedback = new Set<string>();
    own.choices!.forEach((_, i) => feedback.add(verdictFree(own, i).feedback));
    // One reply for every pick: a spot is not praised over a pass.
    expect([...feedback]).toEqual([own.feedbackRight]);
    // Nor does it depend on attempts or hints.
    const pass = own.choices!.findIndex((c) => c.t === "Pass");
    expect(verdictFree(own, pass, 2, 3).feedback).toBe(own.feedbackRight);
  });

  it("an empty answer on the learner's own step is accepted too", () => {
    const outcome = scoreAnswer({ step: own, shell, answer: {}, priorAttempts: 0, hintsUsed: 0 });
    expect(outcome.result).toBe("accepted");
    expect(outcome.masteryDelta).toBe(0);
  });

  it("the ready check-in and the closing exit are verdict-free as well", () => {
    for (const id of ["hb2", "hb8"]) {
      const step = stepOf(id);
      expect(isGradedStep(step, shell), id).toBe(false);
      step.choices!.forEach((_, i) => verdictFree(step, i));
    }
  });

  it("a pass moves no mastery and no stars in the session state, and is not the closing confidence line", () => {
    const state = { ...initShellState({ now: new Date("2026-11-23T10:00:00Z"), mode: "lesson", masteryStart: 40 }), stepIndex: steps.indexOf(own) };
    const pass = own.choices!.findIndex((c) => c.t === "Pass");
    const outcome = scoreAnswer({ step: own, shell, answer: { choiceIndex: pass }, priorAttempts: 0, hintsUsed: 0 });
    const applied = applyAnswer({
      state,
      lesson: template.lesson,
      step: own,
      clientEventId: "evt-pass",
      now: new Date("2026-11-23T10:01:00Z"),
      outcome,
      response: { choiceIndex: pass },
      hintsUsedThisStep: 0,
      skillCode: template.skillCode,
    });
    expect(applied.state.stars).toBe(0);
    expect(applied.state.masteryEst).toBe(40);
    expect(applied.state.outcomes.at(-1)).toMatchObject({ stepId: "hb7", result: "accepted", masteryDelta: 0 });
    // The Show-stage check-in is neither the opening nor the closing confidence chip.
    expect(applied.state.confidenceEnd).toBeNull();
    expect(applied.state.confidenceStart).toBeNull();
  });

  it("keyed character items credit correct answers and record a gentle miss as tried", () => {
    const check = stepOf("hb6");
    const right = scoreAnswer({ step: check, shell, answer: correctAnswerFor(check)!, priorAttempts: 0, hintsUsed: 0 });
    expect(right.result).toBe("correct");
    expect(right.masteryDelta).toBe(12);
    const wrongIndex = check.choices!.findIndex((c) => !c.correct);
    const wrong = scoreAnswer({ step: check, shell, answer: { choiceIndex: wrongIndex }, priorAttempts: 0, hintsUsed: 0 });
    expect(wrong).toMatchObject({
      result: "accepted", advance: true, masteryDelta: 0, starsDelta: 0,
      revealHint: null, revealAnotherWay: null,
      responseInterpretation: { version: "gentle-attempt/v1", status: "unscored", reason: "tried" },
    });
  });
});
