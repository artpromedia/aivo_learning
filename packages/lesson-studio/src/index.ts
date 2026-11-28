/**
 * `@aivo/lesson-studio`: the wire contract for playing an accepted
 * `aivo.lesson.v1` studio sequence (content discriminator
 * `LESSON_STUDIO_V1`).
 *
 * The root adds, to the client entry, the table a service uses to turn a
 * failure of the installed studio runtime into a wire error state.
 *
 * The lesson content schema, the prompt, the validator, the compiler and the
 * generator are not here. They are the studio runtime installed in
 * learning-svc (`src/services/generated-studio-v1`); the vendored authoring
 * kit under `kit/` is the reference copy of its schema and prompt.
 */
export * from "./client.js";
export * from "./envelope.js";
export * from "./runtime-errors.js";
