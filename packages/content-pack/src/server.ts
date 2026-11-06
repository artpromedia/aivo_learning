/**
 * `@aivo/content-pack/server` — the server entry point (BK-F1).
 *
 * Everything the package root exports: pack validators and the
 * production-authoring floor, digests, the seeded packs (importing this
 * entry runs the same load-time floor gate as the root), the seed scene and
 * lesson content registries, locale certification, coverage tables and
 * fixtures. Server components, route handlers and services import this (or
 * the root).
 *
 * New server-only modules (data registries, loaders) are added here, never
 * to `./client`. In a Next.js client compilation the `browser` export
 * condition resolves this entry to `server-only.ts` instead, which fails
 * the build.
 */
export * from "./index.js";
