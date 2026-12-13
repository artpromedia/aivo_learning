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
    "inkStrokes",
    "points",
    "stroke",
    "coordinates",
    "x",
    "y",
    "pressure",
    "tiltX",
    "tiltY",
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
    "dataUrl",
    "svg",
    "png",
    "path",
    "d",
    "canvas",
    "vectorData",
]);
const ALLOWED_VALUE_TYPES = new Set(["string", "number", "boolean"]);
const MAX_STRING_LENGTH = 64;
const SVG_PATH_RE = /^\s*M\s*-?\d+(?:\.\d+)?[\s,]+-?\d+(?:\.\d+)?(?:\s+[LQCSTHVZ]\s*-?\d+)/i;
const DATA_IMAGE_URI_RE = /^\s*data:image\//i;
/**
 * Defensive sanitizer applied before any event leaves the client/service.
 * Drops forbidden keys, nested structures (arrays/objects can smuggle stroke
 * data), SVG path strings, image data URIs, and over-long strings.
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
        if (typeof value === "string") {
            if (value.length > MAX_STRING_LENGTH)
                continue;
            if (SVG_PATH_RE.test(value) || DATA_IMAGE_URI_RE.test(value))
                continue;
        }
        clean[key] = value;
    }
    return clean;
}
export function isScratchPadAnalyticsEvent(name) {
    return SCRATCH_PAD_ANALYTICS_EVENTS.includes(name);
}
//# sourceMappingURL=analytics.js.map