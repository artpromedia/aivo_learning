/**
 * Scratch pad core types.
 *
 * The scratch pad is a first-class learner work surface — not a toy drawing
 * page. Every session is owned by a lesson or standalone practice context,
 * adapts to the learner profile, persists vector strokes (never only a flat
 * screenshot), and feeds tutor feedback + mastery evidence.
 *
 * Educational boundary: types in this package describe educational evidence
 * (attempts, tracing use, guide level). They never encode clinical claims —
 * see docs/scratch-pad/scratch-pad-architecture.md §Clinical boundary.
 */
export const ALL_TUTOR_KEYS = [
    "nova",
    "sage",
    "spark",
    "chrono",
    "pixel",
    "echo",
    "harmony",
    "atlas",
    "cadence",
    "vigor",
    "lingua",
    "forge",
    "compass",
    "muse",
];
export const SCRATCH_PAD_RECOURSE_OPTIONS = [
    "confirm_interpreted",
    "correct_text",
    "typed_fallback",
    "switch_fallback",
    "rewrite_ink",
];
//# sourceMappingURL=types.js.map