/**
 * teaching-program/v1 — a versioned, target-bound teaching program.
 *
 * A program is the NEUTRAL pedagogical core of a lesson: the objective it is
 * bound to, the ordered teaching graph (orient → prerequisite check → explain
 * → worked model → guided → misconception reteach → independent → transfer →
 * reflect), every worked model's ordered reasoning beats over a semantic
 * state, and every learner item's semantic stimulus and key. It carries no
 * learner-facing words of its own except mathematical notation.
 *
 * A REALIZATION supplies the words and the drawing context for one qualified
 * learning context (a plain bar, a train cargo panel, orange sectors …). The
 * compiler (`compile.ts`) validates both, merges them and emits an ordinary
 * `Lesson` that every existing runtime, scorer, outbox and client already
 * understands — the program does not introduce a second player state, a
 * second stage vocabulary or a client mastery store. Stages map onto the six
 * fixed `LESSON_STAGES`; evidence purpose maps onto `TASK_PURPOSES`.
 *
 * Model answers in a worked model are public by design (it is a
 * demonstration). Item keys stay on the stored step and are stripped by the
 * existing client projection.
 */
import { z } from "zod";
import { AREA_WHOLE_SHAPES, FRACTION_CONSTRUCTS } from "./area-fraction.js";

export const TEACHING_PROGRAM_SCHEMA = "teaching-program/v1" as const;
export const TEACHING_COMPILER_VERSION = "teaching-compiler/1" as const;
/** Wire schema of the client-safe worked-model block on a compiled step. */
export const WORKED_MODEL_SCHEMA = "worked-model/v1" as const;

/**
 * Instructional level, kept separate from age register and reading demand.
 * PRE_K is its own identity: it is never an alias of K.
 */
export const INSTRUCTIONAL_LEVELS = ["PRE_K", "K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"] as const;
export type InstructionalLevel = (typeof INSTRUCTIONAL_LEVELS)[number];

/** Presentation register — how grown-up the words and art read. Never the concept level. */
export const AGE_REGISTERS = ["early", "child", "teen"] as const;
export type AgeRegister = (typeof AGE_REGISTERS)[number];

/** Teaching-graph node roles. */
export const TEACHING_NODE_ROLES = [
  "orient",
  "prerequisite_check",
  "explain",
  "model",
  "guided",
  "independent",
  "transfer",
  "rehearsal",
  "reflect",
] as const;
export type TeachingNodeRole = (typeof TEACHING_NODE_ROLES)[number];

/** Beat actions a worked area-fraction model can perform. */
export const MODEL_ACTIONS = ["show_whole", "partition", "highlight", "name", "contrast", "overlay", "recut"] as const;
export type ModelAction = (typeof MODEL_ACTIONS)[number];

/** The semantic state (shape comes from the realization). */
export const coreStateSchema = z.object({
  model: z.literal("area_fraction"),
  wholeSize: z.number().positive().default(1),
  parts: z.array(z.number().positive()).nullable(),
  shaded: z.array(z.number().int().min(0)).default([]),
  label: z.string().nullable().default(null),
});
export type CoreState = z.infer<typeof coreStateSchema>;

export const beatSchema = z.object({
  id: z.string().min(1),
  action: z.enum(MODEL_ACTIONS),
  pre: coreStateSchema,
  post: coreStateSchema,
  /** Semantic entities the beat focuses ("whole", "part:0", "label"). */
  focus: z.array(z.string().min(1)).min(1),
  /** Machine-checkable facts the narration must agree with (see validate.ts). */
  facts: z.array(z.string().min(1)).min(1),
});
export type Beat = z.infer<typeof beatSchema>;

export const itemChoiceSchema = z.object({
  /** Notation or neutral text, e.g. "1/3". Realizations may relabel only non-notation choices. */
  key: z.string().min(1),
  correct: z.boolean().optional(),
  /** Misconception this choice reveals when picked (e.g. "part_to_part"). */
  misconceptionId: z.string().min(1).optional(),
});

export const itemSchema = z.object({
  id: z.string().min(1),
  /** States drawn as the stimulus, in order. Labels must stay null (no answer on the picture). */
  stimulus: z.array(coreStateSchema).min(1).max(3),
  choices: z.array(itemChoiceSchema).min(2).max(4),
  /** What the item asks the learner to identify — its mathematical identity. */
  answerFingerprint: z.string().min(1),
});
export type TeachingItem = z.infer<typeof itemSchema>;

const nodeBase = {
  id: z.string().min(1),
  /** Whether the node works the bound target or a declared prerequisite bridge. */
  objectiveRole: z.enum(["target", "bridge"]).default("target"),
};

export const teachingNodeSchema = z.discriminatedUnion("role", [
  z.object({ ...nodeBase, role: z.literal("orient") }),
  z.object({
    ...nodeBase,
    role: z.literal("prerequisite_check"),
    prerequisiteId: z.string().min(1),
    /** A non-penalizing novice route must exist ("I'm new — teach me"). */
    offersNoviceRoute: z.literal(true),
  }),
  z.object({ ...nodeBase, role: z.literal("explain") }),
  z.object({
    ...nodeBase,
    role: z.literal("model"),
    /** Representation id; a reteach must use a different one. */
    representation: z.string().min(1),
    beats: z.array(beatSchema).min(3),
  }),
  z.object({
    ...nodeBase,
    role: z.literal("guided"),
    item: itemSchema,
    /**
     * Contingent reteach when the learner does not get this on the first try:
     * a different representation, then a fresh supported item.
     */
    reteach: z
      .object({
        misconceptionId: z.string().min(1),
        representation: z.string().min(1),
        beats: z.array(beatSchema).min(2),
        followUp: itemSchema,
      })
      .optional(),
  }),
  z.object({ ...nodeBase, role: z.literal("independent"), item: itemSchema }),
  z.object({ ...nodeBase, role: z.literal("transfer"), item: itemSchema }),
  /** Say-it-with-me rehearsal of a modeled sentence: participation, never a check. */
  z.object({ ...nodeBase, role: z.literal("rehearsal") }),
  z.object({ ...nodeBase, role: z.literal("reflect") }),
]);
export type TeachingNode = z.infer<typeof teachingNodeSchema>;

export const teachingProgramSchema = z.object({
  schema: z.literal(TEACHING_PROGRAM_SCHEMA),
  id: z.string().min(1),
  version: z.number().int().min(1),
  tutorSlug: z.string().min(1),
  domain: z.string().min(1),
  subdomain: z.string().min(1),
  objective: z.object({
    /** Canonical skill-graph id (BX01) — the ONLY target this program credits. */
    targetSkillId: z.string().min(1),
    /** Adult-facing standard code, e.g. "3.NF.A.1". */
    standardCode: z.string().min(1),
    construct: z.enum(FRACTION_CONSTRUCTS),
    /** Representations the construct admits; a theme may only choose among these. */
    allowedShapes: z.array(z.enum(AREA_WHOLE_SHAPES)).min(1),
  }),
  instructionalLevel: z.enum(INSTRUCTIONAL_LEVELS),
  /** Grade span the content is written for (selector syntax). */
  gradeBand: z.string().min(1),
  instructionLanguage: z.string().min(2),
  prerequisites: z.array(z.object({ id: z.string().min(1), skillId: z.string().nullable() })).default([]),
  nodes: z.array(teachingNodeSchema).min(5),
  /**
   * Phase exemptions must name their reason (prior-mastery policy or domain
   * pedagogy). Empty for a full teaching program.
   */
  exemptions: z.array(z.object({ role: z.enum(TEACHING_NODE_ROLES), reason: z.string().min(10) })).default([]),
  /** Learner-facing next action after this program. */
  nextObjective: z.object({ skillId: z.string().nullable(), label: z.string().min(1) }),
});
export type TeachingProgram = z.infer<typeof teachingProgramSchema>;

// ---------------------------------------------------------------------------
// Realization — the words and drawing context for ONE qualified context
// ---------------------------------------------------------------------------

export const beatCopySchema = z.object({
  narration: z.string().min(1),
  caption: z.string().min(1),
  why: z.string().min(1),
  /** Static text equivalent of the post-state picture (screen reader, no-motion, no-image). */
  staticEquivalent: z.string().min(1),
});
export type BeatCopy = z.infer<typeof beatCopySchema>;

export const itemCopySchema = z.object({
  prompt: z.string().min(1),
  simplePrompt: z.string().min(1),
  hints: z.array(z.string().min(1)).min(1).max(3),
  anotherWay: z.string().min(1),
  feedbackRight: z.string().min(1),
  /** Text equivalent of each stimulus state, WITHOUT the answer. */
  stimulusText: z.array(z.string().min(1)).min(1),
  /** Optional learner-facing text for non-notation choice keys. */
  choiceText: z.record(z.string().min(1)).optional(),
});
export type ItemCopy = z.infer<typeof itemCopySchema>;

/** Qualification status of a realization. Only `qualified` may be served. */
export const REALIZATION_STATUSES = ["qualified", "needs_review", "quarantined"] as const;
export type RealizationStatus = (typeof REALIZATION_STATUSES)[number];

export const realizationSchema = z.object({
  /** Context id, e.g. "neutral.bar", "trains.cargo-panel". */
  contextId: z.string().min(1),
  /** Interest slugs (special-interest-engine vocabulary) this context realizes. Empty = neutral. */
  interestSlugs: z.array(z.string().min(1)),
  /** Presentation registers this copy and art are written for. */
  registers: z.array(z.enum(AGE_REGISTERS)).min(1),
  /** True when the realization avoids sound words / loud imagery (sound-sensitive learners). */
  quiet: z.boolean(),
  shape: z.enum(AREA_WHOLE_SHAPES),
  status: z.enum(REALIZATION_STATUSES),
  /** Content version of THIS realization (independent of the program version). */
  version: z.number().int().min(1),
  /** Words a substantive realization must actually use (checked by the validator). */
  lexicon: z.array(z.string().min(1)).min(2),
  /** Learner-safe nouns the renderer uses to draw and label the context. */
  skin: z.object({
    wholeNoun: z.string().min(1),
    partNoun: z.string().min(1),
    /** Renderer skin id; clients without it draw the neutral shape. */
    art: z.enum(["plain", "cargo_panel", "orange", "apple"]),
  }),
  lesson: z.object({
    title: z.string().min(1),
    why: z.string().min(1),
    byEnd: z.string().min(1),
    /** Neutral "we'll use / we'll check" language — never an unevidenced "you already know". */
    welcomeCheck: z.string().min(1),
  }),
  orient: z.object({ prompt: z.string().min(1) }),
  prerequisiteCheck: z.object({
    prompt: z.string().min(1),
    choices: z.array(z.string().min(1)).length(3),
    brainWhy: z.string().min(1),
  }),
  explain: z.object({
    title: z.string().min(1),
    prompt: z.string().min(1),
    chunks: z.array(z.string().min(1)).min(2).max(4),
    vocab: z.array(z.string().min(1)).max(3),
  }),
  /** Title + framing prompt per model node id and per guided node's reteach (`<nodeId>.reteach`). */
  models: z.record(z.object({ title: z.string().min(1), prompt: z.string().min(1) })),
  /** Copy per beat id (model beats and reteach beats). */
  beats: z.record(beatCopySchema),
  /** Copy per item id (guided items, reteach follow-ups, independent, transfer). */
  items: z.record(itemCopySchema),
  rehearsal: z.object({ prompt: z.string().min(1), modeledLine: z.string().min(1) }),
  reflect: z.object({ prompt: z.string().min(1), choices: z.array(z.string().min(1)).min(2).max(4) }),
});
export type TeachingRealization = z.infer<typeof realizationSchema>;
