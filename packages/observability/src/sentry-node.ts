/**
 * Sentry for the Fastify services (@sentry/node), wired through the shared
 * observability plugin so every service gets the same scrubbed setup.
 *
 *   - OFF unless SENTRY_DSN is set: without it nothing is registered and
 *     @sentry/node is never loaded.
 *   - Options come from sentry-options.ts: scrubber as beforeSend /
 *     beforeSendTransaction / beforeBreadcrumb, sendDefaultPii false, no
 *     request bodies, cookies, query strings or console text collected.
 *   - Captures 5xx request errors (onError hook, route TEMPLATE only, never
 *     the raw URL) plus the SDK's uncaught-exception / unhandled-rejection
 *     handlers. 4xx client errors are not errors of the service.
 *
 * `registerObservabilityPlugin` calls `registerServiceSentry`; a service
 * that does not use the plugin calls it right after creating its Fastify
 * instance.
 */
import { requestLogPath } from "./fastify-plugin.js";
import { buildSentryOptionsFromEnv, tuneSentryIntegrations, type BaseSentryOptions, type SentryEnvLike, type SentryIntegrationFactories, type SentryIntegrationLike } from "./sentry-options.js";

/** The slice of @sentry/node this module uses (so tests can pass a fake). */
export interface NodeSentryLike extends SentryIntegrationFactories {
  init(options: Record<string, unknown>): unknown;
  captureException(error: unknown, hint?: Record<string, unknown>): unknown;
}

export interface ServiceSentryOptions extends BaseSentryOptions {
  integrations: (defaults: SentryIntegrationLike[]) => SentryIntegrationLike[];
}

export interface ServiceSentryInput {
  service: string;
  env?: SentryEnvLike;
  /** Loads the SDK; defaults to `import("@sentry/node")`. Tests pass a fake. */
  load?: () => Promise<NodeSentryLike>;
}

/** The full option object `initServiceSentry` passes to `Sentry.init`, or null when off. */
export function buildServiceSentryOptions(
  service: string,
  env: SentryEnvLike = process.env,
  sdk: SentryIntegrationFactories = {},
): ServiceSentryOptions | null {
  const base = buildSentryOptionsFromEnv(service, env);
  if (!base) return null;
  return { ...base, integrations: (defaults) => tuneSentryIntegrations(defaults, sdk) };
}

// webpackIgnore/turbopackIgnore: apps/web imports this package's index, and
// its bundler must not pull @sentry/node in; Node loads it natively.
const loadNodeSdk = (): Promise<NodeSentryLike> =>
  import(/* webpackIgnore: true */ /* turbopackIgnore: true */ "@sentry/node") as unknown as Promise<NodeSentryLike>;

let active: { sdk: NodeSentryLike; service: string } | null = null;
let pending: Promise<boolean> | null = null;

/** Initialise Sentry once per process. Resolves true when it is on. */
export function initServiceSentry({ service, env = process.env, load = loadNodeSdk }: ServiceSentryInput): Promise<boolean> {
  if (active) return Promise.resolve(true);
  if (pending) return pending;
  if (!buildSentryOptionsFromEnv(service, env)) return Promise.resolve(false);
  pending = (async () => {
    try {
      const sdk = await load();
      const options = buildServiceSentryOptions(service, env, sdk);
      if (!options) return false;
      sdk.init(options as unknown as Record<string, unknown>);
      active = { sdk, service };
      return true;
    } catch (err) {
      // Error tracking must never take a service down.
      process.stderr.write(
        `${JSON.stringify({ level: "warn", service, msg: "sentry_init_failed", err: err instanceof Error ? err.message : String(err) })}\n`,
      );
      return false;
    } finally {
      pending = null;
    }
  })();
  return pending;
}

function statusOf(error: any): number {
  const raw = Number(error?.statusCode ?? error?.status);
  return Number.isInteger(raw) && raw >= 400 && raw <= 599 ? raw : 500;
}

/** Capture a request error when Sentry is on and the status is 5xx. */
export function captureServiceError(error: unknown, req?: any): boolean {
  if (!active) return false;
  const status = statusOf(error);
  if (status < 500) return false;
  active.sdk.captureException(error, {
    tags: {
      service: active.service,
      route: requestLogPath(req ?? {}),
      method: typeof req?.method === "string" ? req.method : "UNKNOWN",
      status_code: String(status),
    },
    ...(typeof req?.requestId === "string" ? { extra: { request_id: req.requestId } } : {}),
  });
  return true;
}

const hooked = new WeakSet<object>();

/**
 * Start Sentry for a service (no-op without SENTRY_DSN) and capture its 5xx
 * request errors. Safe to call more than once per app.
 */
export function registerServiceSentry(app: any, service: string, input: Omit<ServiceSentryInput, "service"> = {}): boolean {
  const env = input.env ?? process.env;
  if (!buildSentryOptionsFromEnv(service, env)) return false;
  void initServiceSentry({ service, env, load: input.load });
  if (app && typeof app.addHook === "function" && !hooked.has(app)) {
    hooked.add(app);
    app.addHook("onError", async (req: any, _reply: any, error: any) => {
      captureServiceError(error, req);
    });
  }
  return true;
}

/** Tests only: forget the initialised SDK. */
export function __resetServiceSentry(): void {
  active = null;
  pending = null;
}
