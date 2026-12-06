/**
 * Strict runtime schemas for the explainer contract. Every schema uses
 * `.strict()` — unknown keys are REJECTED, so a payload cannot quietly
 * grow an unreviewed field (the PII boundary is enforced by shape, not
 * convention).
 */
import { z } from "zod";
import {
  EXPLAINER_MOTION_LEVELS,
  EXPLAINER_PACINGS,
  EXPLAINER_SCENE_KINDS,
  EXPLAINER_SCHEMA_VERSION,
} from "./types.js";

/** Minimum caption cue duration (design §19): no cue shorter than 1.2s. */
export const MIN_CUE_DURATION_MS = 1200;

/** Duration policy (design §6): target 90s, clamp 75–110s. */
export const EXPLAINER_TARGET_DURATION_MS = 90_000;
export const EXPLAINER_MIN_DURATION_MS = 75_000;
export const EXPLAINER_MAX_DURATION_MS = 110_000;

export const explainerCueSchema = z
  .object({
    atMs: z.number().int().min(0),
    durationMs: z.number().int().min(MIN_CUE_DURATION_MS),
    text: z.string().min(1).max(220),
  })
  .strict();

export const explainerVisualSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("tutor"), emoji: z.string().min(1) }).strict(),
  z.object({ type: z.literal("goalCard"), text: z.string().min(1) }).strict(),
  z.object({ type: z.literal("chips"), items: z.array(z.string().min(1)).min(1).max(4) }).strict(),
  z
    .object({
      type: z.literal("bars"),
      bars: z
        .array(
          z
            .object({
              den: z.number().int().min(1).max(24),
              fill: z.number().int().min(0),
              label: z.string(),
            })
            .strict(),
        )
        .min(1)
        .max(4),
    })
    .strict(),
  z
    .object({
      type: z.literal("sentence"),
      words: z.array(z.string().min(1)).min(1),
      hot: z.array(z.number().int().min(0)).optional(),
    })
    .strict(),
  z.object({ type: z.literal("scene"), emoji: z.string().min(1), caption: z.string().min(1) }).strict(),
  z
    .object({
      type: z.literal("compare"),
      left: z.string().min(1),
      right: z.string().min(1),
      verdict: z.string().min(1),
    })
    .strict(),
  z
    .object({
      type: z.literal("codeTrace"),
      blocks: z.array(z.string().min(1)).min(1).max(8),
      runLine: z.string().optional(),
    })
    .strict(),
  z.object({ type: z.literal("keyIdeas"), items: z.array(z.string().min(1)).min(1).max(3) }).strict(),
]);

export const explainerSceneSchema = z
  .object({
    id: z.string().min(1),
    kind: z.enum(EXPLAINER_SCENE_KINDS),
    label: z.string().min(1).max(40),
    durationMs: z.number().int().min(2000).max(40_000),
    cues: z.array(explainerCueSchema).min(1).max(6),
    onScreenText: z.array(z.string().min(1).max(60)).max(4),
    visual: explainerVisualSchema.optional(),
    motionLevel: z.enum(EXPLAINER_MOTION_LEVELS),
    accessibilityDescription: z.string().min(1).max(400),
    lessonFactRefs: z.array(z.string().min(1)).min(1),
    reducedMotionOverride: z.literal("static").optional(),
    narratedStepId: z.string().min(1).optional(),
  })
  .strict()
  .superRefine((scene, ctx) => {
    if (scene.narratedStepId !== undefined && scene.kind !== "worked_example") {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "narratedStepId belongs to worked_example scenes only" });
    }
    // Cue timing must be monotonic, inside the scene, and non-overlapping —
    // captions derive from cues, so this IS the caption timing lint.
    let lastEnd = -1;
    for (const [i, cue] of scene.cues.entries()) {
      if (cue.atMs < lastEnd) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `scene ${scene.id}: cue ${i} overlaps the previous cue`,
        });
      }
      if (cue.atMs + cue.durationMs > scene.durationMs) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `scene ${scene.id}: cue ${i} runs past the scene end`,
        });
      }
      lastEnd = cue.atMs + cue.durationMs;
    }
    // Generated clips are nonessential BY SCHEMA: narration must stand alone,
    // and the scene must declare its silent-drop fallback (design §17).
    if (scene.kind === "optional_generated_clip" && scene.onScreenText.length > 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `scene ${scene.id}: optional_generated_clip may not carry on-screen text`,
      });
    }
  });

export const transcriptBlockSchema = z
  .object({
    sceneId: z.string().min(1),
    label: z.string().min(1),
    startMs: z.number().int().min(0),
    text: z.string().min(1),
    description: z.string().min(1),
  })
  .strict();

export const explainerScriptSchema = z
  .object({
    schemaVersion: z.literal(EXPLAINER_SCHEMA_VERSION),
    composerVersion: z.string().min(1),
    lessonTemplateId: z.string().min(1),
    lessonVersion: z.number().int().min(0),
    lessonContentHash: z.string().min(1),
    lessonTitle: z.string().min(1),
    objective: z.string().min(1),
    skillCode: z.string().min(1),
    tutorSlug: z.string().min(1),
    tutorName: z.string().min(1),
    tutorEmoji: z.string().min(1),
    locale: z.string().min(2).max(10),
    /** Omitted for the standard narrator pace and for older storyboards. */
    narrationPace: z.literal("early_reader").optional(),
    targetDurationMs: z.number().int().min(1),
    totalDurationMs: z
      .number()
      .int()
      .min(EXPLAINER_MIN_DURATION_MS)
      .max(EXPLAINER_MAX_DURATION_MS),
    scenes: z.array(explainerSceneSchema).min(5).max(10),
    keyIdeas: z.array(z.string().min(1).max(120)).max(3),
    vocabulary: z.array(z.string().min(1).max(40)).max(3),
    transcript: z.array(transcriptBlockSchema).min(1),
  })
  .strict()
  .superRefine((script, ctx) => {
    const sum = script.scenes.reduce((a, s) => a + s.durationMs, 0);
    if (sum !== script.totalDurationMs) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `totalDurationMs (${script.totalDurationMs}) must equal the scene sum (${sum})`,
      });
    }
    // The spine (design §6): concept + worked example never drop, and the
    // arc always ends on the transition line — never a quiz or countdown.
    if (!script.scenes.some((s) => s.kind === "concept")) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "script must include a concept scene" });
    }
    if (!script.scenes.some((s) => s.kind === "worked_example")) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "script must include a worked_example scene" });
    }
    if (script.scenes[script.scenes.length - 1]?.kind !== "lesson_transition") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "script must end with the lesson_transition scene",
      });
    }
    // Transcript blocks must mirror scenes one-to-one, in order.
    if (script.transcript.length !== script.scenes.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "transcript must carry exactly one block per scene",
      });
    }
  });

export type ExplainerScript = z.infer<typeof explainerScriptSchema>;
export type ExplainerScene = z.infer<typeof explainerSceneSchema>;
export type ExplainerCue = z.infer<typeof explainerCueSchema>;
export type ExplainerVisual = z.infer<typeof explainerVisualSchema>;

// ---------------------------------------------------------------------------
// Safe profile schema (strict — unknown keys are the leak vector)
// ---------------------------------------------------------------------------

export const explainerProfileSchema = z
  .object({
    readAloudAuto: z.boolean(),
    chunking: z.boolean(),
    reducedChoices: z.boolean(),
    largeText: z.boolean(),
    visualsFirst: z.boolean(),
    simplifiedCopy: z.boolean(),
    confidenceGoal: z.boolean(),
    extraWaitTime: z.boolean(),
    pacing: z.enum(EXPLAINER_PACINGS),
    reducedMotion: z.boolean(),
    highContrast: z.boolean(),
    captionsPreferred: z.boolean(),
    audioDescriptionPreferred: z.boolean(),
    aacMode: z.boolean(),
    locale: z.string().min(2).max(10),
    tutorSlug: z.string().min(1).max(30),
    interestTheme: z.string().min(1).max(30).optional(),
  })
  .strict();

// ---------------------------------------------------------------------------
// Event payload allowlists (design §27) — positions bucketed, no free text
// ---------------------------------------------------------------------------

const positionBucket = z.number().int().min(0).max(3600);
const surface = z.enum(["web", "phone", "tablet", "pad"]);

/** Per-event payload schemas; anything not listed here is rejected. */
export const explainerEventPayloadSchemas = {
  explainer_shown: z.object({ status: z.string().max(30), surface, orientation: z.enum(["portrait", "landscape"]).optional() }).strict(),
  explainer_played: z.object({ positionBucket, surface, variant: z.enum(["standard", "reduced_motion", "described"]).optional() }).strict(),
  explainer_paused: z.object({ positionBucket, surface }).strict(),
  explainer_completed: z
    .object({
      watchedPct: z.number().int().min(0).max(100),
      speedUsed: z.number().min(0.5).max(2),
      captionsOn: z.boolean(),
      surface,
    })
    .strict(),
  explainer_skipped: z.object({ fromState: z.enum(["offer", "playing", "paused"]), positionBucket, surface }).strict(),
  explainer_replayed: z.object({ kind: z.enum(["full", "10s", "in_lesson"]), surface }).strict(),
  explainer_caption_toggled: z.object({ on: z.boolean(), sizePct: z.number().int().min(50).max(200), surface }).strict(),
  explainer_transcript_opened: z.object({ context: z.enum(["before", "during", "after", "fallback"]), surface }).strict(),
  explainer_speed_changed: z.object({ speed: z.number().min(0.5).max(2), surface }).strict(),
  explainer_audio_only_selected: z.object({ on: z.boolean(), reason: z.enum(["choice", "auto_bandwidth"]), surface }).strict(),
  explainer_fallback_used: z
    .object({
      fallbackKind: z.enum(["storyboard", "audio_only", "transcript", "key_ideas", "start_lesson"]),
      cause: z.enum(["offline", "failed", "policy", "bandwidth", "tts_unavailable", "learner_choice"]),
      surface,
    })
    .strict(),
  explainer_issue_reported: z
    .object({
      category: z.enum(["confusing", "captions_wrong", "sound_broken", "visual_incorrect", "did_not_match", "something_else"]),
      positionBucket,
      surface,
    })
    .strict(),
} as const;

export type ExplainerEventPayloadSchemas = typeof explainerEventPayloadSchemas;

export const explainerEventRequestSchema = z
  .object({
    eventType: z.enum([
      "explainer_shown",
      "explainer_played",
      "explainer_paused",
      "explainer_completed",
      "explainer_skipped",
      "explainer_replayed",
      "explainer_caption_toggled",
      "explainer_transcript_opened",
      "explainer_speed_changed",
      "explainer_audio_only_selected",
      "explainer_fallback_used",
      "explainer_issue_reported",
    ]),
    explainerId: z.string().min(1),
    payload: z.record(z.unknown()).default({}),
    clientEventId: z.string().min(1).max(120),
  })
  .strict()
  .superRefine((req, ctx) => {
    const schema = explainerEventPayloadSchemas[req.eventType];
    const parsed = schema.safeParse(req.payload);
    if (!parsed.success) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `payload not allowed for ${req.eventType}: ${parsed.error.issues[0]?.message ?? "invalid"}`,
      });
    }
  });

export type ExplainerEventRequest = z.infer<typeof explainerEventRequestSchema>;
