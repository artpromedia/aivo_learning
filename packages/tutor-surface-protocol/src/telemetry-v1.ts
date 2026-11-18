import { z } from "zod";
import { GovernedEvidenceOutcomeSchema } from "./learner-recognition-v1.js";
import { TodayIdSchema, TodayResponseModeSchema } from "./today-v1.js";

/**
 * Shared telemetry admissibility contract (Integration #1 & Line 9):
 * Keeps personal details, learner text responses, ink strokes/SVG, and audio/transcripts
 * strictly out of telemetry, traces, and operational events on both web and native clients.
 */
export const FORBIDDEN_TELEMETRY_KEYS = Object.freeze([
  "text",
  "answerText",
  "value",
  "responseText",
  "transcript",
  "audio",
  "audioBase64",
  "strokes",
  "strokesJson",
  "vectorJson",
  "previewSvg",
  "ink",
  "interpretedValue",
  "interpretedCandidate",
  "expected",
  "clinicalNotes",
  "adultNotes",
  "iepNotes",
  "learnerName",
  "firstName",
  "lastName",
  "email",
  "phone",
]);

export const ADMISSIBLE_TELEMETRY_FIELDS = Object.freeze([
  "schema",
  "surface",
  "runtime",
  "eventKind",
  "occurrenceId",
  "commandId",
  "completionId",
  "checkId",
  "grantId",
  "deviceClass",
  "network",
  "inputMode",
  "evidenceOutcome",
  "result",
  "elapsedMs",
] as const);

export const LearnerJourneyTelemetryEventSchema = z.object({
  schema: z.literal(2),
  surface: z.enum(["next-web", "ios-tablet", "android-tablet", "ios-phone", "android-phone"]),
  runtime: z.enum(["today-v2", "lesson-shell", "learner-stage-v1", "retention-v2", "offline-v1", "enrichment-v1"]),
  eventKind: z.enum([
    "today_loaded",
    "task_activated",
    "discovery_gate_evaluated",
    "step_submitted",
    "support_requested",
    "uncertain_ink_recourse",
    "completion_receipt_read",
    "retention_submitted",
    "offline_reconciled",
    "enrichment_closed",
  ]),
  occurrenceId: TodayIdSchema.optional(),
  commandId: TodayIdSchema.optional(),
  completionId: z.string().uuid().optional(),
  checkId: TodayIdSchema.optional(),
  grantId: TodayIdSchema.optional(),
  deviceClass: z.enum(["tablet", "compact", "desktop"]),
  network: z.enum(["online", "degraded", "offline"]),
  inputMode: TodayResponseModeSchema.optional(),
  evidenceOutcome: GovernedEvidenceOutcomeSchema.optional(),
  result: z.enum(["ok", "unavailable", "retry", "conflict", "error"]),
  elapsedMs: z.number().finite().nonnegative().max(600_000),
}).strict();

export type LearnerJourneyTelemetryEvent = Readonly<z.infer<typeof LearnerJourneyTelemetryEventSchema>>;

export function containsForbiddenTelemetryContent(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  if (Array.isArray(value)) {
    return value.some((entry) => containsForbiddenTelemetryContent(entry));
  }
  const forbidden = new Set<string>(FORBIDDEN_TELEMETRY_KEYS);
  for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
    if (forbidden.has(key)) return true;
    if (typeof nested === "object" && nested !== null && containsForbiddenTelemetryContent(nested)) {
      return true;
    }
  }
  return false;
}

export function sanitizeLearnerJourneyTelemetry(value: unknown): LearnerJourneyTelemetryEvent | null {
  if (containsForbiddenTelemetryContent(value)) return null;
  const parsed = LearnerJourneyTelemetryEventSchema.safeParse(value);
  if (!parsed.success) return null;
  return Object.freeze({
    ...parsed.data,
    elapsedMs: Math.min(600_000, Math.round(parsed.data.elapsedMs / 10) * 10),
  });
}
