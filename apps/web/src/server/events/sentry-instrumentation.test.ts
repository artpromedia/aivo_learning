/**
 * SEC-3 error tracking: src/instrumentation.ts and src/instrumentation-client.ts
 * start Sentry only when a DSN is configured, always with the shared scrubber
 * as beforeSend and without default PII.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const hoisted = vi.hoisted(() => ({
  start: vi.fn(() => ({ started: false, attempt: Promise.resolve(false) })),
  init: vi.fn(),
  captureRequestError: vi.fn(),
}));
vi.mock("@/server/events/eager-boot", () => ({ startEagerTransportBoot: hoisted.start }));
vi.mock("@sentry/nextjs", () => ({
  init: hoisted.init,
  captureRequestError: hoisted.captureRequestError,
  httpIntegration: (options: unknown) => ({ name: "Http", options }),
  requestDataIntegration: (options: unknown) => ({ name: "RequestData", options }),
  breadcrumbsIntegration: (options: unknown) => ({ name: "Breadcrumbs", options }),
}));

const DSN = "https://publickey@o1.ingest.example.io/42";

beforeEach(() => {
  vi.resetModules();
  hoisted.init.mockClear();
  hoisted.captureRequestError.mockClear();
  vi.stubEnv("NEXT_RUNTIME", "nodejs");
  vi.stubEnv("NEXT_PHASE", "phase-production-server");
});
afterEach(() => {
  vi.unstubAllEnvs();
});

const requestErrorArgs = [
  new Error("boom"),
  { path: "/api/x?email=a@b.co", method: "GET", headers: { cookie: "s=1" } },
  { routerKind: "App Router", routePath: "/api/x", routeType: "route", renderSource: undefined, revalidateReason: undefined },
] as unknown as Parameters<typeof import("@/instrumentation").onRequestError>;

describe("server Sentry (instrumentation.ts)", () => {
  it("is off without SENTRY_DSN: no init, no capture", async () => {
    vi.stubEnv("SENTRY_DSN", "");
    const { register, onRequestError } = await import("@/instrumentation");
    await register();
    await onRequestError(...requestErrorArgs);
    expect(hoisted.init).not.toHaveBeenCalled();
    expect(hoisted.captureRequestError).not.toHaveBeenCalled();
  });

  it("with SENTRY_DSN: init once with the scrubber as beforeSend and no default PII", async () => {
    vi.stubEnv("SENTRY_DSN", DSN);
    vi.stubEnv("AIVO_DEPLOY_ENV", "staging");
    const { register, onRequestError } = await import("@/instrumentation");
    await register();
    expect(hoisted.init).toHaveBeenCalledTimes(1);
    // the same module instance the code under test loaded (resetModules runs per test)
    const { scrubSentryBreadcrumb, scrubSentryEvent } = await import("@aivo/observability/sentry-scrub");
    const options = hoisted.init.mock.calls[0][0];
    expect(options.dsn).toBe(DSN);
    expect(options.environment).toBe("staging");
    expect(options.beforeSend).toBe(scrubSentryEvent);
    expect(options.beforeSendTransaction).toBe(scrubSentryEvent);
    expect(options.beforeBreadcrumb).toBe(scrubSentryBreadcrumb);
    expect(options.sendDefaultPii).toBe(false);
    expect(options).not.toHaveProperty("tracesSampleRate");
    expect(options.initialScope).toEqual({ tags: { service: "web" } });
    const tuned = options.integrations([{ name: "Http" }, { name: "RequestData" }, { name: "Console" }]);
    expect(tuned).toEqual([
      { name: "Http", options: { maxIncomingRequestBodySize: "none" } },
      {
        name: "RequestData",
        options: { include: { cookies: false, data: false, headers: true, ip: false, query_string: false, url: true } },
      },
    ]);
    await onRequestError(...requestErrorArgs);
    expect(hoisted.captureRequestError).toHaveBeenCalledTimes(1);
  });

  it("never initialises from the Edge bundle or during next build", async () => {
    vi.stubEnv("SENTRY_DSN", DSN);
    vi.stubEnv("NEXT_RUNTIME", "edge");
    await (await import("@/instrumentation")).register();
    vi.resetModules();
    vi.stubEnv("NEXT_RUNTIME", "nodejs");
    vi.stubEnv("NEXT_PHASE", "phase-production-build");
    await (await import("@/instrumentation")).register();
    expect(hoisted.init).not.toHaveBeenCalled();
  });
});

describe("browser Sentry (instrumentation-client.ts)", () => {
  it("is off without NEXT_PUBLIC_SENTRY_DSN", async () => {
    vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", "");
    await import("@/instrumentation-client");
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(hoisted.init).not.toHaveBeenCalled();
  });

  it("with NEXT_PUBLIC_SENTRY_DSN: scrubbed options, console breadcrumbs off, replay dropped", async () => {
    vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", DSN);
    await import("@/instrumentation-client");
    await vi.waitFor(() => expect(hoisted.init).toHaveBeenCalledTimes(1));
    const { scrubSentryBreadcrumb, scrubSentryEvent } = await import("@aivo/observability/sentry-scrub");
    const options = hoisted.init.mock.calls[0][0];
    expect(options.beforeSend).toBe(scrubSentryEvent);
    expect(options.beforeBreadcrumb).toBe(scrubSentryBreadcrumb);
    expect(options.sendDefaultPii).toBe(false);
    expect(options.initialScope).toEqual({ tags: { service: "web-browser" } });
    expect(options.integrations([{ name: "Breadcrumbs" }, { name: "Replay" }, { name: "GlobalHandlers" }])).toEqual([
      { name: "Breadcrumbs", options: { console: false } },
      { name: "GlobalHandlers" },
    ]);
  });
});
