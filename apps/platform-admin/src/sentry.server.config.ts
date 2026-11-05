/**
 * Server-side Sentry for apps/platform-admin (Node runtime), loaded by instrumentation.ts.
 * OFF unless SENTRY_DSN is set: without it @sentry/nextjs is never imported.
 * Options (scrubber as beforeSend / beforeBreadcrumb, sendDefaultPii false,
 * no request bodies, cookies or query strings) come from
 * @aivo/observability/sentry-options; the Edge runtime is not instrumented.
 */
import type { Instrumentation } from "next";
import { buildSentryOptionsFromEnv, initSentryWith, sentryDsnFrom } from "@aivo/observability/sentry-options";

const SERVICE = "platform-admin";

export async function initServerSentry(): Promise<boolean> {
  const options = buildSentryOptionsFromEnv(SERVICE, process.env);
  if (!options) return false;
  return initSentryWith(await import("@sentry/nextjs"), options);
}

/** `onRequestError` body: the event passes the same scrubber before it is sent. */
export async function captureServerRequestError(...args: Parameters<Instrumentation.onRequestError>): Promise<void> {
  if (!sentryDsnFrom(process.env.SENTRY_DSN)) return;
  const Sentry = await import("@sentry/nextjs");
  Sentry.captureRequestError(...args);
}
