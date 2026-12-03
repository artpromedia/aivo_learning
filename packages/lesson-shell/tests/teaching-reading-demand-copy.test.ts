/**
 * Before a studio is withheld for its reading load, its lower-reading-load
 * copy is tried and the whole lesson is measured again. The two documented
 * lessons (grade 3 chronology, grade 2 music) with and without that copy,
 * and the cases around them.
 */
import { describe, expect, it, vi } from "vitest";
import { extractProseFromLesson, fleschKincaidGrade, READING_DEMAND_TOLERANCE_GRADES, resolveAccessLevel } from "@aivo/pedagogy";
import { composeLesson, teachingAttachContextFor } from "../src/compose.js";
import { scoredAnswerValues } from "../src/scored-answers.js";
import { servedContentPin, teachingSegmentTextOf, verifyServedContentPin, withStoredTeachingSegmentText } from "../src/served-content-pin.js";
import { revalidateTeachingAttachment } from "../src/teaching-generators.js";
import { resolveStudioReadingDemand, withholdStudioAboveReadingDemand } from "../src/teaching-reading-demand.js";
import {
  checkStudioCopy, studioCopyStrings, studioCopyVariantFor, studioCopyVariantRef, studioFeedbackCopy, STUDIO_COPY_VARIANTS,
  STUDIO_NARRATION_KEYS, type StudioCopyVariant,
} from "../src/teaching-reading-variants.js";
import { teachingSegmentSchema } from "../src/teaching-segment.js";
import type { TeachingAttachmentOutcome, TeachingBoundRole } from "../src/teaching/domains/types.js";
import { getTemplateById } from "../src/templates/index.js";
import type { Lesson, TutorAdaptationProfile } from "../src/types.js";

type AnyRecord = Record<string, any>;
type Objective = { skillId: string; role: TeachingBoundRole };

const measure = (lesson: Lesson) => fleschKincaidGrade(extractProseFromLesson(lesson));
/** The route's fuller measurement: the same formula over the lesson's prose plus the studio feedback the prose walk does not read. */
const measureWithCopy = (lesson: Lesson, extraCopy: readonly string[]) => fleschKincaidGrade([extractProseFromLesson(lesson), ...extraCopy].join(" "));

function composed(id: string, objective?: Objective) {
  const template = getTemplateById(id)!;
  const adaptation = {
    learnerTenantId: "t", tutorSlug: template.tutorSlug, subject: "x", gradeLevel: null, targetGradeLevel: null,
    currentAbilityLevel: "on_grade", difficultyBand: "on_grade", masteryBySkill: {}, confidenceBySkill: {},
    strengths: [], needs: [], accommodations: [], preferredScaffolds: [], pacing: "moderate", renderProfile: {},
    provenance: { model: { name: "t", version: "1" }, brainStateVersion: null, baselineAssessmentId: null, baselineCompletedAt: null, informantAssessmentIds: [] },
  } as unknown as TutorAdaptationProfile;
  return composeLesson({ template, adaptation, mode: "lesson", ...(objective ? { objective } : {}) });
}

const CHRONO = "chrono.life-long-ago-vs-today.v1";
const CADENCE = "cadence.eight-count-beat.v1";
const TOLERANCE = READING_DEMAND_TOLERANCE_GRADES;
const NO_VARIANT = { variantFor: () => null };
const registered = (attachment: TeachingAttachmentOutcome) => studioCopyVariantFor(attachment)!;
type Input = Parameters<typeof resolveStudioReadingDemand>[0];
const decide = (c: { lesson: Lesson; teachingAttachment: TeachingAttachmentOutcome }, demandGrade: number | null, extra: Partial<Input> = {}) =>
  resolveStudioReadingDemand({ lesson: c.lesson, attachment: c.teachingAttachment, demandGrade, toleranceGrades: TOLERANCE, measure, measureWithCopy, ...extra });
const resolve = (id: string, demandGrade: number | null, extra: Partial<Input> = {}, objective?: Objective) => {
  const c = composed(id, objective);
  return { c, r: decide(c, demandGrade, extra) };
};
const studioOn = (lesson: Lesson, stepId: string) => lesson.steps.find((step) => step.id === stepId)!.teaching as unknown as AnyRecord;
/** A registered variant with one replacement swapped, to show what the guards refuse. */
const reworded = (attachment: TeachingAttachmentOutcome, from: string, to: string): StudioCopyVariant => {
  const variant = registered(attachment);
  if (!variant.copy.some((entry) => entry.from === from)) throw new Error(`no replacement for: ${from}`);
  return { ...variant, copy: variant.copy.map((entry) => (entry.from === from ? { from, to } : entry)) };
};
/** The existing honest outcome: exactly what `withholdStudioAboveReadingDemand` returns. */
const expectWithheldAsBefore = (c: ReturnType<typeof composed>, r: ReturnType<typeof resolveStudioReadingDemand>, demandGrade: number) => {
  const before = withholdStudioAboveReadingDemand({ lesson: c.lesson, attachment: c.teachingAttachment, demandGrade, toleranceGrades: TOLERANCE, measure });
  expect(before.withheld).toBe(true);
  expect(r.resolution).toBe("withheld");
  expect(r.withheld).toBe(true);
  expect(r.lesson).toEqual(before.lesson);
  expect(r.outcome).toEqual(before.outcome);
  expect(r.outcome).toMatchObject({ status: "not_attached", reason: "reading_demand_exceeded", path: null, stepId: null, kind: null });
  expect(r.outcome.copyVariant ?? null).toBeNull();
  expect(r.measuredWithStudio).toBe(before.measuredWithStudio);
  expect(r.measuredWithoutStudio).toBe(before.measuredWithoutStudio);
  expect(r.lesson.steps.some((step) => step.teaching)).toBe(false);
};

describe("resolveStudioReadingDemand: without simplified copy", () => {
  it.each([[CHRONO, 3], [CHRONO, 4], [CADENCE, 2]] as const)("%s for a grade %i reader: the studio is withheld as before, and the record says no plainer copy exists", (id, demand) => {
    const { c, r } = resolve(id, demand, NO_VARIANT);
    expectWithheldAsBefore(c, r, demand);
    expect(r.alternateCopy).toEqual({ status: "none_available", variantId: null, version: null, digest: null, reason: "no_variant", check: null, measuredWithVariant: null, measuredWithVariantFullCopy: null });
  });
});

describe("resolveStudioReadingDemand: with simplified copy", () => {
  it.each([[CADENCE, 2], [CHRONO, 4]] as const)("%s for a grade %i reader: the studio stays, with its lower-reading-load copy", (id, demand) => {
    const { c, r } = resolve(id, demand);
    const limit = demand + TOLERANCE;
    const stepId = c.teachingAttachment.stepId!;
    const variant = registered(c.teachingAttachment);
    expect(r.resolution).toBe("alternate_copy");
    expect(r.withheld).toBe(false);
    // Over with the generator's words, inside without the studio, inside with the plainer words.
    expect(r.measuredWithStudio!).toBeGreaterThan(limit);
    expect(r.measuredWithoutStudio!).toBeLessThanOrEqual(limit);
    expect(r.alternateCopy).toEqual({
      status: "applied", ...studioCopyVariantRef(variant), reason: null, check: null,
      measuredWithVariant: expect.any(Number), measuredWithVariantFullCopy: expect.any(Number),
    });
    expect(r.alternateCopy.measuredWithVariant!).toBeLessThanOrEqual(limit);
    expect(r.alternateCopy.measuredWithVariantFullCopy!).toBeLessThanOrEqual(limit);
    // The recorded measurement is the full composed lesson's, measured as the contract check measures it.
    expect(measure(r.lesson)).toBe(r.alternateCopy.measuredWithVariant);
    expect(measureWithCopy(r.lesson, studioFeedbackCopy(studioOn(r.lesson, stepId)))).toBe(r.alternateCopy.measuredWithVariantFullCopy);
    // Feedback counts: the fuller measurement of the generator's own studio was over the line too.
    expect(measureWithCopy(c.lesson, studioFeedbackCopy(studioOn(c.lesson, stepId)))).toBeGreaterThan(limit);

    // The outcome is the composed one with the variant named: reason, bound skill and model identity unchanged.
    expect(r.outcome).toEqual({ ...c.teachingAttachment, copyVariant: studioCopyVariantRef(variant) });
    expect(r.outcome).toMatchObject({ status: "attached", reason: "attached_bound_skill", path: "segment", stepId });

    // Nothing but the studio's copy moved.
    expect(r.lesson.steps.map((step) => step.id)).toEqual(c.lesson.steps.map((step) => step.id));
    for (const step of r.lesson.steps) {
      const before = c.lesson.steps.find((s) => s.id === step.id)!;
      if (step.id !== stepId) { expect(step).toBe(before); continue; }
      const { teaching: _a, ...rest } = step;
      const { teaching: _b, ...restBefore } = before;
      expect(rest).toEqual(restBefore);
    }
    const { steps: _s, ...header } = r.lesson;
    const { steps: _t, ...headerBefore } = c.lesson;
    expect(header).toEqual(headerBefore);
    const served = studioOn(r.lesson, stepId), generated = studioOn(c.lesson, stepId);
    expect(checkStudioCopy(generated, served, variant.requiredTerms)).toMatchObject({ ok: true });
    expect(teachingSegmentSchema.safeParse(served).success).toBe(true);
    expect(served.segmentId).toBe(generated.segmentId);
    expect(served.model.beats.map((beat: AnyRecord) => beat.state)).toEqual(generated.model.beats.map((beat: AnyRecord) => beat.state));
    expect(studioCopyStrings(served).map((entry) => entry.text)).not.toEqual(studioCopyStrings(generated).map((entry) => entry.text));
  });

  it("chronology for a grade 3 reader: the plainer copy is still too hard, so the studio is withheld and the record says why", () => {
    const { c, r } = resolve(CHRONO, 3);
    expectWithheldAsBefore(c, r, 3);
    const variant = registered(c.teachingAttachment);
    expect(r.alternateCopy).toMatchObject({ status: "rejected", ...studioCopyVariantRef(variant), reason: "still_above_demand", check: "contract_measure" });
    // The copy did lower the load. The diagram's own source titles, counted once per model state, keep the lesson over a grade 3 line.
    expect(r.alternateCopy.measuredWithVariant!).toBeLessThan(r.measuredWithStudio!);
    expect(r.alternateCopy.measuredWithVariant!).toBeGreaterThan(3 + TOLERANCE);
  });

  it("the recorded measurements for the two documented lessons", () => {
    const row = (id: string, demand: number) => {
      const { c, r } = resolve(id, demand);
      const stepId = c.teachingAttachment.stepId!;
      return {
        resolution: r.resolution, withStudio: r.measuredWithStudio, withoutStudio: r.measuredWithoutStudio,
        withStudioFullCopy: measureWithCopy(c.lesson, studioFeedbackCopy(studioOn(c.lesson, stepId))),
        withVariant: r.alternateCopy.measuredWithVariant, withVariantFullCopy: r.alternateCopy.measuredWithVariantFullCopy,
      };
    };
    expect(row(CADENCE, 2)).toEqual({ resolution: "alternate_copy", withStudio: 3.32, withoutStudio: 2.2, withStudioFullCopy: 3.65, withVariant: 2.22, withVariantFullCopy: 2.69 });
    expect(row(CHRONO, 4)).toEqual({ resolution: "alternate_copy", withStudio: 5.81, withoutStudio: 3.33, withStudioFullCopy: 5.74, withVariant: 4.97, withVariantFullCopy: 4.54 });
    expect(row(CHRONO, 3)).toEqual({ resolution: "withheld", withStudio: 5.81, withoutStudio: 3.33, withStudioFullCopy: 5.74, withVariant: 4.97, withVariantFullCopy: 4.54 });
  });

  it("copy that uses the word naming the kind of a scene answer is still served", () => {
    // The lesson's scene answer is { kind: "echo", pattern }: "echo" names its kind, and is no answer.
    const c = composed(CADENCE);
    expect(scoredAnswerValues(c.lesson)).not.toContain("echo");
    const variant = reworded(c.teachingAttachment, "Inspect this separate idea of four notes in C. Its lengths are 4, 4, 4, 4 small boxes.", "Look at this new idea. It has four notes, like an echo. Each note is 4 small boxes long.");
    const r = decide(c, 2, { variantFor: () => variant });
    expect(r.resolution).toBe("alternate_copy");
    expect(r.alternateCopy).toMatchObject({ status: "applied", reason: null, check: null });
  });
});

describe("resolveStudioReadingDemand: a grade 7 learner using a grade 5 reading support", () => {
  // The reading demand comes from the reading support, never from the enrolled grade.
  const demandOf = (readingAccessLevel: string, activeAccommodations: string[] = []) =>
    Number(resolveAccessLevel({ subjectKey: "social-studies", targetGrade: "7", deliveryLevel: "7", accessProfile: { readingAccessLevel }, activeAccommodations }).plan.readingDemand);
  // A lesson whose own words read at about grade 5, carrying the source studio.
  const lessonFor = (studioStep: AnyRecord = {}) => {
    const host = composed("chrono.moving-west.v1");
    const source = composed(CHRONO);
    const stepId = host.teachingAttachment.stepId!;
    const studio = source.lesson.steps.find((step) => step.teaching)!.teaching;
    return {
      lesson: { ...host.lesson, steps: host.lesson.steps.map((step) => (step.id === stepId ? { ...step, teaching: studio, ...studioStep } : step)) } as Lesson,
      teachingAttachment: { ...host.teachingAttachment, kind: source.teachingAttachment.kind, modelSkillId: source.teachingAttachment.modelSkillId },
    };
  };

  it("is measured against grade 5, not grade 7: a studio that grade 7 would keep is over the line", () => {
    expect(demandOf("5")).toBe(5);
    const atSupport = decide(lessonFor(), demandOf("5"));
    expect(atSupport.measuredWithStudio!).toBeGreaterThan(5 + TOLERANCE);
    expect(atSupport.measuredWithStudio!).toBeLessThanOrEqual(7 + TOLERANCE);
    expect(atSupport.measuredWithoutStudio!).toBeLessThanOrEqual(5 + TOLERANCE);
    // The plainer copy is tried and is still above grade 5 plus the tolerance: the existing outcome stands.
    expect(atSupport.resolution).toBe("withheld");
    expect(atSupport.alternateCopy).toMatchObject({ status: "rejected", reason: "still_above_demand", check: "contract_measure" });
    expect(atSupport.alternateCopy.measuredWithVariant!).toBeGreaterThan(5 + TOLERANCE);
    expect(atSupport.alternateCopy.measuredWithVariant!).toBeLessThan(atSupport.measuredWithStudio!);
    expect(atSupport.outcome.reason).toBe("reading_demand_exceeded");
    // Had the enrolled grade drawn the line, nothing would have been done at all.
    const atEnrolledGrade = decide(lessonFor(), 7);
    expect(atEnrolledGrade.resolution).toBe("within_tolerance");
    expect(atEnrolledGrade.alternateCopy.status).toBe("not_tried");
  });

  it("with a grade 6 reading support the same studio stays, with its lower-reading-load copy", () => {
    expect(demandOf("6")).toBe(6);
    const r = decide(lessonFor(), demandOf("6"));
    expect(r.resolution).toBe("alternate_copy");
    expect(r.measuredWithStudio!).toBeGreaterThan(6 + TOLERANCE);
    expect(r.alternateCopy.measuredWithVariant!).toBeLessThanOrEqual(6 + TOLERANCE);
    expect(r.alternateCopy.measuredWithVariantFullCopy!).toBeLessThanOrEqual(6 + TOLERANCE);
  });

  it("an audio control alone changes nothing: hearing the words is not reading them", () => {
    // A read-aloud accommodation does not raise the reading demand.
    expect(demandOf("5", ["read_aloud", "text_to_speech"])).toBe(5);
    // A studio step that is read aloud automatically is measured, and decided, exactly as one that is not.
    const quiet = decide(lessonFor(), 5);
    const spoken = decide(lessonFor({ presentation: { autoReadAloud: true } }), 5);
    expect(spoken.resolution).toBe("withheld");
    expect({ ...spoken, lesson: null, outcome: null }).toEqual({ ...quiet, lesson: null, outcome: null });
    // With no plainer copy, a read-aloud studio is still withheld: audio does not stand in for readable words.
    const c = composed(CADENCE);
    const stepId = c.teachingAttachment.stepId!;
    const lesson = { ...c.lesson, steps: c.lesson.steps.map((step) => (step.id === stepId ? { ...step, presentation: { autoReadAloud: true } } : step)) } as Lesson;
    const readAloud = decide({ lesson, teachingAttachment: c.teachingAttachment }, 2, NO_VARIANT);
    expect(readAloud.resolution).toBe("withheld");
    expect(readAloud.measuredWithStudio).toBe(decide(c, 2, NO_VARIANT).measuredWithStudio);
  });
});

describe("resolveStudioReadingDemand: nothing to decide", () => {
  it("content already within tolerance is left exactly as composed, and no copy is tried", () => {
    for (const [id, demand] of [[CHRONO, 6], [CADENCE, 4], ["cadence.copy-the-beat.v1", 1]] as const) {
      const variantFor = vi.fn(() => null);
      const { c, r } = resolve(id, demand, { variantFor });
      expect(r.resolution, `${id} at grade ${demand}`).toBe("within_tolerance");
      expect(r.withheld).toBe(false);
      expect(r.lesson).toBe(c.lesson);
      expect(r.outcome).toBe(c.teachingAttachment);
      expect(r.outcome.copyVariant).toBeUndefined();
      expect(r.alternateCopy).toEqual({ status: "not_tried", variantId: null, version: null, digest: null, reason: null, check: null, measuredWithVariant: null, measuredWithVariantFullCopy: null });
      expect(r.measuredWithStudio!).toBeLessThanOrEqual(demand + TOLERANCE);
      expect(variantFor).not.toHaveBeenCalled();
    }
  });

  it("a missing reading demand decides nothing and measures nothing", () => {
    const c = composed(CHRONO);
    for (const demandGrade of [null, Number.NaN]) {
      const spy = vi.fn(measure), spyFull = vi.fn(measureWithCopy), variantFor = vi.fn(() => null);
      const r = decide(c, demandGrade, { measure: spy, measureWithCopy: spyFull, variantFor });
      expect(r.resolution).toBe("not_applicable");
      expect(r.withheld).toBe(false);
      expect(r.lesson).toBe(c.lesson);
      expect(r.outcome).toBe(c.teachingAttachment);
      expect(r.alternateCopy.status).toBe("not_tried");
      expect(r.measuredWithStudio).toBeNull();
      expect(spy).not.toHaveBeenCalled();
      expect(spyFull).not.toHaveBeenCalled();
      expect(variantFor).not.toHaveBeenCalled();
    }
  });

  it("an authored model, a program and an unattached lesson are not applicable", () => {
    const c = composed(CHRONO);
    const authored = { ...c.teachingAttachment, modelSource: "authored" as const, reason: "authored_step_model" as const };
    const program = { ...c.teachingAttachment, path: "program" as const };
    const notAttached = { ...c.teachingAttachment, status: "not_attached" as const, reason: "mapping_missing" as const, path: null, stepId: null };
    for (const teachingAttachment of [authored, program, notAttached]) {
      const r = decide({ lesson: c.lesson, teachingAttachment }, 0);
      expect(r.resolution).toBe("not_applicable");
      expect(r.lesson).toBe(c.lesson);
      expect(r.outcome).toBe(teachingAttachment);
    }
  });

  it("a lesson over the line with or without its studio is left alone: plainer studio words are not used to dilute it", () => {
    const variantFor = vi.fn(() => { throw new Error("no copy may be tried here"); });
    const { c, r } = resolve("chrono.moving-west.v1", 2, { variantFor });
    expect(r.resolution).toBe("above_with_or_without");
    expect(r.withheld).toBe(false);
    expect(r.lesson).toBe(c.lesson);
    expect(r.outcome).toBe(c.teachingAttachment);
    expect(r.alternateCopy.status).toBe("not_tried");
    expect(variantFor).not.toHaveBeenCalled();
  });
});

describe("resolveStudioReadingDemand: a variant that changes meaning is refused, and the studio is withheld as before", () => {
  it.each([
    ["a number", "All four pitches stay in the source order. The source has a total of sixteen small boxes and so does its copy.", "All four pitches stay in the same order as the source. The source is 12 small boxes long. The copy is 12 small boxes long too.", "meaning_changed", "stated_values"],
    ["the note a choice names", "Someone selects “D4” for this transformation. Does the whole pattern support that choice?", "Someone picks “E4” for this change. Does the whole pattern fit that pick?", "meaning_changed", "stated_values"],
    ["the quotation marks around a choice", "Someone selects “D4” for this transformation. Does the whole pattern support that choice?", "Someone picks D4 for this change. Does the whole pattern fit that pick?", "meaning_changed", "quoted_evidence"],
    ["the order asked for", "Using the source and the shown rule, what is the last pitch of the result?", "Use the source and the rule you see. What is the first pitch of the result?", "meaning_changed", "time_order"],
    ["the polarity of a cue", "Track the last source note through the shown rule; do not choose a neighbouring scale step.", "Follow the last source note with the rule. Pick the note next to it.", "meaning_changed", "polarity"],
    ["a required term", "Using the source and the shown rule, what is the last pitch of the result?", "Use the source and the rule you see. What is the last note of the result?", "required_term_dropped", "required_term"],
  ])("%s", (_name, from, to, reason, check) => {
    const c = composed(CADENCE);
    const variant = reworded(c.teachingAttachment, from, to);
    const r = decide(c, 2, { variantFor: () => variant });
    expectWithheldAsBefore(c, r, 2);
    expect(r.alternateCopy).toEqual({ status: "rejected", ...studioCopyVariantRef(variant), reason, check, measuredWithVariant: null, measuredWithVariantFullCopy: null });
  });

  it("a term the objective requires beyond the variant's own list", () => {
    expect(resolve(CADENCE, 2, { requiredTerms: ["result", "pattern"] }).r.resolution).toBe("alternate_copy");
    // The registered copy says "change" where the generator says "transformation".
    const { c, r } = resolve(CADENCE, 2, { requiredTerms: ["transformation"] });
    expectWithheldAsBefore(c, r, 2);
    expect(r.alternateCopy).toMatchObject({ status: "rejected", reason: "required_term_dropped", check: "required_term" });
  });

  it("words written for another studio", () => {
    const c = composed(CADENCE);
    const other = STUDIO_COPY_VARIANTS.find((variant) => variant.tutorSlug === "chrono")!;
    const r = decide(c, 2, { variantFor: () => other });
    expectWithheldAsBefore(c, r, 2);
    expect(r.alternateCopy).toMatchObject({ status: "rejected", variantId: other.variantId, reason: "source_mismatch", check: "source_wording" });
  });

  it("words that no longer make a valid studio", () => {
    const c = composed(CADENCE);
    const from = "Compare the direction and length of corresponding notes before naming the rule.";
    const variant = reworded(c.teachingAttachment, from, `First look at each pair of notes. Then name the rule.${" Look at each pair of notes.".repeat(12)}`);
    const r = decide(c, 2, { variantFor: () => variant });
    expectWithheldAsBefore(c, r, 2);
    expect(r.alternateCopy).toMatchObject({ status: "rejected", reason: "invalid_segment", check: "segment_schema" });
  });

  it("words that show an answer to the lesson's scored work", () => {
    const c = composed(CHRONO);
    expect(scoredAnswerValues(c.lesson)).toContain("walk to school");
    const variant = reworded(c.teachingAttachment, "Read the note before deciding what it can show.", "Read the note first. Then think about why children walk to school.");
    const r = decide(c, 4, { variantFor: () => variant });
    expectWithheldAsBefore(c, r, 4);
    expect(r.alternateCopy).toMatchObject({ status: "rejected", reason: "answer_shown", check: "scored_answer" });
  });
});

describe("resolveStudioReadingDemand: a variant that is still too hard is refused, and the studio is withheld as before", () => {
  it("harder words in place of the generator's", () => {
    const c = composed(CADENCE);
    const variant: StudioCopyVariant = {
      ...registered(c.teachingAttachment),
      copy: [{
        from: "Compare the direction and length of corresponding notes before naming the rule.",
        to: "Before identifying the transformation rule, systematically compare the directional contour and durational proportions of corresponding notes.",
      }],
    };
    const r = decide(c, 2, { variantFor: () => variant });
    expectWithheldAsBefore(c, r, 2);
    expect(r.alternateCopy).toMatchObject({ status: "rejected", ...studioCopyVariantRef(variant), reason: "still_above_demand", check: "contract_measure" });
    expect(r.alternateCopy.measuredWithVariant!).toBeGreaterThan(2 + TOLERANCE);
    expect(r.alternateCopy.measuredWithVariantFullCopy).toEqual(expect.any(Number));
  });

  it("words that fit by the contract's measurement and not once the studio's feedback is counted", () => {
    const c = composed(CADENCE);
    const generated = studioOn(c.lesson, c.teachingAttachment.stepId!);
    const seen: string[][] = [];
    const r = decide(c, 2, { measureWithCopy: (_lesson, extraCopy) => { seen.push([...extraCopy]); return 2 + TOLERANCE + 0.01; } });
    expectWithheldAsBefore(c, r, 2);
    expect(r.alternateCopy).toMatchObject({ status: "rejected", reason: "still_above_demand", check: "full_copy_measure", measuredWithVariant: 2.22, measuredWithVariantFullCopy: 3.01 });
    // What the fuller measurement is handed: the feedback after a choice, which the prose walk does not read.
    expect(seen).toHaveLength(1);
    expect(seen[0]).toContain(generated.model.guided.right);
    expect(seen[0]).toContain(generated.model.guided.choices[1].feedback);
    expect(seen[0]).toContain(generated.model.misconception.feedbackYes);
    const feedbackOnly = new Set(studioCopyStrings(generated).filter((entry) => !STUDIO_NARRATION_KEYS.has(entry.key)).map((entry) => entry.text));
    for (const text of seen[0]!) expect(feedbackOnly.has(text)).toBe(true);
  });

  it("the chronology studio's feedback after a choice is part of that fuller measurement", () => {
    const { c, r } = resolve(CHRONO, 4);
    const served = studioOn(r.lesson, c.teachingAttachment.stepId!);
    const feedback = studioFeedbackCopy(served);
    expect(feedback).toContain(served.model.guided.presentation.responses[0].explanation);
    expect(feedback).toContain(served.model.fresh.presentation.responses[0].explanation);
    expect(feedback).toContain(served.model.misconception.explanation);
    expect(feedback).toContain(served.path);
    expect(extractProseFromLesson(r.lesson)).not.toContain(served.model.guided.presentation.responses[0].explanation);
  });

  it("a measurement that produces no number", () => {
    const c = composed(CADENCE);
    let calls = 0;
    const r = decide(c, 2, { measure: (lesson) => (calls++ < 2 ? measure(lesson) : Number.NaN) });
    expectWithheldAsBefore(c, r, 2);
    expect(r.alternateCopy).toMatchObject({ status: "rejected", reason: "unmeasurable", check: "contract_measure" });
    const full = decide(c, 2, { measureWithCopy: () => Number.NaN });
    expect(full.resolution).toBe("withheld");
    expect(full.alternateCopy).toMatchObject({ status: "rejected", reason: "unmeasurable", check: "full_copy_measure" });
  });
});

describe("resolveStudioReadingDemand: what survives composition", () => {
  const afterComposition = (id: string, demand: number, objective?: Objective) => {
    const { c, r } = resolve(id, demand, {}, objective);
    // The prepare route's remaining steps: the final answer-isolation re-check, the pin, the stored session.
    const recheck = revalidateTeachingAttachment({ lesson: r.lesson, ctx: teachingAttachContextFor(getTemplateById(id)!, objective ?? null), prior: r.outcome });
    const pin = servedContentPin({ lesson: recheck.lesson, templateId: c.templateId, lessonVersion: c.lessonVersion, teachingAttachment: recheck.outcome });
    const stored = JSON.parse(JSON.stringify({
      lesson: recheck.lesson, teachingAttachment: recheck.outcome, teachingSegmentText: teachingSegmentTextOf(recheck.lesson), pin,
      teachingReadingDemand: { withheld: r.withheld, resolution: r.resolution, alternateCopy: r.alternateCopy },
    }));
    const resumed = withStoredTeachingSegmentText(stored.lesson as Lesson, stored.teachingSegmentText);
    return { c, r, recheck, pin, stored, resumed };
  };

  it.each([[CADENCE, 2], [CHRONO, 4]] as const)("%s: the plainer copy, the stored reason, accessibility and scoring all survive", (id, demand) => {
    const { c, r, recheck, pin, stored, resumed } = afterComposition(id, demand);
    const stepId = c.teachingAttachment.stepId!;
    // The final re-check reproduces the studio with its copy variant: nothing is put back or dropped.
    expect(recheck.changed).toBe(false);
    expect(recheck.lesson).toBe(r.lesson);
    expect(recheck.outcome).toBe(r.outcome);
    // Stored reason: why the studio attached, which copy it carries, and how that was decided.
    expect(stored.teachingAttachment).toEqual({ ...c.teachingAttachment, copyVariant: studioCopyVariantRef(registered(c.teachingAttachment)) });
    expect(stored.teachingAttachment.reason).toBe("attached_bound_skill");
    expect(stored.teachingReadingDemand).toMatchObject({ withheld: false, resolution: "alternate_copy", alternateCopy: { status: "applied", reason: null } });
    expect(pin.teaching).toMatchObject({ path: "segment", kind: c.teachingAttachment.kind, modelSkillId: c.teachingAttachment.modelSkillId, modelSource: "bound", segmentVersion: "teaching-segment/v1" });
    // A resumed session reads back the same, valid studio with the same words.
    expect(verifyServedContentPin(resumed, stored.pin)).toEqual({ ok: true, reason: "verified" });
    const served = studioOn(resumed, stepId), generated = studioOn(c.lesson, stepId);
    expect(teachingSegmentSchema.safeParse(served).success).toBe(true);
    expect(studioCopyStrings(served)).toEqual(studioCopyStrings(studioOn(r.lesson, stepId)));
    expect(measure(resumed)).toBe(r.alternateCopy.measuredWithVariant);

    // Accessibility: the text equivalent of every model state, every control's label and the step's own access fields are the generator's.
    const states = (model: AnyRecord) => [...model.beats, model.guided, ...model.misconception.reteach, model.fresh ?? model.misconception.fresh].map((part) => part.state);
    expect(states(served.model)).toEqual(JSON.parse(JSON.stringify(states(generated.model))));
    const labels = (model: AnyRecord) => [model.guided, model.fresh ?? model.misconception.fresh].map((task) => (task.choices ?? task.presentation.choices).map((choice: AnyRecord) => choice.label));
    expect(labels(served.model)).toEqual(labels(generated.model));
    const step = resumed.steps.find((s) => s.id === stepId)! as AnyRecord;
    const before = JSON.parse(JSON.stringify(c.lesson.steps.find((s) => s.id === stepId)!)) as AnyRecord;
    for (const key of ["readAloud", "readAloudScope", "simplePrompt", "visual", "presentation", "vocab", "chunks", "prompt", "title", "hints"]) expect(step[key], key).toEqual(before[key]);
    expect(step.readAloud).toEqual(expect.any(String));

    // Scoring mode: the studio is still unscored practice, and the lesson's scored work is untouched.
    expect([step.stage, step.kind, step.masteryDelta]).toEqual(["learn", "teach", undefined]);
    for (const task of [served.model.guided, served.model.fresh ?? served.model.misconception.fresh]) {
      expect(task.id).toMatch(/^(guided|fresh)$/);
      if ("purpose" in task) expect([task.stage, task.purpose]).toEqual(["guided", "practice"]);
    }
    expect(scoredAnswerValues(resumed)).toEqual(scoredAnswerValues(c.lesson));
    const scoring = (lesson: Lesson) => lesson.steps.map((s) => { const x = s as AnyRecord; return [x.id, x.stage, x.kind, x.isCheck ?? null, x.purpose ?? null, x.masteryDelta ?? null, x.objectiveRole ?? null]; });
    expect(scoring(resumed)).toEqual(scoring(c.lesson));
  });

  it("a withheld studio keeps its stored reason and the reason its plainer copy was not used", () => {
    const { c, r, recheck, stored, resumed } = afterComposition(CHRONO, 3);
    expect(recheck.changed).toBe(false);
    expect(recheck.outcome).toBe(r.outcome);
    expect(stored.teachingAttachment).toMatchObject({ status: "not_attached", reason: "reading_demand_exceeded", templateId: CHRONO, boundSkillId: c.teachingAttachment.boundSkillId, boundRole: c.teachingAttachment.boundRole });
    expect(stored.teachingReadingDemand).toMatchObject({ withheld: true, resolution: "withheld", alternateCopy: { status: "rejected", reason: "still_above_demand", check: "contract_measure", measuredWithVariant: 4.97 } });
    expect(resumed.steps.some((step) => step.teaching)).toBe(false);
    expect(stored.pin.teachingDigest).toBeNull();
    expect(verifyServedContentPin(resumed, stored.pin)).toEqual({ ok: true, reason: "verified" });
  });

  it("a bridge serve keeps the bridge it is bound to, with the plainer copy and without the studio", () => {
    const bridge: Objective = { skillId: "ncas.music.depth.2.improvise-patterns", role: "bridge" };
    const kept = afterComposition(CADENCE, 2, bridge);
    expect(kept.c.teachingAttachment).toMatchObject({ boundSkillId: bridge.skillId, boundRole: "bridge", status: "attached" });
    expect(kept.r.resolution).toBe("alternate_copy");
    expect(kept.recheck.changed).toBe(false);
    expect(kept.stored.teachingAttachment).toMatchObject({ boundSkillId: bridge.skillId, boundRole: "bridge", modelSkillId: bridge.skillId, modelSource: "bound", status: "attached", reason: "attached_bound_skill" });
    expect(kept.resumed.steps.map((step) => step.objectiveRole ?? null)).toEqual(kept.c.lesson.steps.map((step) => step.objectiveRole ?? null));
    const withheld = resolve(CADENCE, 2, NO_VARIANT, bridge);
    expect(withheld.r.outcome).toMatchObject({ boundSkillId: bridge.skillId, boundRole: "bridge", status: "not_attached", reason: "reading_demand_exceeded" });
  });

  it("the final re-check never puts the generator's harder words back, and never serves a studio it cannot reproduce", () => {
    const { c, r } = resolve(CADENCE, 2);
    const ctx = teachingAttachContextFor(getTemplateById(CADENCE)!);
    const stepId = c.teachingAttachment.stepId!;
    // Without the variant reference the re-check would restore the generated copy; with it, it does not.
    const forgotten = revalidateTeachingAttachment({ lesson: r.lesson, ctx, prior: c.teachingAttachment });
    expect(forgotten.changed).toBe(true);
    expect(measure(forgotten.lesson)).toBe(r.measuredWithStudio);
    expect(revalidateTeachingAttachment({ lesson: r.lesson, ctx, prior: r.outcome }).changed).toBe(false);

    // A reference to copy that is no longer registered as recorded: withheld for reading demand.
    const stale = revalidateTeachingAttachment({ lesson: r.lesson, ctx, prior: { ...r.outcome, copyVariant: { ...r.outcome.copyVariant!, digest: "0000000000000000" } } });
    expect(stale.changed).toBe(true);
    expect(stale.outcome).toMatchObject({ status: "not_attached", reason: "reading_demand_exceeded", path: null, stepId: null, copyVariant: null, boundSkillId: c.teachingAttachment.boundSkillId });
    expect(stale.lesson.steps.some((step) => step.teaching)).toBe(false);
    expect(measure(stale.lesson)).toBe(r.measuredWithoutStudio);

    // Scored work bound afterwards moves the generator to another example: its words were never measured, so it is not served.
    const guided = studioOn(r.lesson, stepId).model.guided;
    const moved = revalidateTeachingAttachment({ lesson: r.lesson, ctx, prior: r.outcome, serverHeldAnswers: [guided.choices[guided.correct].label] });
    expect(moved.changed).toBe(true);
    expect(moved.outcome.status).toBe("not_attached");
    expect(moved.lesson.steps.some((step) => step.teaching)).toBe(false);
  });
});
