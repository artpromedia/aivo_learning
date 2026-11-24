/**
 * studio-practice/v1: one compiled, unscored practice lesson per teaching
 * studio kind that no authored lesson reaches.
 *
 * These lessons are not in the authored registry, so the registry's own
 * audits do not see them. The same invariants are applied here, plus the
 * ones that make them safe to add: nothing in them is graded, they record
 * no skill-graph evidence, they are reached only by objective behind their
 * rollout gate, and they never displace an authored lesson.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { SERVING_GRAPHS, normalizeCurriculumSkillId } from "@aivo/skill-graphs";
import { ALL_TUTOR_KEYS, type TutorKey } from "@aivo/billing-entitlements";
import { describe, expect, it } from "vitest";
import { composeLesson, teachingAttachContextFor } from "../src/compose.js";
import { applyAnswer, initShellState } from "../src/machine.js";
import { getTutorShell } from "../src/registry.js";
import { scoreAnswer } from "../src/score.js";
import { selectLesson, selectStudioPracticeForEmptyGrade, studioPracticeTemplatesForGrade, type SelectionObjective } from "../src/select.js";
import {
  STUDIO_PRACTICE_VERSION,
  compileStudioPracticeSet,
  compileStudioPracticeTemplate,
  getAllStudioPracticeTemplates,
  getStudioPracticeTemplateById,
  getStudioPracticeTemplates,
  pinnedStudioSegmentId,
  studioPracticeFrameCopy,
  studioPracticeLessonsCopy,
  studioPracticePinnedLessonsCopy,
  studioPracticeTemplateId,
} from "../src/studio-practice.js";
import { MATH_TOPIC_MAP, resolveMathTopic, topicTeachingSpec } from "../src/math-topic-map.js";
import { NOVA_PROPOSED_TOPICS, proposedTopicTeachingSpec } from "../src/nova-topic-crosswalk.js";
import { servedContentPin } from "../src/served-content-pin.js";
import { generateTeachingSegment, revalidateTeachingAttachment } from "../src/teaching-generators.js";
import { TEACHING_STUDIOS, teachingSegmentSchema } from "../src/teaching-segment.js";
import { getAllTemplates, getTemplateById, getTemplatesForTutor } from "../src/templates/index.js";
import { STUDIO_PRACTICE_MANIFEST } from "../src/templates/studio-practice-manifest.js";
import { DIFFICULTY_BANDS, LESSON_STAGES, isScoredKind, lessonSchema, type LessonTemplate, type TutorAdaptationProfile } from "../src/types.js";

const FORBIDDEN_LEARNER_COPY =
  /\b(iep|diagnos|adhd|autis|dyslex|disabilit|deficit|percentile|functioning level|low.verbal|non.verbal|pre.symbolic|remedial|below grade)\b/i;
const GRADE_WORDS = /\b(grade|kindergarten|pre-?k)\b/i;

function adaptationFor(tutorSlug: string, difficultyBand: TutorAdaptationProfile["difficultyBand"] = "on_grade"): TutorAdaptationProfile {
  return {
    learnerTenantId: "t", tutorSlug: tutorSlug as TutorKey, subject: "x", gradeLevel: null, targetGradeLevel: null,
    currentAbilityLevel: difficultyBand, difficultyBand, masteryBySkill: {}, confidenceBySkill: {}, strengths: [], needs: [],
    accommodations: [], preferredScaffolds: [], pacing: "moderate", renderProfile: {} as TutorAdaptationProfile["renderProfile"],
    provenance: { model: { name: "t", version: "1" }, brainStateVersion: null, baselineAssessmentId: null, baselineCompletedAt: null, informantAssessments: [] },
  };
}
const skill = (id: string) => ({ id, title: id, gradeBand: "K", standardCode: null });
const target = (id: string, bridges: string[] = []): SelectionObjective => ({ targetStatus: "validated", targetSkill: skill(id), bridgeSkills: bridges.map(skill) });
/**
 * The two rows whose studio is pinned in the lesson (2026-11-14, the owner's
 * instruction to build skill maps for Nova's logic_graph and finance_ledger,
 * which are the topic-map kind of no serving skill). Enumerated here so the
 * strict bound-skill assertions below stay exactly as strict for every other
 * row, and these two get their own equally strict ones.
 */
const PINNED = [
  {
    tutor: "nova", kind: "finance_ledger", skillId: "ccss-math.7.RP.A.3", topicKind: "ratio_table", source: "NOVA_PROPOSED_TOPICS M20:discount_tax", proposedId: "M20:discount_tax",
    spec: { kind: "finance_ledger", focus: "discount_tax", priceCents: 4000, discountBasisPoints: 2500, taxBasisPoints: 800 }, values: [4000, 2500, 800],
  },
  {
    tutor: "nova", kind: "logic_graph", skillId: "ccss-math.HSF.BF.A.2", topicKind: "pattern", source: "NOVA_PROPOSED_TOPICS M19:recursion_trace", proposedId: "M19:recursion_trace",
    spec: { kind: "logic_graph", focus: "recursion_trace", a1: 3, add: 4, n: 5 }, values: [3, 4, 5],
  },
] as const;
const isPinned = (template: LessonTemplate) => PINNED.some((row) => studioPracticeTemplateId(row) === template.id);
const learnerCopy = (template: LessonTemplate): string[] => {
  const lesson = template.lesson;
  return [
    lesson.title, lesson.objective, lesson.why, lesson.byEnd, lesson.nextUp, ...lesson.already,
    ...lesson.steps.flatMap((s) => [s.prompt, s.simplePrompt ?? "", s.title ?? "", s.brainWhy ?? "", s.readAloud ?? "", s.feedbackRight ?? "", ...s.hints, ...(s.chunks ?? []), ...(s.choices ?? []).map((c) => c.t)]),
  ];
};

describe("the manifest", () => {
  const seedSkills = new Map(SERVING_GRAPHS.flatMap((graph) => graph.skills.map((s) => [s.id, s] as const)));
  const checklist = JSON.parse(readFileSync(resolve(__dirname, "../../../docs/teaching-studios/studio-kind-checklist.json"), "utf8")) as { rows: { tutor: string; model_kind: string }[] };

  it("has one row per studio kind, and every row is a kind the clients implement", () => {
    expect(STUDIO_PRACTICE_MANIFEST).toHaveLength(128);
    const keys = STUDIO_PRACTICE_MANIFEST.map((entry) => `${entry.tutor}:${entry.kind}`);
    expect(new Set(keys).size).toBe(keys.length);
    const registered = new Set(checklist.rows.map((row) => `${row.tutor}:${row.model_kind}`));
    expect(keys.filter((key) => !registered.has(key))).toEqual([]);
    expect(new Set(STUDIO_PRACTICE_MANIFEST.map((entry) => entry.tutor)).size).toBe(14);
  });

  it("names a skill of a serving graph, in that graph's spelling, with the graph's own title and learner statement", () => {
    for (const entry of STUDIO_PRACTICE_MANIFEST) {
      const seed = seedSkills.get(entry.skillId);
      expect(seed, `${entry.tutor}/${entry.kind}: ${entry.skillId} is not a serving skill`).toBeTruthy();
      expect(entry.title, entry.skillId).toBe(seed!.title);
      expect(entry.description, entry.skillId).toBe(seed!.description);
      expect(entry.gradeBand, entry.skillId).toBe(String(seed!.gradeBand));
    }
  });

  it("never names a skill an authored lesson already declares", () => {
    const declared = new Set(getAllTemplates().flatMap((t) => t.graphSkillIds ?? []).map(normalizeCurriculumSkillId));
    for (const entry of STUDIO_PRACTICE_MANIFEST) expect(declared.has(normalizeCurriculumSkillId(entry.skillId)), entry.skillId).toBe(false);
  });
});

describe("every compiled practice lesson", () => {
  const templates = getAllStudioPracticeTemplates();

  it("is a valid six-stage lesson that opens with a welcome", () => {
    expect(templates).toHaveLength(128);
    for (const template of templates) {
      const parsed = lessonSchema.safeParse(template.lesson);
      expect(parsed.success, `${template.id}: ${parsed.success ? "" : JSON.stringify(parsed.error.issues)}`).toBe(true);
      const stages = template.lesson.steps.map((s) => s.stage);
      for (const stage of LESSON_STAGES) expect(stages, `${template.id} missing ${stage}`).toContain(stage);
      const order = stages.map((s) => LESSON_STAGES.indexOf(s));
      for (let i = 1; i < order.length; i++) expect(order[i], template.id).toBeGreaterThanOrEqual(order[i - 1]!);
      expect(template.lesson.steps[0]!.kind).toBe("welcome");
      const ids = template.lesson.steps.map((s) => s.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it("grades nothing: the one ladder step is a self-report that accepts every choice and moves no mastery", () => {
    for (const template of templates) {
      const ladder = template.lesson.steps.filter((s) => isScoredKind(s.kind));
      expect(ladder.map((s) => `${s.stage}/${s.kind}`), template.id).toEqual(["reflect/exit"]);
      const exit = ladder[0]!;
      expect(exit.masteryDelta).toBe(0);
      expect(exit.choices!.length).toBeGreaterThan(1);
      // C16: the exit holds no key at all (every choice was keyed correct
      // before, which recorded a preference as a correct answer).
      expect(exit.choices!.some((choice) => choice.correct !== undefined), template.id).toBe(false);
      // Whichever chip the learner taps, it is accepted.
      const shell = getTutorShell(template.tutorSlug)!;
      exit.choices!.forEach((_, choiceIndex) => {
        const outcome = scoreAnswer({ step: exit, shell, answer: { choiceIndex }, priorAttempts: 0, hintsUsed: 0 });
        // Never "correct", "incorrect" or "support": the chip is taken as given, with no verdict and no star.
        expect(outcome.result, `${template.id} choice ${choiceIndex}`).toBe("accepted");
        expect(outcome.masteryDelta, `${template.id} choice ${choiceIndex}`).toBe(0);
        expect(outcome.starsDelta, `${template.id} choice ${choiceIndex}`).toBe(0);
        expect(outcome.advance).toBe(true);
      });
      // No other step carries a key, an expected value or a mastery weight.
      for (const step of template.lesson.steps.filter((s) => s !== exit)) {
        expect((step.choices ?? []).some((choice) => choice.correct), `${template.id}/${step.id}`).toBe(false);
        expect(step.answer, `${template.id}/${step.id}`).toBeUndefined();
        expect(step.scene, `${template.id}/${step.id}`).toBeUndefined();
        expect(step.masteryDelta ?? 0, `${template.id}/${step.id}`).toBe(0);
      }
    }
  });

  it("walks to the end on any answers, and the whole lesson moves mastery by nothing", () => {
    const T0 = new Date("2026-11-11T12:00:00Z");
    for (const template of templates) {
      const shell = getTutorShell(template.tutorSlug)!;
      const lesson = composeLesson({ template, adaptation: adaptationFor(template.tutorSlug), mode: "lesson", objective: { skillId: template.graphSkillIds![0]!, role: "target" } }).lesson;
      let state = initShellState({ now: T0, mode: "lesson", masteryStart: 40 });
      let total = 0;
      let completed = false;
      for (const step of lesson.steps) {
        // The LAST chip every time: nothing here depends on picking a "right" one.
        const answer = step.choices?.length ? { choiceIndex: step.choices.length - 1 } : { acknowledged: true };
        const outcome = scoreAnswer({ step, shell, answer, priorAttempts: 0, hintsUsed: 0 });
        expect(outcome.advance, `${template.id}/${step.id}`).toBe(true);
        expect(outcome.result, `${template.id}/${step.id}`).not.toBe("incorrect");
        total += outcome.masteryDelta;
        const applied = applyAnswer({
          state, lesson, step, clientEventId: `sp-${step.id}`, now: T0,
          outcome: { result: outcome.result, masteryDelta: outcome.masteryDelta, starsDelta: outcome.starsDelta, advance: outcome.advance },
          response: answer, hintsUsedThisStep: 0, skillCode: template.skillCode,
        });
        state = applied.state;
        completed = applied.completedLesson;
      }
      expect(total, template.id).toBe(0);
      expect(completed, template.id).toBe(true);
    }
  });

  it("is practice only: bound to its skill for selection, never a source of skill-graph evidence", () => {
    for (const entry of STUDIO_PRACTICE_MANIFEST) {
      const template = compileStudioPracticeTemplate(entry);
      expect(template).toMatchObject({
        id: studioPracticeTemplateId(entry), tutorSlug: entry.tutor, version: STUDIO_PRACTICE_VERSION,
        evidenceRole: "practice_only", graphSkillIds: [entry.skillId], skillCode: `SP.${entry.kind}`,
        studioPractice: { kind: entry.kind, version: STUDIO_PRACTICE_VERSION },
      });
      expect(template.lesson.title).toBe(entry.title);
      // It claims no prior knowledge.
      expect(template.lesson.already).toEqual([]);
    }
  });

  it("keeps learner copy free of clinical labels and grade words", () => {
    for (const template of templates) {
      for (const text of learnerCopy(template)) {
        expect(FORBIDDEN_LEARNER_COPY.test(text), `${template.id}: "${text}"`).toBe(false);
        expect(GRADE_WORDS.test(text), `${template.id}: "${text}"`).toBe(false);
      }
    }
  });

  it("mounts the intended studio for its bound skill, owned by its tutor", () => {
    const bound = templates.filter((template) => !isPinned(template));
    expect(bound).toHaveLength(126);
    for (const template of bound) {
      const skillId = template.graphSkillIds![0]!;
      const { lesson, teachingAttachment } = composeLesson({ template, adaptation: adaptationFor(template.tutorSlug), mode: "lesson", objective: { skillId, role: "target" } });
      expect(teachingAttachment, template.id).toMatchObject({
        status: "attached", reason: "attached_bound_skill", path: "segment", stepId: "sp-model",
        kind: template.studioPractice!.kind, boundSkillId: skillId, modelSkillId: skillId, modelSource: "bound",
      });
      const segment = lesson.steps.find((step) => step.id === "sp-model")!.teaching!;
      expect(TEACHING_STUDIOS[segment.domain].tutor, template.id).toBe(template.tutorSlug);
      // The step still carries authored copy for a client that cannot mount the studio.
      expect(lesson.steps.find((step) => step.id === "sp-model")!.chunks!.length).toBeGreaterThanOrEqual(3);
    }
  });

  it("is deterministic", () => {
    for (const entry of STUDIO_PRACTICE_MANIFEST.slice(0, 20)) expect(compileStudioPracticeTemplate(entry)).toEqual(compileStudioPracticeTemplate(entry));
  });
});

describe("the two pinned-studio lessons (nova finance_ledger and logic_graph)", () => {
  const rowFor = (pinned: (typeof PINNED)[number]) => STUDIO_PRACTICE_MANIFEST.find((entry) => entry.tutor === pinned.tutor && entry.kind === pinned.kind)!;
  const composeFor = (template: LessonTemplate, skillId: string) =>
    composeLesson({ template, adaptation: adaptationFor(template.tutorSlug), mode: "lesson", objective: { skillId, role: "target" } });

  it("are exactly the enumerated rows, each bound to an existing reviewed Nova skill with the spec of its named source", () => {
    expect(STUDIO_PRACTICE_MANIFEST.filter((entry) => entry.pinnedStudio).map((entry) => `${entry.tutor}:${entry.kind}:${entry.skillId}`)).toEqual(
      PINNED.map((row) => `${row.tutor}:${row.kind}:${row.skillId}`),
    );
    const graphs = new Map(SERVING_GRAPHS.flatMap((graph) => graph.skills.map((s) => [s.id, graph] as const)));
    for (const pinned of PINNED) {
      const row = rowFor(pinned);
      expect(row.pinnedStudio!.source).toBe(pinned.source);
      expect(row.pinnedStudio!.spec).toEqual(pinned.spec);
      // The values are the named proposed topic's, copied as literals.
      const proposed = NOVA_PROPOSED_TOPICS.find((topic) => topic.id === pinned.proposedId)!;
      expect(proposed.kind).toBe(pinned.kind);
      expect(row.pinnedStudio!.spec).toEqual(proposedTopicTeachingSpec(proposed));
      // A skill of a reviewed serving graph.
      expect(graphs.get(pinned.skillId)?.status, pinned.skillId).toBe("reviewed");
    }
  });

  it("compile the studio into the model step: valid, owned by Nova, of the row's kind, with the spec's values", () => {
    for (const pinned of PINNED) {
      const template = compileStudioPracticeTemplate(rowFor(pinned));
      const step = template.lesson.steps.find((s) => s.id === "sp-model")!;
      const parsed = teachingSegmentSchema.safeParse(step.teaching);
      expect(parsed.success, template.id).toBe(true);
      const segment = parsed.success ? parsed.data : null!;
      expect(TEACHING_STUDIOS[segment.domain].tutor).toBe("nova");
      expect(segment.segmentId).toBe(pinnedStudioSegmentId(pinned));
      expect(segment.model.kind).toBe(pinned.kind);
      expect((segment.model as { construct?: string }).construct).toBe(pinned.spec.focus);
      const state = (segment.model as { beats: { state: Record<string, { values?: number[] }> }[] }).beats[0]!.state;
      const values = (state.finance ?? state.logic)!.values;
      expect(values).toEqual(pinned.values);
      // Exactly the segment the generator gives for the spec, with the lesson's scored answers avoided.
      // C16: the lesson holds no scored answer now (the closing preference is unkeyed), so nothing is avoided…
      expect(step.teaching).toEqual(generateTeachingSegment(pinned.spec, { segmentId: pinnedStudioSegmentId(pinned), avoid: new Set() }));
      // …and the segment is the one the three formerly keyed chips gave: the pinned studio is unchanged.
      expect(step.teaching).toEqual(generateTeachingSegment(pinned.spec, { segmentId: pinnedStudioSegmentId(pinned), avoid: new Set(["another one like this", "something a bit harder", "a slower walk-through"]) }));
      // The frame copy carries no studio: only the pinned rows do, and only on their model step.
      expect(template.lesson.steps.filter((s) => s.teaching).map((s) => s.id)).toEqual(["sp-model"]);
      expect(JSON.stringify(studioPracticeFrameCopy())).not.toContain("teaching");
    }
  });

  it("mount their intended kind through the authored-segment path, never through the skill's topic row", () => {
    for (const pinned of PINNED) {
      const template = compileStudioPracticeTemplate(rowFor(pinned));
      const { lesson, teachingAttachment } = composeFor(template, pinned.skillId);
      expect(teachingAttachment, template.id).toMatchObject({
        status: "attached", reason: "authored_step_model", path: "segment", stepId: "sp-model", domain: "math",
        kind: pinned.kind, boundSkillId: pinned.skillId, modelSkillId: null, modelSource: "authored",
      });
      expect(teachingAttachment.kind).toBe(template.studioPractice!.kind);
      const segment = lesson.steps.find((step) => step.id === "sp-model")!.teaching!;
      expect(TEACHING_STUDIOS[segment.domain].tutor).toBe("nova");
      expect(segment.model.kind).toBe(pinned.kind);
      expect(lesson.steps.find((step) => step.id === "sp-model")!.chunks!.length).toBeGreaterThanOrEqual(3);
    }
  });

  it("keep their studio through the server's final answer re-check, and the served-content pin is stable", () => {
    for (const pinned of PINNED) {
      const template = compileStudioPracticeTemplate(rowFor(pinned));
      const composed = composeFor(template, pinned.skillId);
      // A practice lesson binds no bank item, so there are no server-held answers; even with one the authored studio is returned untouched.
      for (const serverHeldAnswers of [[], ["$32.40", "19"]]) {
        const recheck = revalidateTeachingAttachment({
          lesson: composed.lesson, ctx: teachingAttachContextFor(template, { skillId: pinned.skillId, role: "target" }), prior: composed.teachingAttachment, serverHeldAnswers,
        });
        expect(recheck.changed).toBe(false);
        expect(recheck.outcome).toEqual(composed.teachingAttachment);
        expect(recheck.lesson).toEqual(composed.lesson);
      }
      const pin = (lesson: typeof composed.lesson) => servedContentPin({ lesson, templateId: template.id, lessonVersion: composed.lessonVersion, teachingAttachment: composed.teachingAttachment });
      expect(pin(composed.lesson)).toEqual(pin(composeFor(template, pinned.skillId).lesson));
      expect(pin(composed.lesson).teaching).toMatchObject({ path: "segment", domain: "math", kind: pinned.kind, modelSkillId: null, modelSource: "authored" });
      expect(pin(composed.lesson).teachingDigest).toEqual(expect.any(String));
    }
  });

  it("leave the topic-map kind of both skills unchanged outside these lessons", () => {
    expect(MATH_TOPIC_MAP.some((row) => (row.kind as string) === "finance_ledger" || (row.kind as string) === "logic_graph")).toBe(false);
    for (const pinned of PINNED) {
      const topic = resolveMathTopic([pinned.skillId]);
      expect(topic?.kind, pinned.skillId).toBe(pinned.topicKind);
      expect(topicTeachingSpec(topic!)?.kind).toBe(pinned.topicKind);
      // The same row without its pin mounts the skill's own topic-map studio, by the bound-skill path.
      const { pinnedStudio: _pin, ...unpinned } = rowFor(pinned);
      const { teachingAttachment } = composeFor(compileStudioPracticeTemplate(unpinned), pinned.skillId);
      expect(teachingAttachment).toMatchObject({ status: "attached", reason: "attached_bound_skill", kind: pinned.topicKind, modelSkillId: pinned.skillId, modelSource: "bound" });
    }
    // And the 24 bound-skill Nova practice lessons are untouched by the pins.
    const bound = getStudioPracticeTemplates("nova").filter((template) => !isPinned(template));
    expect(bound).toHaveLength(24);
    for (const template of bound) expect(template.lesson.steps.some((step) => step.teaching), template.id).toBe(false);
  });

  it("are unscored practice: practice_only, a self-report exit that moves nothing, no skill-graph evidence", () => {
    for (const pinned of PINNED) {
      const template = compileStudioPracticeTemplate(rowFor(pinned));
      expect(template).toMatchObject({ evidenceRole: "practice_only", graphSkillIds: [pinned.skillId], skillCode: `SP.${pinned.kind}` });
      // The completion folds under SP.<kind>, never under the graph skill.
      expect(template.skillCode).not.toBe(pinned.skillId);
      const ladder = template.lesson.steps.filter((step) => isScoredKind(step.kind));
      expect(ladder.map((step) => step.id)).toEqual(["sp-reflect"]);
      expect(ladder[0]!.masteryDelta).toBe(0);
      // C16: the closing preference holds no key (it was keyed correct on every choice before).
      expect(ladder[0]!.choices!.some((choice) => choice.correct !== undefined)).toBe(false);
      for (const step of template.lesson.steps) expect(step.masteryDelta ?? 0, `${template.id}/${step.id}`).toBe(0);
    }
  });

  describe("fallback: a pinned studio that cannot be served is never served as some other studio", () => {
    const finance = STUDIO_PRACTICE_MANIFEST.find((entry) => entry.kind === "finance_ledger")!;
    const broken = [
      { ...finance, pinnedStudio: { spec: { kind: "logic_graph", focus: "recursion_trace", a1: 3, add: 4, n: 5 }, source: "planted: wrong kind" } },
      { ...finance, pinnedStudio: { spec: { kind: "finance_ledger", focus: "not_a_focus" }, source: "planted: no generator" } },
    ] as typeof STUDIO_PRACTICE_MANIFEST[number][];

    it("compiling the row refuses, and the set leaves it out while every other row compiles", () => {
      for (const entry of broken) expect(() => compileStudioPracticeTemplate(entry), entry.pinnedStudio!.source).toThrow(/studio practice nova\/finance_ledger/);
      const others = STUDIO_PRACTICE_MANIFEST.filter((entry) => entry !== finance);
      const set = compileStudioPracticeSet([...others, broken[1]!]);
      expect(set.refused.map((r) => r.entry)).toEqual([broken[1]]);
      expect(set.byTutor.get("nova")!.some((template) => template.id === studioPracticeTemplateId(finance))).toBe(false);
      expect([...set.byTutor.values()].flat()).toHaveLength(127);
      // The committed manifest compiles completely.
      expect(compileStudioPracticeSet(STUDIO_PRACTICE_MANIFEST).refused).toEqual([]);
    });

    it("selection: with the gate off, or once the lesson was just done, the learner gets Nova's authored rotation", () => {
      for (const pinned of PINNED) {
        const id = studioPracticeTemplateId(pinned);
        const nova = (extra: Partial<Parameters<typeof selectLesson>[0]>) => selectLesson({ tutorSlug: "nova", adaptation: adaptationFor("nova"), mode: "lesson", objective: target(pinned.skillId), ...extra })!;
        expect(nova({ studioPractice: true }).template.id).toBe(id);
        for (const fallback of [nova({}), nova({ studioPractice: false }), nova({ studioPractice: true, recentTemplateIds: [id] })]) {
          expect(fallback.template.studioPractice, pinned.kind).toBeUndefined();
          expect(fallback.template.tutorSlug).toBe("nova");
          expect(fallback.context.objectiveBinding).toBe("unbound");
        }
      }
    });
  });
});

describe("where the practice lessons live", () => {
  it("is outside the authored registry and every tutor's rotation", () => {
    const authored = new Set(getAllTemplates().map((t) => t.id));
    for (const template of getAllStudioPracticeTemplates()) expect(authored.has(template.id), template.id).toBe(false);
    for (const tutor of ALL_TUTOR_KEYS) {
      expect(getTemplatesForTutor(tutor).some((t) => t.studioPractice), tutor).toBe(false);
    }
    expect(getAllTemplates().filter((t) => t.tutorSlug !== "homework")).toHaveLength(61);
  });

  it("still resolves by id, for a stored session that names it", () => {
    const template = getAllStudioPracticeTemplates()[0]!;
    expect(getTemplateById(template.id)).toBe(template);
    expect(getStudioPracticeTemplateById(template.id)).toBe(template);
    expect(getStudioPracticeTemplateById("nova.comparing-fractions.v1")).toBeNull();
    expect(getTemplateById("nova.studio-practice.not-a-kind.v1")).toBeNull();
  });
});

describe("selection", () => {
  const entry = STUDIO_PRACTICE_MANIFEST.find((row) => row.tutor === "spark" && row.kind === "food_web")!;
  const id = studioPracticeTemplateId(entry);
  const select = (extra: Partial<Parameters<typeof selectLesson>[0]>) => selectLesson({ tutorSlug: "spark", adaptation: adaptationFor("spark"), mode: "lesson", ...extra });

  it("gate off (the caller passes nothing): the objective is served exactly as before", () => {
    const off = select({ objective: target(entry.skillId) })!;
    const explicitOff = select({ objective: target(entry.skillId), studioPractice: false })!;
    expect(off.template.studioPractice).toBeUndefined();
    expect(off.context.objectiveBinding).toBe("unbound");
    expect(explicitOff).toEqual(off);
  });

  it("gate on: the practice lesson for that exact skill is served, bound to it", () => {
    const on = select({ objective: target(entry.skillId), studioPractice: true })!;
    expect(on.template.id).toBe(id);
    expect(on.context).toMatchObject({ objectiveBinding: "target", boundSkillId: entry.skillId, templateId: id });
    expect(on.context.learnerRationale).toContain("Nothing in it is scored");
    // The skill may be named in the catalogue's spelling too.
    expect(select({ objective: target(entry.skillId.toLowerCase()), studioPractice: true })!.template.id).toBe(id);
  });

  it("is offered once: a learner who has just done it gets the authored rotation", () => {
    const again = select({ objective: target(entry.skillId), studioPractice: true, recentTemplateIds: [id] })!;
    expect(again.template.studioPractice).toBeUndefined();
    expect(again.context.objectiveBinding).toBe("unbound");
  });

  it("selectLesson only stands in for a band pick: at a grade with no authored lesson it still returns nothing", () => {
    // Cadence's authored lessons stop at grade 2; this practice lesson is for grade 3.
    const row = STUDIO_PRACTICE_MANIFEST.find((e) => e.tutor === "cadence" && e.kind === "chord_stack")!;
    expect(row.gradeBand).toBe("3");
    const at = (grade: string) => selectLesson({
      tutorSlug: "cadence", adaptation: adaptationFor("cadence"), mode: "lesson", studioPractice: true,
      objective: target(row.skillId), gradeContext: { targetGrade: grade, deliveryLevel: grade },
    });
    // Grade 3: nothing authored in range, so nothing is served, exactly as with the gate off.
    expect(at("3")).toBeNull();
    expect(selectLesson({
      tutorSlug: "cadence", adaptation: adaptationFor("cadence"), mode: "lesson",
      objective: target(row.skillId), gradeContext: { targetGrade: "3", deliveryLevel: "3" },
    })).toBeNull();
    // Grade 2: authored lessons exist, so the practice lesson replaces the unbound pick.
    expect(at("2")!.template.id).toBe(studioPracticeTemplateId(row));
  });

  describe("a grade with no authored lesson", () => {
    const cadence = (grade: string, extra: Partial<Parameters<typeof selectStudioPracticeForEmptyGrade>[0]> = {}) =>
      selectStudioPracticeForEmptyGrade({
        tutorSlug: "cadence", adaptation: adaptationFor("cadence"), gradeContext: { targetGrade: grade, deliveryLevel: grade }, ...extra,
      });
    const idsAt = (tutor: TutorKey, grade: string) => studioPracticeTemplatesForGrade(tutor, { targetGrade: grade, deliveryLevel: grade }).map((t) => t.id);
    const cadenceRows = STUDIO_PRACTICE_MANIFEST.filter((e) => e.tutor === "cadence");
    const upper = cadenceRows.filter((e) => ["3", "4", "5"].includes(e.gradeBand)).map(studioPracticeTemplateId);

    it("lists the tutor's practice lessons for the learner's grade range, and none without a grade", () => {
      // Grades 3 to 5 are one range: all four of Cadence's lessons for it, in manifest order.
      expect(upper).toHaveLength(4);
      expect(idsAt("cadence", "3")).toEqual(upper);
      expect(idsAt("cadence", "5")).toEqual(upper);
      expect(idsAt("cadence", "8")).toEqual(cadenceRows.filter((e) => e.gradeBand === "8").map(studioPracticeTemplateId));
      // Echo's one upper lesson is for grade 7; nothing for grades 3 to 5 or 9 to 12.
      expect(idsAt("echo", "7")).toHaveLength(1);
      expect(idsAt("echo", "3")).toEqual([]);
      expect(idsAt("echo", "10")).toEqual([]);
      expect(studioPracticeTemplatesForGrade("cadence", null)).toEqual([]);
      expect(studioPracticeTemplatesForGrade("cadence", { targetGrade: null, deliveryLevel: null })).toEqual([]);
    });

    it("serves the rotation in manifest order, never-done first, then the least recently done", () => {
      const first = cadence("3")!;
      expect(first.template.id).toBe(upper[0]);
      expect(first.context).toMatchObject({ objectiveBinding: "no_contract", templateId: upper[0] });
      expect(first.context.boundSkillId).toBeUndefined();
      expect(first.context.learnerRationale).toContain("Nothing in it is scored");
      expect(first.template.evidenceRole).toBe("practice_only");
      // Newest first: the learner just did the first two.
      expect(cadence("3", { recentTemplateIds: [upper[1]!, upper[0]!] })!.template.id).toBe(upper[2]);
      // All four done: the one done longest ago comes round again, never nothing.
      expect(cadence("3", { recentTemplateIds: [upper[2]!, upper[0]!, upper[3]!, upper[1]!] })!.template.id).toBe(upper[1]);
    });

    it("serves the objective's own practice lesson first, bound to it, and says when it is not aligned", () => {
      const row = cadenceRows.find((e) => e.kind === "rehearsal_log")!;
      const bound = cadence("4", { objective: target(row.skillId) })!;
      expect(bound.template.id).toBe(studioPracticeTemplateId(row));
      expect(bound.context).toMatchObject({ objectiveBinding: "target", boundSkillId: row.skillId });
      const bridged = cadence("4", { objective: target("aivo.music.4.not-a-practice-skill", [row.skillId]) })!;
      expect(bridged.context).toMatchObject({ objectiveBinding: "bridge", boundSkillId: row.skillId, templateId: studioPracticeTemplateId(row) });
      // An objective no practice lesson teaches: the rotation, labelled unbound.
      const unbound = cadence("4", { objective: target("aivo.music.4.not-a-practice-skill") })!;
      expect(unbound.template.id).toBe(upper[0]);
      expect(unbound.context.objectiveBinding).toBe("unbound");
      // Named again right after: served again rather than refused.
      expect(cadence("4", { objective: target(row.skillId), recentTemplateIds: [studioPracticeTemplateId(row)] })!.template.id).toBe(studioPracticeTemplateId(row));
    });

    it("returns nothing where the tutor has no practice lesson for the range", () => {
      expect(selectStudioPracticeForEmptyGrade({ tutorSlug: "echo", adaptation: adaptationFor("echo"), gradeContext: { targetGrade: "10", deliveryLevel: "10" } })).toBeNull();
      expect(selectStudioPracticeForEmptyGrade({ tutorSlug: "cadence", adaptation: adaptationFor("cadence"), gradeContext: null })).toBeNull();
    });

    it("a lower delivery level widens the range downward, as it does for authored lessons", () => {
      // Grade 7 working at grade 4: the grade 3 to 5 lessons join the grade 6 to 8 one.
      const ids = studioPracticeTemplatesForGrade("cadence", { targetGrade: "7", deliveryLevel: "4" }).map((t) => t.id);
      for (const id of upper) expect(ids).toContain(id);
      expect(ids).toContain(studioPracticeTemplateId(cadenceRows.find((e) => e.gradeBand === "8")!));
    });
  });

  it("an authored lesson for the target, or for a bridge, always wins", () => {
    // Authored target.
    const authoredTarget = select({ objective: target("ngss.3-LS1-1"), studioPractice: true })!;
    expect(authoredTarget.template.id).toBe("spark.what-plants-need.v1");
    // The target has only a practice lesson, but an authored lesson teaches a bridge to it.
    const authoredBridge = select({ objective: target(entry.skillId, ["ngss.3-LS1-1"]), studioPractice: true })!;
    expect(authoredBridge.template.id).toBe("spark.what-plants-need.v1");
    expect(authoredBridge.context.objectiveBinding).toBe("bridge");
  });

  it("a bridge skill with only a practice lesson is served as a bridge", () => {
    const bridged = select({ objective: target("ngss.not-authored-anywhere", [entry.skillId]), studioPractice: true })!;
    expect(bridged.template.id).toBe(id);
    expect(bridged.context).toMatchObject({ objectiveBinding: "bridge", boundSkillId: entry.skillId });
  });

  it("an unvalidated target is not bound, and a skill with no practice lesson changes nothing", () => {
    const unvalidated = select({ objective: { targetStatus: "unresolved", targetSkill: skill(entry.skillId), bridgeSkills: [] }, studioPractice: true })!;
    expect(unvalidated.template.studioPractice).toBeUndefined();
    const none = select({ objective: target("ngss.not-authored-anywhere"), studioPractice: true })!;
    expect(none).toEqual(select({ objective: target("ngss.not-authored-anywhere") }));
  });

  it("never enters band selection, for any tutor or band, with the gate on", () => {
    for (const tutor of ALL_TUTOR_KEYS) {
      for (const band of DIFFICULTY_BANDS) {
        for (const grade of [null, "K", "3", "7", "11"]) {
          const result = selectLesson({
            tutorSlug: tutor, adaptation: adaptationFor(tutor, band), mode: "lesson", studioPractice: true,
            gradeContext: grade ? { targetGrade: grade, deliveryLevel: grade } : null,
          });
          expect(result?.template.studioPractice, `${tutor}/${band}/${grade}`).toBeUndefined();
        }
      }
    }
  });

  it("every practice lesson is selectable for its own skill", () => {
    for (const row of STUDIO_PRACTICE_MANIFEST) {
      const result = selectLesson({ tutorSlug: row.tutor, adaptation: adaptationFor(row.tutor), mode: "lesson", objective: target(row.skillId), studioPractice: true });
      expect(result?.template.id, `${row.tutor}/${row.kind}`).toBe(studioPracticeTemplateId(row));
    }
    expect(getStudioPracticeTemplates("nova")).toHaveLength(26);
  });
});

describe("studio practice lessons: the copy a human reviewer signs off", () => {
  it("the frame is every learner-facing word of every lesson, with the lesson's own words as placeholders", () => {
    const frame = studioPracticeFrameCopy();
    expect(frame.version).toBe(STUDIO_PRACTICE_VERSION);
    expect(JSON.stringify(frame)).toContain("{tutor}");
    for (const entry of STUDIO_PRACTICE_MANIFEST) {
      const template = compileStudioPracticeTemplate(entry);
      const tutor = getTutorShell(entry.tutor)!.name;
      const fill = (text: string) => text.replaceAll("{tutor}", tutor).replaceAll("{title}", entry.title).replaceAll("{description}", entry.description);
      const where = `${entry.tutor}/${entry.kind}`;
      expect(template.lesson.title, where).toBe(fill(frame.lesson.title));
      expect(template.lesson.why, where).toBe(fill(frame.lesson.why));
      expect(template.lesson.byEnd, where).toBe(fill(frame.lesson.byEnd));
      expect(template.lesson.nextUp, where).toBe(fill(frame.lesson.nextUp));
      // The objective is the description without a leading "I can".
      expect(frame.lesson.objective).toBe("{description}");
      expect(entry.description.toLowerCase(), where).toContain(template.lesson.objective.toLowerCase().replace(/\.$/, ""));
      expect(template.lesson.steps.map((step) => step.id), where).toEqual(frame.steps.map((step) => step.id));
      template.lesson.steps.forEach((step, i) => {
        const reviewed = frame.steps[i]!;
        expect(step.prompt, `${where}/${step.id}`).toBe(fill(reviewed.prompt));
        expect(step.title ?? null, `${where}/${step.id}`).toBe(reviewed.title ? fill(reviewed.title) : null);
        expect(step.chunks ?? null, `${where}/${step.id}`).toEqual(reviewed.chunks ? reviewed.chunks.map(fill) : null);
        expect(step.choices?.map((choice) => choice.t) ?? null, `${where}/${step.id}`).toEqual(reviewed.choices ?? null);
        expect(step.feedbackRight ?? null, `${where}/${step.id}`).toBe(reviewed.feedbackRight ? fill(reviewed.feedbackRight) : null);
        expect(step.brainWhy ?? null, `${where}/${step.id}`).toBe(reviewed.why ? fill(reviewed.why) : null);
      });
    }
  });

  it("each tutor's lesson lists carry every one of its lessons, and together they are the manifest", () => {
    const line = (tutor: string, row: { studio: string; skillId: string; gradeBand: string; title: string; description: string }) => `${tutor}:${row.studio}:${row.skillId}:${row.gradeBand}:${row.title}:${row.description}`;
    const all = ALL_TUTOR_KEYS.flatMap((tutor) => [...studioPracticeLessonsCopy(tutor), ...studioPracticePinnedLessonsCopy(tutor)].map((row) => line(tutor, row)));
    expect(all.sort()).toEqual(STUDIO_PRACTICE_MANIFEST.map((e) => `${e.tutor}:${e.kind}:${e.skillId}:${e.gradeBand}:${e.title}:${e.description}`).sort());
    expect(ALL_TUTOR_KEYS.filter((tutor) => studioPracticeLessonsCopy(tutor).length > 0)).toHaveLength(14);
  });

  it("the pinned-studio lessons are a list of their own, so the list a record was made against keeps exactly its lessons", () => {
    // Nova's ordinary list is still exactly its 24 bound-skill lessons.
    expect(studioPracticeLessonsCopy("nova")).toHaveLength(24);
    expect(studioPracticeLessonsCopy("nova").some((row) => PINNED.some((pinned) => pinned.kind === row.studio))).toBe(false);
    expect(ALL_TUTOR_KEYS.filter((tutor) => studioPracticePinnedLessonsCopy(tutor).length > 0)).toEqual(["nova"]);
    const pinned = studioPracticePinnedLessonsCopy("nova");
    expect(pinned.map((row) => row.studio)).toEqual(PINNED.map((row) => row.kind));
    for (const [i, row] of pinned.entries()) {
      // The reviewer sees where the values came from, the spec and the studio exactly as served.
      expect(row.pinnedStudio.source).toBe(PINNED[i]!.source);
      expect(row.pinnedStudio.spec).toEqual(PINNED[i]!.spec);
      const served = compileStudioPracticeTemplate(STUDIO_PRACTICE_MANIFEST.find((e) => e.kind === row.studio && e.tutor === "nova")!);
      expect(row.pinnedStudio.segment).toEqual(served.lesson.steps.find((step) => step.id === "sp-model")!.teaching);
    }
  });
});
