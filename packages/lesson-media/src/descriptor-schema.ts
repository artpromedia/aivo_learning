import { z } from "zod";
import { EXPLANATION_PURPOSES, EXPANDED_EXPLAINER_SCHEMA_VERSION, expandedExplainerScriptSchema } from "./expanded.js";
import { explainerScriptSchema, transcriptBlockSchema } from "./schema.js";
import {
  EXPLAINER_FAILURE_REASONS,
  EXPLAINER_FALLBACK_REASONS,
  EXPLAINER_PLAYBACK_MODES,
  EXPLAINER_PLAYBACK_STATES,
  EXPLAINER_RENDER_STATES,
  EXPLAINER_RENDITION_KINDS,
  EXPLAINER_SCHEMA_VERSION,
  EXPLAINER_STATUSES,
  type ExpandedExplainerDescriptor,
  type LessonExplainerDescriptor,
} from "./types.js";

const text = z.string().min(1);
const nonNegative = z.number().int().nonnegative();
const digest = z.string().regex(/^sha256:[0-9a-f]{64}$/);
const playback = z.object({
  state: z.enum(EXPLAINER_PLAYBACK_STATES),
  progressMs: nonNegative.nullable(),
  completedAt: text.nullable(),
  skippedAt: text.nullable(),
}).strict();
const rendition = z.object({
  kind: z.enum(EXPLAINER_RENDITION_KINDS),
  endpoint: z.string().regex(/^\/api\/learning\/lesson-shell\/[0-9a-f-]{36}\/explainer\/media\/[0-9a-f-]{36}$/),
  bytes: nonNegative.optional(),
  width: nonNegative.optional(),
  height: nonNegative.optional(),
  checksum: digest.optional(),
  renditionId: text.optional(),
  contentType: text.optional(),
  durationMs: nonNegative.optional(),
  language: text.optional(),
  containsGeneratedClips: z.boolean().optional(),
}).strict();
const render = z.object({
  status: z.enum(EXPLAINER_RENDER_STATES),
  reasonCode: text.optional(),
  pending: z.boolean(),
  narration: z.literal("synthetic_voice").nullable(),
}).strict();
const shared = {
  lessonTemplateId: text,
  lessonVersion: nonNegative,
  contentHash: digest,
  media: z.array(rendition).optional(),
  render: render.optional(),
  transcript: z.array(transcriptBlockSchema).optional(),
  keyIdeas: z.array(text).optional(),
  fallbackReason: z.enum(EXPLAINER_FALLBACK_REASONS).optional(),
  playbackMode: z.enum(EXPLAINER_PLAYBACK_MODES).optional(),
  canSkip: z.literal(true),
};

export const expandedExplainerDescriptorSchema = z.object({
  ...shared,
  schemaVersion: z.literal(EXPANDED_EXPLAINER_SCHEMA_VERSION),
  format: z.enum(["expanded", "targeted"]),
  purpose: z.enum(EXPLANATION_PURPOSES),
  status: z.enum(["ready", "not_applicable", "unavailable"]),
  lessonTemplateId: z.string(),
  requiresRequest: z.literal(true).optional(),
  reasonCode: text.optional(),
  explainerId: text.optional(),
  durationSec: nonNegative.optional(),
  sections: z.array(z.object({ id: text, kind: text, title: text, startMs: nonNegative, durationMs: nonNegative }).strict()).optional(),
  script: expandedExplainerScriptSchema.optional(),
  language: text.optional(),
  extensionReview: z.enum(["reviewed", "draft_pending_review", "verified_generated"]).nullable().optional(),
  narratedStepIds: z.array(text).optional(),
  playback: playback.optional(),
}).strict() satisfies z.ZodType<ExpandedExplainerDescriptor>;

export const lessonExplainerDescriptorSchema = z.object({
  ...shared,
  schemaVersion: z.literal(EXPLAINER_SCHEMA_VERSION),
  explainerId: text,
  status: z.enum(EXPLAINER_STATUSES),
  durationSec: nonNegative,
  script: explainerScriptSchema.optional(),
  posterKind: z.enum(["diagram", "tutor"]),
  profileHash: text,
  playback,
  source: z.enum(["deterministic", "generated"]),
  generatedAt: text.optional(),
  retryable: z.boolean().optional(),
  reasonCode: z.enum(EXPLAINER_FAILURE_REASONS).optional(),
  staleReason: z.enum(["lesson_updated", "profile_updated"]).optional(),
  overview: expandedExplainerDescriptorSchema.optional(),
  firstOffer: z.enum(["overview", "preview"]).optional(),
  firstOfferReason: z.enum([
    "overview_not_applicable", "overview_unavailable", "overview_render_pending",
    "overview_render_unavailable", "pacing_support", "presentation_preference",
  ]).optional(),
  presentationPace: z.enum(["standard", "slower"]).optional(),
}).strict() satisfies z.ZodType<LessonExplainerDescriptor>;
