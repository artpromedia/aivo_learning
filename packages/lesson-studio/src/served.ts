/**
 * The served lesson, as the studio screens receive it.
 *
 * These schemas mirror, field for field, the types of the studio runtime
 * that is installed in learning-svc
 * (`services/learning-svc/src/services/generated-studio-v1/src/core/`):
 * `ServedLessonRequest`, `ServedLessonIdentity`, `LessonPresentation`,
 * `Studio` and `ServedLessonDelivery`. A parsed value is assignable to the
 * runtime's type and the other way round; learning-svc checks that at
 * compile time (`src/services/generated-studio-wire.ts`).
 *
 * Everything here is learner-facing content or an opaque pin. The schemas
 * are strict: a key that is not listed (an answer key, a rubric, a score, a
 * raw profile record) fails the parse instead of riding along.
 *
 * Client-safe: zod only.
 */
import { z } from "zod";

/** The content discriminator of this format in the generation path. */
export const LESSON_STUDIO_FORMAT = "LESSON_STUDIO_V1" as const;
/** The schema version of the model's lesson content. */
export const LESSON_SCHEMA_VERSION = "aivo.lesson.v1" as const;

export const STUDIO_GRADES = ["Pre-K", "K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"] as const;
export type StudioGrade = (typeof STUDIO_GRADES)[number];

export const STUDIO_TOOLS = ["mark", "order", "model", "compose", "sketch", "board", "observe"] as const;
export type StudioTool = (typeof STUDIO_TOOLS)[number];

/** The runtime's response modes. Not the `learner-work/v1` input modes; see `learnerWorkInputModeFor`. */
export const STUDIO_RESPONSE_MODES = ["type", "ink", "aac", "dictate", "manipulate", "partner"] as const;
export type StudioResponseMode = (typeof STUDIO_RESPONSE_MODES)[number];

/** The eight pins of an authorized assignment, in the runtime's order (`servedPinNames`). */
export const SERVED_PIN_NAMES = [
  "learnerKey",
  "assignmentId",
  "occurrenceId",
  "profileRevision",
  "objectiveId",
  "objectiveVersion",
  "rubricId",
  "rubricVersion",
] as const;
export type ServedPinName = (typeof SERVED_PIN_NAMES)[number];

/** The runtime's `isServedIdentifier`: 1 to 512 characters, trimmed, no control characters. */
export const servedIdentifierSchema = z
  .string()
  .min(1)
  .max(512)
  .refine((value) => value === value.trim() && !/[\x00-\x1F\x7F]/u.test(value), { message: "must be trimmed text without control characters" });

const UUID_SHAPE = /[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}/i;
const EMAIL_SHAPE = /[\w.+-]+@[\w.-]+\.[\p{L}]{2,}/u;

/**
 * A pin that stands for a person or their profile. The runtime treats it as
 * an opaque scope the host mints (`learnerKey` "includes the tenant");
 * it is never the learner's or the profile's own record id. This repository
 * keys learners and profiles by UUID, so a value that contains a UUID or an
 * email address is refused here: a host that passed a raw id through would
 * fail the parse instead of publishing it.
 */
export const opaqueScopeSchema = servedIdentifierSchema.refine((value) => !UUID_SHAPE.test(value) && !EMAIL_SHAPE.test(value), {
  message: "must be an opaque scope, not a record id or an address",
});

const pinShape = {
  learnerKey: opaqueScopeSchema,
  assignmentId: servedIdentifierSchema,
  /** In a step request this is the step's own (child) occurrence. */
  occurrenceId: servedIdentifierSchema,
  profileRevision: opaqueScopeSchema,
  objectiveId: servedIdentifierSchema,
  objectiveVersion: servedIdentifierSchema,
  rubricId: servedIdentifierSchema,
  rubricVersion: servedIdentifierSchema,
};

/** `ServedLessonRequest`: the pins, and the generation to reopen when the client holds one. */
export const servedLessonRequestSchema = z.object({ ...pinShape, expectedGenerationId: servedIdentifierSchema.optional() }).strict();
export type ServedLessonRequest = z.infer<typeof servedLessonRequestSchema>;

/**
 * A step of an accepted sequence: `requestForStep(delivery)`. The generation
 * is always pinned, so resolving it can only reopen that generation.
 */
export const servedStepRequestSchema = z.object({ ...pinShape, expectedGenerationId: servedIdentifierSchema }).strict();
export type ServedStepRequest = z.infer<typeof servedStepRequestSchema>;

/** `ServedLessonIdentity`: the pins and the generation the server bound. */
export const servedLessonIdentitySchema = z.object({ ...pinShape, generationId: servedIdentifierSchema }).strict();
export type ServedLessonIdentity = z.infer<typeof servedLessonIdentitySchema>;

const modeList = z
  .array(z.enum(STUDIO_RESPONSE_MODES))
  .min(1)
  .max(STUDIO_RESPONSE_MODES.length)
  .refine((modes) => new Set(modes).size === modes.length, { message: "modes must be distinct" });

/** `LessonPresentation`: the approved accommodations in effect for this occurrence. */
export const lessonPresentationSchema = z
  .object({
    /** Source blocks per visible chunk. */
    chunkSize: z.number().int().min(1).max(100),
    functioningLevel: z.enum(["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"]).optional(),
    switchScan: z.boolean().optional(),
    extraWaitTime: z.boolean().optional(),
    readAloud: z.boolean(),
    reducedMotion: z.boolean(),
    focusMode: z.boolean(),
    /** The modes this learner works in. Always a subset of the delivery's `allowedModes`. */
    inputModes: modeList,
  })
  .strict();
export type LessonPresentation = z.infer<typeof lessonPresentationSchema>;

/** Learner-facing text: not blank. Bounds are twice the kit's code-point limits, since zod counts UTF-16 units. */
const text = (max: number) =>
  z
    .string()
    .max(max)
    .refine((value) => value.trim().length > 0, { message: "must not be blank" });

/**
 * A resource reference from the assignment's authorized resource map: an
 * https URL or a root-relative path the host serves (the compiler's
 * `approvedUri`). The model never writes one; it can only name an alias the
 * host granted, and the lesson schema refuses URLs in every text field.
 */
export const approvedUriSchema = z
  .string()
  .min(1)
  .max(2048)
  .refine((value) => !/[\x00-\x20\\]/u.test(value) && (/^https:\/\//.test(value) || /^\/(?!\/)/.test(value)), {
    message: "must be an https URL or a root-relative path",
  });

const studioOptionSchema = z.object({ id: servedIdentifierSchema, label: text(280) }).strict();

const audioClipSchema = z
  .object({
    /** The name of the control that plays the clip. */
    label: text(512),
    /** Words to speak instead of, or as well as, a recording. */
    text: text(4000).optional(),
    language: text(80).optional(),
    uri: approvedUriSchema.optional(),
  })
  .strict()
  .refine((clip) => clip.text !== undefined || clip.uri !== undefined, { message: "a clip needs text or a uri" });

/** `Instrument`: one of the four instruments the renderers ship. */
export const studioInstrumentSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("protractor"), outerDegrees: z.number().int().min(0).max(180) }).strict(),
  z.object({ kind: z.literal("evidence"), sources: z.array(z.number().int().min(0)).min(1).max(8) }).strict(),
  z.object({ kind: z.literal("rainfall"), columns: z.array(z.object({ id: servedIdentifierSchema, season: text(200) }).strict()).min(1).max(10) }).strict(),
  z
    .object({
      kind: z.literal("melody"),
      mode: z.enum(["names", "degrees"]),
      prefix: z.array(z.string().regex(/^[A-G]$/)).max(16),
      parts: z.array(z.object({ field: servedIdentifierSchema, label: text(200) }).strict()).min(1).max(10),
    })
    .strict(),
]);
export type StudioInstrument = z.infer<typeof studioInstrumentSchema>;

/** The key the runtime derives for one served step: `["served", ...pins, generationId]` as JSON. */
export function servedInstanceKey(identity: ServedLessonIdentity): string {
  return JSON.stringify(["served", ...SERVED_PIN_NAMES.map((name) => identity[name]), identity.generationId]);
}

/**
 * `Studio`, as `projectServedDelivery` leaves it: the whitelisted
 * learner-facing fields of one step. Field names are the runtime's
 * (`stimulus`, `label`), not the kit's (`materials`, `prompt`).
 */
export const studioSchema = z
  .object({
    /** `generated-step-<n>` for a compiled lesson step. */
    id: servedIdentifierSchema,
    /** The generation id for a compiled lesson step. */
    version: servedIdentifierSchema,
    /** Set by the runtime's projection; see `servedInstanceKey`. */
    instanceKey: z.string().min(1).max(8192).optional(),
    /** Set by the runtime's projection: the identity the step was verified against. */
    served: servedLessonIdentitySchema.optional(),
    grade: z.enum(STUDIO_GRADES),
    subject: text(512),
    slug: servedIdentifierSchema,
    /** The bound objective id (the compiler writes the pin here). */
    skill: servedIdentifierSchema,
    title: text(200),
    goal: text(480),
    stimulus: z.array(text(2400)).min(1).max(8),
    tool: z.enum(STUDIO_TOOLS),
    /** The step's instruction to the learner. */
    label: text(800),
    options: z.array(studioOptionSchema).max(10),
    hint: text(800),
    feedback: text(800),
    transfer: text(1200),
    access: text(800),
    course: z.string().max(512).optional(),
    visual: z.object({ uri: approvedUriSchema, alt: text(512), width: z.number().positive().finite(), height: z.number().positive().finite() }).strict().optional(),
    table: z
      .object({ caption: text(320), rows: z.array(z.array(z.string().max(320)).min(1).max(6)).min(1).max(8) })
      .strict()
      .optional(),
    audio: z.array(audioClipSchema).max(8).optional(),
    transferAudio: z.array(audioClipSchema).max(8).optional(),
    instrument: studioInstrumentSchema.optional(),
  })
  .strict()
  .superRefine((studio, ctx) => {
    const ids = studio.options.map((option) => option.id);
    if (new Set(ids).size !== ids.length) ctx.addIssue({ code: "custom", path: ["options"], message: "option ids must be distinct" });
    if (ids.some((id) => ["__proto__", "constructor", "prototype"].includes(id))) ctx.addIssue({ code: "custom", path: ["options"], message: "reserved option id" });
    if (["mark", "order", "model", "board", "compose"].includes(studio.tool) && ids.length === 0) {
      ctx.addIssue({ code: "custom", path: ["options"], message: "this tool needs at least one option" });
    }
    if (studio.served && studio.instanceKey !== undefined && studio.instanceKey !== servedInstanceKey(studio.served)) {
      ctx.addIssue({ code: "custom", path: ["instanceKey"], message: "instanceKey must be derived from the served identity" });
    }
  });
export type Studio = z.infer<typeof studioSchema>;

/**
 * `ServedLessonDelivery`: what `ServedLessonHost.resolve` returns for one
 * step request. For a compiled `aivo.lesson.v1` step the compiler binds the
 * step's own occurrence, the generation, the objective (`studio.skill`) and
 * the generation as the content version (`studio.version`).
 */
export const servedLessonDeliverySchema = z
  .object({
    ...pinShape,
    generationId: servedIdentifierSchema,
    studio: studioSchema,
    /** Modes the rubric accepts as evidence for this occurrence. */
    allowedModes: modeList,
    presentation: lessonPresentationSchema,
  })
  .strict()
  .superRefine((delivery, ctx) => {
    if (delivery.presentation.inputModes.some((mode) => !delivery.allowedModes.includes(mode))) {
      ctx.addIssue({ code: "custom", path: ["presentation", "inputModes"], message: "inputModes must be allowed modes" });
    }
    if (delivery.studio.skill !== delivery.objectiveId) ctx.addIssue({ code: "custom", path: ["studio", "skill"], message: "studio.skill must be the bound objective" });
    if (delivery.studio.version !== delivery.generationId) ctx.addIssue({ code: "custom", path: ["studio", "version"], message: "studio.version must be the generation" });
    if (delivery.studio.served) {
      const identity = deliveryIdentity(delivery);
      if (servedInstanceKey(delivery.studio.served) !== servedInstanceKey(identity)) {
        ctx.addIssue({ code: "custom", path: ["studio", "served"], message: "studio.served must equal the delivery's identity" });
      }
    }
  });
export type ServedLessonDelivery = z.infer<typeof servedLessonDeliverySchema>;

/** The identity a delivery was bound to: its pins and its generation. */
export function deliveryIdentity(delivery: ServedLessonIdentity): ServedLessonIdentity {
  return { ...(Object.fromEntries(SERVED_PIN_NAMES.map((name) => [name, delivery[name]])) as Record<ServedPinName, string>), generationId: delivery.generationId };
}

/** The runtime's `requestForStep`: the request that reopens exactly this delivery. */
export function stepRequestOf(delivery: ServedLessonIdentity): ServedStepRequest {
  const { generationId, ...pins } = deliveryIdentity(delivery);
  return { ...pins, expectedGenerationId: generationId };
}

/* ------------------------------ Step identity ----------------------------- */

/**
 * `aivo.lesson-step-key.v1`: the identity of one step of one accepted
 * generation, as one string. It is the runtime's draft key
 * (`draftKey(learnerKey, studio)` in the screens' `core/work.ts`):
 *
 *   aivo-studio/1/<learnerKey>/<studio.id>/<studio.version>/<instanceKey>
 *
 * with each part passed through `encodeURIComponent`. `instanceKey` is
 * `servedInstanceKey(identity)`, so the key names the learner scope, the
 * assignment, the step's own occurrence, the approved profile revision, the
 * objective and rubric with their versions, and the generation.
 *
 * It is the same on every device and after every restart, because every
 * part comes from the stored generation. It differs between generations,
 * between occurrences and between profile revisions.
 */
export const STUDIO_STEP_KEY_VERSION = "aivo.lesson-step-key.v1" as const;

const STEP_KEY_PREFIX = ["aivo-studio", "1"] as const;

export function studioStepKey(delivery: { studio: Pick<Studio, "id" | "version"> } & ServedLessonIdentity): string {
  const identity = deliveryIdentity(delivery);
  return [...STEP_KEY_PREFIX, identity.learnerKey, delivery.studio.id, delivery.studio.version, servedInstanceKey(identity)].map(encodeURIComponent).join("/");
}

export interface ParsedStudioStepKey {
  identity: ServedLessonIdentity;
  studioId: string;
  studioVersion: string;
}

/**
 * Read a step key back into the identity it names, or null when it is not a
 * well-formed key of a served step. A server uses this to find the step a
 * save or a check is about; it then authorizes that identity against its own
 * records. The key is a name, never proof of access.
 */
export function parseStudioStepKey(key: unknown): ParsedStudioStepKey | null {
  if (typeof key !== "string" || key.length > 16_384) return null;
  const parts = key.split("/");
  if (parts.length !== 6 || parts[0] !== STEP_KEY_PREFIX[0] || parts[1] !== STEP_KEY_PREFIX[1]) return null;
  let learnerKey: string, studioId: string, studioVersion: string, instance: unknown;
  try {
    [learnerKey, studioId, studioVersion] = parts.slice(2, 5).map(decodeURIComponent) as [string, string, string];
    instance = JSON.parse(decodeURIComponent(parts[5]!));
  } catch {
    return null;
  }
  if (!Array.isArray(instance) || instance.length !== SERVED_PIN_NAMES.length + 2 || instance[0] !== "served") return null;
  const values = instance.slice(1) as unknown[];
  const candidate = { ...Object.fromEntries(SERVED_PIN_NAMES.map((name, index) => [name, values[index]])), generationId: values[SERVED_PIN_NAMES.length] };
  const identity = servedLessonIdentitySchema.safeParse(candidate);
  if (!identity.success || identity.data.learnerKey !== learnerKey) return null;
  if (!servedIdentifierSchema.safeParse(studioId).success || !servedIdentifierSchema.safeParse(studioVersion).success) return null;
  const parsed: ParsedStudioStepKey = { identity: identity.data, studioId, studioVersion };
  // Only a canonical key is accepted, so one step has exactly one key.
  return studioStepKey({ ...identity.data, studio: { id: studioId, version: studioVersion } }) === key ? parsed : null;
}

/** A step key on the wire. */
export const studioStepKeySchema = z
  .string()
  .min(1)
  .max(16_384)
  .refine((value) => parseStudioStepKey(value) !== null, { message: "must be a step key of a served step" });
