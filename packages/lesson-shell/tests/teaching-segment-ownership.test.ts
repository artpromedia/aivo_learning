/**
 * teaching-segment/v1 ownership. The segment's wire domain names the tutor
 * that owns it, and the model is valid only as one of THAT tutor's
 * registered shapes. Before this the domain enum and the union of every
 * registered model parsed independently, so an Echo payload under a Sage
 * domain (or any model under any domain) passed, and a client dispatching
 * on the bare kind mounted whichever tutor listed it first: Sage and Echo
 * both register a `sentence_builder` shape.
 */
import { describe, expect, it } from "vitest";
import { composeLesson } from "../src/compose.js";
import { attachTeachingSegmentsWithOutcome } from "../src/teaching-generators.js";
import { TEACHING_DOMAINS, TEACHING_STUDIOS, teachingSegmentOwner, teachingSegmentSchema, isRenderableTeachingSegment, type TeachingSegment } from "../src/teaching-segment.js";
import { TEACHING_DOMAIN_MODULES } from "../src/teaching/domains/index.js";
import { resolveEchoTopic } from "../src/teaching/domains/echo-topic-map.js";
import { generateSageSegment } from "../src/teaching/domains/sage-generators.js";
import { resolveSageTopic } from "../src/teaching/domains/sage-topic-map.js";
import { getAllTemplates, getTemplateById } from "../src/templates/index.js";
import type { Lesson, TutorAdaptationProfile } from "../src/types.js";

const unscored = (lesson: Lesson): Lesson => ({ ...lesson, steps: lesson.steps.filter((step) => step.kind === "welcome" || step.stage === "learn") });

function echoSentenceBuilder(): TeachingSegment {
  expect(resolveEchoTopic(["asha.school.syn.complex"])).toMatchObject({ kind: "sentence_builder" });
  const t = getTemplateById("echo.the-s-sound.v1")!;
  const r = attachTeachingSegmentsWithOutcome(unscored(t.lesson), { tutorSlug: "echo", templateId: t.id, graphSkillIds: ["asha.school.syn.complex"] });
  expect(r.outcome).toMatchObject({ status: "attached", domain: "communication", kind: "sentence_builder" });
  return r.lesson.steps.find((step) => step.teaching)!.teaching!;
}

function sageSentenceBuilder(): TeachingSegment {
  const topic = resolveSageTopic(["ccss.ela.1.l.1"]) as unknown as { kind: string; spec: Parameters<typeof generateSageSegment>[0] };
  expect(topic.kind).toBe("sentence_builder");
  const segment = generateSageSegment(topic.spec, { segmentId: "ownership-test#sage/auto" });
  expect(segment).not.toBeNull();
  expect(segment!.model.kind).toBe("sentence_builder");
  return segment!;
}

describe("teaching segment ownership", () => {
  it("every wire domain has exactly one owning tutor, and that tutor registers models", () => {
    const tutors = new Set(TEACHING_DOMAIN_MODULES.map((module) => module.tutor));
    for (const domain of TEACHING_DOMAINS) {
      const owner = TEACHING_STUDIOS[domain].tutor;
      expect(tutors.has(owner as never), `${domain} → ${owner}`).toBe(true);
    }
    // Sage keeps reading and writing; Compass keeps life skills and executive function.
    expect([TEACHING_STUDIOS.reading.tutor, TEACHING_STUDIOS.writing.tutor]).toEqual(["sage", "sage"]);
    expect([TEACHING_STUDIOS.life_skills.tutor, TEACHING_STUDIOS.executive_function.tutor]).toEqual(["compass", "compass"]);
  });

  it("Sage's and Echo's sentence_builder are each valid only under their own tutor's domains", () => {
    const echo = echoSentenceBuilder();
    const sage = sageSentenceBuilder();
    expect(teachingSegmentOwner(echo)).toEqual({ tutor: "echo", domain: "communication", kind: "sentence_builder" });
    expect(teachingSegmentOwner(sage)).toMatchObject({ tutor: "sage", kind: "sentence_builder" });
    expect(["reading", "writing"]).toContain(teachingSegmentOwner(sage)!.domain);

    // Same bare kind, different owners: neither passes as the other's.
    for (const domain of ["reading", "writing"] as const) {
      expect(teachingSegmentSchema.safeParse({ ...echo, domain }).success, `echo model as ${domain}`).toBe(false);
      expect(teachingSegmentSchema.safeParse({ ...sage, domain }).success, `sage model as ${domain}`).toBe(true);
    }
    expect(teachingSegmentSchema.safeParse({ ...sage, domain: "communication" }).success).toBe(false);
    expect(teachingSegmentSchema.safeParse({ ...echo, domain: "communication" }).success).toBe(true);

    // The mismatched pair is not renderable, so a client shows the step's
    // authored chunks rather than the wrong tutor's studio.
    expect(isRenderableTeachingSegment({ ...echo, domain: "reading" })).toBe(false);
    expect(teachingSegmentOwner({ ...echo, domain: "reading" })).toBeNull();
    const refusal = teachingSegmentSchema.safeParse({ ...echo, domain: "reading" });
    expect(refusal.success ? "" : refusal.error.issues[0]!.message).toBe('model kind "sentence_builder" is not a sage model for domain "reading"');
  });

  it("a model with matching labels under the wrong domain is refused for every tutor", () => {
    const adaptation = (tutorSlug: string) => ({
      learnerTenantId: "t", tutorSlug, subject: "x", gradeLevel: null, targetGradeLevel: null,
      currentAbilityLevel: "on_grade", difficultyBand: "on_grade", masteryBySkill: {}, confidenceBySkill: {},
      strengths: [], needs: [], accommodations: [], preferredScaffolds: [], pacing: "moderate", renderProfile: {},
      provenance: { model: { name: "t", version: "1" }, brainStateVersion: null, baselineAssessmentId: null, baselineCompletedAt: null, informantAssessments: [] },
    }) as unknown as TutorAdaptationProfile;
    let checked = 0;
    for (const t of getAllTemplates()) {
      if (t.tutorSlug === "homework") continue;
      const lesson = composeLesson({ template: t, adaptation: adaptation(t.tutorSlug), mode: "lesson" }).lesson;
      for (const step of lesson.steps) {
        if (!step.teaching) continue;
        const segment = step.teaching;
        const owner = TEACHING_STUDIOS[segment.domain].tutor;
        // What composition serves is owned by the serving tutor.
        expect(owner, `${t.id} serves a ${segment.domain} segment`).toBe(t.tutorSlug);
        expect(teachingSegmentOwner(segment)).toEqual({ tutor: owner, domain: segment.domain, kind: segment.model.kind });
        // …and is refused under every domain another tutor owns.
        for (const domain of TEACHING_DOMAINS) {
          if (TEACHING_STUDIOS[domain].tutor === owner) continue;
          expect(teachingSegmentSchema.safeParse({ ...segment, domain }).success, `${t.id} ${segment.model.kind} as ${domain}`).toBe(false);
        }
        checked += 1;
      }
    }
    expect(checked).toBeGreaterThanOrEqual(46);
  });
});
