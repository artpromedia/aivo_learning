/**
 * Next.js instrumentation hook for apps/platform-admin: scrubbed Sentry error tracking,
 * a no-op unless SENTRY_DSN is set (sentry.server.config.ts). Node runtime
 * only: the dynamic import sits inside the NEXT_RUNTIME block so the Edge
 * bundle never resolves it, and nothing runs during `next build`.
 */
import type { Instrumentation } from "next";

export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    if (process.env.NEXT_PHASE === "phase-production-build") return;
    await (await import("./sentry.server.config")).initServerSentry();
  }
}

export async function onRequestError(...args: Parameters<Instrumentation.onRequestError>): Promise<void> {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    await (await import("./sentry.server.config")).captureServerRequestError(...args);
  }
}
