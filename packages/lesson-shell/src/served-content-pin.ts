/**
 * served-content-pin/v1: the identity of the content a session was actually
 * served, recorded at prepare.
 *
 * The session already stores its template id, template version and the
 * authored template's hash. Those identify what was SELECTED. They do not
 * identify what was SERVED: the teaching studio is generated at composition
 * from a topic map and a generator, a lesson-level program is realized for
 * the learner, and a bank item can be bound afterwards. A change to any of
 * those leaves the template hash untouched. The pin records them, so saved
 * evidence stays attributable to the exact teaching and assessment content
 * the learner saw, and a resumed session can tell its stored studio from a
 * payload that was altered or is no longer a valid, owned segment.
 *
 * The pin carries identifiers and digests only: no answer, no learner text.
 * Digests are `contentDigest` (deterministic, not a security hash).
 */
import { contentDigest } from "./teaching/compile.js";
import { teachingSegmentSchema } from "./teaching-segment.js";
import { teachingMaterialOf } from "./teaching-isolation.js";
import type { TeachingAttachmentOutcome } from "./teaching/domains/types.js";
import type { Lesson } from "./types.js";

export const SERVED_CONTENT_PIN_VERSION = "served-content-pin/v1" as const;

/**
 * Digest of a value in its STORED form. A composed lesson can hold keys
 * whose value is `undefined`; JSON drops them, so a digest taken of the
 * in-memory object would not match the same content read back from the
 * session. Every digest here is taken after a JSON round trip.
 */
function storedDigest(value: unknown): string {
  return contentDigest(JSON.parse(JSON.stringify(value)));
}

export interface ServedContentPin {
  version: typeof SERVED_CONTENT_PIN_VERSION;
  templateId: string;
  lessonVersion: number;
  /** Digest of the whole lesson as stored at prepare (steps are replaced mid-session; this is the prepare-time record). */
  lessonDigest: string;
  /** Digest of the teaching models alone; null when the lesson has none. Stable for the life of the session. */
  teachingDigest: string | null;
  teaching: {
    path: TeachingAttachmentOutcome["path"];
    domain: string | null;
    kind: string | null;
    /** The skill the studio was resolved from, and how (bound, template hint, declared alternate, authored). */
    modelSkillId: string | null;
    modelSource: TeachingAttachmentOutcome["modelSource"];
    /** Wire contract of an attached segment. */
    segmentVersion: string | null;
    /** A lesson-level program's qualified identity, as compiled. */
    program: { programId: string; programVersion: number; programDigest: string; realizationContextId: string; realizationVersion: number; realizationDigest: string } | null;
  };
  /** Bank items bound into the lesson, by key and reviewed version. */
  assessment: { stepId: string; itemKey: string; itemVersion: number }[];
}

/** Build the pin for the final lesson a prepare is about to store. */
export function servedContentPin(input: {
  lesson: Lesson;
  templateId: string;
  lessonVersion: number;
  teachingAttachment: TeachingAttachmentOutcome;
}): ServedContentPin {
  const { lesson, teachingAttachment } = input;
  const material = teachingMaterialOf(lesson);
  const segmentStep = lesson.steps.find((step) => step.teaching);
  const program = lesson.teaching ?? null;
  return {
    version: SERVED_CONTENT_PIN_VERSION,
    templateId: input.templateId,
    lessonVersion: input.lessonVersion,
    lessonDigest: storedDigest(lesson),
    teachingDigest: material.length ? storedDigest(material) : null,
    teaching: {
      path: teachingAttachment.path,
      domain: teachingAttachment.domain,
      kind: teachingAttachment.kind,
      modelSkillId: teachingAttachment.modelSkillId,
      modelSource: teachingAttachment.modelSource,
      segmentVersion: segmentStep?.teaching?.version ?? null,
      program: program
        ? {
            programId: program.programId,
            programVersion: program.programVersion,
            programDigest: program.programDigest,
            realizationContextId: program.realization.contextId,
            realizationVersion: program.realization.version,
            realizationDigest: program.realization.digest,
          }
        : null,
    },
    assessment: lesson.steps.flatMap((step) =>
      step.domainTask?.itemRef ? [{ stepId: step.id, itemKey: step.domainTask.itemRef.itemKey, itemVersion: step.domainTask.itemRef.version }] : [],
    ),
  };
}

export type ServedContentPinCheck =
  | { ok: true; reason: "verified" | "no_pin" }
  | { ok: false; reason: "pin_unreadable" | "teaching_changed" | "teaching_invalid"; stepId: string | null };

/** True for a value that is a readable served-content-pin/v1. */
function isPin(value: unknown): value is ServedContentPin {
  const pin = value as Partial<ServedContentPin> | null;
  return !!pin && typeof pin === "object" && pin.version === SERVED_CONTENT_PIN_VERSION && typeof pin.templateId === "string" &&
    (pin.teachingDigest === null || typeof pin.teachingDigest === "string") && !!pin.teaching && Array.isArray(pin.assessment);
}

/**
 * Check a session's stored lesson against its pin, for a resume or replay.
 *   - `no_pin`: a session prepared before pins existed. It is served as
 *     stored, exactly as before.
 *   - `teaching_invalid`: a stored segment is no longer a valid, owned
 *     teaching-segment/v1 (a superseded shape, or a domain/model pair that
 *     ownership now refuses). `withoutInvalidTeaching` removes it so the
 *     step renders its authored copy.
 *   - `teaching_changed`: the stored teaching models differ from the ones
 *     pinned at prepare.
 * Mid-session step replacement (reteach, adaptive inserts) never touches a
 * teaching model, so the teaching digest is stable while the lesson digest
 * is not; only the former is compared.
 */
export function verifyServedContentPin(lesson: Lesson, pin: unknown): ServedContentPinCheck {
  if (pin === null || pin === undefined) return { ok: true, reason: "no_pin" };
  if (!isPin(pin)) return { ok: false, reason: "pin_unreadable", stepId: null };
  const invalid = lesson.steps.find((step) => step.teaching && !teachingSegmentSchema.safeParse(step.teaching).success);
  if (invalid) return { ok: false, reason: "teaching_invalid", stepId: invalid.id };
  const material = teachingMaterialOf(lesson);
  const digest = material.length ? storedDigest(material) : null;
  if (digest !== pin.teachingDigest) return { ok: false, reason: "teaching_changed", stepId: lesson.steps.find((step) => step.teaching || step.teachingModel)?.id ?? null };
  return { ok: true, reason: "verified" };
}

/**
 * The lesson without teaching segments that fail teaching-segment/v1. Each
 * affected step keeps everything else, so it renders its authored copy: the
 * safe path for an old or invalid payload. Returns the same object when
 * nothing is invalid.
 */
export function withoutInvalidTeaching(lesson: Lesson): Lesson {
  if (!lesson.steps.some((step) => step.teaching && !teachingSegmentSchema.safeParse(step.teaching).success)) return lesson;
  return {
    ...lesson,
    steps: lesson.steps.map((step) => {
      if (!step.teaching || teachingSegmentSchema.safeParse(step.teaching).success) return step;
      const { teaching: _invalid, ...rest } = step;
      return rest;
    }),
  };
}

/**
 * The exact serialized form of each teaching segment, by step id.
 *
 * A session is stored as JSONB, which does not keep object key order. Some
 * tutors' segment validators compare a model's derived facts with the
 * engine's by serialized form, so a segment that was valid when composed
 * can fail teaching-segment/v1 once it has been read back (at 8907560b:
 * Spark's fair test, Pixel's block events, Atlas's data layers). A client
 * then treats the resumed studio as unrenderable and shows the step's
 * authored copy instead, with no error. A string survives JSONB verbatim,
 * so the composed text is stored beside the lesson and put back on read.
 */
export function teachingSegmentTextOf(lesson: Lesson): Record<string, string> {
  const wire: Record<string, string> = {};
  for (const step of lesson.steps) if (step.teaching) wire[step.id] = JSON.stringify(step.teaching);
  return wire;
}

/**
 * The stored lesson with each teaching segment restored to the form it was
 * composed in. A stored text is used only when it is the SAME content as
 * the stored segment (equal digest) and is itself a valid segment; anything
 * else leaves the stored segment as it is, for the pin check to judge.
 * Sessions stored without the text are returned unchanged.
 */
export function withStoredTeachingSegmentText(lesson: Lesson, wire: unknown): Lesson {
  if (!wire || typeof wire !== "object") return lesson;
  const texts = wire as Record<string, unknown>;
  let changed = false;
  const steps = lesson.steps.map((step) => {
    const text = texts[step.id];
    if (!step.teaching || typeof text !== "string") return step;
    let composed: unknown;
    try {
      composed = JSON.parse(text);
    } catch {
      return step;
    }
    if (storedDigest(composed) !== storedDigest(step.teaching)) return step;
    const parsed = teachingSegmentSchema.safeParse(composed);
    if (!parsed.success) return step;
    changed = true;
    return { ...step, teaching: parsed.data };
  });
  return changed ? { ...lesson, steps } : lesson;
}
