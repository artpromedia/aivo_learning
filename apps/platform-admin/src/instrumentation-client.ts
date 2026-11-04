/**
 * Browser Sentry for apps/platform-admin. OFF unless NEXT_PUBLIC_SENTRY_DSN is set at
 * BUILD time: Next inlines the value, so without it this branch (and the
 * @sentry/nextjs chunk) is compiled out. The scrubber runs as beforeSend /
 * beforeBreadcrumb, console breadcrumbs are off, there is no replay, no
 * tracing and no default PII (@aivo/observability/sentry-options).
 */
import { buildSentryOptions, initSentryWith } from "@aivo/observability/sentry-options";

if (process.env.NEXT_PUBLIC_SENTRY_DSN) {
  const options = buildSentryOptions({
    dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
    service: "platform-admin-browser",
    environment: process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT,
    release: process.env.NEXT_PUBLIC_SENTRY_RELEASE,
  });
  if (options) void import("@sentry/nextjs").then((Sentry) => initSentryWith(Sentry, options));
}
