/**
 * D02/D03 domain-task contract (§15/§16): the versioned, per-tutor activity
 * payload a step may carry as `step.domainTask`. Schemas are named
 * {TUTOR}-{CONSTRUCT}@v{major}; clients render them through the
 * DomainSurfaceSlot registry keyed by `schema`, and send their work back as
 * `answer.domainResponse = {schema, value}` — never graded client-side.
 */
import { z } from "zod";
import {
  WHOLE_LEARNER_PAYLOAD_SCHEMAS,
  WHOLE_LEARNER_SCHEMAS,
  WHOLE_LEARNER_UNSCORED,
} from "./whole-learner/schemas.js";
import { sentencePayloadSchema, tensePayloadSchema, wordProblemPayloadSchema } from "./task-support/schemas.js";

export const DOMAIN_TASK_SCHEMAS = [
  "NOVA-RATIO@v1",
  "SAGE-DEC@v1",
  "SAGE-FLU@v1",
  "SAGE-COMP@v1",
  "SAGE-WRI@v1",
  "ECHO-COMM@v1",
  "PIXEL-CODE@v1",
  "MUSE-PROC@v1",
  "SPARK-POE@v1",
  "CHR-SEQ@v1",
  "CHR-SRC@v1",
  "ATL-MAP@v1",
  "CAD-BEAT@v1",
  "CAD-NOTE@v1",
  "VIG-HLTH@v1",
  "LING-L@v1",
  "LING-R@v1",
  "LING-S@v1",
  "LING-W@v1",
  "FRG-OUT@v1",
  "FRG-PROC@v1",
  "COMP-SEQ@v1",
  "HAR-ID@v1",
  // task-support@v1 (see ./task-support): word problems, sentence
  // construction and tense/time, with per-dimension evidence. `LANG-*` is a
  // shared family served by Sage, Echo and Lingua; the item's own target
  // language (never the UI locale) decides the rubric.
  "NOVA-WP@v1",
  "LANG-SENT@v1",
  "LANG-TENSE@v1",
] as const;
export const ALL_DOMAIN_TASK_SCHEMAS = [...DOMAIN_TASK_SCHEMAS, ...WHOLE_LEARNER_SCHEMAS] as const;
export type DomainTaskSchema = (typeof ALL_DOMAIN_TASK_SCHEMAS)[number];

/**
 * CR-A (listening stimulus): a real, authored, playable stimulus on a
 * listening identification item — the note a CAD-NOTE item asks the learner
 * to name. It is AUTHORED on the bank item and passed through as written:
 * nothing in any runtime builds one, and none is ever derived from the
 * item's answer key. The bank refuses, at authoring and again at serve time,
 * a stimulus whose URL or transcript names the keyed answer (learning-svc
 * services/banked-domain-response.ts `bankedStimulusIssues`).
 *
 * Absent = the item has nothing to play. A surface then shows that the
 * sound is not available and sends the unscored alternative
 * (`bankedUnscoredAlternate("stimulus_unavailable")`); the server does not
 * credit an answer to a listening item that has no stimulus.
 */
export const DOMAIN_TASK_STIMULUS_MAX_URL_LENGTH = 2048;
export const domainTaskStimulusSchema = z
  .object({
    kind: z.literal("audio"),
    /** An absolute https URL of the audio. */
    url: z.string().min(1).max(DOMAIN_TASK_STIMULUS_MAX_URL_LENGTH),
    /** A text alternative that does not name the answer. */
    transcriptText: z.string().min(1).max(2000).optional(),
  })
  .strict();
export type DomainTaskStimulus = z.infer<typeof domainTaskStimulusSchema>;

/** Listening schemas whose items may carry an authored stimulus. */
export const DOMAIN_TASK_STIMULUS_SCHEMAS = ["CAD-NOTE@v1", "LING-L@v1"] as const;

export function acceptsDomainTaskStimulus(schema: unknown): boolean {
  return typeof schema === "string" && (DOMAIN_TASK_STIMULUS_SCHEMAS as readonly string[]).includes(schema);
}

/**
 * Schemas whose scored answer IDENTIFIES A SOUND: the stimulus is the whole
 * task, so an item with none is never scored. CAD-NOTE is the one such
 * auto-scored family today. (LING-L may carry a stimulus too, but it has no
 * auto scorer and its `audioScript` is its own listening source.)
 */
export const LISTENING_IDENTIFICATION_SCHEMAS = ["CAD-NOTE@v1"] as const;
export type ListeningIdentificationSchema = (typeof LISTENING_IDENTIFICATION_SCHEMAS)[number];

export function isListeningIdentificationSchema(schema: unknown): schema is ListeningIdentificationSchema {
  return typeof schema === "string" && (LISTENING_IDENTIFICATION_SCHEMAS as readonly string[]).includes(schema);
}

/** The served payload's stimulus when it is a well-formed one, else null. */
export function domainTaskStimulusOf(payload: unknown): DomainTaskStimulus | null {
  const raw = payload && typeof payload === "object" && !Array.isArray(payload) ? (payload as { stimulus?: unknown }).stimulus : undefined;
  const parsed = domainTaskStimulusSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

const base = z.object({
  /** The measured construct this task claims to observe. */
  construct: z.string().min(1),
  /** Whether the runtime's scorer credits the response; unscored kinds are
   *  participation/reflection and never count toward mastery either way. */
  scored: z.boolean(),
  payload: z.record(z.unknown()),
});

/** Per-schema payload contracts. Loose where the runtime is the author. */
const payloads: Record<DomainTaskSchema, z.ZodTypeAny> = {
  ...WHOLE_LEARNER_PAYLOAD_SCHEMAS,
  "NOVA-RATIO@v1": z.object({
    rows: z.array(z.object({ cells: z.array(z.union([z.string(), z.number(), z.null()])) })).min(1),
    prompt: z.string().optional(),
  }),
  "SAGE-DEC@v1": z.object({ words: z.array(z.string()).min(1), target: z.string().optional() }),
  "SAGE-FLU@v1": z.object({ passage: z.string().min(1), wordCount: z.number().optional() }),
  // C6: a question may carry its own stable `id`; without one its id is its
  // index ("0", "1", …) — see bankedQuestionIds in banked-domain-response.ts.
  "SAGE-COMP@v1": z.object({ passage: z.string().min(1), questions: z.array(z.object({ id: z.string().min(1).optional(), q: z.string(), choices: z.array(z.string()).optional() })).min(1) }),
  "SAGE-WRI@v1": z.object({ prompt: z.string().min(1), minWords: z.number().optional() }),
  "ECHO-COMM@v1": z.object({ prompt: z.string().optional(), choices: z.array(z.string()).optional(), aacBoard: z.array(z.string()).optional() }),
  "PIXEL-CODE@v1": z.object({
    program: z.string().optional(),
    /** The existing isolated-execution result shape (sandboxed run output). */
    execution: z
      .object({
        status: z.enum(["ok", "error", "timeout"]).optional(),
        stdout: z.string().optional(),
        error: z.string().optional(),
      })
      .optional(),
    goal: z.string().optional(),
  }),
  "MUSE-PROC@v1": z.object({ medium: z.string().optional(), prompt: z.string().min(1), unscoredReflection: z.boolean().optional() }),
  "SPARK-POE@v1": z.object({
    prediction: z.string().optional(),
    observationRows: z.array(z.record(z.unknown())).optional(),
    explanation: z.string().optional(),
  }),
  "CHR-SEQ@v1": z.object({ events: z.array(z.string()).min(1) }),
  "CHR-SRC@v1": z.object({ sources: z.array(z.object({ id: z.string(), title: z.string(), snippet: z.string().optional() })).min(1) }),
  "ATL-MAP@v1": z.object({
    routeNodes: z.array(z.object({ id: z.string(), label: z.string() })).optional(),
    /** The text-steps alternative when map rendering isn't reachable. */
    textSteps: z.array(z.string()).optional(),
  }),
  "CAD-BEAT@v1": z.object({ beats: z.number().int().min(2), bpm: z.number().optional() }),
  "CAD-NOTE@v1": z.object({ notes: z.array(z.string()).min(1), stimulus: domainTaskStimulusSchema.optional() }),
  "VIG-HLTH@v1": z.object({ topic: z.string().optional(), choices: z.array(z.string()).optional(), unscoredParticipation: z.boolean().optional() }),
  "LING-L@v1": z.object({ audioScript: z.string().optional(), prompt: z.string().optional(), stimulus: domainTaskStimulusSchema.optional() }),
  "LING-R@v1": z.object({ passage: z.string().min(1), /** read-aloud is OFF for the read variant (§17). */ readAloudOff: z.literal(true).optional() }),
  "LING-S@v1": z.object({ prompt: z.string().min(1), targetUtterance: z.string().optional(), rubricNote: z.string().optional() }),
  "LING-W@v1": z.object({ prompt: z.string().min(1) }),
  "FRG-OUT@v1": z.object({ sections: z.array(z.string()).min(1) }),
  "FRG-PROC@v1": z.object({ steps: z.array(z.string()).min(1) }),
  "COMP-SEQ@v1": z.object({ steps: z.array(z.string()).min(1) }),
  "HAR-ID@v1": z.object({
    /** Multi-answer identification; `share` is skippable and routes to the
     *  existing safety flow — never a required disclosure. */
    items: z.array(z.object({ id: z.string(), label: z.string() })).min(1),
    multiAnswer: z.literal(true),
    shareSkippable: z.literal(true),
  }),
  "NOVA-WP@v1": wordProblemPayloadSchema,
  "LANG-SENT@v1": sentencePayloadSchema,
  "LANG-TENSE@v1": tensePayloadSchema,
};

export const domainTaskSchema = (schema: DomainTaskSchema) =>
  base.extend({
    schema: z.literal(schema),
    payload: payloads[schema],
    scored: (WHOLE_LEARNER_UNSCORED as readonly string[]).includes(schema)
      ? z.literal(false)
      : z.boolean(),
  });

export const domainTaskUnionSchema = z.discriminatedUnion(
  "schema",
  ALL_DOMAIN_TASK_SCHEMAS.map((s) => domainTaskSchema(s)) as unknown as [
    z.ZodDiscriminatedUnionOption<"schema">,
    ...z.ZodDiscriminatedUnionOption<"schema">[],
  ],
);
export type DomainTask = z.infer<typeof domainTaskUnionSchema>;

/** The wire response a surface sends back inside the answer body. */
export const domainResponseSchema = z.object({
  schema: z.string().min(1),
  value: z.unknown(),
});
export type DomainResponse = z.infer<typeof domainResponseSchema>;

/** Lingua lesson languages on the step's domainTask context (§16 D02). */
export const lessonLanguagesSchema = z.object({
  uiLocale: z.string().min(1),
  instructionLanguage: z.string().min(1),
  targetLanguage: z.string().nullable(),
  responseLanguage: z.string().nullable(),
});
