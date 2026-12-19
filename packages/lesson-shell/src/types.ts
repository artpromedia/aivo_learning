import type { ResponseInterpretation } from "./score.js";
/**
 * Adaptive Lesson Shell: the shared contract between the learning brain,
 * the lesson runtime (learning-svc + the web in-process fallback) and the
 * learner-facing shell renderer.
 *
 * Source of truth: design handoff `design_handoff_lesson_shell/specs/03-DATA-AND-API.md`.
 * The shell is a *renderer* for `Lesson`/`Step` scripts composed server-side;
 * the client never invents pedagogy. Every payload in this file is
 * learner-safe by construction: no diagnoses, no IEP labels, no internal
 * levels. Accommodation state travels only as boolean render flags.
 */
import { z } from "zod";
import type { LearnerStageCapabilities } from "@aivo/tutor-surface-protocol";
import { ATTEMPT_KEY_INVALID_MESSAGE, ATTEMPT_KEY_MAX_LENGTH, isValidAttemptKey } from "./answer-receipt.js";
import type { WhyLessonDescriptor } from "@aivo/aivo-intelligence-contracts";
import type { TutorKey } from "@aivo/billing-entitlements";
import { sceneSpecSchema } from "@aivo/content-pack/scene-spec";
import type { SceneResponse } from "@aivo/content-pack/scene-answer";
import type { ClientSceneSpec } from "@aivo/content-pack/scene-client";
import type { ExplainerUnavailableReason, LessonExplainerDescriptor } from "@aivo/lesson-media";
import type { LessonSupportsWire } from "./support-wire.js";
import type { BankedResponseReceipt } from "./banked-domain-response.js";
import type { TeachingCursor, TeachingShellLedger, TeachingStepAssistance, TeachingVariantSelection } from "./teaching-runtime.js";
import { answerPinsSchema } from "./support-wire.js";
import { learnerWorkSubmissionSchema, type LearnerWorkReceipt } from "./learner-work.js";
import { homeworkStepSchema, type HomeworkEvidenceReceipt } from "./homework-step.js";
import { studioPracticeTurnSchema, type PracticeTurnVerdict } from "./studio-practice-turn.js";
import { stepActivitySchema, studioTaskV1Schema, type ClientStudioTask, type ClientStepActivity } from "./generated-activity-contract.js";
import { evidenceFormSchema } from "./constructed-response.js";
import { studioSubmissionSchema } from "./studio-response.js";
import type { WorkEvidenceReceipt } from "./work-evidence.js";
import {
  domainTaskSupportBindingSchema,
  taskBindingSchema,
  type DomainTaskSupportBinding,
  type TaskEvidenceReceipt,
  type TaskSupportLedger,
} from "./task-support/schemas.js";
import type { ConstructRole, EvidenceDimension, DimensionStatus, TaskDemand } from "./task-support/vocabulary.js";
import { taskUnderstandingSchema } from "./task-support/understanding.js";
import { lessonTeachingSchema, workedModelSchema, type LessonTeaching } from "./teaching/wire.js";
import { teachingSegmentSchema } from "./teaching-segment.js";
import { expectedAnswerFormSchema, workModeSchema } from "./work-mode.js";
import type { SubjectCheckSpec } from "@aivo/scoring";

// ---------------------------------------------------------------------------
// Lesson script schema (specs/03 §1)
// ---------------------------------------------------------------------------

/** The six fixed lesson stages, in roadmap order. */
export const LESSON_STAGES = ["ready", "learn", "guided", "practice", "show", "reflect"] as const;
export type LessonStage = (typeof LESSON_STAGES)[number];

// ---------------------------------------------------------------------------
// Decision-closure shared vocabulary (design handoff rev 2, Part 3 §15–§16).
// All OPTIONAL everywhere — payloads persisted/served before these fields
// existed keep parsing byte-identical, and an absent field renders nothing,
// never a guessed value.
// ---------------------------------------------------------------------------

/** What a step is FOR in evidence terms; the stage list is presentation order. */
export const TASK_PURPOSES = [
  "entry_check",
  "teaching",
  "practice",
  "independent_check",
  "retention",
  "transfer",
  "reflection",
] as const;
export type TaskPurpose = (typeof TASK_PURPOSES)[number];

/** How much of an observation is the learner's own work (R2). */
export const OBSERVATION_INDEPENDENCE = ["independent", "guided", "supported"] as const;
export type ObservationIndependence = (typeof OBSERVATION_INDEPENDENCE)[number];

/** Whether the result is evidence at all, and why not when it is not (R2). */
export const RESULT_VALIDITY = ["valid", "inconclusive", "access_barrier", "unscored"] as const;
export type ResultValidity = (typeof RESULT_VALIDITY)[number];

/** Target vs bridge on immutable objective terms — a bridge never credits the target. */
export type ObjectiveRole = "target" | "bridge";

/** How the learner entered this session (D05); affects attribution copy only. */
export const ENTRY_SOURCES = ["self", "teacher_assigned", "homework_upload", "parent_assigned"] as const;
export type EntrySource = (typeof ENTRY_SOURCES)[number];

/**
 * The four language axes (D02). Switching `uiLocale` NEVER alters the
 * objective, the target language or the response language; a null target/
 * response language means the domain has none.
 */
export interface LessonLanguages {
  uiLocale: string;
  instructionLanguage: string;
  targetLanguage: string | null;
  responseLanguage: string | null;
}

export const STEP_KINDS = [
  "welcome",
  "checkin",
  "teach",
  "guided",
  "mcq",
  "speak",
  "order",
  "reflect",
  "exit",
  "intake",
  // Learner Stage step kinds (design_handoff_learner_stage; SceneSpec v1
  // in @aivo/content-pack renders through these):
  /** Concrete manipulative scene, drag/tap-tap items into zones. */
  "manipulate",
  /** Full-stage ink canvas / handwriting answer (InkAssessor, ADR-003). */
  "ink",
  /** Learner-paced movement counter, real jumps, never a timer. */
  "move",
  /** Rhythm pads, hear the beat, then echo it back. */
  "pads",
  // WS7 additional lesson types (story & game step sets):
  /** Narrative story episode beat (read/listen, optional branching prompt). */
  "story",
  /** Structured deterministic game challenge round (scored via keyed choice/order/scene). */
  "game",
] as const;
export type StepKind = (typeof STEP_KINDS)[number];

export const choiceSchema = z.object({
  /** Choice label (learner-facing). */
  t: z.string().min(1),
  /** Optional decorating emoji (aria-hidden in the renderer). */
  e: z.string().optional(),
  /**
   * SERVER-HELD answer key. Present on the stored/authored step only: the
   * wire lesson a learner client receives is passed through
   * `projectLessonForClient`, which strips it (A06). Renderers learn the
   * right answer solely through `AnswerResponse.reveal` on a support verdict.
   */
  correct: z.boolean().optional(),
  /**
   * SERVER-HELD (scored-lesson/v1): what picking THIS wrong choice shows and
   * the reply written for it. `id` names the misconception for adult
   * surfaces and the next-action decision; `feedback` is the neutral,
   * learner-facing line the wrong-answer verdict carries in place of the
   * step's generic first hint. Stripped from the wire with `correct`: a
   * choice that carries one is, by construction, not the keyed choice.
   */
  misconception: z.object({ id: z.string().min(1), feedback: z.string().min(1) }).optional(),
});
export type Choice = z.infer<typeof choiceSchema>;

export const orderItemSchema = z.object({
  t: z.string().min(1),
  e: z.string().optional(),
});
export type OrderItem = z.infer<typeof orderItemSchema>;

/** Authored design literal (`#RRGGBB`); the renderer falls back to the tutor color. */
const hexColor = z.string().regex(/^#[0-9A-Fa-f]{6}$/);

export const visualSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("bars"),
    bars: z
      .array(
        z.object({
          den: z.number().int().min(1).max(24),
          fill: z.number().int().min(0),
          label: z.string(),
          /**
           * Per-series color. Comparison steps read far better when the two
           * quantities are visually distinct (design W2 §5.1 authors 3/4 in
           * the Nova violet and 2/3 in the teal). Omitted → tutor color.
           */
          color: hexColor.optional(),
        }),
      )
      .min(1)
      .max(4),
    /**
     * The SAME quantities on a number line. When present the learner can
     * switch representation in place ("show another way", W2 §5.1) instead
     * of being told a switch happened that never happens. Authored, never
     * derived: the composer decides whether a number line is meaningful for
     * the step's quantities.
     */
    numberline: z
      .object({
        fromLabel: z.string().min(1),
        toLabel: z.string().min(1),
        points: z
          .array(
            z.object({
              /** Position as a 0–1 fraction of the line. */
              at: z.number().min(0).max(1),
              label: z.string().min(1),
              color: hexColor.optional(),
            }),
          )
          .min(1)
          .max(4),
      })
      .optional(),
  }),
  z.object({
    type: z.literal("sentence"),
    words: z.array(z.string()).min(1),
    /** Indexes of the highlighted target word(s). */
    hot: z.array(z.number().int().min(0)).optional(),
    /** Indexes of clue words revealed on hint/answer. */
    clue: z.array(z.number().int().min(0)).optional(),
  }),
  /**
   * Continuous reading passage (design W2 §5.2). Sentence-grained so the
   * narrator-follow highlight lands on real authored boundaries rather than
   * a guessed split, and so a screen reader still reads one flowing text.
   */
  z.object({
    type: z.literal("passage"),
    sentences: z.array(z.string().min(1)).min(1).max(8),
    /**
     * Indexes the narrator-follow highlight covers. Authored: the highlight
     * marks where the read-aloud voice is, so it never claims to track audio
     * the shell is not actually playing.
     */
    narrated: z.array(z.number().int().min(0)).optional(),
    /** Glossed words surfaced as tap-to-hear chips beside the passage. */
    terms: z
      .array(z.object({ term: z.string().min(1), gloss: z.string().min(1) }))
      .max(6)
      .optional(),
  }),
  z.object({
    type: z.literal("scene"),
    emoji: z.string().min(1),
    caption: z.string().min(1),
  }),
]);
export type StepVisual = z.infer<typeof visualSchema>;

export const stepSchema = z.object({
  id: z.string().min(1),
  stage: z.enum(LESSON_STAGES),
  kind: z.enum(STEP_KINDS),
  /** Main learner-facing prompt. `welcome` steps compose it from the lesson header. */
  prompt: z.string().default(""),
  /** simplifiedCopy variant; the composer promotes it when the flag is on. */
  simplePrompt: z.string().optional(),
  /** Teach-step card title. */
  title: z.string().optional(),
  visual: visualSchema.optional(),
  /** Teach steps: one idea per chunk; chunked profiles page them one at a time. */
  chunks: z.array(z.string()).optional(),
  vocab: z.array(z.string()).optional(),
  /**
   * Teach steps (teaching-segment/v1): the teacher demonstration a renderer
   * mounts in teacher-model mode, then hands to the learner. Unscored by
   * construction; a client without a renderer for the model kind shows the
   * authored chunks instead.
   */
  teaching: teachingSegmentSchema.optional(),
  choices: z.array(choiceSchema).optional(),
  /** Index subset rendered when the reducedChoices flag is on. */
  reduced: z.array(z.number().int().min(0)).optional(),
  items: z.array(orderItemSchema).optional(),
  /** Correct ordering as indexes into `items`. SERVER-HELD key (stripped from the wire lesson, see `choices[].correct`). */
  answer: z.array(z.number().int().min(0)).optional(),
  /** Pixel-style output line shown when an order step "runs". */
  runLine: z.string().optional(),
  /** Speak steps: the modelled/expected utterance (used for gentle matching). */
  micSeed: z.string().optional(),
  micLabel: z.string().optional(),
  /**
   * B05 (frontend audit F09): the language the model utterance should be
   * SPOKEN in when it is not the UI locale — the client calls TTS with
   * `speechTarget.lang` (BCP-47) independent of the chrome language, so a
   * Lingua "hola" never plays in the English voice. Set on every Lingua
   * speak step and on any step whose modelled line is in another language.
   * Survives composition (declared here, so zod keeps it) and the client
   * projection (the rest-spread passes it through).
   */
  speechTarget: z
    .object({
      /** BCP-47 tag of the modelled utterance, e.g. "es-ES". */
      lang: z.string().min(2).max(35),
      /** Optional voice hint for the TTS engine (never a hard requirement). */
      voiceHint: z.string().max(80).optional(),
    })
    .optional(),
  /**
   * B10 (Lingua speaking capture): the declared utterance-match tolerance a
   * SPEECH response is scored with — the minimum ordered-token coverage of
   * the expected utterance (`micSeed`, or the LING-S payload's
   * `targetUtterance`) the verified transcript must reach, 0..1. Absent →
   * the runtime default (0.6). Never applied to a typed fallback.
   */
  speechTolerance: z.number().min(0).max(1).optional(),
  /**
   * Speech steps: how to make the sound with your mouth (design W2 §5.6).
   * Articulation practice is unusable without the placement cue: the
   * modelled audio alone excludes anyone who can't hear it clearly.
   */
  mouthCue: z
    .object({
      /** Decorative glyph for the cue card (aria-hidden; the tip carries the meaning). */
      glyph: z.string().min(1),
      /** The target sound as a learner reads it, e.g. "sh". */
      sound: z.string().min(1),
      /** Placement in child words, e.g. "Lips forward, quiet breath". */
      tip: z.string().min(1),
    })
    .optional(),
  /** Move steps: target number of movements. Learner-paced, never a timer. */
  moves: z.number().int().min(1).max(20).optional(),
  /**
   * Manipulate steps: the SceneSpec v1 the Stage renders. Correctness is
   * evaluated deterministically from `scene.answer` (`evaluateSceneAnswer`)
   * server-side ONLY, never by the client and never by a model. The wire
   * step carries the `ClientSceneSpec` projection (stimulus + affordances,
   * no scoring key — see `projectLessonForClient`).
   */
  scene: sceneSpecSchema.optional(),
  /** Order/pads steps: per-item tone frequencies (Hz) played on correct picks. */
  tones: z.array(z.number()).optional(),
  /** Homework intake: subject chips. */
  subjects: z.array(choiceSchema).optional(),
  /** Ordered scaffolds (≤3). Wrong answer #1 auto-reveals hints[0]. */
  hints: z.array(z.string()).max(3).default([]),
  /** Alternate representation opened in solve-together / "another way". */
  anotherWay: z.string().optional(),
  /** Learner-safe personalization rationale ("Why this?"). Authored copy only. */
  brainWhy: z.string().optional(),
  /**
   * Explicit difficulty tier (Phase 2, G2). "challenge" marks above-band
   * stretch steps the composer softens for below/approaching learners and
   * the runtime trims after repeated struggle. Structured metadata: the
   * legacy behaviour of substring-matching the learner-facing brainWhy copy
   * remains only as a fallback for untagged authored templates.
   */
  difficultyTier: z.enum(["support", "core", "challenge"]).optional(),
  /** TTS script when it should differ from the prompt. */
  readAloud: z.string().optional(),
  /**
   * scored-lesson/v1: on this step the read-aloud script is the DIRECTIONS
   * only. The stimulus and the choices are what the learner reads, so audio
   * that speaks either one reads the target for the learner. A client that
   * offers that audio reports it (`read_aloud_requested` with
   * `payload.scope` "stimulus" or "choices"); the server records the
   * exposure and the answer is guided practice (`target_read_aloud`), never
   * independent evidence. Spoken directions leave the evidence untouched.
   */
  readAloudScope: z.enum(["directions_only"]).optional(),
  /**
   * Presentation morph applied by the agent's accepted `switch_modality`
   * action (GAP TAP-12; the pure writer is `applySwitchModality` in
   * agent-structural.ts). NEVER authored in templates and never persisted
   * server-side, a client-side re-presentation of the SAME step: choices,
   * answers, scoring, hints and identity are untouched by construction.
   */
  presentation: z
    .object({
      modality: z.enum(["visual", "auditory", "kinesthetic", "reading"]),
      /** Visual emphasis: the step's authored visual leads before the prompt. */
      visualsFirst: z.boolean().optional(),
      /** Auditory emphasis: the prompt/readAloud script is spoken on presentation. */
      autoReadAloud: z.boolean().optional(),
      /** Reading emphasis: the authored simplePrompt wording renders. */
      simplifiedText: z.boolean().optional(),
    })
    .optional(),
  feedbackRight: z.string().optional(),
  /** Mastery points granted on success (full credit; ladder scales it down). Server-held: the wire lesson omits it, the verdict reports what was earned. */
  masteryDelta: z.number().min(0).max(25).optional(),
  /** Show-what-you-know: first hint carries no credit penalty. */
  noHintPenalty: z.boolean().optional(),
  isCheck: z.boolean().optional(),
  /** Evidence purpose of the step (§15); absent on lessons authored before it. */
  purpose: z.enum(TASK_PURPOSES).optional(),
  /** The measured construct this step claims to observe (D01/D02). */
  constructId: z.string().optional(),
  /** Whether the step works the target or a prerequisite bridge. */
  objectiveRole: z.enum(["target", "bridge"]).optional(),
  /**
   * D02/D03: the versioned domain activity this step runs (§15/§16). The
   * surface registry keys on `domainTask.schema`; absent → general practice.
   */
  domainTask: z
    .object({
      schema: z.string().min(1),
      construct: z.string().min(1),
      scored: z.boolean(),
      payload: z.record(z.unknown()),
      /**
       * abc-design §A: a banked item reference ({itemKey, version}). The
       * server hydrates `payload` from the approved bank row at serve time
       * and resolves the server-held answer key at score time — the key
       * itself is never placed on the step or the client projection.
       */
      itemRef: z
        .object({
          itemKey: z.string().min(1),
          version: z.number().int().min(1),
        })
        .optional(),
      /**
       * task-support@v1 binding facts the SERVER set when it bound a reviewed
       * item to this step (capability, entry stage from prior evidence,
       * construct role). Client-visible; carries no key.
       */
      taskSupport: domainTaskSupportBindingSchema.optional(),
    })
    .optional(),
  /**
   * homework-program/v2 (homework-step/v1): what this step is in a compiled
   * typed-homework program and how the learner gives evidence on it: the
   * task's construct, the evidence method chosen from it, what each served
   * choice means, and, on the step check, whose work is checked. Set by the
   * compiler only. Absent on every authored lesson and on a program compiled
   * before v2, which keeps its stored shape and scoring. Carries no key.
   */
  homework: homeworkStepSchema.optional(),
  /**
   * studio-practice-turn/v1: what this step is in a compiled studio practice
   * lesson (studio-practice/v1): the learner's own try (with the work it can
   * take, as a learner-work/v1 envelope, and its explicit ways out), a
   * self-rating, or the closing preference. Set by the compiler only. Always
   * practice: it carries no key and leads to no check. Absent on every other
   * lesson and on a practice lesson stored before the contract, which keeps
   * its stored shape and behaviour.
   */
  practiceTurn: studioPracticeTurnSchema.optional(),
  /**
   * task-support@v1 cross-subject task understanding: server-computed
   * anchors (offsets into THIS step's prompt) for the relation language the
   * subject's policy names, plus the question sentence. Never a rewrite.
   */
  taskUnderstanding: taskUnderstandingSchema.optional(),
  /**
   * teaching-program/v1: the client-safe worked model (demonstration beats
   * or an item's unlabeled stimulus pictures). Additive: a client that does
   * not render it falls back to `visual` + `chunks`, which carry the same
   * reviewed instruction.
   */
  teachingModel: workedModelSchema.optional(),
  /**
   * Cross-domain bridge tool (cross-domain-relation/v1 bridge.tool): a short,
   * UNSCORED try-it of the reused routine in this subject's own terms, shown
   * on the bridge teach step. Reviewed content; never an assessment item. A
   * client without the tool shows the step's chunks, which describe it.
   */
  bridgeTool: z
    .discriminatedUnion("kind", [
      z.object({ kind: z.literal("evidence_highlighter"), instruction: z.string().min(1), claim: z.string().min(1), sentences: z.array(z.string().min(1)).min(2).max(8), supportingIndexes: z.array(z.number().int().min(0)).min(1), explanation: z.string().min(1) }),
      z.object({
        kind: z.literal("given_unknown_sorter"),
        instruction: z.string().min(1),
        statements: z.array(z.object({ text: z.string().min(1), role: z.enum(["given", "asked", "extra"]) })).min(2).max(8),
        explanation: z.string().min(1),
      }),
      z.object({ kind: z.literal("observation_table"), instruction: z.string().min(1), claim: z.string().min(1), columns: z.array(z.string().min(1)).min(2).max(6), rows: z.array(z.array(z.string())).min(2).max(8), supportingRowIndex: z.number().int().min(0), explanation: z.string().min(1) }),
    ])
    .optional(),
  /**
   * scored-lesson/v1, SERVER-HELD: for a scene-backed step (a number line, a
   * counter), the wrong response VALUES that show a known misconception and
   * the reply written for each. The scene analogue of a choice's
   * `misconception`; stripped from the wire (a listed value is not the key).
   */
  /**
   * LS2, SERVER-HELD: the subject-native checker (`@aivo/scoring`
   * subject-checker/1) that scores a typed or spoken constructed answer —
   * math equivalence, CER, text evidence, code output, a phrase. Stripped
   * from the wire like every other key.
   */
  subjectCheck: z
    .custom<SubjectCheckSpec>((v) => typeof v === "object" && v !== null && typeof (v as { kind?: unknown }).kind === "string")
    .optional(),
  /**
   * LJ WS6 (SUB-04), SERVER-HELD: rubric + model_review specification for
   * open-ended scored steps where deterministic checking is impossible.
   * Stripped from the wire like `subjectCheck`.
   */
  rubricReview: z
    .object({
      subject: z.string().min(1),
      rubricCriteria: z.array(z.string().min(1)).min(1).max(6),
      requiresModelReview: z.literal(true),
      modelReviewMode: z.enum(["model_review", "adult_or_model_review"]).default("model_review"),
    })
    .optional(),
  /**
   * LJ WS6 (SUB-04): explicit justification when a step of a normally-scored
   * kind is intentionally unscored (e.g., pure breathing/warm-up check-in).
   */
  unscoredReason: z.string().min(1).optional(),
  /**
   * LJ WS6 (SUB-06): canonical Studio tool kind including speech, listening,
   * movement, and performance modalities for non-core subjects.
   */
  studioToolKind: z
    .enum([
      "welcome",
      "teach",
      "story",
      "game",
      "mark",
      "order",
      "model",
      "board",
      "sketch",
      "observe",
      "instruments",
      "compose",
      "speak",
      "speech",
      "listening",
      "movement",
      "performance",
    ])
    .optional(),
  responseMisconceptions: z
    .array(z.object({ value: z.union([z.number(), z.string()]), id: z.string().min(1), feedback: z.string().min(1) }))
    .max(8)
    .optional(),
  /**
   * teaching-program/v1, SERVER-HELD: the contingent reteach a guided step
   * branches to when the learner does not get it on the first try — a
   * different representation, then a FRESH supported item. Never on the
   * wire (its follow-up carries a key); `projectStepForClient` strips it.
   */
  misconceptionReteach: z
    .object({
      misconceptionId: z.string().min(1),
      steps: z.array(z.lazy((): z.ZodTypeAny => stepSchema)).min(1).max(3),
    })
    .optional(),
  /**
   * generated-activity/v1: on a GENERATED step that asks for a response, the
   * template it was realized from and its work contract (bounded task,
   * editable starter, accessible equivalent, response binding, rubric,
   * support ladder, fresh independent check). Written by the realizer, never
   * by a model and never in an authored template. The rubric is SERVER-HELD
   * (`projectStepForClient` removes it).
   */
  activity: stepActivitySchema.optional(),
  /**
   * aivo.studio-task.v1: the client-facing projection of `activity`, for the
   * template kinds that map onto a studio action. Written by the realizer
   * with the work contract and sent to the client unchanged: it holds no
   * key, no answer and no rubric by construction. Absent on a kind with no
   * faithful studio action (the client keeps its existing renderer).
   */
  studioTask: studioTaskV1Schema.optional(),
  /**
   * constructed-response/v1: the evidence form of a fresh independent check
   * (`{ formId, version, fields, assistanceAllowed: false }`), the client
   * projection of a registered constructed-response definition. It holds no
   * criterion and no accepted value, so it is stored on the step and sent
   * unchanged. The definition itself stays server-held and is looked up by
   * `(formId, version)` when a response is scored. A step that carries a
   * form is scored ONLY from a submitted form response: a choice, a tap or
   * an acknowledgement alone never satisfies it. Absent: the step makes no
   * independent constructed-response claim.
   */
  evidenceForm: evidenceFormSchema.optional(),
  /**
   * LJ WS7 (INK-01, INK-05, LJ-D6): working-surface mode for this step
   * (`none` | `scratch` | `show_work` | `answer_by_ink`). Client-visible;
   * carries no answer key.
   */
  workMode: workModeSchema.optional(),
  /** LJ WS7: expected shape of the learner's turned-in ink/scratch work. */
  expectedAnswerForm: expectedAnswerFormSchema.optional(),
  /** WS7: structured narrative episode beat for `story` steps. */
  storyBeat: z
    .object({
      episodeTitle: z.string().min(1),
      narrator: z.string().min(1),
      paragraphs: z.array(z.string().min(1)).min(1).max(6),
      choicePrompt: z.string().min(1).optional(),
    })
    .optional(),
  /** WS7: structured deterministic game challenge round metadata for `game` steps. */
  gameRound: z
    .object({
      mechanic: z.enum(["match_pair", "target_builder", "path_choice", "sorting_sprint"]),
      roundNumber: z.number().int().min(1),
      totalRounds: z.number().int().min(1),
      goalLabel: z.string().min(1),
      scoreTarget: z.number().int().min(1).optional(),
      rules: z.array(z.string().min(1)).min(1).max(4),
    })
    .optional(),
  /** LJ WS4 Step 0 (C-B2): explicit guided worked-example semantics ("I'll start, you finish"). */
  guidedWorkedExample: z
    .object({
      pattern: z.enum(["faded_worked_example", "i_start_you_finish"]),
      tutorTurnPrompt: z.string().min(1),
      learnerTurnPrompt: z.string().min(1),
      blanks: z
        .array(
          z.object({
            id: z.string().min(1),
            hint: z.string().min(1).optional(),
            expectedAnswer: z.string().min(1).optional(),
          }),
        )
        .optional(),
    })
    .optional(),
});
export type Step = z.infer<typeof stepSchema>;
export type { DomainTaskSupportBinding };

/** Answer bodies may carry the domain surface's response (§16 D02/D03) —
 *  persisted server-side; unscored when no scorer exists for the schema. */
export const domainResponseBodySchema = z
  .object({ schema: z.string().min(1), value: z.unknown() })
  .optional();
export type DomainResponseBody = z.infer<typeof domainResponseBodySchema>;

export type Lesson = {
  title: string;
  objective: string;
  why: string;
  already: string[];
  byEnd: string;
  skillCode: string;
  steps: Step[];
  nextUp: string;
  homeworkTie: string | null;
  /** teaching-program/v1 public provenance; absent on legacy templates. */
  teaching?: LessonTeaching;
};

type LessonInput = Omit<Lesson, "steps"> & { steps: z.input<typeof stepSchema>[] };

export const lessonSchema: z.ZodType<Lesson, z.ZodTypeDef, LessonInput> = z
  .object({
    title: z.string().min(1),
    objective: z.string().min(1),
    why: z.string().min(1),
    /** Activation of prior knowledge ("You already know…"). */
    already: z.array(z.string()),
    /** Learner-facing goal ("By the end you'll…"). */
    byEnd: z.string().min(1),
    /** Curriculum/IEP alignment code, adult-facing, never shown to learners raw. */
    skillCode: z.string().min(1),
    steps: z.array(stepSchema).min(3),
    nextUp: z.string().min(1),
    homeworkTie: z.string().nullable(),
    /** teaching-program/v1 public provenance; absent on legacy templates. */
    teaching: lessonTeachingSchema.optional(),
  })
  .superRefine((lesson, ctx) => {
    // A lesson is never a bare chat: it must open with a welcome and close with
    // a reflect-stage step, and carry at least one scored activity.
    if (lesson.steps[0]?.kind !== "welcome" && lesson.steps[0]?.kind !== "intake") {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "lesson must open with a welcome (or homework intake) step" });
    }
    if (!lesson.steps.some((s) => s.stage === "reflect")) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "lesson must include a reflect-stage step" });
    }
    // LJ WS4 Step 0 (C-B1): require at least one non-scored teach step in the
    // learn stage before the first independent scored step (practice/show, or
    // any scored step placed in learn).
    const firstTeachIdx = lesson.steps.findIndex(
      (s) => s.stage === "learn" && !isScoredKind(s.kind),
    );
    const firstIndependentScoredIdx = lesson.steps.findIndex(
      (s) =>
        isScoredKind(s.kind) &&
        s.kind !== "guided" &&
        s.kind !== "exit" &&
        (s.stage === "learn" || s.stage === "practice" || s.stage === "show"),
    );
    if (firstTeachIdx === -1) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["steps"],
        message: "lesson must include at least one non-scored teach step in the learn stage before independent practice",
      });
    } else if (firstIndependentScoredIdx !== -1 && firstIndependentScoredIdx < firstTeachIdx) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["steps"],
        message: `step ${lesson.steps[firstIndependentScoredIdx]!.id}: independent scored step cannot appear before the learn-stage teach step`,
      });
    }
    const scored = lesson.steps.filter((s) => isScoredKind(s.kind));
    if (scored.length === 0) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "lesson must include at least one scored activity step" });
    }
    for (const step of lesson.steps) {
      // constructed-response/v1: a step that serves an evidence form is
      // scored only from the submitted form, so it holds no keyed choice.
      if ((step.kind === "mcq" || step.kind === "guided") && !step.evidenceForm && !(step.choices ?? []).some((c) => c.correct)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `step ${step.id}: mcq/guided steps need a correct choice`,
        });
      }
      // WS7: deterministic game steps must declare a keyed choice, order answer, scene, or evidence form.
      if (
        step.kind === "game" &&
        !step.evidenceForm &&
        !step.scene &&
        !(step.choices ?? []).some((c) => c.correct) &&
        !(step.items?.length && step.answer?.length)
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `step ${step.id}: game steps need a correct choice, order answer, scene, or evidence form`,
        });
      }
      // Scene-backed order steps (Pixel code plans) are evaluated by the
      // scene's deterministic answer rule, not an authored item sequence.
      if (step.kind === "order" && !step.scene && (!step.items?.length || !step.answer?.length)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: `step ${step.id}: order steps need items + answer` });
      }
    }
  });

// ---------------------------------------------------------------------------
// Client (wire) types — what a learner client receives (A06 / C03)
// ---------------------------------------------------------------------------
//
// `Step` / `Lesson` above are the STORED shapes: they carry every answer key
// because the server grades from them. The shapes below are what
// `projectLessonForClient` returns and what every renderer (web, mobile) is
// typed against: the same script with no `choices[].correct`, no non-scene
// `answer`, no `masteryDelta`, a `ClientSceneSpec` in place of the stored
// scene (no keyed choice / target count / tolerance / expected values /
// missing corner, no win/nudge/another copy), and none of the scaffold copy
// the server serves on demand: `hints` / `anotherWay` arrive through the
// support ladder (`hint_requested` / `another_way_requested`, which record
// the hint level the credit rule runs on) or on the wrong-answer verdict
// (`revealHint` / `revealAnotherWay`), and `feedbackRight` arrives as the
// verdict's `feedback`. The client keeps only what its UI needs to offer
// the ladder: how many hint rungs exist and whether another way is authored.
// A stored `Step` is assignable to `ClientStep` (it has more), never the
// reverse — so a renderer that tries to read a key is a compile error, and
// server helpers (`scoreAnswer`, `revealFor`, `correctAnswerFor`) refuse a
// client step at the type level.

/** A choice as the client sees it: label + emoji, never the key. */
export type ClientChoice = Omit<Choice, "correct" | "misconception">;

/**
 * Step copy the wire never carries before the answer (C03): each of these
 * names or restates the keyed answer on part of the authored catalogue, and
 * each has a server-served channel that charges for it.
 */
export const STEP_SERVER_HELD_COPY_FIELDS = ["feedbackRight", "anotherWay", "hints"] as const;
export type StepServerHeldCopyField = (typeof STEP_SERVER_HELD_COPY_FIELDS)[number];

export type ClientStep = Omit<Step, "choices" | "subjects" | "answer" | "masteryDelta" | "scene" | "misconceptionReteach" | "responseMisconceptions" | "subjectCheck" | "rubricReview" | "activity" | "studioTask" | StepServerHeldCopyField> & {
  studioTask?: ClientStudioTask;
  /** Input format only. The checker, target answer and rubric stay on the server. */
  subjectResponseKind?: SubjectCheckSpec["kind"];
  /** generated-activity/v1 without its server-held rubric. */
  activity?: ClientStepActivity;
  /** Exact tutor_served_surfaces row pin, only when supplied by the server. */
  servedSurfaceId?: string;
  surfaceId?: string;
  choices?: ClientChoice[];
  subjects?: ClientChoice[];
  scene?: ClientSceneSpec;
  /** How many hint rungs the server holds for this step (the ladder UI's total). */
  hintCount?: number;
  /** Whether an "another way" representation is authored (served on request, charged). */
  hasAnotherWay?: boolean;
};

export type ClientLesson = Omit<Lesson, "steps"> & { steps: ClientStep[] };

/** Step kinds that are graded by the scoring ladder. */
export function isScoredKind(kind: StepKind): boolean {
  return (
    kind === "mcq" ||
    kind === "guided" ||
    kind === "order" ||
    kind === "speak" ||
    kind === "exit" ||
    // Stage manipulative scenes are checked deterministically by the
    // stage engine and feed the same ladder; move/pads/ink stay
    // accepted-not-graded (learner-paced, never marked wrong).
    kind === "manipulate" ||
    // WS7: structured deterministic game challenge rounds are scored on the same ladder.
    kind === "game"
  );
}

// ---------------------------------------------------------------------------
// Render profile: the ONLY personalization surface the client receives
// ---------------------------------------------------------------------------

export const renderProfileSchema = z.object({
  readAloudAuto: z.boolean(),
  chunking: z.boolean(),
  reducedChoices: z.boolean(),
  largeText: z.boolean(),
  visualsFirst: z.boolean(),
  simplifiedCopy: z.boolean(),
  breakReminders: z.boolean(),
  confidenceGoal: z.boolean(),
  voiceSupport: z.boolean(),
  extraWaitTime: z.boolean(),
  // Adaptive Lesson Shell design package §5: flags consumed by every
  // surface. Defaulted so profiles persisted before the fields existed
  // still parse (absent = off, never a silent behaviour change).
  /** Positional animation off; state changes render as opacity-only. */
  reducedMotion: z.boolean().default(false),
  /** Tutor tint → white, ink/borders → near-black, primary #4C1D95. */
  highContrast: z.boolean().default(false),
  /** Switch scanning: timed highlight over visible enabled controls. */
  switchScan: z.boolean().default(false),
  /**
   * Low-stimulation presentation: no confetti, no decorative animation, no
   * sound effects, no dense backgrounds (special-needs CC2, audit CS3). Set
   * from what an adult or the learner recorded: the low-stimulation
   * setting, photosensitivity or CVI presentation, a `hyper` visual or
   * auditory sensitivity or the `calm` sensory mode
   * (@aivo/accessibility-contract learnerRenderSettings), or a
   * `low_stimulation` support. Never inferred from content density, a
   * diagnosis label or a contrast setting. Absent means not requested;
   * `false` means explicitly declined.
   */
  lowStimulation: z.boolean().optional(),
  /**
   * Render lesson text in the dyslexia-friendly face (CC2, audit CS1): the
   * learner's dyslexiaFriendlyFont setting or a `dyslexia_font` support.
   * A typeface, not bigger text. Absent means off.
   */
  dyslexiaFont: z.boolean().optional(),
  /**
   * B6.7: show the first-then strip (what comes now, what comes next). Set
   * from a `first_then` support. Absent means not requested; `false` means
   * explicitly off. Sent only to a client that declared `first_then`.
   */
  firstThen: z.boolean().optional(),
  /**
   * B6.7: show the non-pressuring visual timer. It never fails, locks or
   * penalises a step when the time passes. Set from a `visual_timer`
   * support. Absent means not requested; `false` means explicitly off.
   */
  visualTimer: z.boolean().optional(),
  /** The learner turned haptic feedback on (CC2, audit CS7). Absent means off. */
  hapticsEnabled: z.boolean().optional(),
  /**
   * The learner asked for hints to be offered more readily (CC2, audit
   * CS7). Hints stay optional and never change what is scored. Absent means
   * off.
   */
  extraHints: z.boolean().optional(),
  /** Learner-friendly support chips ("Read aloud", "Smaller steps") for the Made-for-you card. */
  supports: z.array(z.string()),
  /** Learner-safe brain line for the Made-for-you card. */
  brainLine: z.string(),
});
export type RenderProfile = z.infer<typeof renderProfileSchema>;

export const DIFFICULTY_BANDS = ["below_grade", "approaching_grade", "on_grade", "above_grade"] as const;
export type DifficultyBand = (typeof DIFFICULTY_BANDS)[number];

/**
 * Tutor adaptation profile: server-side input to selection + composition.
 * Produced by brain-svc (`adaptation-profile-v1`) or the deterministic
 * in-engine fallback. Never sent to the learner client verbatim; the
 * learner receives only the derived `RenderProfile`.
 */
export interface TutorAdaptationProfile {
  learnerTenantId: string;
  tutorSlug: TutorKey;
  subject: string;
  gradeLevel: string | null;
  targetGradeLevel: string | null;
  currentAbilityLevel: DifficultyBand;
  difficultyBand: DifficultyBand;
  masteryBySkill: Record<string, number>;
  confidenceBySkill: Record<string, number>;
  strengths: string[];
  needs: string[];
  accommodations: string[];
  preferredScaffolds: string[];
  pacing: "slow" | "moderate" | "fast";
  renderProfile: RenderProfile;
  provenance: {
    model: { name: string; version: string };
    brainStateVersion: number | null;
    baselineAssessmentId: string | null;
    baselineCompletedAt: string | null;
    informantAssessments: string[];
  };
}

// ---------------------------------------------------------------------------
// Response methods (D1)
// ---------------------------------------------------------------------------

/**
 * How a learner answers. Every method is always offered: a learner may add or
 * switch method at any moment, and nothing here is ever taken away by a
 * profile. This is presentation of the SAME step, so choices, scoring, hints
 * and the lesson objective are untouched by the method in force.
 *
 * "move" is a whole-body response (the move step counts real movements); it
 * submits through the existing "tap" input mode, which is why the answer
 * request enum below is not simply this list.
 */
export const RESPONSE_METHODS = [
  "tap",
  "voice",
  "type",
  "move",
  "aac",
  "switch",
  "partner",
  "look",
] as const;
export type ResponseMethod = (typeof RESPONSE_METHODS)[number];

// ---------------------------------------------------------------------------
// Shell session state (durable, stored in lesson_sessions.session_data)
// ---------------------------------------------------------------------------

export const SHELL_PHASES = ["idle", "right", "wrong", "support"] as const;
export type ShellPhase = (typeof SHELL_PHASES)[number];

/**
 * How much of an outcome is the learner's OWN work (C03, remediation ledger
 * A06 slice 2). "independent" is the default for a graded step answered
 * without the answer having been taught first; "guided" marks a step whose
 * keyed answer was explicitly narrated to the learner before the activity
 * (the pre-lesson explainer's worked example says "The answer: …" for the
 * first keyed guided step). A guided pass is guided practice — it counts
 * under `independent.supported` on adult surfaces and is emitted as a
 * supported observation to the mastery model, never as fresh independent
 * mastery of that same item.
 *
 * The classification rests on durable SERVER facts only, never on the
 * client's playback self-report: once a script narrating the step's key was
 * served to the session, the step is guided. The reason records how much
 * the server can additionally say about delivery:
 *   - `worked_example_narrated`: the server-owned playback ledger shows the
 *     narration was reached (completed, or progress past the scene start);
 *   - `worked_example_served`: the narrating script was served with the
 *     session (the key was on the device) but the ledger cannot confirm the
 *     learner reached it (no events, skipped early, not started);
 *   - `answer_exposed_by_support`: an adaptive action (worked example on the
 *     item, try-with-me) modelled this item's answer, recorded in the
 *     durable `adaptive.exposedItemIds` ledger — the item can no longer be
 *     a fresh independent check, across representations and resumes.
 *   - `adult_co_learning`: an adult was actively coaching (co-learning E1),
 *     or recorded help on this item that assisted, exposed or could not be
 *     confirmed (`co_learning_events`). Read-aloud access support never
 *     sets it; a fresh item after the adult hands back can be independent.
 */
export type PracticeEvidence = "independent" | "guided";
export type PracticeGuidedReason =
  | "worked_example_narrated"
  | "worked_example_served"
  | "answer_exposed_by_support"
  | "adult_co_learning"
  /**
   * task-support@v1: the server's assistance ledger shows instructional
   * help (a strategy prompt, linguistic cue, partial or complete model, or
   * an answer reveal) touched a TARGET dimension of this item — the pass is
   * supported practice, never fresh independent evidence.
   */
  | "task_support_assistance"
  /**
   * teaching-program/v1: the step IS a guided-phase task (worked together
   * right after the model, with contingent help) or a reteach follow-up.
   * Correct is good practice, never fresh independent evidence.
   */
  | "teaching_guided_phase"
  /**
   * scored-lesson/v1: the step is a `practice` form, scored practice on the
   * target. It keeps the credit it earned and is never an independent
   * observation.
   */
  | "scored_lesson_practice"
  /**
   * scored-lesson/v1: audio read the stimulus or the choices of a step whose
   * read-aloud is directions only, so the word recognition was supplied.
   */
  | "target_read_aloud";

/**
 * task-support@v1 summary of one step's per-dimension receipt, carried on
 * the durable outcome so completion, summaries and the mastery observation
 * all read the same server facts. The full receipt lives on the
 * domain_item_responses row (`evidence` column).
 */
export interface TaskSupportResumeState {
  drafts: Record<string, import("./task-support/schemas.js").TaskDraftRecord>;
  served: Record<string, Array<{ requestId: string; supportId: string; category: string | null; kind: string }>>;
  /**
   * learner-work/v1: stepId → the receipt for that step's saved work (the
   * latest draft, its last submission, or a conflict with the served item).
   * Absent from a runtime that predates the contract.
   */
  work?: Record<string, LearnerWorkReceipt>;
}

export interface StepTaskEvidence {
  contractVersion: "task-support@v1";
  schema: string;
  itemKey: string;
  itemVersion: number;
  responseId: string | null;
  declaredDemand: TaskDemand;
  evidencedDemand: TaskDemand;
  result: TaskEvidenceReceipt["result"];
  qualified: boolean;
  dimensions: Array<{
    dimension: EvidenceDimension;
    role: ConstructRole;
    status: DimensionStatus;
    independence: ObservationIndependence;
    countsTowardMastery: boolean;
  }>;
}

export interface StepOutcome {
  scoringVersion?: "response-validity/v1";
  responseInterpretation?: ResponseInterpretation;
  stepId: string;
  kind: StepKind;
  stage: LessonStage;
  result: AnswerResult;
  attempts: number;
  hintsUsed: number;
  masteryDelta: number;
  starsDelta: number;
  /** Learner response snapshot (choice index / order picks / transcript / text). */
  response: unknown;
  isCheck: boolean;
  skillCode: string;
  answeredAt: string;
  /**
   * Absent on outcomes persisted before the field existed and on every
   * independent outcome; "guided" only when the runtime classified the
   * attempt as guided practice (see `PracticeEvidence`).
   */
  practice?: PracticeEvidence;
  practiceReason?: PracticeGuidedReason;
  /**
   * Set when this outcome was scored by the item bank (abc-design §A): the
   * scoring item + scorer version ride the outcome so the mastery
   * observation can name its evidence.
   */
  bankedItem?: { itemId: string; itemVersion: number; scorerVersion: string };
  /** task-support@v1: per-dimension evidence for this step (absent on other steps). */
  taskEvidence?: StepTaskEvidence;
  /**
   * CR-A: the learner passed this step without answering it (the explicit
   * unscored alternative, or a skipped work submission). `reason` is the
   * stable code the pass was given with. The step is recorded so the lesson
   * can continue, and it is never an attempt, a miss or a completed task:
   * summaries count it under `skipped`. Absent on every answered step.
   */
  skipped?: { reason: string };
}

export interface LessonShellState {
  version: 1;
  mode: "lesson" | "homework";
  stepIndex: number;
  phase: ShellPhase;
  /** Per-current-step attempt + hint ladder position (reset on advance). */
  attempts: number;
  hintLevel: number;
  hintsUsed: number;
  stars: number;
  /** 0–100 running mastery estimate for the lesson skill. */
  masteryStart: number;
  masteryEst: number;
  breaks: number;
  paused: boolean;
  pausedAt: string | null;
  /** Accumulated active milliseconds while not paused. */
  activeMs: number;
  /** Last wall-clock the active timer was advanced from. */
  clockAt: string;
  confidenceStart: string | null;
  confidenceEnd: string | null;
  outcomes: StepOutcome[];
  /** Idempotency ledger: stepId → clientEventId already applied. */
  applied: Record<string, string>;
  startedAt: string;
  completedAt: string | null;
  /**
   * Response method in force for this session (D1). Optional for sessions
   * persisted before the field existed: absent means the learner never
   * switched, so the renderer uses the method its step kind already implies.
   * A session-scoped choice, never a stored judgement about the learner.
   */
  responseMethod?: ResponseMethod;
  /**
   * ADAPT/RETEACH ledger (see reteach.ts): one entry per reteach branch taken
   * this session: failed check, diagnosis, and whether the re-check was then
   * passed independently. Optional for compatibility with sessions persisted
   * before the branch existed.
   */
  reteach?: {
    entries: Array<{
      stepId: string;
      skillCode: string;
      diagnosis: "hint_dependent" | "concept_gap" | "modality_mismatch" | "misconception";
      at: string;
      recheckStepId: string;
      passed: boolean | null;
      /** C03: the re-check's pass was guided practice (narrated item) — never an independent check. */
      practice?: "guided";
    }>;
  };
  /**
   * Adaptive action ledger (Child-Profile Adaptive Teaching pack, A06/R4;
   * see adaptive-insertion.ts). Optional for sessions persisted before it:
   * absent reads as plan version 0, nothing exposed, nothing tried.
   */
  adaptive?: AdaptiveShellLedger;
  /**
   * task-support@v1 ledger: saved partial work (drafts) and the supports
   * the server served per step, with the server's own classification.
   * Optional for sessions persisted before it (absent = nothing saved,
   * nothing served).
   */
  taskSupport?: TaskSupportLedger;
  /**
   * teaching-runtime/v1: the session's teaching picture (server pick or the
   * learner's own choice), the durable demonstration cursor, and the
   * unscored per-step help history. Optional for sessions persisted before
   * it (absent = nothing recorded yet).
   */
  teaching?: TeachingShellLedger;
  /**
   * Special-needs CC13 (audit SL2): step id → the speech attempt id whose
   * below-tolerance first try was answered with a retry, not a verdict. A
   * resubmission of that same attempt gets the same retry; a different,
   * later attempt on the step is scored. Absent = no retry offered yet.
   */
  speechRetries?: Record<string, string>;
}

/** Durable per-session record of adaptive actions (server-owned). */
export interface AdaptiveShellLedger {
  /** Bumped by every STRUCTURAL revision; clients send it back as basePlanVersion. */
  planVersion: number;
  /** Items whose answer an adaptive action modelled: never independent evidence again. */
  exposedItemIds: string[];
  /**
   * scored-lesson/v1: items whose stimulus or choices were read aloud on a
   * directions-only step (root ids). Kept apart from `exposedItemIds`: the
   * answer was not shown, the reading was done for the learner. Absent on
   * sessions stored before the field existed.
   */
  audioExposedItemIds?: string[];
  /** Per-item strategy history (keyed by the item's root step id). */
  items: Record<string, { representationsTried: string[]; representationsNotHelpful: string[]; reteaches: number }>;
  reteachesInSession: number;
  /** The most recent decision, for adult surfaces and resume. */
  lastAction: { requestId: string; action: string; signal: string; at: string; stepId: string } | null;
}

// ---------------------------------------------------------------------------
// API contracts
// ---------------------------------------------------------------------------

export const PREPARE_STATUSES = [
  "ready",
  "resume",
  "baseline_required",
  "missing_brain",
  "empty_curriculum",
  "subscription_needed",
  "weekly_limit_reached",
  "tutor_unavailable",
  "learner_inactive",
  /**
   * Certified-variant gate (migration 0232, authored_only mode): the
   * learner's reading demand sits below the enrolled-grade target, no
   * certified authored variant exists, and the default template's MEASURED
   * readability breaches the demand band, the passage is not served and a
   * content_variant_requests row is queued. A typed refusal, never a
   * silently-served high-reading-demand text and never a lowered target.
   */
  "content_variant_unavailable",
  /**
   * Profile Visibility & Recap pack (B3/P07): a REQUIRED support on the
   * governing profile cannot be delivered by the chosen task on this client
   * and no approved equivalent is in force. A recoverable refusal — never a
   * silently inaccessible lesson. `supports.readiness.recoveryActions` says
   * what can be done; on resume the saved session is untouched
   * (`resume.sessionId`).
   */
  "support_unavailable",
  /**
   * Onboarding decision 5: the learner has no baseline AND the approved
   * assessment bank cannot measure their enrolled grade, so the baseline
   * cannot start (assessment-svc answers `bank_insufficient`). Instead of the
   * `baseline_required` dead end, a lesson IS served — exactly like `ready`
   * (`sessionId`, `lesson`, …) — at the enrolled grade's entry level, with
   * no placement claimed, and `placementDeferral` says so. Placement is
   * retried: once the bank covers the grade, prepare answers
   * `baseline_required` again. Never returned when the bank can measure the
   * grade, and never ahead of the consent / teach gates.
   *
   * ADDITIVE: sent only to a client that lists it in the prepare body's
   * `acceptsStatuses` (a build that predates it would treat an unknown
   * status as a gate card). Any other client gets `ready` with the SAME
   * `placementDeferral` block, so every build still starts the lesson.
   */
  "placement_deferred",
] as const;

/** Prepare statuses and refusal codes a client opts into via `acceptsStatuses`. */
export const RESUME_UNAVAILABLE_CODE = "resume_unavailable" as const;
/**
 * Additive async cold-path opt-in: when a client sends an Idempotency-Key AND
 * includes `"preparing"` in `acceptsStatuses`, a cold prepare that exceeds the
 * server's interactive budget answers HTTP 202 with `{ status: "preparing",
 * operationState: "pending", operationKey, retryAfterMs }` while preparation
 * finishes durably in the background. The client then reconciles via
 * `GET /api/learning/lesson-shell/prepare` with the same `Idempotency-Key`.
 * Kept out of `PREPARE_STATUSES` so existing exhaustive switches stay unchanged.
 */
export const PREPARING_OPERATION_STATUS = "preparing" as const;
export type PrepareOperationState = "pending" | "ready" | "refused" | "expired";
export type PrepareAcceptStatus = PrepareStatus | typeof RESUME_UNAVAILABLE_CODE | typeof PREPARING_OPERATION_STATUS;
export const OPT_IN_PREPARE_STATUSES = ["placement_deferred", RESUME_UNAVAILABLE_CODE] as const satisfies readonly PrepareAcceptStatus[];

/**
 * teaching-runtime/v1 (frontend request 5): the prepare named a
 * `resumeSessionId` that cannot be resumed (unknown, not this learner's,
 * another tutor, finished, or expired).
 *
 * A client that lists `"resume_unavailable"` in the prepare body's
 * `acceptsStatuses` gets HTTP 409 `{ error: "resume_unavailable", code:
 * "resume_unavailable", resumeUnavailable }` and NOTHING is prepared. Any
 * other client keeps the earlier behaviour (a fresh lesson), and that `ready`
 * response carries `resumeOutcome` saying the requested session was not
 * resumed, so it is never silent. It is a refusal code, not a
 * PrepareStatus, so no existing status switch changes.
 */
export interface ResumeUnavailableRefusal {
  error: typeof RESUME_UNAVAILABLE_CODE;
  code: typeof RESUME_UNAVAILABLE_CODE;
  resumeUnavailable: ResumeUnavailable;
}

/** Why a requested resume could not happen (teaching-runtime/v1). */
export const RESUME_UNAVAILABLE_REASONS = ["not_found", "different_tutor", "different_mode", "completed", "ended", "expired"] as const;
export type ResumeUnavailableReason = (typeof RESUME_UNAVAILABLE_REASONS)[number];
export interface ResumeUnavailable {
  requestedSessionId: string;
  reason: ResumeUnavailableReason;
  recovery: { action: "start_fresh" };
}
export type PrepareStatus = (typeof PREPARE_STATUSES)[number];

/**
 * Why placement is deferred and when it is retried (status
 * `placement_deferred`). Server-owned; clients render honest copy from it
 * ("we'll find your level once we can"), never a grade label to the learner.
 */
export interface PlacementDeferral {
  state: "deferred";
  /**
   * `bank_cannot_measure_grade`: the approved bank has too few items near
   * the enrolled grade; `no_servable_bank`: no approved bank is servable.
   */
  reason: "bank_cannot_measure_grade" | "no_servable_bank";
  /** The learner's enrolled grade as stored ("Grade 7", "K", …). */
  enrolledGrade: string;
  /** The band the lesson is delivered at: the enrolled grade's entry level. */
  entryLevel: string;
  /** Placement is retried as soon as the bank can measure the enrolled grade. */
  retry: "when_bank_covers_grade";
  /** When placement was first deferred (ISO). */
  deferredAt: string;
}

export interface TutorShellIdentity {
  slug: TutorKey | "homework";
  name: string;
  emoji: string;
  subject: string;
  color: string;
  tint: string;
  border: string;
  promise: string;
  shell: string;
  /**
   * Mastery-meter label override (Harmony: "Feeling stronger", homework:
   * "Homework power"). Registry-driven (design: AIVO Learner Shell spec §2,
   * registry identity); optional so payloads persisted before the field
   * existed keep rendering with the client fallbacks.
   */
  meterLabel?: "mastery" | "feeling" | "homework";
  /**
   * Learner-facing shell name ("Math workspace", "Reading room", …),
   * design: AIVO Learner Shell spec §2. Optional for old payloads.
   */
  shellName?: string;
}

/**
 * Learner-safe goal card (Workstream 8 E): the target in learner words and,
 * when the plan bridges a prerequisite, the ONE learner-visible trace of it
 * (“quick warm-up first”). Never a grade label, never "below level", never a
 * comparison. Adults see the full contract through the why-lesson path.
 */
export interface LessonGoal {
  /** The objective in learner words (contract lessonObjective or lesson title). */
  goal: string;
  /**
   * B23/C1: what `goal` IS. "objective" = the planner's bound objective (the
   * served lesson teaches it: servedRole target/bridge). "practice" = the
   * SERVED lesson's own objective — an unbound serve never shows the planner
   * goal above a lesson that teaches something else; clients render the
   * practice label. "probe" (BX02) = this session is the subject's placement
   * probe ("Let's find your level"); it claims no grade objective and its
   * completion writes the subject's starting band. Absent on payloads
   * persisted before the field existed: clients treat absent as "objective"
   * (legacy rendering).
   */
  kind?: "objective" | "practice" | "probe";
  /** Prerequisite warm-up skill title(s) when a bridge precedes the target; null = none. */
  warmUp: string | null;
  /** How the served lesson relates to the bound objective; null = no contract.
   * "open_topic" (BX03) = a learner-presented topic outside the graphs —
   * the lesson claims no standard and its evidence feeds no delivery level. */
  role: "target" | "bridge" | "unbound" | "open_topic" | null;
  /** Learner-safe support chips in force (read_aloud · visuals · small_steps). */
  supports: Array<"read_aloud" | "visuals" | "small_steps">;
  /**
   * D08: what kind of bridge work the warm-up IS (server-derived, immutable
   * with the objective role): "warmup" a short one-off, "foundation" a
   * multi-session prerequisite block, "modified_curriculum" an authorized
   * different target set — never inferred by clients. Absent = warmup wording.
   */
  bridgeKind?: "warmup" | "foundation" | "modified_curriculum" | null;
  /** Sessions the planner expects the foundation bridge to span, as a
   *  {low,high} range from `foundation-plan@v1`; null = unknown/legacy. */
  plannedSessions?: { low: number; high: number } | null;
}

export interface TodayLessonBinding {
  taskOccurrenceId: string;
  objectiveId: string | null;
  graphSkillId: string | null;
  lessonId: string;
  commandId: string;
}

/**
 * The serving receipt a prepare response carries for a reserve serve
 * (generated-lesson reserve). `reserve_generation`: the lesson was generated
 * ahead for this learner; no inference ran for this request.
 */
export interface LessonServingReceiptWire {
  origin: "fresh_generation" | "cached_artifact" | "reserve_generation";
  /** reserve_generation: the claimed lesson_reserve_items row. */
  reserveItemId?: string;
  /** The artifact's own generation id. */
  generationId?: string;
  contentHash?: string;
  /** ISO time the served artifact was generated. */
  contentGeneratedAt?: string;
}

/** A subject the learner can start now, offered beside a lesson that could not be prepared. */
export interface ReadyTutorOffer {
  tutorSlug: string;
  subject: string;
  /** The next lesson's title when a reserve lesson is ready; null when only the fresh path is healthy. */
  nextLessonTitle: string | null;
}

/**
 * The typed 503 a prepare answers when generation is required and no lesson
 * could be produced in time (fresh generation failed or missed its deadline,
 * and no matching reserve lesson was ready). `readyTutors` (max 3, optional)
 * names subjects that can start now.
 */
export interface LessonGenerationUnavailableResponse {
  error: "lesson_generation_unavailable";
  code: "lesson_generation_unavailable";
  retryable: true;
  state: "preparing";
  reason: string;
  serveState: "withheld";
  readyTutors?: ReadyTutorOffer[];
}

/** Where the WS9 verdict a refusal reports came from. */
export type LessonGateVerdictSource = "certified" | "cache_hit" | "fresh_review" | "not_invoked";

/**
 * The typed 503 a prepare answers when the served-lesson gate refuses the
 * lesson (`lesson_gate_failed`). No session was created.
 *
 * `retryable` is a fact about the next identical request, not a courtesy
 * default: true only when the review could not run or did not finish
 * (`review_not_completed`, or a `verdictOutcome` of `unavailable_refused`), or
 * when the rejected generated lesson was withdrawn (`scriptRetired`) so the
 * next request is given new content. A stored rejection of the same content
 * answers the same way every time, so it is `retryable: false`.
 *
 * Every field after `requestId` is diagnostic and carries codes only: never
 * lesson text, reviewer quotes, learner data or the full content digest.
 * Older servers send only the first five fields.
 */
export interface LessonGateRefusal {
  error: "lesson_gate_failed";
  code: "lesson_gate_failed";
  retryable: boolean;
  /** Gate ids that failed, e.g. `redteam-review`, `readability-heuristic`, `accommodations`. */
  failedGates: string[];
  requestId: string;
  /** The WS9 verdict's outcome; null when the review produced no verdict. */
  verdictOutcome?: "passed" | "rejected" | "unavailable_refused" | null;
  verdictSource?: LessonGateVerdictSource;
  /**
   * Why the review did not pass, as codes (at most 8), e.g. `age_register:low_confidence`.
   * A review that ended without a verdict reports `review_not_completed`, followed where
   * the server knows it by the class of the failure, e.g. `review_error:verdict_secret_missing`,
   * `review_error:independence:same_model_family` or `review_error:verdict_cache_read:42501`.
   */
  reviewFailureReasons?: string[];
  /**
   * Bounded reviewer failure quotes (max 3 items, each quote <= 200 chars,
   * control chars stripped). Populated ONLY when the caller explicitly requests
   * fixture diagnostics on a service-authenticated fixture path; omitted for
   * all real learners.
   */
  reviewFailureDetails?: Array<{ dimension: string; quote: string }>;
  /** The signed verdict's id, for finding the review in service logs. */
  verdictId?: string | null;
  /** First 12 hex characters of the reviewed content's digest. */
  lessonDigestPrefix?: string | null;
  /** What was refused: `generated`, `authored`, `authored_variant` or `authored_fallback`. */
  contentSource?: string;
  /** True when a rejected generated lesson was withdrawn, so it is not served or reviewed again. */
  scriptRetired?: boolean;
  /** Other content tried under the same gate before refusing, e.g. `["authored"]`. */
  fallbacksTried?: string[];
  /** Subjects the learner can start now (max 3). */
  readyTutors?: ReadyTutorOffer[];
  /**
   * With `objective_drift` among `failedGates`: the concept families the
   * lexical check read on each side, as family keys only (e.g. `fractions`,
   * `whole_number_operations`). They tell a lesson that taught another
   * concept from a check that misread the wording.
   */
  objectiveDrift?: { contractFamilies: string[]; lessonFamilies: string[]; lessonRole?: "target" | "bridge" | "practice" } | null;
  /** Present on a refusal stored for, or replayed from, a durable prepare operation. */
  operationState?: "refused";
  operationKey?: string;
}

export interface PrepareLessonResponse {
  status: PrepareStatus;
  todayBinding?: TodayLessonBinding;
  /**
   * A fresh lesson served although `resumeSessionId` was sent (client did not
   * opt into the `resume_unavailable` refusal): which session was asked for and why it
   * was not resumed. Absent when no resume was requested or it succeeded.
   */
  resumeOutcome?: { requestedSessionId: string; status: "not_resumed"; reason: ResumeUnavailableReason } | null;
  /**
   * teaching-runtime/v1: the picture the teaching segment starts in (the
   * server's pick from the learner's permitted interests, or the learner's
   * saved choice on resume). Null when the lesson offers no picture choice.
   */
  teachingVariant?: TeachingVariantSelection | null;
  /** Resume: where the learner was in the demonstration (null = not started). */
  teachingCursor?: TeachingCursor | null;
  /** Resume: unscored help history per step. */
  teachingAssistance?: Record<string, TeachingStepAssistance>;
  /** B01: when this outcome was computed (ISO). Clients drop stale responses. */
  asOf?: string;
  /** B01: content tag over the outcome; changes when any readiness input changes. */
  etag?: string;
  /** B01: true when an Idempotency-Key replayed an already-prepared session. */
  replayed?: boolean;
  /** Durable prepare operation state for idempotent reconciliation (`GET /prepare` and 202 `preparing`). */
  operationState?: PrepareOperationState;
  /** Opaque client-supplied operation identity bound to this prepare attempt. */
  operationKey?: string;
  /** Suggested poll interval (ms) when `operationState === "pending"`. */
  retryAfterMs?: number;
  /**
   * Server-assembled "Same goal, different path" decision payload
   * (syllabus-sync WS3). Clients render it VERBATIM, no client-side
   * inference; null/absent → the chip renders its legacy single sentence.
   */
  whyLesson?: WhyLessonDescriptor | null;
  /** WS8 E: learner-safe goal + warm-up chip. Absent when no plan was built. */
  lessonGoal?: LessonGoal | null;
  /**
   * Onboarding decision 5: present on a lesson served with placement
   * deferred — status `placement_deferred`, or `ready` for a client that did
   * not opt into that status. The lesson serves at the enrolled grade's entry
   * level because the bank cannot measure that grade yet; placement is
   * retried once it can.
   */
  placementDeferral?: PlacementDeferral | null;
  /**
   * BX06: the planner's verdict on this week's class objective, learner-safe
   * subset. "From your class" copy only when `classClaimAllowed` (bound or
   * bridge); unbound → practice copy, no class claim. Null when no class
   * objective was in play.
   */
  objectiveBinding?: {
    state: "bound" | "bridge" | "unbound";
    classClaimAllowed: boolean;
  } | null;
  /**
   * Canonical instructional-target truth for this serve: resolution state,
   * delivery mode, source, and typed degradation. Server-persisted values,
   * never a client guess (state-matrix.md rule).
   */
  curriculum?: {
    schoolingMode: string | null;
    deliveryMode: string;
    curriculumSource: string | null;
    resolutionState: "resolved" | "degraded" | "unavailable";
    degradation: { code: string; retryable: boolean; messageKey: string } | null;
  };
  sessionId?: string;
  /** The PROJECTED script (`projectLessonForClient`): no answer key, no scene scoring rule. */
  lesson?: ClientLesson;
  /** The four language axes in force for this lesson (D02); absent = monolingual. */
  languages?: LessonLanguages | null;
  /** D05: entry provenance (teacher_assigned | homework_upload) the serve was
   * bound under — the server validates version/status; the client displays. */
  entry?: {
    entrySource: "teacher_assigned" | "homework_upload";
    assignmentId: string | null;
    assignmentVersion: number | null;
    intakeId: string | null;
    objective: Record<string, unknown> | null;
    objectiveBinding?: {
      state: "bound" | "bridge" | "unbound" | "disabled_by_policy";
      reason: string | null;
      teacherAlignment: "on" | "off";
      matchedSkillIds: string[];
      classClaimAllowed?: boolean;
    } | null;
  } | null;
  /** D-5: whether a known prerequisite gap was served as prereq steps or left unserved. */
  prerequisiteState?: {
    status: "gap_known_unserved" | "served_bridge";
    unservedSkillIds: string[];
    servedSkillIds: string[];
  } | null;
  /** D05 progress rows (§16): warm-up + assignment n of m (target-role steps
   * only — bridge/warm-up work never increments it). */
  progress?: {
    warmup: { skill: string; state: "not_started" | "in_progress" | "done" } | null;
    assignment: { answered: number; total: number } | null;
  } | null;
  /** Index of the first not-yet-answered step (resume support). */
  stepIndex?: number;
  stageIndex?: number;
  renderProfile?: RenderProfile;
  tutor?: TutorShellIdentity;
  shellState?: Pick<LessonShellState, "stars" | "masteryEst" | "masteryStart" | "hintsUsed" | "breaks" | "mode">;
  /**
   * Response method the shell should open with (D1), echoed from durable
   * session state so a resumed lesson comes back the way the learner left it.
   * Optional and additive: absent means no method was ever chosen, and the
   * renderer falls back to what each step kind already offers. Never a
   * restriction, the switcher still lists every method.
   */
  responseMethod?: ResponseMethod;
  /** Weekly quota snapshot for metered plans. */
  usage?: {
    usageLimited: boolean;
    remainingSeconds: number | null;
    weeklyLimitSeconds: number | null;
    resetsAt: string | null;
  } | null;
  /** Resume candidate offered alongside `status: "resume"`. */
  resume?: { sessionId: string; stepIndex: number; lessonTitle: string; savedAt: string; assignmentVersion?: number | null } | null;
  /**
   * Child-Profile Adaptive Teaching pack (A01/R6): whether this serve is
   * qualified target instruction or labelled unqualified practice, and which
   * mandatory checks are unresolved. Operator/adult data — never learner copy.
   */
  servingQualification?: {
    status: "qualified" | "unqualified_practice";
    cellState: string;
    blockingChecks: string[];
  } | null;
  /** A07: the governing-profile outcome that shaped the plan. */
  profileStatus?: "approved" | "none_on_file";
  /**
   * Profile Visibility & Recap pack: the supports in force for this task
   * (required / recommended / learner-selected), whether this task and
   * client can deliver them, and the recovery actions when not. Learner-safe
   * projection (no authority, no raw tokens). Absent on older servers.
   */
  supports?: LessonSupportsWire | null;
  /**
   * B3/B8: the concept request this lesson teaches (null for curriculum or
   * homework lessons). `diagrams` are structured, code-renderable models
   * with progressive labels and check-safe accessible descriptions.
   */
  concept?: {
    conceptId: string;
    label: string;
    bundleId: string | null;
    reviewStatus: "draft_pending_review" | "reviewed" | null;
    diagrams: Array<{
      id: string;
      kind: string;
      title: string;
      modelDisclaimer: string;
      labels: Array<{ id: string; label: string; description: string; revealOrder: number }>;
      accessibleDescription: string;
      checkSafeDescription: string;
    }>;
  } | null;
  /**
   * R5: resume reconciliation — the governing profile revision changed since
   * this session was prepared. Saved work is preserved; the client applies
   * the CURRENT required accommodations (never the stale set).
   */
  reconciliation?: { profileRevisionChanged: boolean; requiredAccommodations: string[] } | null;
  /**
   * A06/R4: the adaptive plan version the client echoes as `basePlanVersion`
   * on POST /lesson-shell/:sessionId/adapt; bumped by every structural change.
   */
  planVersion?: number;
  learnerStageCapabilities?: LearnerStageCapabilities;
  /**
   * task-support@v1 resume payload: saved partial work per step (never
   * scored) and the supports already served per step (classes only; the
   * content is re-served by requestId replay, never re-charged).
   */
  taskSupport?: TaskSupportResumeState | null;
  /** F1: the served content version digest, echoed on ready/resume so the
   * client can revalidate it before claiming credit (contract #f1). */
  contentVersion?: string;
  /** F1: live serving status of `contentVersion` — a quarantined version
   * tells the resumed client what to do with saved work. */
  contentStatus?: {
    serving: boolean;
    quarantined: boolean;
    incidentId?: string;
    savedWorkPolicy?: string;
    replacementRef?: Record<string, unknown> | null;
  };
  /** Learner-safe context for system-state screens (e.g. reset day for weekly limit). */
  stateContext?: Record<string, string | number | null>;
  // ---- content_variant_unavailable refusal context (migration 0232). All
  // present only with that status; the target grade is reported, never moved.
  /** Refusal sub-state: the variant is being prepared, retry later. */
  state?: "content_variant_preparing";
  subject?: string;
  tutorSlug?: string;
  skillCode?: string;
  targetGrade?: string;
  readingDemand?: string;
  /** Measured FK grade of the refused default template (null = unmeasured). */
  measuredReadability?: number | null;
  /** Support/audit reference (AIVO-CV-<short id> of the queued request). */
  reference?: string;
  // ---- Honest serve provenance (ADR 0014). Clients render truthful source
  // labels from these, never from template-id heuristics. Model names are
  // deliberately NOT part of this contract (never shown in learner UI).
  /** generated | generated_reviewed | authored | authored_fallback | observational */
  contentSource?: string;
  /** AIVO_LESSON_SCRIPT_MODE in force at serve. */
  generationMode?: string;
  /** Present iff contentSource = authored_fallback, the typed reason, never silent. */
  fallbackReason?: string;
  /**
   * How this response got its content: `fresh` (a model wrote it for this
   * request), `cached` (a stored generated artifact, re-checked on this
   * read) or `authored`. `withheld` is the 503 "preparing" body: nothing
   * was served. Absent from a server that predates it.
   *
   * `reserve`: a lesson generated AHEAD for this learner (the
   * generated-lesson reserve), served because a fresh generation failed or
   * ran past its deadline. Render it exactly like `fresh`: it is an ordinary
   * generated lesson (same checks, evidence, mastery and XP rules). Only
   * adult surfaces label its provenance ("Prepared ahead (generated)").
   */
  serveState?: "fresh" | "cached" | "authored" | "withheld" | "reserve";
  /**
   * Present on a `reserve` serve: the claimed reserve row and the item's own
   * generation (id, content hash, when it was generated). Adult provenance
   * only; a learner surface renders nothing from it.
   */
  servingReceipt?: LessonServingReceiptWire;
  /**
   * What KIND of thing was served (order CR-E): a `lesson`, or OmniEdu
   * Homework's `homework_socratic_stage` (the typed stage compiled from the
   * learner's own confirmed question, `homework-step/v1`). A homework start
   * still carries `contentSource: "authored"` and `serveState: "authored"`,
   * because nothing generated it and those are closed unions; it is not an
   * authored lesson. A surface that labels the content source should read
   * this field first and not label the homework stage "Authored lesson".
   * Present on a served (`ready` / `placement_deferred`) response. Absent
   * from a server that predates it.
   */
  servedStage?: "lesson" | "homework_socratic_stage";
  /**
   * Optional pre-lesson explainer (ADR 0017; design handoff
   * `design_handoff_lesson_explainer`). Absent = feature off or
   * disabled_by_policy, the ready stage renders byte-identical to a build
   * without the feature. NOT a Step: the durable machine, scoring ladder,
   * mastery, stars and confidence are structurally unreachable from it.
   */
  explainer?: LessonExplainerDescriptor;
  explainerUnavailableReason?: ExplainerUnavailableReason;
  /**
   * Server-authoritative agentic capability discovery (Phase 9; ADR 0003
   * §Coach). Populated by the prepare backend from tutor-svc's availability
   * gates (rollout flag AND evidence gate AND per-tutor gate), no client
   * ever hardcodes or decides the agentic path. ABSENT = unavailable:
   * clients MUST treat a missing block exactly like `{ available: false }`,
   * so older servers and feature-off topologies keep today's deterministic
   * lesson byte-identical. `sessionRoute` is present only with
   * `available: true` and is the tutor-svc agent session base path
   * (POST {route}/open, {route}/:id/turn, {route}/:id/close).
   */
  agentic?: {
    available: boolean;
    /** Honest operator-readable reason when unavailable (never invented client-side). */
    reason?: string;
    sessionRoute?: string;
    /** TutorAgentProfile version serving this tutor (traceability). */
    profileVersion?: string;
  };
}

export const ANSWER_RESULTS = ["correct", "incorrect", "support", "accepted", "recorded"] as const;
export type AnswerResult = (typeof ANSWER_RESULTS)[number];

/** B10: the speech receipt a speak-step answer may carry (see `answerRequestSchema.speech`). */
export const speechAnswerSchema = z.object({
  /** The speech-eval-svc attempt id (`receipt.attemptId`). */
  attemptId: z.string().uuid(),
  /** The receipt digest speech-eval-svc returned (`receipt.digest`). */
  digest: z.string().regex(/^[0-9a-f]{64}$/),
  /** Client echo for diagnostics; never scored. */
  transcript: z.string().max(2000).optional(),
  confidence: z.number().min(0).max(1).optional(),
  qualityFlags: z.array(z.string().max(40)).max(10).optional(),
});
export type SpeechAnswer = z.infer<typeof speechAnswerSchema>;

/** G7: verified scratch-pad attempt receipt carried on a lesson-shell answer. */
export const scratchPadAnswerSchema = z.object({
  scratchPadSessionId: z.string().min(1).max(128),
  recognitionId: z.string().min(1).max(128),
  artifactRevision: z.number().int().min(1).max(10_000).optional(),
  receiptDigest: z.string().regex(/^[0-9a-f]{64}$/),
});
export type ScratchPadAnswer = z.infer<typeof scratchPadAnswerSchema>;

export const answerRequestSchema = z.object({
  stepId: z.string().min(1),
  /** Renderer response payload: {choiceIndex} | {order: number[]} | {transcript} | {text} | {acknowledged: true} */
  response: z.record(z.unknown()),
  hintsUsed: z.number().int().min(0).max(9).default(0),
  clientMs: z.number().int().min(0).max(60 * 60 * 1000).optional(),
  /**
   * How this answer was given. The original three modes keep their exact
   * meaning (older clients and stored answers stay valid); the four added
   * modes are the alternative-access routes a learner can switch to
   * mid-lesson (D1). Never scored differently: an answer given by switch or
   * partner-assisted scanning earns exactly what the same answer earns by tap.
   */
  inputMode: z.enum(["tap", "type", "pen", "voice", "aac", "switch", "partner", "look", "draw", "ink"]).default("tap"),
  /**
   * Idempotency key (the attempt key): retried submissions must not
   * double-score. C04: validated against the attempt-key namespace — `:` is
   * reserved for the runtime's `<key>:verdict|scaffold|stage|adjust` rows.
   */
  clientEventId: z.string().min(1).max(ATTEMPT_KEY_MAX_LENGTH).refine(isValidAttemptKey, { message: ATTEMPT_KEY_INVALID_MESSAGE }),
  /**
   * D02/D03: a domain surface's structured response ({schema, value}). The
   * server persists it on the attempt; when no scorer exists for that
   * schema the verdict is `unscored` / `scorer_pending`, never graded here.
   */
  domainResponse: domainResponseBodySchema,
  /**
   * Profile Visibility & Recap pack (P12/P13): the support-plan revision,
   * adaptive plan version and governing revision the client rendered this
   * attempt under. Optional; an attempt made under an older revision stays
   * attributable to it and never rewrites the current plan.
   */
  pins: answerPinsSchema.optional(),
  /**
   * task-support@v1: the item version and plan version the client composed
   * this response against. REQUIRED for NOVA-WP / LANG-SENT / LANG-TENSE
   * steps: a response for another item version or a superseded plan is
   * refused (409 stale_task_binding) and never earns evidence.
   */
  taskBinding: taskBindingSchema.optional(),
  /**
   * B10 (Lingua speaking capture): a SPEECH response to a speak step — the
   * speech-eval-svc attempt receipt (`POST /api/speech-eval/attempts` →
   * `receipt { attemptId, digest }`). The server re-reads the attempt from
   * speech-eval-svc and verifies learner / session / step / digest before
   * anything is scored; the transcript, confidence and quality flags here
   * are the client's echo for diagnostics only — the RECORDED attempt is
   * what scores. A speak step answered without this is a `typed_fallback`.
   */
  speech: speechAnswerSchema.optional(),
  /**
   * G7: a scratch-pad handwriting/work-surface receipt bound to the learner,
   * lesson session, step, artifact revision, and scoring construct.
   */
  scratchPad: scratchPadAnswerSchema.optional(),
  /**
   * learner-work/v1: the learner's work this attempt submits (typed steps,
   * edits, placements, artifact references, and the confirmed source
   * stimulus in its own field), with the binding and the saved revision it
   * was composed from. It is part of the attempt's input: the stored
   * response names its digests, so a retry replays and a reuse of the key
   * with different work is refused. `response` / `domainResponse` are still
   * what is scored; this is what is kept. Absent = unchanged contract.
   */
  work: learnerWorkSubmissionSchema.optional(),
  /**
   * aivo.studio-response.v1: a studio task's response, submitted for review
   * (`{ contract, taskId, version, baseRevision, response }`). The runtime
   * checks it against the step's served `studioTask`, maps it onto the
   * learner-work/v1 envelope and submits that as `work`; for a keyed `mark`
   * or `order` it also derives the `response` the keyed scorer reads. It
   * takes the place of `work` (a request carries one or the other) and the
   * request's own `response` is not read. Absent = unchanged contract.
   */
  studio: studioSubmissionSchema.optional(),
});
export type AnswerRequest = z.infer<typeof answerRequestSchema>;

/** B10: the closed response-mode vocabulary a speak step records. */
export const SPEECH_RESPONSE_MODES = ["speech", "typed_fallback"] as const;
export type SpeechResponseMode = (typeof SPEECH_RESPONSE_MODES)[number];

/**
 * B10: what a speak-step verdict says about its evidence. `acousticEvidence`
 * is true ONLY for a verified speech receipt the runtime scored or found
 * inconclusive; a typed fallback is recorded with `assistanceLevel:
 * "typed_fallback"` and never yields speaking proficiency evidence —
 * independence/mastery credit is decided separately from this record.
 */
export interface SpeechEvidence {
  responseMode: SpeechResponseMode;
  acousticEvidence: boolean;
  /** independent = a verified speech attempt; typed_fallback = the tap/type alternative. */
  assistanceLevel: "independent" | "typed_fallback";
  /** scored | inconclusive | recorded — the speech verdict class. */
  status: "scored" | "inconclusive" | "recorded";
  /** Stable reason when not scored (never free text). */
  reason: string | null;
  attemptId: string | null;
  receiptDigest: string | null;
  /** Ordered-token coverage of the expected utterance (scored only). */
  coverage: number | null;
  tolerance: number | null;
}

/**
 * The server-authorized answer reveal for the solve-together (`support`)
 * state. The wire `Lesson` never carries a step's key (see
 * `projectLessonForClient` in answer-key.ts); the ONLY way a renderer learns
 * the right answer is this payload, and the runtime attaches it ONLY to a
 * `support` verdict, after the ladder has already scored the learner twice.
 * Every field is shaped for the renderer that consumes it, never as a
 * grading rule the client could apply itself.
 */
export interface AnswerReveal {
  /** Indexes into `step.choices` that are correct (mcq / guided / exit). */
  choiceIndexes?: number[];
  /** The correct ordering as indexes into `step.items` (non-scene order / pads). */
  order?: number[];
  /** Scene-backed steps: the scene response a correct learner submits. */
  sceneResponse?: SceneResponse;
}

/** LS2: a subject-native checker's verdict on constructed work (codes, never learner text). */
export interface SubjectCheckReceipt {
  checkerVersion: string;
  kind: string;
  outcome: "met" | "not_met" | "outside_rubric";
  misconceptionCode: string | null;
  revisionPrompt: string | null;
  revisable: boolean;
}

/** LS4: effort recognition for revising a wrong attempt into a correct one. */
export interface EffortReward {
  kind: "revised_to_correct";
  attemptsBeforeCorrect: number;
  message: string;
}

export interface AnswerResponse {
  scoringVersion?: "response-validity/v1";
  responseInterpretation?: ResponseInterpretation;
  result: AnswerResult;
  /** Learner-facing feedback line (encourage, never shame). */
  feedback: string;
  /** Hint auto-revealed by the ladder (wrong #1), if any. */
  revealHint: string | null;
  /** "Another way" opened by solve-together (wrong #2), if any. */
  revealAnotherWay: string | null;
  /**
   * Solve-together reveal (wrong #2 → `result: "support"`), else null.
   * Optional for verdicts persisted/served before the field existed: a
   * renderer treats absent exactly like null (nothing to highlight).
   */
  reveal?: AnswerReveal | null;
  masteryDelta: number;
  starsDelta: number;
  masteryEst: number;
  stars: number;
  /** Whether the learner may advance (true except after wrong #1 retry). */
  advance: boolean;
  nextStepIndex: number | null;
  /** Adaptive continuation: when set, the client replaces steps[stepIndex+1..]. Projected like the lesson. */
  replacementSteps: ClientStep[] | null;
  completed: boolean;
  /**
   * LS2: what a subject-native checker made of a typed or spoken answer —
   * the stable misconception code and what to do on the next try.
   */
  subjectCheck?: SubjectCheckReceipt | null;
  /**
   * LS4: repeated sub-2s wrong answers. A non-punitive cue to slow down;
   * scoring is unchanged. Never set for AAC, switch, partner-assisted,
   * NON_VERBAL, PRE_SYMBOLIC or extra-wait-time learners.
   */
  rapidGuessSlowdown?: true;
  /** LS4: a wrong attempt revised into a correct one earns effort recognition. */
  effortReward?: EffortReward | null;
  usage?: { remainingSeconds: number | null; exhausted: boolean } | null;
  /**
   * C04: the canonical durable receipt for this verdict — the row the
   * runtime committed in the SAME transaction as the attempt and the state.
   * Present on every original AND replayed answer response of a runtime
   * that persists receipts; a client never derives it. Absent (older
   * runtime) → the client falls back to `<attemptKey>:verdict`.
   */
  receipt?: AnswerReceipt | null;
  /** C04: true when this response replays a previously accepted attempt. */
  replayed?: boolean;
  /**
   * D01 §1 / C03: the server's own practice classification of THIS attempt
   * (`StepOutcome.practice`), so a client never derives mastery credit from
   * `result`/`masteryDelta` alone: `"guided"` marks a pass on the item the
   * explainer narrated (counted as supported practice, never credited as
   * independent mastery). Snapshotted on the verdict receipt row, so a
   * replay carries it verbatim. Absent/null = independent (or an older
   * runtime that predates the field, which never served guided practice
   * on the wire either).
   */
  practice?: PracticeEvidence | null;
  // ---- R2 observation semantics (§15 E). Server-derived only; all optional
  // so verdicts persisted/served before the split existed keep parsing.
  /** independent | guided | supported — accommodations never lower it. */
  independence?: ObservationIndependence | null;
  /** valid | inconclusive | access_barrier | unscored. */
  validity?: ResultValidity | null;
  /** Whether this observation feeds the domain's sufficiency policy. */
  countsTowardMastery?: boolean;
  /** Stable machine-readable reason when not counted (never free text UI). */
  reasonCode?: string | null;
  /**
   * C6: how the server read a banked CAD-NOTE / CAD-BEAT / SAGE-COMP /
   * ECHO-COMM / HAR-ID response before scoring — the contract it used, what
   * it was evidence of, and, for `disposition: "repair"`, what to change
   * (the step stays current, `advance` is false and nothing was scored).
   * Snapshotted on the verdict receipt, so a replay carries it verbatim.
   * Absent on every other step and on verdicts persisted before the field.
   */
  bankedResponse?: BankedResponseReceipt | null;
  /**
   * Profile Visibility & Recap pack: the attempt was given while these
   * REQUIRED supports were reported unavailable. It is recorded as an access
   * barrier (validity `access_barrier`, never counted, never a miss); the
   * learner stays on the step and answers again once the support is back.
   */
  accessBarrier?: { supportKeys: string[] } | null;
  /**
   * task-support@v1: the per-dimension evidence receipt for this attempt
   * (what was demonstrated, the demand actually evidenced, independence per
   * dimension, the next workspace stage, a clarification request). Server
   * derived; absent on every other step.
   */
  taskEvidence?: TaskEvidenceReceipt | null;
  /**
   * BH-04 (P8 whole-learner): the learner's optional "share with an adult"
   * was recorded as a durable request. `state` is its delivery state at the
   * time of this response — `pending` on the commit; only `delivered` means
   * an adult who holds read authority for the learner has it. A client never
   * claims the share reached anyone before `delivered`. Absent or null:
   * nothing was shared.
   */
  wholeLearnerShare?: { requestId: string; state: "pending" | "retrying" | "failed" | "delivered" } | null;
  /**
   * Whole-learner / Harmony & Vigor evidence classification: separates
   * `learner_self_report` (private reflection / feelings check-in / goal /
   * movement check-in — NEVER feeds mastery or adult grading),
   * `adult_observation` (adult-reviewed observational rubric), and
   * `skill_practice` (reviewed objective skill-practice item).
   */
  evidenceClassification?: WholeLearnerEvidenceClassification | null;
  wholeLearnerEvidence?: WholeLearnerEvidenceSummary | null;
  /**
   * B10 (Lingua speaking capture): present on every speak-step verdict —
   * how the response was given (`speech` from a verified speech-eval
   * receipt, or `typed_fallback`) and whether it is acoustic evidence.
   * Snapshotted on the verdict receipt so a replay is verbatim. Absent on
   * every other step and on verdicts persisted before the field existed.
   */
  speechEvidence?: SpeechEvidence | null;
  /**
   * learner-work/v1: what the work this attempt submitted is (submitted,
   * supported, independent, skipped or unassessed), with the saved revision
   * it settled and the earlier submission it revises. Snapshotted on the
   * verdict row, so a replay carries it verbatim. Identifiers and digests
   * only. Absent on an attempt that had no saved or submitted work, and on
   * verdicts persisted before the field existed.
   */
  workReceipt?: LearnerWorkReceipt | null;
  /**
   * homework-step/v1: what a step of a compiled typed-homework program
   * (homework-program/v2) recorded: its role, the status of the submission
   * (work recorded, finished on paper, one step checked, an answer request
   * and so on), the confirmed work reference a step check named, and the
   * one reviewed coaching action served with it. Always homework evidence,
   * never lesson evidence. Snapshotted on the verdict row, so a replay
   * carries it verbatim. Absent on every other step and on a program
   * compiled before v2.
   */
  homeworkEvidence?: HomeworkEvidenceReceipt | null;
  /**
   * studio-practice-turn/v1: what a step of a compiled studio practice lesson
   * recorded: its role, the status of the submission (work received, the
   * starter unchanged, done away from the screen, passed, observed, and so
   * on), the learner's work handed back and one cue. Always practice: never
   * checked, never toward mastery. Snapshotted on the verdict row (without
   * the work itself, which the attempt row keeps), so a replay carries it.
   * Absent on every other step and on a practice lesson stored before the
   * contract.
   */
  practiceTurn?: PracticeTurnVerdict | null;
  /**
   * work-evidence/v1 (C17): on a step that carries a generated activity, a
   * studio task or an evidence form, how the submission read against the
   * step's criteria and the one thing to revisit (which criterion, which of
   * the learner's own marks or fields, and one cue that never states an
   * answer). For a studio task it also carries the review projection
   * (`studio.disposition`). `workReceipt` stays the receipt; this block has
   * no status of its own. Snapshotted on the verdict row, so a replay
   * carries it verbatim. Absent on every other step and on verdicts
   * persisted before the field existed.
   */
  workEvidence?: WorkEvidenceReceipt | null;
}

export const WHOLE_LEARNER_EVIDENCE_CLASSIFICATIONS = [
  "adult_observation",
  "learner_self_report",
  "skill_practice",
] as const;
export type WholeLearnerEvidenceClassification = (typeof WHOLE_LEARNER_EVIDENCE_CLASSIFICATIONS)[number];

export interface WholeLearnerEvidenceSummary {
  evidenceClassification: WholeLearnerEvidenceClassification;
  practiceOnly: boolean;
  countsTowardMastery: boolean;
  approvalDigest?: string | null;
}

/**
 * C04 — the durable verdict receipt an answer response carries.
 *
 * `receiptId` is the verdict event row's id (`lesson_shell_events.id` /
 * `web_lesson_shell_events.id`): the canonical identity a downstream
 * consumer (the tutor agent's decision record) keys on. `clientEventId` is
 * that row's client_event_id (`<attemptKey>:verdict`), the key today's
 * receipt resolvers match on; `attemptKey` is the idempotency key the answer
 * request carried. The receipt names the verdict row and carries NO verdict.
 */
export interface AnswerReceipt {
  kind: "lesson_shell_step";
  receiptId: string;
  lessonSessionId: string;
  stepId: string;
  attemptKey: string;
  clientEventId: string;
  /** Verdict event type recorded (answer_correct | answer_incorrect | scaffold_applied | response_submitted). */
  eventType: string;
  recordedAt: string;
}

export const SHELL_EVENT_TYPES = [
  // NOTE: append-only. Both runtimes (learning-svc and the web in-process
  // fallback) validate incoming events against this one enum, and their
  // switch default branch ticks the session clock and logs, so a new member
  // here is enough for both to accept the event. Never reorder or remove:
  // durable sessions and the offline outbox replay historical event names.
  "lesson_started",
  "stage_started",
  "response_submitted",
  "hint_requested",
  "read_aloud_requested",
  "explain_again_requested",
  "another_way_requested",
  "break_started",
  "break_ended",
  "voice_fallback_used",
  "chat_message",
  "answer_correct",
  "answer_incorrect",
  "scaffold_applied",
  "difficulty_adjusted",
  "lesson_completed",
  "lesson_abandoned",
  "lesson_paused",
  "lesson_resumed",
  // Learner Stage LearnerEvent stream (design handoff Session 4 §2),
  // persisted per session; feeds adaptation and future teacher views.
  "stage_drag_start",
  "stage_drop",
  "stage_tap_count",
  "stage_ink_strokes",
  "stage_answer_submit",
  "stage_idle",
  "stage_help_request",
  // Syllabus-sync S1 curriculum-transparency telemetry (durable, per
  // session): panel open/close + every honest degraded render.
  "why_lesson_opened",
  "why_lesson_closed",
  "curriculum_degraded_rendered",
  // Universal support tray + response methods (D1). The tray is never
  // filtered, so these record what the learner REACHED for, never what was
  // withheld: support_used carries the canonical snake_case item id and
  // response_method_changed carries {from, to} ResponseMethod values.
  "support_opened",
  "support_used",
  "response_method_changed",
  // Emergency assist (D8): never gated, never asks why. Fires from every
  // focus state including offline, where the durable outbox carries it.
  "emergency_assist_used",
  // Regulation hub (D5): which calming tool was opened, and the return to
  // the lesson. Bucketed elapsed only, never a raw timer the learner sees.
  "regulation_tool_used",
  "regulation_returned",
  // D02/D03: the verdict row for a domain response the runtime has no
  // scorer for — recorded, never graded (result "recorded", delta 0).
  "response_recorded",
  // Child-Profile Adaptive Teaching pack (A06/R4): the server applied a
  // deterministic adaptive action for a learner signal (help control, input
  // failure, timeout) — payload carries the action, support class, evidence
  // effect and plan version. Runtime-owned: never client-posted.
  "adaptive_action_applied",
  // Profile Visibility & Recap pack: the support plan's readiness verdict at
  // prepare/reconcile, a validated client delivery claim (presented / used /
  // unavailable / restored — written by the support-delivery route, never
  // the /event route), and a safe-boundary profile reconciliation.
  "support_readiness_evaluated",
  "support_delivery_reported",
  "profile_reconciled",
  // task-support@v1: the server served a classified support (accommodation,
  // strategy prompt, linguistic cue, partial/complete model, answer reveal)
  // on a task-support step. Runtime-owned: the classification is the
  // server's, so a client can never post or forge it.
  "task_support_served",
  // teaching-runtime/v1 (teaching-first frontend requests 1–4): durable
  // demonstration cursor, the learner's picture choice, and the unscored
  // help history. Client-postable; payloads are validated and sanitized by
  // `validateTeachingEvent`. `speak_model_revealed` also marks the speak step
  // as modelled, so its answer is never independent evidence.
  "teaching_cursor",
  "teaching_variant_chosen",
  "teaching_beat_viewed",
  "teaching_guided_attempt",
  "teaching_misconception_answered",
  "teaching_reteach_viewed",
  "teaching_skipped",
  "speak_model_revealed",
] as const;
export type ShellEventType = (typeof SHELL_EVENT_TYPES)[number];

/**
 * C04: the members of SHELL_EVENT_TYPES only the lesson RUNTIME writes —
 * the attempt / verdict / scaffold / stage / adjustment rows the answer
 * transaction records under `<attemptKey>` and its `:verdict|:scaffold|
 * :stage|:adjust` slots, and the session-lifecycle rows the prepare /
 * pause / abandon / complete routes record. Those rows are correctness
 * data (the tutor agent's decision record resolves its verdict receipt
 * from them and counts attempts and scaffolds on a step from them), so
 * they are never accepted from a client through the support-event route:
 * a client-written `response_submitted` row would otherwise be a
 * "committed attempt" the answer route replays, and a client-asserted
 * verdict would drive the agent's decision. The stored vocabulary
 * (SHELL_EVENT_TYPES) stays append-only; only the WIRE vocabulary of the
 * `/event` routes is narrowed.
 */
export const RUNTIME_OWNED_SHELL_EVENT_TYPES = [
  "lesson_started",
  "stage_started",
  "response_submitted",
  "response_recorded",
  "answer_correct",
  "answer_incorrect",
  "scaffold_applied",
  "difficulty_adjusted",
  "lesson_completed",
  "lesson_abandoned",
  "lesson_paused",
  "lesson_resumed",
  "adaptive_action_applied",
  "support_readiness_evaluated",
  "support_delivery_reported",
  "profile_reconciled",
  "task_support_served",
] as const satisfies readonly ShellEventType[];
export type RuntimeOwnedShellEventType = (typeof RUNTIME_OWNED_SHELL_EVENT_TYPES)[number];
const RUNTIME_OWNED_SHELL_EVENT_TYPE_SET: ReadonlySet<string> = new Set(RUNTIME_OWNED_SHELL_EVENT_TYPES);
export function isRuntimeOwnedShellEventType(eventType: unknown): eventType is RuntimeOwnedShellEventType {
  return typeof eventType === "string" && RUNTIME_OWNED_SHELL_EVENT_TYPE_SET.has(eventType);
}

/** The event types a client may post through the support-event route: SHELL_EVENT_TYPES minus the runtime-owned ones. */
export type ClientShellEventType = Exclude<ShellEventType, RuntimeOwnedShellEventType>;
export const CLIENT_SHELL_EVENT_TYPES = SHELL_EVENT_TYPES.filter(
  (eventType) => !RUNTIME_OWNED_SHELL_EVENT_TYPE_SET.has(eventType),
) as unknown as readonly [ClientShellEventType, ...ClientShellEventType[]];
const CLIENT_SHELL_EVENT_TYPE_SET: ReadonlySet<string> = new Set(CLIENT_SHELL_EVENT_TYPES);
export function isClientShellEventType(eventType: unknown): eventType is ClientShellEventType {
  return typeof eventType === "string" && CLIENT_SHELL_EVENT_TYPE_SET.has(eventType);
}
export const RUNTIME_OWNED_SHELL_EVENT_MESSAGE =
  "eventType is recorded by the lesson runtime only (attempt, verdict, scaffold, stage, adjustment and session-lifecycle rows are written by the answer and session routes, never accepted from a client)";

export const shellEventRequestSchema = z.object({
  /**
   * Wire vocabulary of the `/event` routes: the client-postable types only.
   * A runtime-owned type is refused (400 invalid_event) BEFORE anything is
   * read or written, with a message naming the rule.
   */
  eventType: z.enum(CLIENT_SHELL_EVENT_TYPES, {
    errorMap: (issue, ctx) =>
      issue.code === z.ZodIssueCode.invalid_enum_value && isRuntimeOwnedShellEventType(ctx.data)
        ? { message: RUNTIME_OWNED_SHELL_EVENT_MESSAGE }
        : { message: ctx.defaultError },
  }),
  stepId: z.string().optional(),
  payload: z.record(z.unknown()).default({}),
  /** Same namespace as the attempt key: an engagement event may never occupy a receipt row's slot. */
  clientEventId: z.string().min(1).max(ATTEMPT_KEY_MAX_LENGTH).refine(isValidAttemptKey, { message: ATTEMPT_KEY_INVALID_MESSAGE }),
});
export type ShellEventRequest = z.infer<typeof shellEventRequestSchema>;

// ---------------------------------------------------------------------------
// Session summary (specs/05 §1): one payload, five audiences
// ---------------------------------------------------------------------------

export const sessionSummarySchema = z.object({
  learnerId: z.string(),
  learner: z.string(),
  tutorSlug: z.string(),
  tutorName: z.string(),
  subject: z.string(),
  lesson: z.string(),
  skillCode: z.string(),
  completed: z.boolean(),
  date: z.string(),
  mins: z.number(),
  hintsUsed: z.number(),
  breaks: z.number(),
  stars: z.number(),
  masteryFrom: z.number(),
  masteryTo: z.number(),
  confidence: z.object({ start: z.string().optional(), end: z.string().optional() }),
  /** Human-readable observations ("Used fraction bars", "Asked for another way once"). */
  flagsUsed: z.array(z.string()),
  /** Accommodations in effect: support names, never clinical labels. */
  supportsActive: z.array(z.string()),
  nextUp: z.string(),
  homeworkTie: z.string().nullable(),
  // ---- Pre-lesson explainer context (ADR 0017, design §23). Optional and
  // additive: absent when the feature is off. Adults see this as CONTEXT,
  // never a score, skipping is a fine choice, nothing here feeds mastery,
  // and no seek-level analytics exist by construction.
  explainerOffered: z.boolean().optional(),
  explainerOutcome: z.enum(["watched", "partial", "skipped", "fallback", "unavailable"]).optional(),
  explainerSupports: z.array(z.string()).optional(),
  // ---- Adult session-review extensions (specs/05 §1, Spec 4 panels b/c/f).
  // ALL optional and additive: each field is persisted only where the serving
  // topology can genuinely derive it, an absent field renders nothing, never
  // a fabricated zero or placeholder.
  /** Count of tutor-agent decision traces for this session (panel a). */
  agentActionCount: z.number().int().min(0).optional(),
  /** Per-session scaffold usage counts from real session state, using stable keys
   *  (e.g. "hint", "solve_together", "retaught_another_way"), never prose. */
  scaffoldsUsed: z.array(z.object({ name: z.string(), count: z.number().int().min(0) })).optional(),
  /** Explicit scored/unscored discriminator: true = graded work exists (the
   *  independent split is present), false = honestly ungradable session.
   *  Absent on legacy summaries, where clients must render neither claim. */
  scored: z.boolean().optional(),
  /** Independent-vs-supported split over graded work. Supported work never
   *  credits mastery, it is "growing" vocabulary on adult surfaces. */
  independent: z.object({ solo: z.number().int().min(0), supported: z.number().int().min(0) }).optional(),
  /** Most-degraded agent serving tier this session actually ran at
   *  (full | checkpoint | deterministic), never a provider/model name. */
  servedTier: z.enum(["full", "checkpoint", "deterministic"]).optional(),
  /** Lesson source template id (provenance panel). */
  templateId: z.string().optional(),
  /** TutorAgentProfile version that served the session (provenance panel). */
  profileVersion: z.string().optional(),
  /**
   * task-support@v1 rollup over persisted receipts: per task demand, how
   * many attempts were independent vs supported/guided, and which
   * dimensions were observed. Keeps selection, reconstruction, cued
   * formulation, generation and transfer apart; absent when the session had
   * no task-support step.
   */
  /** P9 (D03): steps with a recorded outcome this session — real state,
   *  never the plan length. Absent on legacy summaries ("not reported"). */
  attempted: z.number().int().min(0).optional(),
  /**
   * CR-A: steps the learner passed without answering (the unscored
   * alternative: no playable sound, an access need, their own choice). They
   * are not in `attempted`, and never count as completed work. Absent when
   * the session had none and on summaries built before the field existed.
   */
  skipped: z.number().int().min(0).optional(),
  /**
   * P9 (D03): a REAL scheduler's next-review slot. No scheduler exists yet,
   * so nothing populates this — a date must never be inferred from elapsed
   * time or fabricated; the UI renders "not provided yet" while absent.
   */
  nextReview: z.object({ at: z.string(), reason: z.string().optional() }).optional(),
  taskEvidence: z
    .object({
      contractVersion: z.literal("task-support@v1"),
      byDemand: z.array(
        z.object({
          demand: z.string(),
          independent: z.number().int().min(0),
          supported: z.number().int().min(0),
          uncertain: z.number().int().min(0),
        }),
      ),
      observed: z.array(
        z.object({
          dimension: z.string(),
          demonstrated: z.number().int().min(0),
          notDemonstrated: z.number().int().min(0),
          uncertain: z.number().int().min(0),
        }),
      ),
    })
    .optional(),
});
export type SessionSummary = z.infer<typeof sessionSummarySchema>;

/**
 * RBAC audiences for the ONE SessionSummary payload (Spec 4): trimming is
 * SERVER-SIDE in both summary read routes, never hidden client-side.
 */
export const SUMMARY_AUDIENCES = ["family", "teacher", "therapist", "district"] as const;
export type SummaryAudience = (typeof SUMMARY_AUDIENCES)[number];

// ---------------------------------------------------------------------------
// Selection
// ---------------------------------------------------------------------------

/**
 * How the selected template relates to the instruction contract's objective
 * (Devin mission WS3): it teaches the bound TARGET, a BRIDGE prerequisite,
 * NEITHER (unbound — band selection only, honestly labelled), or no
 * contract was supplied (legacy/homework path).
 */
export type ObjectiveBinding = "target" | "bridge" | "unbound" | "no_contract";

export interface SelectedLessonContext {
  tutorSlug: TutorKey;
  subject: string;
  skillCode: string;
  templateId: string;
  lessonVersion: number;
  difficultyBand: DifficultyBand;
  objectiveBinding: ObjectiveBinding;
  /**
   * The canonical skill the selected template was matched on, when selection
   * was objective-first: the contract target, or the bridge skill that bound
   * the template. Written as the template declares it (its own graph id)
   * when it declares one, else the contract skill's id. Null for band
   * selection, which makes no objective claim. Composition resolves the
   * teaching studio for THIS skill.
   */
  boundSkillId?: string | null;
  /** Internal rationale (logs/adult surfaces). */
  rationale: string;
  /** Learner-safe rationale rendered in the shell. */
  learnerRationale: string;
}

export interface LessonTemplate {
  id: string;
  tutorSlug: TutorKey | "homework";
  version: number;
  /** Skill this template teaches (adult-facing code, e.g. "3.NF.d"). */
  skillCode: string;
  /**
   * The skill-graph ids (BX01) this lesson gives mastery evidence for —
   * ids that resolve in a planner graph for the tutor's subject (e.g.
   * "ccss-math.3.NF.A.1"). `skillCode` stays the display/legacy code;
   * THESE ids are what the skill walk, the progress-to-grade view and the
   * upward delivery-level rule consume, so a registered tutor template MUST
   * declare at least one (the registry test enforces completeness) unless
   * it is `evidenceRole: "practice_only"`.
   */
  graphSkillIds?: string[];
  /**
   * "practice_only" marks a template that teaches no graph skill (homework
   * frames): its completions quarantine subject/skill mastery folds and emit
   * NO graph-skill evidence and no level movement. Absent = "graph".
   */
  evidenceRole?: "graph" | "practice_only";
  /**
   * Optional domain topic hint used ONLY by `attachTeachingSegments` to pick
   * a parallel visual demonstration on `practice_only` homework studio
   * templates without claiming a curriculum `skillCode` or `graphSkillIds`.
   */
  teachingSkillHint?: string;
  /** Band the template targets; selection matches the learner's band. */
  difficultyBand: DifficultyBand;
  /**
   * The GRADE span this template's content is written for ("K-2", "3",
   * "3-5", "K-8", …; `parseGradeSpan` in @aivo/scoring is the syntax). The
   * B23/C2 grade guard refuses to band-select a template outside the
   * learner's band group, so a registered tutor template MUST declare it
   * (the registry test enforces completeness); a template without one is
   * never band-eligible. Optional only for non-registry templates (generated
   * scripts, concept bundles) that never reach band selection.
   */
  gradeBand?: string;
  lesson: Lesson;
  /**
   * teaching-program/v1: this template is the compiled NEUTRAL realization
   * of a teaching program. At prepare the server may recompile it for the
   * learner's qualified context (`realizeTeachingTemplate`); the objective,
   * semantics, items and keys never change with the context.
   */
  teaching?: { programId: string; programVersion: number };
  /**
   * studio-practice/v1: a compiled, unscored practice lesson that makes one
   * studio kind reachable for one mapped skill (`studio-practice.ts`). Such
   * a template is never in the authored rotation: it is eligible only by
   * objective, behind the studio-practice rollout gate.
   */
  studioPractice?: { kind: string; version: number };
  /**
   * scored-lesson/v1: an objective-bound scored lesson whose forms are a
   * content-review item (`scored_lesson_forms`, key and version below). Like
   * a studio practice lesson it is never in the authored rotation: it is
   * eligible only by objective, behind `AIVO_FEATURE_SCORED_LESSONS`. Until
   * qualified reviewers approve the CURRENT digest of its forms the server
   * serves it as practice only (no graph evidence, no level movement).
   */
  scoredLesson?: { key: string; version: number };
  /**
   * Optional secondary course-assignment and prerequisite scope metadata.
   * Band-scoped lessons (such as gradeBand "9-12") and high-school electives
   * declare the assigned courses, pathway options, prerequisites, and
   * grade-specific teaching decision explicitly rather than assuming a single
   * chronological grade implies course enrollment.
   */
  courseScope?: LessonCourseScope;
}

export interface LessonCourseScope {
  /** Named courses in which this lesson's target belongs (e.g. Algebra I, Integrated Math I, Calculus). */
  courseNames: readonly string[];
  /** Curriculum pathway labels (e.g. traditional, integrated, elective, core_band). */
  pathways: readonly string[];
  /** Graph skill IDs expected before independent mastery of this target. */
  prerequisiteSkillIds: readonly string[];
  /** Whether delivery requires explicit course enrollment or applies when assigned as an elective. */
  courseAssignmentStatus: "assigned_course_required" | "elective_when_assigned" | "band_sequence_validated";
  /** Explicit grade-specific teaching decision and scope boundary for educators and planners. */
  gradeDecision: string;
}

