/**
 * `@aivo/lesson-studio/client`: everything a learner's client needs to play
 * an accepted `aivo.lesson.v1` sequence, and nothing a client must not hold.
 *
 * Never import `./runtime-errors.js` from this file, directly or through a
 * module it imports: the entry-points test walks this module's import graph
 * and fails if it reaches it.
 */
export * from "./served.js";
export * from "./work.js";
export * from "./studio-response.js";
export * from "./documents.js";
export * from "./errors.js";
export * from "./learner-safety.js";
export * from "./envelope.js";
