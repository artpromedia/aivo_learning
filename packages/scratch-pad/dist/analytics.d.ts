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
export declare const SCRATCH_PAD_ANALYTICS_EVENTS: readonly ["scratchpad_opened", "scratchpad_tool_selected", "scratchpad_stroke_added", "scratchpad_erased", "scratchpad_autosaved", "scratchpad_submitted", "scratchpad_recognition_completed", "scratchpad_feedback_given", "scratchpad_reviewed", "scratchpad_exported"];
export type ScratchPadAnalyticsEvent = (typeof SCRATCH_PAD_ANALYTICS_EVENTS)[number];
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
export declare function sanitizeAnalyticsPayload(raw: Record<string, unknown>): Record<string, string | number | boolean>;
export declare function isScratchPadAnalyticsEvent(name: string): name is ScratchPadAnalyticsEvent;
//# sourceMappingURL=analytics.d.ts.map