import { afterEach, describe, expect, it, vi } from "vitest";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import Fastify from "fastify";
import { registerObservabilityPlugin } from "../fastify-plugin";
import { buildSentryOptions, sentryDsnFrom, tuneSentryIntegrations } from "../sentry-options";
import {
  __resetServiceSentry,
  buildServiceSentryOptions,
  captureServiceError,
  initServiceSentry,
  registerServiceSentry,
  type NodeSentryLike,
} from "../sentry-node";
import { scrubSentryBreadcrumb, scrubSentryEvent } from "../sentry-scrub";

const DSN = "https://publickey@o1.ingest.example.io/42";

function fakeSdk() {
  const calls = {
    init: [] as Record<string, unknown>[],
    captured: [] as Array<{ error: unknown; hint?: Record<string, unknown> }>,
    http: [] as unknown[],
    requestData: [] as unknown[],
  };
  const sdk: NodeSentryLike = {
    init: (options) => calls.init.push(options),
    captureException: (error, hint) => calls.captured.push({ error, hint }),
    httpIntegration: (options) => (calls.http.push(options), { name: "Http", options }),
    requestDataIntegration: (options) => (calls.requestData.push(options), { name: "RequestData", options }),
  };
  return { sdk, calls };
}

afterEach(() => __resetServiceSentry());

describe("Sentry is OFF unless SENTRY_DSN is set", () => {
  it("builds no options and never loads the SDK without a DSN", async () => {
    const load = vi.fn();
    for (const env of [{}, { SENTRY_DSN: "" }, { SENTRY_DSN: "   " }, { SENTRY_DSN: "not-a-dsn" }]) {
      expect(buildServiceSentryOptions("tutor-svc", env)).toBeNull();
      expect(await initServiceSentry({ service: "tutor-svc", env, load })).toBe(false);
      expect(registerServiceSentry(Fastify(), "tutor-svc", { env, load })).toBe(false);
    }
    expect(load).not.toHaveBeenCalled();
    expect(captureServiceError(new Error("x"))).toBe(false);
    expect(sentryDsnFrom(DSN)).toBe(DSN);
  });
});

describe("initServiceSentry wires the scrubber", () => {
  it("builds the options object with the scrubber as beforeSend and no default PII", () => {
    const options = buildServiceSentryOptions("identity-svc", {
      SENTRY_DSN: DSN,
      AIVO_DEPLOY_ENV: "staging",
      GIT_SHA: "abc123",
    });
    expect(options).not.toBeNull();
    expect(options!.dsn).toBe(DSN);
    expect(options!.beforeSend).toBe(scrubSentryEvent);
    expect(options!.beforeSendTransaction).toBe(scrubSentryEvent);
    expect(options!.beforeBreadcrumb).toBe(scrubSentryBreadcrumb);
    expect(options!.sendDefaultPii).toBe(false);
    expect(options).not.toHaveProperty("tracesSampleRate");
    expect(options!.includeLocalVariables).toBe(false);
    expect(options!.environment).toBe("staging");
    expect(options!.release).toBe("abc123");
    expect(options!.initialScope).toEqual({ tags: { service: "identity-svc" } });
    // beforeSend really scrubs what the SDK hands it
    const sent = options!.beforeSend({
      message: "for mom@example.com",
      request: { cookies: { s: "1" }, data: { text: "hi" }, headers: { authorization: "Bearer x" } },
      extra: { learnerName: "Sky" },
    });
    expect(sent).toEqual({
      message: "for [email]",
      request: { headers: { authorization: "[scrubbed]" } },
      extra: { learnerName: "[scrubbed]" },
    });
  });

  it("explicit SENTRY_ENVIRONMENT / SENTRY_RELEASE win; an unknown release is dropped", () => {
    const options = buildSentryOptions({ dsn: DSN, service: "web", environment: " production ", release: "unknown" });
    expect(options!.environment).toBe("production");
    expect(options).not.toHaveProperty("release");
  });

  it("rebuilds Http without request bodies and RequestData without cookies, body, query or IP; drops Console", () => {
    const { sdk, calls } = fakeSdk();
    const options = buildServiceSentryOptions("tutor-svc", { SENTRY_DSN: DSN }, sdk)!;
    const tuned = options.integrations([
      { name: "Http" },
      { name: "RequestData" },
      { name: "Console" },
      { name: "LocalVariables" },
      { name: "OnUncaughtException" },
    ]);
    expect(tuned.map((i) => i.name)).toEqual(["Http", "RequestData", "OnUncaughtException"]);
    expect(calls.http).toEqual([{ maxIncomingRequestBodySize: "none" }]);
    expect(calls.requestData).toEqual([
      { include: { cookies: false, data: false, headers: true, ip: false, query_string: false, url: true } },
    ]);
  });

  it("browser SDKs get breadcrumbs without console capture", () => {
    const breadcrumbsIntegration = vi.fn((options: { console: boolean }) => ({ name: "Breadcrumbs", options }));
    const tuned = tuneSentryIntegrations([{ name: "Breadcrumbs" }, { name: "Replay" }, { name: "GlobalHandlers" }], {
      breadcrumbsIntegration,
    });
    expect(tuned.map((i) => i.name)).toEqual(["Breadcrumbs", "GlobalHandlers"]);
    expect(breadcrumbsIntegration).toHaveBeenCalledWith({ console: false });
  });

  it("initialises once with the built options and captures only 5xx errors by route template", async () => {
    const { sdk, calls } = fakeSdk();
    const load = vi.fn(async () => sdk);
    const env = { SENTRY_DSN: DSN };
    expect(await initServiceSentry({ service: "family-svc", env, load })).toBe(true);
    expect(await initServiceSentry({ service: "family-svc", env, load })).toBe(true);
    expect(load).toHaveBeenCalledTimes(1);
    expect(calls.init).toHaveLength(1);
    expect(calls.init[0].beforeSend).toBe(scrubSentryEvent);
    expect(calls.init[0].sendDefaultPii).toBe(false);
    expect(typeof calls.init[0].integrations).toBe("function");

    const req = { method: "GET", routeOptions: { url: "/api/learners/:id" }, url: "/api/learners/lrn_1?token=t", requestId: "r1" };
    expect(captureServiceError(Object.assign(new Error("bad input"), { statusCode: 400 }), req)).toBe(false);
    expect(captureServiceError(new Error("db down"), req)).toBe(true);
    expect(calls.captured).toHaveLength(1);
    expect(calls.captured[0].hint).toEqual({
      tags: { service: "family-svc", route: "/api/learners/:id", method: "GET", status_code: "500" },
      extra: { request_id: "r1" },
    });
    expect(JSON.stringify(calls.captured[0].hint)).not.toContain("lrn_1");
  });

  it("a failing SDK load never throws into the service", async () => {
    const stderr = vi.spyOn(process.stderr, "write").mockImplementation(() => true);
    const load = vi.fn(async () => {
      throw new Error("module not found");
    });
    expect(await initServiceSentry({ service: "x-svc", env: { SENTRY_DSN: DSN }, load })).toBe(false);
    stderr.mockRestore();
  });
});

describe("the shared Fastify plugin captures 5xx errors when Sentry is on", () => {
  it("registerObservabilityPlugin adds no Sentry hook without a DSN", async () => {
    const previous = process.env.SENTRY_DSN;
    delete process.env.SENTRY_DSN;
    try {
      const app = Fastify();
      const addHook = vi.spyOn(app, "addHook");
      registerObservabilityPlugin(app, "tutor-svc");
      // onRequest + onError + onResponse from the plugin itself, nothing more
      expect(addHook.mock.calls.map((c) => c[0])).toEqual(["onRequest", "onError", "onResponse"]);
    } finally {
      if (previous !== undefined) process.env.SENTRY_DSN = previous;
    }
  });

  it("registerServiceSentry captures a thrown 5xx route error once, never a 4xx", async () => {
    const { sdk, calls } = fakeSdk();
    const app = Fastify();
    expect(registerServiceSentry(app, "comms-svc", { env: { SENTRY_DSN: DSN }, load: async () => sdk })).toBe(true);
    registerServiceSentry(app, "comms-svc", { env: { SENTRY_DSN: DSN }, load: async () => sdk });
    await initServiceSentry({ service: "comms-svc", env: { SENTRY_DSN: DSN }, load: async () => sdk });
    app.get("/boom/:id", async () => {
      throw new Error("exploded");
    });
    app.get("/nope", async () => {
      throw Object.assign(new Error("not found"), { statusCode: 404 });
    });
    expect((await app.inject({ method: "GET", url: "/boom/lrn_1?email=a@b.co" })).statusCode).toBe(500);
    expect((await app.inject({ method: "GET", url: "/nope" })).statusCode).toBe(404);
    expect(calls.captured).toHaveLength(1);
    expect((calls.captured[0].error as Error).message).toBe("exploded");
    expect(calls.captured[0].hint?.tags).toMatchObject({ route: "/boom/:id", status_code: "500" });
    await app.close();
  });
});

describe("every Fastify service is wired", () => {
  it("each Node service calls registerObservabilityPlugin or registerServiceSentry outside tests", () => {
    const servicesDir = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..", "services");
    const sources = (dir: string): string[] =>
      readdirSync(dir).flatMap((entry) => {
        const abs = join(dir, entry);
        if (statSync(abs).isDirectory()) return entry === "__tests__" || entry === "node_modules" ? [] : sources(abs);
        return /\.ts$/.test(entry) && !/\.test\.ts$/.test(entry) ? [abs] : [];
      });
    const unwired: string[] = [];
    let checked = 0;
    for (const svc of readdirSync(servicesDir)) {
      if (!existsSync(join(servicesDir, svc, "package.json")) || !existsSync(join(servicesDir, svc, "src"))) continue;
      checked += 1;
      const wired = sources(join(servicesDir, svc, "src")).some((file) =>
        /\b(registerObservabilityPlugin|registerServiceSentry)\(app\b/.test(readFileSync(file, "utf8")),
      );
      if (!wired) unwired.push(svc);
    }
    expect(checked).toBeGreaterThan(20);
    expect(unwired).toEqual([]);
  });
});
