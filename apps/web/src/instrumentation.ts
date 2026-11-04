/**
 * Next.js instrumentation hook — runs once when a server instance starts.
 *
 * C10: when a durable event transport is declared (NATS_URL), the database
 * connect + transport bind must be ATTEMPTED at boot rather than by the first
 * user request: /api/ready refuses a pod whose declared JetStream transport was
 * never bound, and a pod that receives no traffic would otherwise never become
 * ready. Node runtime only (the Edge bundle must not import the server tree),
 * never during `next build`, and never under NODE_ENV=test.
 *
 * SEC-3 (red team 2026-11-04): before anything else, a production server
 * (AIVO_DEPLOY_ENV=production, or unset under NODE_ENV=production) refuses
 * to start while any `*_TEST_MODE` flag is truthy. The fixture routes also
 * refuse per request; the boot refusal turns a mis-set flag into a failed
 * rollout instead of a dormant door.
 */
import { assertNoTestModeInProduction } from "@aivo/security/deploy-env";

export async function register(): Promise<void> {
  // The import MUST sit inside a `process.env.NEXT_RUNTIME === "nodejs"` block:
  // Next inlines NEXT_RUNTIME per bundle, so the block is dead-code-eliminated
  // from the Edge compilation. An early-return guard is not enough — webpack
  // still resolves the dynamic import for the Edge bundle, where the server
  // tree (db client → ratelimit → ioredis → node:stream) cannot be bundled,
  // which broke `next build` and every `next dev` request.
  if (process.env.NEXT_RUNTIME === "nodejs") {
    if (process.env.NEXT_PHASE === "phase-production-build") return;
    assertNoTestModeInProduction(process.env);
    await (await import("./sentry.server.config")).initServerSentry(); // no-op without SENTRY_DSN
    const { startEagerTransportBoot } = await import("./server/events/eager-boot");
    const result = startEagerTransportBoot();
    if (result.started) console.log("[instrumentation] eager event-transport boot started");
  }
}

/** Server request errors go to Sentry, scrubbed, when SENTRY_DSN is set (sentry.server.config.ts). */
export async function onRequestError(...args: Parameters<import("next").Instrumentation.onRequestError>): Promise<void> {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    await (await import("./sentry.server.config")).captureServerRequestError(...args);
  }
}
