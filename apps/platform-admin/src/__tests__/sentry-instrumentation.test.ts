/**
 * SEC-3 error tracking: src/instrumentation.ts and src/instrumentation-client.ts
 * start Sentry only when a DSN is configured, always with the shared scrubber
 * as beforeSend and without default PII.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const hoisted = vi.hoisted(() => ({ init: vi.fn(), captureRequestError: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({
  init: hoisted.init,
  captureRequestError: hoisted.captureRequestError,
  httpIntegration: (options: unknown) => ({ name: "Http", options }),
  requestDataIntegration: (options: unknown) => ({ name: "RequestData", options }),
  breadcrumbsIntegration: (options: unknown) => ({ name: "Breadcrumbs", options }),
}));

const SERVICE = "platform-admin";
const DSN = "https://publickey@o1.ingest.example.io/42";
const requestErrorArgs = [
  new Error("boom"),
  { path: "/api/x?email=a@b.co", method: "GET", headers: { cookie: "s=1" } },
  { routerKind: "App Router", routePath: "/api/x", routeType: "route", renderSource: undefined, revalidateReason: undefined },
] as unknown as Parameters<typeof import("../instrumentation").onRequestError>;

beforeEach(() => {
  vi.resetModules();
  hoisted.init.mockClear();
  hoisted.captureRequestError.mockClear();
  vi.stubEnv("NEXT_RUNTIME", "nodejs");
  vi.stubEnv("NEXT_PHASE", "phase-production-server");
});
afterEach(() => vi.unstubAllEnvs());

describe(`${SERVICE} server Sentry`, () => {
  it("is off without SENTRY_DSN", async () => {
    vi.stubEnv("SENTRY_DSN", "");
    const { register, onRequestError } = await import("../instrumentation");
    await register();
    await onRequestError(...requestErrorArgs);
    expect(hoisted.init).not.toHaveBeenCalled();
    expect(hoisted.captureRequestError).not.toHaveBeenCalled();
  });

  it("with SENTRY_DSN: the scrubber is beforeSend, no default PII, request bodies off", async () => {
    vi.stubEnv("SENTRY_DSN", DSN);
    const { register, onRequestError } = await import("../instrumentation");
    await register();
    const { scrubSentryBreadcrumb, scrubSentryEvent } = await import("@aivo/observability/sentry-scrub");
    expect(hoisted.init).toHaveBeenCalledTimes(1);
    const options = hoisted.init.mock.calls[0][0];
    expect(options.beforeSend).toBe(scrubSentryEvent);
    expect(options.beforeBreadcrumb).toBe(scrubSentryBreadcrumb);
    expect(options.sendDefaultPii).toBe(false);
    expect(options.initialScope).toEqual({ tags: { service: SERVICE } });
    expect(options.integrations([{ name: "Http" }, { name: "Console" }])).toEqual([
      { name: "Http", options: { maxIncomingRequestBodySize: "none" } },
    ]);
    await onRequestError(...requestErrorArgs);
    expect(hoisted.captureRequestError).toHaveBeenCalledTimes(1);
  });

  it("never initialises from the Edge bundle or during next build", async () => {
    vi.stubEnv("SENTRY_DSN", DSN);
    vi.stubEnv("NEXT_RUNTIME", "edge");
    await (await import("../instrumentation")).register();
    vi.resetModules();
    vi.stubEnv("NEXT_RUNTIME", "nodejs");
    vi.stubEnv("NEXT_PHASE", "phase-production-build");
    await (await import("../instrumentation")).register();
    expect(hoisted.init).not.toHaveBeenCalled();
  });
});

describe(`${SERVICE} browser Sentry`, () => {
  it("is off without NEXT_PUBLIC_SENTRY_DSN", async () => {
    vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", "");
    await import("../instrumentation-client");
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(hoisted.init).not.toHaveBeenCalled();
  });

  it("with NEXT_PUBLIC_SENTRY_DSN: scrubbed options and no console breadcrumbs", async () => {
    vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", DSN);
    await import("../instrumentation-client");
    await vi.waitFor(() => expect(hoisted.init).toHaveBeenCalledTimes(1));
    const { scrubSentryEvent } = await import("@aivo/observability/sentry-scrub");
    const options = hoisted.init.mock.calls[0][0];
    expect(options.beforeSend).toBe(scrubSentryEvent);
    expect(options.sendDefaultPii).toBe(false);
    expect(options.initialScope).toEqual({ tags: { service: `${SERVICE}-browser` } });
    expect(options.integrations([{ name: "Breadcrumbs" }])).toEqual([{ name: "Breadcrumbs", options: { console: false } }]);
  });
});
