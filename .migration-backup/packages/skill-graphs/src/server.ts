/**
 * `@aivo/skill-graphs/server` — the server entry point (BK-F1).
 *
 * Everything the package root exports, including the seed registry. Server
 * components, route handlers and services import this (or the root). Add
 * new server-only modules here, never to `./client`.
 *
 * In a Next.js client compilation the `browser` export condition resolves
 * this entry to `server-only.ts` instead, which fails the build.
 */
export * from "./index.js";
