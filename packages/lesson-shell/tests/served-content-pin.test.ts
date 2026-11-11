/**
 * served-content-pin/v1: a session records the identity of the teaching and
 * assessment content it was actually served, and a resume can tell its
 * stored studio from one that changed or is no longer valid.
 */
import { describe, expect, it } from "vitest";
import { composeLesson } from "../src/compose.js";
import { scoredAnswerValues } from "../src/scored-answers.js";
import {
  SERVED_CONTENT_PIN_VERSION,
  servedContentPin,
  teachingSegmentTextOf,
  verifyServedContentPin,
  withStoredTeachingSegmentText,
  withoutInvalidTeaching,
} from "../src/served-content-pin.js";
import { teachingSegmentSchema } from "../src/teaching-segment.js";
import { projectLessonForClient, teachingWireForLesson } from "../src/answer-key.js";
import { initShellState } from "../src/machine.js";
import type { LessonShellState } from "../src/types.js";
import { getAllTemplates, getTemplateById } from "../src/templates/index.js";
import type { Lesson, Step, TutorAdaptationProfile } from "../src/types.js";

function composed(id: string) {
  const template = getTemplateById(id)!;
  const adaptation = {
    learnerTenantId: "t", tutorSlug: template.tutorSlug, subject: "x", gradeLevel: null, targetGradeLevel: null,
    currentAbilityLevel: "on_grade", difficultyBand: "on_grade", masteryBySkill: {}, confidenceBySkill: {},
    strengths: [], needs: [], accommodations: [], preferredScaffolds: [], pacing: "moderate", renderProfile: {},
    provenance: { model: { name: "t", version: "1" }, brainStateVersion: null, baselineAssessmentId: null, baselineCompletedAt: null, informantAssessments: [] },
  } as unknown as TutorAdaptationProfile;
  const c = composeLesson({ template, adaptation, mode: "lesson" });
  return { ...c, pin: servedContentPin({ lesson: c.lesson, templateId: c.templateId, lessonVersion: c.lessonVersion, teachingAttachment: c.teachingAttachment }) };
}

describe("what the pin records", () => {
  it("an auto-attached studio: its kind, the skill it came from and the segment contract", () => {
    const { pin, templateId, lessonVersion } = composed("sage.stage-handoff.v1");
    expect(pin).toMatchObject({
      version: SERVED_CONTENT_PIN_VERSION, templateId, lessonVersion,
      teaching: { path: "segment", domain: "reading", kind: "sound_boxes", modelSkillId: "ccss-ela.K.RF.2", modelSource: "bound", segmentVersion: "teaching-segment/v1", program: null },
      assessment: [],
    });
    expect(pin.teachingDigest).toMatch(/^[0-9a-f]{16}$/);
    expect(pin.lessonDigest).toMatch(/^[0-9a-f]{16}$/);
  });

  it("a lesson-level program: its qualified program and realization identity", () => {
    const { pin, lesson } = composed("nova.unit-fractions.v1");
    expect(pin.teaching.path).toBe("program");
    expect(pin.teaching.program).toEqual({
      programId: lesson.teaching!.programId, programVersion: lesson.teaching!.programVersion, programDigest: lesson.teaching!.programDigest,
      realizationContextId: lesson.teaching!.realization.contextId, realizationVersion: lesson.teaching!.realization.version, realizationDigest: lesson.teaching!.realization.digest,
    });
    expect(pin.teachingDigest).not.toBeNull();
  });

  it("a bound bank item: its key and reviewed version", () => {
    const { lesson, templateId, lessonVersion, teachingAttachment } = composed("nova.comparing-fractions.v1");
    const bound: Step = {
      id: "ts-test.item@3", stage: "practice", kind: "teach", prompt: "A story problem.", hints: [],
      domainTask: { schema: "NOVA-WP@v1", construct: "c", scored: true, payload: {}, itemRef: { itemKey: "test.item", version: 3 } } as never,
    };
    const withItem: Lesson = { ...lesson, steps: [...lesson.steps.slice(0, -1), bound, lesson.steps[lesson.steps.length - 1]!] };
    const pin = servedContentPin({ lesson: withItem, templateId, lessonVersion, teachingAttachment });
    expect(pin.assessment).toEqual([{ stepId: "ts-test.item@3", itemKey: "test.item", itemVersion: 3 }]);
  });

  it("identifiers and digests only: no scored answer, for every registered template", () => {
    for (const t of getAllTemplates()) {
      if (t.tutorSlug === "homework") continue;
      const { pin } = composed(t.id);
      const text = JSON.stringify(pin).toLowerCase();
      for (const answer of scoredAnswerValues(t.lesson)) {
        const token = String(answer).toLowerCase();
        if (token.length >= 6 && !t.id.toLowerCase().includes(token)) expect(text.includes(token), `${t.id} pin repeats a scored answer`).toBe(false);
      }
      expect(Object.keys(pin).sort()).toEqual(["assessment", "lessonDigest", "lessonVersion", "teaching", "teachingDigest", "templateId", "version"]);
    }
  });

  it("is deterministic: the same serve pins the same content", () => {
    expect(composed("spark.what-plants-need.v1").pin).toEqual(composed("spark.what-plants-need.v1").pin);
    expect(composed("spark.what-plants-need.v1").pin.teachingDigest).not.toBe(composed("spark.sink-or-float-lab.v1").pin.teachingDigest);
  });
});

describe("checking a stored lesson against its pin", () => {
  it("verifies the lesson it was built from", () => {
    const { lesson, pin } = composed("spark.what-plants-need.v1");
    expect(verifyServedContentPin(lesson, pin)).toEqual({ ok: true, reason: "verified" });
    // A JSON round trip (how the session is stored) changes nothing.
    expect(verifyServedContentPin(JSON.parse(JSON.stringify(lesson)), JSON.parse(JSON.stringify(pin)))).toEqual({ ok: true, reason: "verified" });
  });

  it("a session prepared before pins existed resumes as stored", () => {
    const { lesson } = composed("spark.what-plants-need.v1");
    expect(verifyServedContentPin(lesson, null)).toEqual({ ok: true, reason: "no_pin" });
    expect(verifyServedContentPin(lesson, undefined)).toEqual({ ok: true, reason: "no_pin" });
    expect(withoutInvalidTeaching(lesson)).toBe(lesson);
  });

  it("stays verified when steps are replaced mid-session", () => {
    const { lesson, pin } = composed("spark.what-plants-need.v1");
    const card: Step = { id: "p1~a1-example", stage: "learn", kind: "teach", title: "Here's a real example", prompt: "A plant on a windowsill.", hints: [] };
    const recheck: Step = { ...lesson.steps.find((step) => step.kind === "mcq")!, id: "p9~recheck" };
    const replaced: Lesson = { ...lesson, steps: [...lesson.steps.slice(0, 4), card, ...lesson.steps.slice(4), recheck] };
    expect(verifyServedContentPin(replaced, pin)).toEqual({ ok: true, reason: "verified" });
  });

  it("reports a studio that differs from the pinned one", () => {
    const { lesson, pin } = composed("spark.what-plants-need.v1");
    const index = lesson.steps.findIndex((step) => step.teaching);
    const altered: Lesson = JSON.parse(JSON.stringify(lesson));
    (altered.steps[index]!.teaching!.model as unknown as { beats: { caption: string }[] }).beats[0]!.caption = "A different caption.";
    expect(verifyServedContentPin(altered, pin)).toEqual({ ok: false, reason: "teaching_changed", stepId: lesson.steps[index]!.id });
    // It is still a valid segment, so it is not stripped.
    expect(withoutInvalidTeaching(altered)).toBe(altered);
  });

  it("an invalid stored segment is reported and left off, and the step keeps its authored copy", () => {
    const { lesson, pin } = composed("echo.the-s-sound.v1");
    const index = lesson.steps.findIndex((step) => step.teaching);
    const stale: Lesson = JSON.parse(JSON.stringify(lesson));
    // A payload whose domain no longer owns its model (what ownership now refuses).
    (stale.steps[index]!.teaching as { domain: string }).domain = "reading";
    expect(verifyServedContentPin(stale, pin)).toEqual({ ok: false, reason: "teaching_invalid", stepId: lesson.steps[index]!.id });
    const safe = withoutInvalidTeaching(stale);
    expect(safe.steps[index]!.teaching).toBeUndefined();
    const { teaching: _removed, ...authored } = stale.steps[index]!;
    expect(safe.steps[index]).toEqual(authored);
    expect(safe.steps.map((step) => step.id)).toEqual(lesson.steps.map((step) => step.id));
  });

  it("an unreadable pin is reported, never treated as verified", () => {
    const { lesson } = composed("spark.what-plants-need.v1");
    expect(verifyServedContentPin(lesson, { version: "something-else" })).toEqual({ ok: false, reason: "pin_unreadable", stepId: null });
    expect(verifyServedContentPin(lesson, "not a pin")).toEqual({ ok: false, reason: "pin_unreadable", stepId: null });
  });
});

/**
 * A session is stored as JSONB, which reorders object keys. Some segment
 * validators compare derived facts by serialized form, so a studio that was
 * valid when composed could fail validation once read back, and a resumed
 * lesson lost its studio without an error.
 */
describe("a stored studio survives storage", () => {
  /** Postgres JSONB key order: shorter keys first, then bytewise. */
  const jsonb = (value: unknown): unknown =>
    Array.isArray(value)
      ? value.map(jsonb)
      : value && typeof value === "object"
        ? Object.fromEntries(Object.keys(value).sort((a, b) => a.length - b.length || (a < b ? -1 : a > b ? 1 : 0)).map((key) => [key, jsonb((value as Record<string, unknown>)[key])]))
        : value;
  const stored = (lesson: Lesson): Lesson => jsonb(JSON.parse(JSON.stringify(lesson))) as Lesson;
  const studio = (lesson: Lesson) => lesson.steps.find((step) => step.teaching)!.teaching!;

  it("reproduces the defect: key reordering alone invalidates these three studios", () => {
    for (const id of ["pixel.all-tutors.v1", "atlas.match-place-to-clue.v1"]) {
      const { lesson } = composed(id);
      expect(teachingSegmentSchema.safeParse(studio(lesson)).success, id).toBe(true);
      expect(teachingSegmentSchema.safeParse(studio(stored(lesson))).success, id).toBe(false);
    }
  });

  it("restoring the composed text makes every registered studio valid again, and the pin verifies", () => {
    let checked = 0;
    for (const t of getAllTemplates()) {
      if (t.tutorSlug === "homework") continue;
      const { lesson, pin } = composed(t.id);
      if (!lesson.steps.some((step) => step.teaching)) continue;
      const text = jsonb(JSON.parse(JSON.stringify(teachingSegmentTextOf(lesson))));
      const restored = withStoredTeachingSegmentText(stored(lesson), text);
      expect(teachingSegmentSchema.safeParse(studio(restored)).success, t.id).toBe(true);
      expect(studio(restored), t.id).toEqual(studio(lesson));
      expect(verifyServedContentPin(restored, jsonb(pin)), t.id).toEqual({ ok: true, reason: "verified" });
      expect(withoutInvalidTeaching(restored), t.id).toBe(restored);
      checked += 1;
    }
    expect(checked).toBeGreaterThanOrEqual(59);
  });

  it("the digest in the pin does not depend on key order", () => {
    const { lesson, pin } = composed("atlas.match-place-to-clue.v1");
    // Even without the text, a reordered studio is the same content…
    const reordered = stored(lesson);
    // …so it is reported as invalid (its validator refuses it), never as changed.
    expect(verifyServedContentPin(reordered, pin)).toMatchObject({ ok: false, reason: "teaching_invalid" });
  });

  it("a text for different content is ignored; a session without the text is unchanged", () => {
    const { lesson } = composed("spark.what-plants-need.v1");
    const other = composed("spark.sink-or-float-lab.v1").lesson;
    const stepId = lesson.steps.find((step) => step.teaching)!.id;
    const wrong = { [stepId]: JSON.stringify(studio(other)) };
    expect(withStoredTeachingSegmentText(lesson, wrong)).toBe(lesson);
    expect(withStoredTeachingSegmentText(lesson, { [stepId]: "{not json" })).toBe(lesson);
    expect(withStoredTeachingSegmentText(lesson, null)).toBe(lesson);
    expect(withStoredTeachingSegmentText(lesson, undefined)).toBe(lesson);
    expect(withStoredTeachingSegmentText(lesson, {})).toBe(lesson);
  });
});

/**
 * The saved studio cursor is a position inside one segment. The clients
 * dispatch a studio by its owning tutor and, where a studio checks segment
 * identity, adopt a cursor only for the segment it was saved for. The
 * server returns a cursor on the same terms.
 */
describe("the teaching cursor is returned only for the studio it was saved in", () => {
  const { lesson } = composed("spark.what-plants-need.v1");
  const step = lesson.steps.find((candidate) => candidate.teaching)!;
  const publicId = (projectLessonForClient(lesson).steps.find((candidate) => candidate.id === step.id)!.teaching as { segmentId: string }).segmentId;
  const stateWith = (cursor: Record<string, unknown> | null): LessonShellState => ({
    ...initShellState({ now: new Date("2026-11-11T10:00:00Z"), mode: "lesson", masteryStart: 50 }),
    teaching: { variant: null, cursor: cursor as never, assistance: {} },
  });
  const saved = (segmentId: string | null) => ({ stepId: step.id, segmentId, stage: "guided", beat: 2, variant: null, at: "2026-11-11T10:00:00.000Z" });

  it("the wire's own segment id is the public one, and a cursor saved with it comes back", () => {
    expect(publicId).toMatch(/^teach-[a-f0-9]{64}$/);
    expect(teachingWireForLesson(stateWith(saved(publicId)), lesson).teachingCursor).toMatchObject({ stepId: step.id, segmentId: publicId, stage: "guided", beat: 2 });
    // A cursor saved with the server's own id is the same segment.
    expect(teachingWireForLesson(stateWith(saved(step.teaching!.segmentId)), lesson).teachingCursor).toMatchObject({ segmentId: publicId, beat: 2 });
  });

  it("an older client's cursor without a segment id is kept and given the served segment's id", () => {
    expect(teachingWireForLesson(stateWith(saved(null)), lesson).teachingCursor).toMatchObject({ segmentId: publicId, stage: "guided", beat: 2 });
  });

  it("a cursor saved in a different segment is not returned", () => {
    expect(teachingWireForLesson(stateWith(saved("another-lesson#x1/auto")), lesson).teachingCursor).toBeNull();
    // The studio on the step was replaced by a parallel example.
    const replaced: Lesson = { ...lesson, steps: lesson.steps.map((candidate) => (candidate.id === step.id ? { ...candidate, teaching: { ...candidate.teaching!, segmentId: `${candidate.teaching!.segmentId}-v2` } } : candidate)) };
    expect(teachingWireForLesson(stateWith(saved(publicId)), replaced).teachingCursor).toBeNull();
  });

  it("a cursor for a step that is gone, or whose studio the server withheld, is not returned", () => {
    expect(teachingWireForLesson(stateWith(saved(publicId)), { ...lesson, steps: lesson.steps.filter((candidate) => candidate.id !== step.id) }).teachingCursor).toBeNull();
    const withheld: Lesson = { ...lesson, steps: lesson.steps.map(({ teaching: _t, ...rest }) => rest) };
    const options = { withheldStudioStepIds: new Set([step.id]) };
    expect(teachingWireForLesson(stateWith(saved(publicId)), withheld, options).teachingCursor).toBeNull();
    expect(teachingWireForLesson(stateWith(saved(null)), withheld, options).teachingCursor).toBeNull();
  });

  it("a cursor on a step that carries no segment is durable as saved", () => {
    const welcome = lesson.steps[0]!;
    const cursor = { stepId: welcome.id, segmentId: "seg-1", stage: "model", beat: 3, variant: null, at: "2026-11-11T10:00:00.000Z" };
    expect(welcome.teaching).toBeUndefined();
    expect(teachingWireForLesson(stateWith(cursor), lesson).teachingCursor).toMatchObject({ stepId: welcome.id, stage: "model", beat: 3 });
  });

  it("no cursor stays no cursor, and a program's worked-model cursor is returned as saved", () => {
    expect(teachingWireForLesson(stateWith(null), lesson).teachingCursor).toBeNull();
    const program = composed("nova.unit-fractions.v1").lesson;
    const worked = program.steps.find((candidate) => candidate.teachingModel)!;
    const cursor = { stepId: worked.id, segmentId: null, stage: "model", beat: 1, variant: null, at: "2026-11-11T10:00:00.000Z" };
    expect(teachingWireForLesson(stateWith(cursor), program).teachingCursor).toEqual(cursor);
  });
});
