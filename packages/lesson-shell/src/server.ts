/**
 * `@aivo/lesson-shell/server` — the server entry point (BK-F1).
 *
 * Everything the package root exports, including the lesson template
 * registry, `selectLesson` and the answer key. Route handlers, server
 * components and services import this (or the root); they prepare a lesson
 * and send the client its `ClientLesson` projection only.
 *
 * New server-only modules (for example the K12-4 template data loader) are
 * added here, never to `./client`. In a Next.js client compilation the
 * `browser` export condition resolves this entry to `server-only.ts`
 * instead, which fails the build.
 */
export * from "./index.js";
