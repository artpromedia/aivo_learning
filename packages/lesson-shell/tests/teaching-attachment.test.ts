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
import { composeLesson } from "../src/compose.js";
import { selectLesson, boundSkillIdFor } from "../src/select.js";
import {
  attachTeachingSegmentsWithOutcome,
  canonicalTeachingSkillId,
  scoredAnswerTokens,
} from "../src/teaching-generators.js";
import { resolveChronoTopic } from "../src/teaching/domains/chrono-topic-map.js";
import { resolveLinguaTopic } from "../src/teaching/domains/lingua-topic-map.js";
import { getAllTemplates, getTemplateById, HOMEWORK_TEMPLATE } from "../src/templates/index.js";
import type { Lesson, LessonTemplate, TutorAdaptationProfile } from "../src/types.js";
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
    // With the bound skill resolved on its own, the model resolves. (Checked
    // on the unscored lesson: the authored one still collides, see below.)
    const { outcome: o } = attachTeachingSegmentsWithOutcome(unscored(t.lesson), {
      tutorSlug: "chrono", templateId: t.id, skillCode: t.teachingSkillHint ?? t.skillCode, graphSkillIds: t.graphSkillIds,
    });
    expect(o).toMatchObject({ status: "attached", reason: "attached_bound_skill", domain: "social_studies", kind: "chrono-timeline", modelSkillId: "c3.k2.D2.His.1" });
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
    // Mapped now; what still withholds this one is the answer guard.
    expect(outcome("compass.study-plan-builder.v1")).toMatchObject({ status: "not_attached", reason: "answer_collision" });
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
    // The remaining omissions at this revision are all answer collisions:
    // content the guard correctly withholds until a parallel example exists.
    expect(refused.map((o) => `${o.templateId}:${o.reason}`).sort()).toEqual([
      "atlas.continents-and-oceans.v1:answer_collision",
      "cadence.all-tutors.v1:answer_collision",
      "cadence.eight-count-beat.v1:answer_collision",
      "chrono.all-tutors.v1:answer_collision",
      "chrono.life-long-ago-vs-today.v1:answer_collision",
      "chrono.stage-handoff.v1:answer_collision",
      "compass.study-plan-builder.v1:answer_collision",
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
