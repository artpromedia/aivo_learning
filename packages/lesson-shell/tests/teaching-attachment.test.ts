/**
 * teaching-attachment/v1: the studio on a served lesson is resolved for the
 * skill the serve is bound to, and composition says what attached and why.
 *
 * Each case pins a defect found at audit pin 8907560b by composing the real
 * registered templates, not fixtures:
 *   - a template declaring an on-grade target AND a PreK bridge handed both
 *     ids to its tutor's resolver, which either refused the pair (Chrono) or
 *     took whichever row matched first (Sage, Atlas, Compass, Lingua served
 *     the PreK model on a kindergarten target);
 *   - graph ids in the template's spelling ("executive-function.4.…", grade
 *     "K") missed topic maps keyed in the catalogue's ("executive.function.4.…",
 *     grade "k"), so mapped skills read as unmapped;
 *   - a refused attach returned the bare lesson, with no reason.
 */
import { normalizeCurriculumSkillId } from "@aivo/skill-graphs";
import { describe, expect, it } from "vitest";
import { composeLesson, teachingAttachContextFor } from "../src/compose.js";
import { selectLesson, boundSkillIdFor } from "../src/select.js";
import {
  attachTeachingSegmentsWithOutcome,
  canonicalTeachingSkillId,
  deriveTeachingSpec,
  generateTeachingSegment,
  revalidateTeachingAttachment,
  scoredAnswerTokens,
  teachingSegmentAnswerTokens,
} from "../src/teaching-generators.js";
import { atlasScoredAnswerTokens } from "../src/teaching/domains/atlas.js";
import { cadenceScoredAnswerTokens } from "../src/teaching/domains/cadence-copy.js";
import { generateCadenceSegment } from "../src/teaching/domains/cadence.js";
import { resolveCadenceTopic } from "../src/teaching/domains/cadence-topic-map.js";
import { scoredAnswerValues } from "../src/scored-answers.js";
import { compassScoredAnswerTokens } from "../src/teaching/domains/compass-copy.js";
import { resolveChronoTopic } from "../src/teaching/domains/chrono-topic-map.js";
import { resolveLinguaTopic } from "../src/teaching/domains/lingua-topic-map.js";
import { getAllTemplates, getTemplateById, HOMEWORK_TEMPLATE } from "../src/templates/index.js";
import { lessonSchema } from "../src/types.js";
import type { Lesson, LessonTemplate, Step, TutorAdaptationProfile } from "../src/types.js";
import type { TeachingBoundRole } from "../src/teaching/domains/types.js";

function adaptationFor(tutorSlug: string): TutorAdaptationProfile {
  return {
    learnerTenantId: "t-1", tutorSlug: tutorSlug as TutorAdaptationProfile["tutorSlug"], subject: "x",
    gradeLevel: null, targetGradeLevel: null,
    currentAbilityLevel: "on_grade", difficultyBand: "on_grade",
    masteryBySkill: {}, confidenceBySkill: {}, strengths: [], needs: [], accommodations: [],
    preferredScaffolds: [], pacing: "moderate",
    renderProfile: {} as TutorAdaptationProfile["renderProfile"],
    provenance: { model: { name: "test", version: "1" }, brainStateVersion: null, baselineAssessmentId: null, baselineCompletedAt: null, informantAssessments: [] },
  };
}

function template(id: string): LessonTemplate {
  const found = getTemplateById(id);
  if (!found) throw new Error(`no template ${id}`);
  return found;
}

function outcome(id: string, objective?: { skillId: string; role: TeachingBoundRole }) {
  const t = template(id);
  return composeLesson({ template: t, adaptation: adaptationFor(t.tutorSlug), mode: "lesson", objective }).teachingAttachment;
}

/** The lesson without its scored steps: nothing for a model to collide with. */
function unscored(lesson: Lesson): Lesson {
  return { ...lesson, steps: lesson.steps.filter((step) => step.kind === "welcome" || step.stage === "learn") };
}

describe("bound-skill resolution", () => {
  it("serves the target's own model on a target serve and the bridge's on a bridge serve", () => {
    // Muse: K composition versus PreK paint layers.
    expect(outcome("muse.stage-handoff.v1", { skillId: "ncas.arts.k2.create.imagine", role: "target" })).toMatchObject({
      status: "attached", reason: "attached_bound_skill", domain: "art", kind: "composition_canvas", modelSource: "bound",
    });
    expect(outcome("muse.stage-handoff.v1", { skillId: "prek.creative-arts.explore-material", role: "bridge" })).toMatchObject({
      status: "attached", reason: "attached_bound_skill", kind: "paint_layers", boundRole: "bridge", modelSkillId: "prek.creative-arts.explore-material",
    });
    // Vigor: K balance on the target.
    expect(outcome("vigor.all-tutors.v1", { skillId: "shape.k2.s1.balance", role: "target" })).toMatchObject({
      status: "attached", kind: "balance_base", modelSource: "bound",
    });
    // Echo, Cadence, Spark: the bridge serve mounts the prerequisite studio.
    expect(outcome("echo.stage-handoff.v1", { skillId: "prek.speech.take-turn", role: "bridge" }).kind).toBe("conversation_map");
    expect(outcome("echo.stage-handoff.v1", { skillId: "asha.early.artic.initial", role: "target" }).kind).toBe("sound_contrast");
    expect(outcome("cadence.stage-handoff.v1", { skillId: "prek.music.keep-beat", role: "bridge" }).kind).toBe("pulse_grid");
    expect(outcome("spark.stage-handoff.v1", { skillId: "prek.science.observe", role: "bridge" }).kind).toBe("fair_test");
  });

  it("a bridge serve never borrows another skill's model", () => {
    // A bridge skill with no mapped model gets no studio. It does not fall
    // back to the template's other declared skill and call that the bridge's.
    const t = template("vigor.all-tutors.v1");
    const unmappedBridge = attachTeachingSegmentsWithOutcome(t.lesson, { tutorSlug: "vigor", templateId: t.id, graphSkillIds: t.graphSkillIds, boundSkillId: "prek.pe-health.not-a-mapped-skill", boundRole: "bridge" });
    expect(unmappedBridge.outcome).toMatchObject({ status: "not_attached", reason: "mapping_missing", kind: null, modelSkillId: null });
    // The same unmapped skill bound as a TARGET may open on the template's
    // other declared skill, and the outcome says so.
    const asTarget = attachTeachingSegmentsWithOutcome(t.lesson, { tutorSlug: "vigor", templateId: t.id, graphSkillIds: t.graphSkillIds, boundSkillId: "prek.pe-health.not-a-mapped-skill", boundRole: "target" });
    expect(asTarget.outcome).toMatchObject({ status: "attached", reason: "attached_declared_alternate", modelSource: "declared_alternate", modelSkillId: "shape.k2.s1.balance", kind: "balance_base" });
  });

  it("Vigor: a grid position is not a quantity, a derived count still is", () => {
    // The PreK movement pathway was refused on this lesson because a cone
    // stood at x = 5 and the lesson scores five jumps.
    expect(outcome("vigor.all-tutors.v1", { skillId: "prek.pe-health.move-safely", role: "bridge" })).toMatchObject({
      status: "attached", reason: "attached_bound_skill", kind: "movement_pathway", boundRole: "bridge",
    });
    const t = template("vigor.all-tutors.v1");
    const ctx = teachingAttachContextFor(t, { skillId: "prek.pe-health.move-safely", role: "bridge" });
    const served = attachTeachingSegmentsWithOutcome(t.lesson, ctx).lesson.steps.find((step) => step.teaching)!.teaching!;
    const state = (served.model as unknown as { beats: { state: { blocked: { x: number }[]; derived: { steps: number } } }[] }).beats[0]!.state;
    expect(state.blocked.some((cell) => cell.x === 5)).toBe(true);
    // A lesson that scores the number of steps the model works out is still protected.
    const steps = String(state.derived.steps);
    const leaking: Lesson = { ...t.lesson, steps: t.lesson.steps.map((step) => (step.kind === "mcq" ? { ...step, choices: [{ t: steps, correct: true }, { t: "99" }] } : step)) };
    const again = attachTeachingSegmentsWithOutcome(leaking, ctx);
    const after = again.lesson.steps.find((step) => step.teaching)?.teaching as unknown as { model: { beats: { state: { derived: { steps: number } } }[] } } | undefined;
    if (after) expect(after.model.beats.every((beat) => String(beat.state.derived.steps) !== steps)).toBe(true);
    else expect(again.outcome).toMatchObject({ status: "not_attached", reason: "answer_collision" });
  });

  it("defaults to the template's first declared graph skill as a target", () => {
    expect(outcome("muse.stage-handoff.v1")).toMatchObject({
      boundSkillId: "ncas.arts.k2.create.imagine", boundRole: "target", kind: "composition_canvas",
    });
  });

  it("Chrono: two declared skills no longer reach a resolver that refuses two matches", () => {
    const t = template("chrono.stage-handoff.v1");
    expect(t.graphSkillIds).toEqual(["c3.k2.D2.His.1", "prek.social-studies.community-role"]);
    // The refusal that used to end the attach before any generator ran.
    expect(resolveChronoTopic(t.graphSkillIds!)).toBeNull();
    for (const id of t.graphSkillIds!) expect(resolveChronoTopic([id])).not.toBeNull();
    // With the bound skill resolved on its own, the model resolves.
    const { outcome: o } = attachTeachingSegmentsWithOutcome(t.lesson, {
      tutorSlug: "chrono", templateId: t.id, skillCode: t.teachingSkillHint ?? t.skillCode, graphSkillIds: t.graphSkillIds,
    });
    expect(o).toMatchObject({ status: "attached", reason: "attached_bound_skill", domain: "social_studies", kind: "chrono-timeline", modelSkillId: "c3.k2.D2.His.1" });
    // The PreK bridge serve mounts the bridge's own studio.
    expect(outcome(t.id, { skillId: "prek.social-studies.community-role", role: "bridge" })).toMatchObject({ status: "attached", kind: "chrono-civic-process" });
  });
});

describe("canonical skill-id spelling", () => {
  it("matches the curriculum authority's normaliser on every registered graph id", () => {
    for (const t of getAllTemplates()) {
      for (const id of t.graphSkillIds ?? []) expect(canonicalTeachingSkillId(id)).toBe(normalizeCurriculumSkillId(id));
    }
  });

  it("Compass: template ids resolve through the catalogue spelling of the topic map", () => {
    expect(outcome("compass.plan-a-big-task.v1")).toMatchObject({
      status: "attached", reason: "attached_bound_skill", domain: "executive_function", kind: "compass_routine_sequence",
      boundSkillId: "executive-function.4.working-memory",
    });
    expect(outcome("compass.stage-handoff.v1", { skillId: "executive-function.K.sequence", role: "target" })).toMatchObject({
      status: "attached", reason: "attached_bound_skill", modelSource: "bound",
    });
    expect(outcome("compass.study-plan-builder.v1")).toMatchObject({
      status: "attached", reason: "attached_bound_skill", domain: "executive_function", kind: "compass_check_revise",
    });
  });

  it("Sage and Atlas kindergarten targets get their own model, not the PreK bridge's", () => {
    expect(outcome("sage.stage-handoff.v1", { skillId: "ccss-ela.K.RF.2", role: "target" })).toMatchObject({
      status: "attached", reason: "attached_bound_skill", domain: "reading", kind: "sound_boxes",
    });
    expect(outcome("sage.stage-handoff.v1", { skillId: "prek.ela.listen-respond", role: "bridge" }).kind).toBe("text_evidence");
    expect(outcome("atlas.stage-handoff.v1", { skillId: "ncge.k2.S1.1", role: "target" })).toMatchObject({
      status: "attached", reason: "attached_bound_skill", kind: "atlas_grid_map",
    });
    expect(outcome("atlas.stage-handoff.v1", { skillId: "prek.geography.place", role: "bridge" }).kind).toBe("atlas_place_sort");
  });

  it("Lingua: the grade-K graph reference resolves whatever its case", () => {
    const upper = resolveLinguaTopic(["actfl.world-languages.K.communication"]);
    expect(upper).not.toBeNull();
    expect(upper).toBe(resolveLinguaTopic(["actfl.world-languages.k.communication"]));
    expect(outcome("lingua.stage-handoff.v1", { skillId: "actfl.world-languages.K.communication", role: "target" })).toMatchObject({
      status: "attached", reason: "attached_bound_skill", modelSkillId: "actfl.world-languages.K.communication",
    });
  });
});

describe("attachment outcome", () => {
  it("names the lesson-level program and the authored step model without re-attaching", () => {
    expect(outcome("nova.unit-fractions.v1")).toMatchObject({ status: "attached", reason: "lesson_level_program", path: "program", modelSource: "authored" });
    expect(outcome("nova.comparing-fractions.v1")).toMatchObject({ status: "attached", reason: "authored_step_model", path: "segment", domain: "math", kind: "fraction_area" });
  });

  it("reports an answer collision as a collision, established on the unscored lesson", () => {
    // A lesson that scores exactly what the Spark model demonstrates.
    const t = template("spark.what-plants-need.v1");
    const ctx = teachingAttachContextFor(t, null);
    const shown = attachTeachingSegmentsWithOutcome(t.lesson, ctx);
    expect(JSON.stringify(shown.lesson.steps.find((step) => step.teaching)!.teaching)).toContain("Tadpole");
    const colliding: Lesson = { ...t.lesson, steps: t.lesson.steps.map((step) => (step.kind === "mcq" && step.stage === "practice" ? { ...step, choices: [{ t: "Tadpole", correct: true }, { t: "Frog" }] } : step)) };
    const refused = attachTeachingSegmentsWithOutcome(colliding, ctx);
    expect(refused.outcome).toMatchObject({ status: "not_attached", reason: "answer_collision", path: null, kind: null });
    // The guard is what withheld it: the same lesson without scored steps attaches.
    expect(attachTeachingSegmentsWithOutcome(unscored(colliding), ctx).outcome).toMatchObject({ status: "attached", kind: "life_process" });
    // And the lesson is returned untouched: no model that shows a scored answer.
    expect(refused.lesson).toBe(colliding);
    expect(scoredAnswerTokens(colliding).size).toBeGreaterThan(0);
  });

  it("separates an unmapped skill, a lesson with no teach step and a tutor with no studio", () => {
    const t = template("compass.plan-a-big-task.v1");
    const unmapped = attachTeachingSegmentsWithOutcome(t.lesson, { tutorSlug: "compass", templateId: t.id, graphSkillIds: ["executive-function.99.not-a-skill"] });
    expect(unmapped.outcome).toMatchObject({ status: "not_attached", reason: "mapping_missing" });
    expect(unmapped.lesson).toBe(t.lesson);
    const lessonWithoutTeach = {
      ...HOMEWORK_TEMPLATE.lesson,
      steps: HOMEWORK_TEMPLATE.lesson.steps.filter((s) => s.kind !== "teach"),
    };
    const noTeach = attachTeachingSegmentsWithOutcome(lessonWithoutTeach, { tutorSlug: "compass", templateId: HOMEWORK_TEMPLATE.id, graphSkillIds: ["executive-function.4.working-memory"] });
    expect(noTeach.outcome.reason).toBe("no_teach_step");
    const noDomain = attachTeachingSegmentsWithOutcome(t.lesson, { tutorSlug: "homework", templateId: t.id });
    expect(noDomain.outcome.reason).toBe("no_teaching_domain");
  });

  it("carries identifiers only: no step content and no scored answer", () => {
    const keys = ["version", "tutorSlug", "templateId", "status", "reason", "path", "stepId", "domain", "kind", "boundSkillId", "boundRole", "modelSkillId", "modelSource"].sort();
    for (const t of getAllTemplates()) {
      if (t.tutorSlug === "homework") continue;
      const o = composeLesson({ template: t, adaptation: adaptationFor(t.tutorSlug), mode: "lesson" }).teachingAttachment;
      expect(Object.keys(o).sort()).toEqual(keys);
      expect(o.version).toBe("teaching-attachment/v1");
      const text = JSON.stringify(o).toLowerCase();
      for (const token of scoredAnswerTokens(t.lesson)) {
        if (token.length >= 6 && !t.id.toLowerCase().includes(token)) expect(text.includes(token.toLowerCase()), `${t.id} outcome repeats a scored answer`).toBe(false);
      }
    }
  });

  it("every registered subject template has a recorded outcome, and none is silent", () => {
    const rows = getAllTemplates().filter((t) => t.tutorSlug !== "homework").map((t) => composeLesson({ template: t, adaptation: adaptationFor(t.tutorSlug), mode: "lesson" }).teachingAttachment);
    expect(rows).toHaveLength(61);
    // Every registered subject template serves a studio on a default serve.
    // A template may not silently drop out of this: a refusal here is a
    // release failure with a reason code, not a quiet omission.
    expect(rows.filter((o) => o.status === "not_attached").map((o) => `${o.templateId}:${o.reason}`)).toEqual([]);
    for (const o of rows.filter((row) => row.status === "attached")) {
      expect(o.kind, `${o.templateId} attached without a studio kind`).toBeTruthy();
      expect(o.path).not.toBeNull();
    }
  });
});

describe("selection reports the skill it bound", () => {
  const skill = (id: string, standardCode: string | null = null) => ({ id, title: id, gradeBand: "K", standardCode });

  it("target: the template's own spelling of the contract target", () => {
    const r = selectLesson({
      tutorSlug: "muse", adaptation: adaptationFor("muse"), mode: "lesson",
      objective: { targetStatus: "validated", targetSkill: skill("ncas.arts.k2.create.imagine"), bridgeSkills: [] },
    })!;
    expect(r.context).toMatchObject({ objectiveBinding: "target", boundSkillId: "ncas.arts.k2.create.imagine" });
  });

  it("bridge: the bridge skill that selected the template, not the template's first id", () => {
    const r = selectLesson({
      tutorSlug: "muse", adaptation: adaptationFor("muse"), mode: "lesson",
      objective: { targetStatus: "validated", targetSkill: skill("ncas.arts.12.not-authored"), bridgeSkills: [skill("prek.creative-arts.explore-material")] },
    })!;
    expect(r.context).toMatchObject({ objectiveBinding: "bridge", boundSkillId: "prek.creative-arts.explore-material" });
    const composed = composeLesson({
      template: r.template, adaptation: adaptationFor("muse"), mode: "lesson",
      objective: { skillId: r.context.boundSkillId!, role: "bridge" },
    });
    expect(composed.teachingAttachment).toMatchObject({ kind: "paint_layers", boundRole: "bridge" });
  });

  it("band selection makes no objective claim and binds nothing", () => {
    const r = selectLesson({ tutorSlug: "muse", adaptation: adaptationFor("muse"), mode: "lesson" })!;
    expect(r.context.objectiveBinding).toBe("no_contract");
    expect(r.context.boundSkillId ?? null).toBeNull();
  });

  it("falls back to the contract id when the template binds by display code only", () => {
    const t = { ...template("muse.stage-handoff.v1"), graphSkillIds: [] };
    expect(boundSkillIdFor(t, skill("ncas.arts.k2.create.imagine"))).toBe("ncas.arts.k2.create.imagine");
  });
});

/**
 * Final answer isolation. The prepare route binds an approved bank item and
 * can add steps AFTER composition attached the studio, so the model must be
 * checked again against the scored work the learner actually meets,
 * including answers that stay in the item bank.
 */
describe("final answer isolation after composition", () => {
  function composed(id: string) {
    const t = template(id);
    const c = composeLesson({ template: t, adaptation: adaptationFor(t.tutorSlug), mode: "lesson" });
    return { t, c, ctx: teachingAttachContextFor(t, null) };
  }
  const studioOf = (lesson: Lesson) => lesson.steps.find((step) => step.teaching)?.teaching ?? null;

  it("an unchanged lesson reproduces the composed studio exactly, for every attached template", () => {
    let checked = 0;
    for (const t of getAllTemplates()) {
      if (t.tutorSlug === "homework") continue;
      const c = composeLesson({ template: t, adaptation: adaptationFor(t.tutorSlug), mode: "lesson" });
      const r = revalidateTeachingAttachment({ lesson: c.lesson, ctx: teachingAttachContextFor(t, null), prior: c.teachingAttachment });
      expect(r.changed, t.id).toBe(false);
      expect(r.lesson, t.id).toBe(c.lesson);
      expect(r.outcome, t.id).toBe(c.teachingAttachment);
      if (c.teachingAttachment.path === "segment" && c.teachingAttachment.modelSource !== "authored") checked += 1;
    }
    expect(checked).toBe(57);
  });

  it("a bank item's server-held answer that the model shows withholds the studio", () => {
    const { c, ctx } = composed("spark.what-plants-need.v1");
    expect(JSON.stringify(studioOf(c.lesson))).toContain("Tadpole");
    const r = revalidateTeachingAttachment({ lesson: c.lesson, ctx, prior: c.teachingAttachment, serverHeldAnswers: ["Tadpole"] });
    expect(r.changed).toBe(true);
    expect(r.outcome).toMatchObject({ status: "not_attached", reason: "answer_collision", kind: null, stepId: null });
    expect(studioOf(r.lesson)).toBeNull();
    // Everything else on the lesson is served as it was.
    expect(r.lesson.steps.map((step) => step.id)).toEqual(c.lesson.steps.map((step) => step.id));
    expect(() => lessonSchema.parse(r.lesson)).not.toThrow();
  });

  it("serves the generator's next safe variant when it has one", () => {
    const { c, ctx } = composed("spark.what-plants-need.v1");
    const before = JSON.stringify(studioOf(c.lesson));
    expect(before).toContain("Adult butterfly");
    const r = revalidateTeachingAttachment({ lesson: c.lesson, ctx, prior: c.teachingAttachment, serverHeldAnswers: ["Adult butterfly"] });
    expect(r.changed).toBe(true);
    expect(r.outcome).toMatchObject({ status: "attached", kind: "life_process", stepId: c.teachingAttachment.stepId });
    const after = JSON.stringify(studioOf(r.lesson));
    expect(after).not.toBe(before);
    expect(after).not.toContain("Adult butterfly");
    expect(() => lessonSchema.parse(r.lesson)).not.toThrow();
  });

  it("a scored step added after composition is checked the same way", () => {
    const { c, ctx } = composed("spark.what-plants-need.v1");
    const late: Step = { id: "late-bound-item", stage: "practice", kind: "mcq", prompt: "Which one comes first?", hints: [], choices: [{ t: "Tadpole", correct: true }, { t: "Frog" }] };
    const showAt = c.lesson.steps.findIndex((step) => step.stage === "show" || step.stage === "reflect");
    const steps = c.lesson.steps.slice();
    steps.splice(showAt >= 0 ? showAt : steps.length, 0, late);
    const r = revalidateTeachingAttachment({ lesson: { ...c.lesson, steps }, ctx, prior: c.teachingAttachment });
    expect(r.outcome).toMatchObject({ status: "not_attached", reason: "answer_collision" });
    expect(studioOf(r.lesson)).toBeNull();
    expect(r.lesson.steps.some((step) => step.id === "late-bound-item")).toBe(true);
  });

  it("holds across tutors: a held answer taken from the model always changes or withholds it", () => {
    const cases: [string, string][] = [
      ["echo.the-s-sound.v1", "ball"],
      ["pixel.putting-steps-in-order.v1", "B1 ↓"],
      ["cadence.copy-the-beat.v1", "4"],
      ["lingua.greetings-in-spanish.v1", "Hola, soy Nora."],
      ["compass.plan-a-big-task.v1", "Find the cup card"],
      ["harmony.big-feelings-small-steps.v1", "soft touch"],
    ];
    for (const [id, held] of cases) {
      const { c, ctx } = composed(id);
      expect(JSON.stringify(studioOf(c.lesson)), id).toContain(JSON.stringify(held).slice(1, -1));
      const r = revalidateTeachingAttachment({ lesson: c.lesson, ctx, prior: c.teachingAttachment, serverHeldAnswers: [held] });
      expect(r.changed, id).toBe(true);
      expect(JSON.stringify(studioOf(r.lesson)), id).not.toBe(JSON.stringify(studioOf(c.lesson)));
    }
  });

  it("never puts the server-held answer, or the guard step, on the lesson or the outcome", () => {
    const secret = "Tadpole";
    const { c, ctx } = composed("spark.what-plants-need.v1");
    const without = c.lesson.steps.filter((step) => !step.teaching);
    const r = revalidateTeachingAttachment({ lesson: c.lesson, ctx, prior: c.teachingAttachment, serverHeldAnswers: [secret] });
    expect(r.lesson.steps.some((step) => step.id.includes("answer-isolation-guard"))).toBe(false);
    expect(JSON.stringify(r.outcome)).not.toContain(secret);
    // The only place the word appeared was the withheld studio.
    expect(JSON.stringify(without)).not.toContain(secret);
    expect(JSON.stringify(r.lesson)).not.toContain(secret);
  });

  it("leaves an authored model and a lesson-level program to their own validation", () => {
    for (const id of ["nova.comparing-fractions.v1", "nova.unit-fractions.v1"]) {
      const { c, ctx } = composed(id);
      const r = revalidateTeachingAttachment({ lesson: c.lesson, ctx, prior: c.teachingAttachment, serverHeldAnswers: ["1/2", "3"] });
      expect(r.changed, id).toBe(false);
      expect(r.lesson, id).toBe(c.lesson);
    }
  });
});

/**
 * False positives at the source. Two tutors' guards counted things that are
 * not answers, and refused every model that happened to contain them. Each
 * refinement keeps the exposure the guard exists for: a model that shows a
 * scored answer is still withheld.
 */
describe("answer guards compare scored answers, not everything on a scored step", () => {
  it("a lesson's scored answer values are its correct choices, ordering labels and scene targets", () => {
    const t = template("chrono.stage-handoff.v1");
    const values = scoredAnswerValues(t.lesson).map(String);
    // The ordering task's answer is its items in order, not its positions.
    expect(values).toEqual(expect.arrayContaining(["stone", "scroll", "screen", "Stone carving"]));
    for (const notAnAnswer of ["guided", "practice", "show", "order", "mcq", "chrono", "10", "5", "0", "1", "2"]) {
      expect(values, notAnAnswer).not.toContain(notAnAnswer);
    }
  });

  it("Chrono: stage names and mastery weights no longer refuse the timeline", () => {
    for (const id of ["chrono.stage-handoff.v1", "chrono.all-tutors.v1", "chrono.life-long-ago-vs-today.v1"]) {
      expect(outcome(id), id).toMatchObject({ status: "attached", reason: "attached_bound_skill", domain: "social_studies" });
    }
    expect(outcome("chrono.life-long-ago-vs-today.v1").kind).toBe("chrono-source-inquiry");
  });

  it("Chrono: a model that shows a scored answer is still withheld", () => {
    const t = template("chrono.stage-handoff.v1");
    const ctx = teachingAttachContextFor(t, null);
    const served = attachTeachingSegmentsWithOutcome(t.lesson, ctx);
    const model = served.lesson.steps.find((step) => step.teaching)!.teaching!.model as unknown as { beats: { state: { events: { label: string }[] } }[] };
    const shownEvent = model.beats[0]!.state.events[0]!.label;
    // Make that event the answer of a scored question.
    const leaking: Lesson = {
      ...t.lesson,
      steps: t.lesson.steps.map((step) => (step.kind === "mcq" && step.stage === "practice" ? { ...step, choices: [{ t: shownEvent, correct: true }, { t: "Something else" }] } : step)),
    };
    expect(scoredAnswerValues(leaking)).toContain(shownEvent);
    // Bound to the kindergarten skill alone, the timeline is withheld.
    const refused = attachTeachingSegmentsWithOutcome(leaking, { tutorSlug: "chrono", templateId: t.id, graphSkillIds: ["c3.k2.D2.His.1"] });
    expect(refused.outcome).toMatchObject({ status: "not_attached", reason: "answer_collision" });
    expect(refused.lesson.steps.some((step) => step.teaching)).toBe(false);
    // With the template's other declared skill available, a target serve
    // opens on that model instead, says so, and does not show the answer.
    const alternate = attachTeachingSegmentsWithOutcome(leaking, ctx);
    expect(alternate.outcome).toMatchObject({ status: "attached", reason: "attached_declared_alternate", kind: "chrono-civic-process", modelSkillId: "prek.social-studies.community-role" });
    expect(JSON.stringify(alternate.lesson.steps.find((step) => step.teaching)!.teaching)).not.toContain(shownEvent);
  });

  it("Compass: an ordering task contributes its items in order, not its positions", () => {
    const t = template("compass.study-plan-builder.v1");
    const order = t.lesson.steps.find((step) => step.kind === "order")!;
    expect(order.answer).toEqual([1, 0, 3, 2]);
    const tokens = compassScoredAnswerTokens(t.lesson);
    for (const position of ["0", "1", "2", "3"]) expect(tokens.has(position), position).toBe(false);
    expect(tokens.has("read my science notes — 10 min")).toBe(true);
    expect(tokens.has("make 5 flash cards — 15 min")).toBe(true);
  });

  it("Compass: a model that shows a scored answer is still withheld", () => {
    const t = template("compass.study-plan-builder.v1");
    const ctx = teachingAttachContextFor(t, null);
    const served = attachTeachingSegmentsWithOutcome(t.lesson, ctx);
    expect(served.outcome.status).toBe("attached");
    const criteria = (served.lesson.steps.find((step) => step.teaching)!.teaching!.model as unknown as { guided: { state: { criteria: { label: string }[] } } }).guided.state.criteria;
    const shown = criteria[0]!.label;
    const leaking: Lesson = {
      ...t.lesson,
      steps: [...t.lesson.steps.slice(0, -1), { id: "leak-check", stage: "practice", kind: "mcq", prompt: "Which check comes first?", hints: [], choices: [{ t: shown, correct: true }, { t: "None of these" }] }, t.lesson.steps[t.lesson.steps.length - 1]!],
    };
    const again = attachTeachingSegmentsWithOutcome(leaking, ctx);
    const after = again.lesson.steps.find((step) => step.teaching)?.teaching;
    // Either no studio, or a different variant that does not show it.
    if (after) expect(JSON.stringify(after).toLowerCase()).not.toContain(shown.toLowerCase());
    else expect(again.outcome).toMatchObject({ status: "not_attached", reason: "answer_collision" });
  });
});

/**
 * Parallel worked examples. Nine registered templates had a mapped model
 * whose every variant showed an answer the lesson scores, so the guard
 * withheld the studio. Each now has a parallel example that teaches the
 * same relationship with different values; the guard is unchanged and still
 * decides.
 */
describe("parallel worked examples for lessons whose own answers the model showed", () => {
  const novaCases: [string, string][] = [
    ["nova.fractions-number-line.v1", "number_line"],
    ["nova.right-angles.v1", "angle"],
    ["nova.balance-equations.v1", "balance"],
    ["nova.coordinate-plane.v1", "coordinate"],
    ["nova.linear-functions.v1", "linear_function"],
  ];

  it.each(novaCases)("%s serves a %s model that shows none of its scored answers", (id, kind) => {
    const t = template(id);
    const c = composeLesson({ template: t, adaptation: adaptationFor("nova"), mode: "lesson" });
    expect(c.teachingAttachment).toMatchObject({ status: "attached", domain: "math", kind });
    const segment = c.lesson.steps.find((step) => step.teaching)!.teaching!;
    const scored = scoredAnswerTokens(t.lesson);
    expect(teachingSegmentAnswerTokens(segment).filter((token) => scored.has(token))).toEqual([]);
    // The authored example is the one that collided: the parallel differs from it.
    const spec = deriveTeachingSpec(t.lesson)!;
    const authored = generateTeachingSegment(spec, { segmentId: segment.segmentId })!;
    expect(teachingSegmentAnswerTokens(authored).some((token) => scored.has(token))).toBe(true);
    expect(JSON.stringify(segment)).not.toBe(JSON.stringify(authored));
    expect(authored.model.kind).toBe(segment.model.kind);
  });

  it("the parallel number line keeps the relationship and changes the unit", () => {
    const t = template("nova.fractions-number-line.v1");
    const segment = composeLesson({ template: t, adaptation: adaptationFor("nova"), mode: "lesson" }).lesson.steps.find((step) => step.teaching)!.teaching!;
    const model = segment.model as unknown as { beats: { state: { partitions: number; start: number; end: number } }[] };
    // The lesson scores fourths; the model counts hops on a line cut into a different number of equal parts.
    expect(model.beats.every((beat) => beat.state.start === 0 && beat.state.end === 1)).toBe(true);
    const partitions = model.beats.map((beat) => beat.state.partitions);
    expect(partitions).toContain(6);
    expect(partitions).not.toContain(4);
  });

  it("right angles: the 90° benchmark stays in the demonstration, the task becomes a picture transfer", () => {
    const t = template("nova.right-angles.v1");
    const segment = composeLesson({ template: t, adaptation: adaptationFor("nova"), mode: "lesson" }).lesson.steps.find((step) => step.teaching)!.teaching!;
    const model = segment.model as unknown as {
      beats: { id: string; caption: string; state: { degrees: number } }[];
      guided: { prompt: string; correct: number; choices: { label: string; state: { degrees: number; showMeasure: boolean; rightMark: boolean } }[] };
    };
    // The fixed fact is still taught.
    expect(model.beats.find((beat) => beat.id === "right-angle")).toMatchObject({ caption: expect.stringContaining("90°"), state: { degrees: 90 } });
    // The task cannot be answered by repeating the number: no measures, no right-angle mark.
    expect(model.guided.choices.map((choice) => choice.label)).toEqual(["Picture A", "Picture B", "Picture C"]);
    expect(model.guided.choices.every((choice) => choice.state.showMeasure === false && choice.state.rightMark === false)).toBe(true);
    expect(model.guided.choices[model.guided.correct]!.state.degrees).toBe(90);
    expect(model.guided.choices.filter((choice) => choice.state.degrees === 90)).toHaveLength(1);
  });

  it("a spec with nothing to avoid is generated exactly as before", () => {
    for (const [id] of novaCases) {
      const spec = deriveTeachingSpec(template(id).lesson)!;
      const plain = generateTeachingSegment(spec, { segmentId: "no-avoid" })!;
      expect(plain).toEqual(generateTeachingSegment({ ...spec, variant: 0 } as typeof spec, { segmentId: "no-avoid" }));
      if (spec.kind === "angle") {
        const guided = (plain.model as unknown as { guided: { prompt: string } }).guided;
        expect(guided.prompt).toBe("Which angle measures 90°?");
      }
    }
  });

  it("Nova still refuses when every parallel shows a scored answer", () => {
    const spec = deriveTeachingSpec(template("nova.balance-equations.v1").lesson)!;
    const everySmallNumber = new Set(Array.from({ length: 60 }, (_, value) => String(value)));
    expect(generateTeachingSegment(spec, { segmentId: "all-collide", avoid: everySmallNumber })).toBeNull();
  });

  it("Cadence: a pad pattern is one sequence answer, not its scene type or pad positions", () => {
    const t = template("cadence.eight-count-beat.v1");
    const tokens = cadenceScoredAnswerTokens(t.lesson);
    for (const notAnAnswer of ["echo", "0", "1"]) expect(tokens.has(notAnAnswer), notAnAnswer).toBe(false);
    expect(tokens.has("0 1 0 1")).toBe(true);
    // Real scored answers are still collected.
    for (const answer of ["5", "counts 1 and 3", "8 counts"]) expect(tokens.has(answer), answer).toBe(true);
    expect(outcome(t.id)).toMatchObject({ status: "attached", domain: "music", kind: "motif_workshop" });
  });

  it("Cadence: a lesson that scores a count of four gets a pulse example with no four in it", () => {
    const t = template("cadence.all-tutors.v1");
    expect(cadenceScoredAnswerTokens(t.lesson).has("4")).toBe(true);
    const c = composeLesson({ template: t, adaptation: adaptationFor("cadence"), mode: "lesson" });
    expect(c.teachingAttachment).toMatchObject({ status: "attached", kind: "pulse_grid" });
    const model = c.lesson.steps.find((step) => step.teaching)!.teaching!.model as unknown as {
      beats: { state: { beatsPerBar: number; bars: number; derived: { totalBeats: number; strongBeats: number[] } } }[];
      guided: { state: { derived: { totalBeats: number } } };
      misconception: { fresh: { state: { derived: { totalBeats: number; strongBeats: number[] } } } };
    };
    const totals = [...model.beats.map((beat) => beat.state.derived.totalBeats), model.guided.state.derived.totalBeats, model.misconception.fresh.state.derived.totalBeats];
    expect(totals).not.toContain(4);
    expect(model.misconception.fresh.state.derived.strongBeats).not.toContain(4);
    // Same counting, three different grids.
    expect(new Set(totals).size).toBe(3);
    // The authored four-beat demonstration is unchanged where nothing collides.
    const row = resolveCadenceTopic(["ncas.music.k2.perform.steady_beat"])!;
    const plain = generateCadenceSegment(row, { segmentId: "plain" })!.model as unknown as { beats: { state: { beatsPerBar: number } }[] };
    expect(plain.beats[0]!.state.beatsPerBar).toBe(4);
  });

  it("Cadence still refuses when every variant shows a scored answer", () => {
    const row = resolveCadenceTopic(["ncas.music.k2.perform.steady_beat"])!;
    const everything = new Set([...Array.from({ length: 40 }, (_, value) => String(value)), ...Array.from({ length: 40 }, (_, value) => `${value} beats`)]);
    expect(generateCadenceSegment(row, { segmentId: "all-collide", avoid: everything })).toBeNull();
  });

  it("Atlas: several counted things are answers with their nouns; one quantity is still its number", () => {
    const t = template("atlas.continents-and-oceans.v1");
    const tokens = atlasScoredAnswerTokens(t.lesson);
    expect(tokens.has("7continentsand5oceans")).toBe(true);
    expect(tokens.has("7continents")).toBe(true);
    expect(tokens.has("5oceans")).toBe(true);
    expect(tokens.has("7")).toBe(false);
    expect(tokens.has("5")).toBe(false);
    for (const place of ["thepacific", "africa", "asia", "theatlantic"]) expect(tokens.has(place), place).toBe(true);
    expect(outcome(t.id)).toMatchObject({ status: "attached", domain: "geography", kind: "atlas_data_layers" });
    // A single quantity keeps its bare number.
    const single: Lesson = { ...t.lesson, steps: [{ id: "q", stage: "practice", kind: "mcq", prompt: "Area?", hints: [], choices: [{ t: "12 square units", correct: true }, { t: "10 square units" }] }] };
    expect(atlasScoredAnswerTokens(single).has("12")).toBe(true);
  });

  it("Atlas still withholds a model that names a scored place", () => {
    const t = template("atlas.continents-and-oceans.v1");
    const ctx = teachingAttachContextFor(t, null);
    const served = attachTeachingSegmentsWithOutcome(t.lesson, ctx);
    const model = served.lesson.steps.find((step) => step.teaching)!.teaching!.model as unknown as { guided: { prompt: string } };
    const shownWord = model.guided.prompt.split(/\s+/).find((word) => /^[A-Za-z]{6,}$/.test(word))!;
    const leaking: Lesson = { ...t.lesson, steps: t.lesson.steps.map((step) => (step.id === "a6" ? { ...step, choices: [{ t: shownWord, correct: true }, { t: "Elsewhere" }] } : step)) };
    const again = attachTeachingSegmentsWithOutcome(leaking, ctx);
    const after = again.lesson.steps.find((step) => step.teaching)?.teaching as unknown as { model: { beats: unknown; guided: unknown } } | undefined;
    if (after) expect(JSON.stringify({ beats: after.model.beats, guided: after.model.guided }).toLowerCase()).not.toContain(shownWord.toLowerCase());
    else expect(again.outcome).toMatchObject({ status: "not_attached", reason: "answer_collision" });
  });

  it("Lingua: the cat lesson is served the no-cat parallel", () => {
    const o = outcome("lingua.cat-drinks-milk.v1");
    expect(o).toMatchObject({ status: "attached", reason: "attached_bound_skill", domain: "world_languages", kind: "lingua_lexical_map" });
  });
});
