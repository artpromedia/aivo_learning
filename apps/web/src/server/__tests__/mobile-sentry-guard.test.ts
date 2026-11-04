/**
 * Cross-seam (see vitest.config.ts): the SHIPPING mobile module
 * apps/mobile/src/observability/sentry.ts. It is JS-only and not wired; this
 * pins that it stays off without both an SDK and a DSN, and that once wired
 * it starts with the shared scrubber and no default PII.
 */
import { describe, expect, it, vi } from "vitest";
import { startMobileSentry } from "../../../../mobile/src/observability/sentry";
import { scrubSentryBreadcrumb, scrubSentryEvent } from "../../../../../packages/observability/src/sentry-scrub";

const DSN = "https://publickey@o1.ingest.example.io/42";

describe("mobile Sentry guard", () => {
  it("is off without the SDK or without EXPO_PUBLIC_SENTRY_DSN", () => {
    const init = vi.fn();
    expect(startMobileSentry(null, { EXPO_PUBLIC_SENTRY_DSN: DSN })).toBe(false);
    expect(startMobileSentry({ init }, {})).toBe(false);
    expect(startMobileSentry({ init }, { EXPO_PUBLIC_SENTRY_DSN: "" })).toBe(false);
    expect(init).not.toHaveBeenCalled();
  });

  it("starts with the scrubber as beforeSend, no default PII and no console breadcrumbs", () => {
    const init = vi.fn();
    const breadcrumbsIntegration = (options: { console: boolean }) => ({ name: "Breadcrumbs", options });
    expect(startMobileSentry({ init, breadcrumbsIntegration }, { EXPO_PUBLIC_SENTRY_DSN: DSN, EXPO_PUBLIC_SENTRY_ENVIRONMENT: "production" })).toBe(true);
    const options = init.mock.calls[0][0];
    expect(options.beforeSend).toBe(scrubSentryEvent);
    expect(options.beforeBreadcrumb).toBe(scrubSentryBreadcrumb);
    expect(options.sendDefaultPii).toBe(false);
    expect(options.environment).toBe("production");
    expect(options.initialScope).toEqual({ tags: { service: "mobile" } });
    expect(options.integrations([{ name: "Breadcrumbs" }, { name: "ReactNativeErrorHandlers" }])).toEqual([
      { name: "Breadcrumbs", options: { console: false } },
      { name: "ReactNativeErrorHandlers" },
    ]);
  });
});
