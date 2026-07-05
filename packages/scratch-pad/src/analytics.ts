/**
 * Scratch pad analytics event names + payload sanitizer.
 *
 * Event names follow the platform's `scratchpad_*` learning-event
 * convention (packages/events/src/learning-events.ts already reserves
 * scratchpad_stroke_added / scratchpad_erased).
 *
 * Privacy rule enforced here: analytics payloads NEVER carry raw stroke
 * data, point coordinates, recognized text, or learner writing — only
 * counts, ids, durations, and mode/template names. sanitizeAnalyticsPayload
 * strips any forbidden key defensively and tests assert it.
 */

export const SCRATCH_PAD_ANALYTICS_EVENTS = [
  "scratchpad_opened",
  "scratchpad_tool_selected",
  "scratchpad_stroke_added",
  "scratchpad_erased",
  "scratchpad_autosaved",
  "scratchpad_submitted",
  "scratchpad_recognition_completed",
  "scratchpad_feedback_given",
  "scratchpad_reviewed",
  "scratchpad_exported",
] as const;

export type ScratchPadAnalyticsEvent = (typeof SCRATCH_PAD_ANALYTICS_EVENTS)[number];

/** Keys that must never appear in analytics payloads (raw learner content). */
const FORBIDDEN_KEYS = new Set([
  "strokes",
  "points",
  "stroke",
  "objects",
  "value",
  "text",
  "recognizedText",
  "result",
  "resultJson",
  "answer",
  "prompt",
  "feedbackText",
  "artifact",
  "preview",
  "imageData",
  "svg",
  "png",
  "vectorData",
]);

const ALLOWED_VALUE_TYPES = new Set(["string", "number", "boolean"]);
const MAX_STRING_LENGTH = 64;

export interface ScratchPadAnalyticsPayload {
  sessionId?: string;
  lessonId?: string;
  tutorKey?: string;
  subjectId?: string;
  mode?: string;
  template?: string;
  strokeCount?: number;
  objectCount?: number;
  durationMs?: number;
  seq?: number;
  tool?: string;
  recognitionType?: string;
  confidenceBand?: string;
  requiresHumanReview?: boolean;
  actorRole?: string;
  exportFormat?: string;
  deviceType?: string;
  pointerType?: string;
  usedAlternativeInput?: boolean;
  accessibilityModes?: string;
  offline?: boolean;
}

/**
 * Defensive sanitizer applied before any event leaves the client/service.
 * Drops forbidden keys, nested structures (arrays/objects can smuggle stroke
 * data), and over-long strings (which could carry recognized text).
 */
export function sanitizeAnalyticsPayload(
  raw: Record<string, unknown>,
): Record<string, string | number | boolean> {
  const clean: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (FORBIDDEN_KEYS.has(key)) continue;
    if (value == null) continue;
    if (!ALLOWED_VALUE_TYPES.has(typeof value)) continue;
    if (typeof value === "string" && value.length > MAX_STRING_LENGTH) continue;
    clean[key] = value as string | number | boolean;
  }
  return clean;
}

export function isScratchPadAnalyticsEvent(name: string): name is ScratchPadAnalyticsEvent {
  return (SCRATCH_PAD_ANALYTICS_EVENTS as readonly string[]).includes(name);
}
