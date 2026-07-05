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
];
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
/**
 * Defensive sanitizer applied before any event leaves the client/service.
 * Drops forbidden keys, nested structures (arrays/objects can smuggle stroke
 * data), and over-long strings (which could carry recognized text).
 */
export function sanitizeAnalyticsPayload(raw) {
    const clean = {};
    for (const [key, value] of Object.entries(raw)) {
        if (FORBIDDEN_KEYS.has(key))
            continue;
        if (value == null)
            continue;
        if (!ALLOWED_VALUE_TYPES.has(typeof value))
            continue;
        if (typeof value === "string" && value.length > MAX_STRING_LENGTH)
            continue;
        clean[key] = value;
    }
    return clean;
}
export function isScratchPadAnalyticsEvent(name) {
    return SCRATCH_PAD_ANALYTICS_EVENTS.includes(name);
}
//# sourceMappingURL=analytics.js.map