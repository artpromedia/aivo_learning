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
  revalidateTeachingAttachment,
  scoredAnswerTokens,
} from "../src/teaching-generators.js";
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
    // Vigor's PreK movement pathway collides with this lesson's scored steps.
    // As a bridge serve it gets no studio; it does not fall back to the K
    // balance model and call it the bridge's.
    const bridge = outcome("vigor.all-tutors.v1", { skillId: "prek.pe-health.move-safely", role: "bridge" });
    expect(bridge).toMatchObject({ status: "not_attached", reason: "answer_collision", kind: null, modelSkillId: null });
    // The same skill bound as a target may open on the template's other
    // declared skill, and the outcome says so.
    expect(outcome("vigor.all-tutors.v1", { skillId: "prek.pe-health.move-safely", role: "target" })).toMatchObject({
      status: "attached", reason: "attached_declared_alternate", modelSource: "declared_alternate", modelSkillId: "shape.k2.s1.balance", kind: "balance_base",
    });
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
    const t = template("nova.fractions-number-line.v1");
    expect(outcome(t.id)).toMatchObject({ status: "not_attached", reason: "answer_collision", path: null, kind: null });
    // The guard is what withheld it: the same template without scored steps attaches.
    const probe = attachTeachingSegmentsWithOutcome(unscored(t.lesson), { tutorSlug: "nova", templateId: t.id, skillCode: t.skillCode, graphSkillIds: t.graphSkillIds });
    expect(probe.outcome).toMatchObject({ status: "attached", kind: "number_line" });
    // And the served lesson is untouched: no model that shows a scored answer.
    const served = composeLesson({ template: t, adaptation: adaptationFor("nova"), mode: "lesson" }).lesson;
    expect(served.steps.some((step) => step.teaching)).toBe(false);
    expect(scoredAnswerTokens(t.lesson).size).toBeGreaterThan(0);
  });

  it("separates an unmapped skill, a lesson with no teach step and a tutor with no studio", () => {
    const t = template("compass.plan-a-big-task.v1");
    const unmapped = attachTeachingSegmentsWithOutcome(t.lesson, { tutorSlug: "compass", templateId: t.id, graphSkillIds: ["executive-function.99.not-a-skill"] });
    expect(unmapped.outcome).toMatchObject({ status: "not_attached", reason: "mapping_missing" });
    expect(unmapped.lesson).toBe(t.lesson);
    const noTeach = attachTeachingSegmentsWithOutcome(HOMEWORK_TEMPLATE.lesson, { tutorSlug: "compass", templateId: HOMEWORK_TEMPLATE.id, graphSkillIds: ["executive-function.4.working-memory"] });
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
    expect(rows).toHaveLength(60);
    const refused = rows.filter((o) => o.status === "not_attached");
    // The remaining omissions at this revision are all answer collisions
    // with a real scored answer: content the guard correctly withholds
    // until a parallel example exists. Shrinking this list is content work;
    // a template may only leave it by attaching.
    expect(refused.map((o) => `${o.templateId}:${o.reason}`).sort()).toEqual([
      "atlas.continents-and-oceans.v1:answer_collision",
      "cadence.all-tutors.v1:answer_collision",
      "cadence.eight-count-beat.v1:answer_collision",
      "lingua.cat-drinks-milk.v1:answer_collision",
      "nova.balance-equations.v1:answer_collision",
      "nova.coordinate-plane.v1:answer_collision",
      "nova.fractions-number-line.v1:answer_collision",
      "nova.linear-functions.v1:answer_collision",
      "nova.right-angles.v1:answer_collision",
    ]);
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
    expect(checked).toBe(47);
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
