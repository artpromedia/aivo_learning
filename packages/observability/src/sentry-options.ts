/**
 * SDK-agnostic Sentry options for every runtime in the repo (Fastify
 * services, the Next.js apps' server and browser bundles, mobile).
 *
 * One rule set, enforced here instead of at each call site:
 *   - Sentry is OFF unless a DSN is configured (`buildSentryOptions` returns
 *     null and no SDK is loaded);
 *   - `beforeSend` / `beforeSendTransaction` run `scrubSentryEvent` and
 *     `beforeBreadcrumb` runs `scrubSentryBreadcrumb` (sentry-scrub.ts);
 *   - `sendDefaultPii: false` (no IP, cookies or user data from the SDK);
 *   - no tracing (no tracesSampleRate), no session replay, no logs, no
 *     local variables;
 *   - default integrations are tuned so request bodies, query strings,
 *     cookies and console text are never even collected.
 *
 * No @sentry/* import here: the SDK is passed in by the caller, so this
 * module bundles into browser, React Native and Node code alike.
 */
import { scrubSentryBreadcrumb, scrubSentryEvent } from "./sentry-scrub.js";

/** The integration shape every Sentry SDK shares. */
export interface SentryIntegrationLike {
  name: string;
}

/**
 * The integration factories `tuneSentryIntegrations` uses when the SDK
 * exports them (@sentry/node and the Next.js server have http/requestData,
 * browser SDKs have breadcrumbs).
 */
export interface SentryIntegrationFactories {
  httpIntegration?: (options: { maxIncomingRequestBodySize: "none" }) => SentryIntegrationLike;
  requestDataIntegration?: (options: {
    include: { cookies: boolean; data: boolean; headers: boolean; ip: boolean; query_string: boolean; url: boolean };
  }) => SentryIntegrationLike;
  breadcrumbsIntegration?: (options: { console: boolean }) => SentryIntegrationLike;
}

/** Integrations that only collect data this platform never sends. */
const DROPPED_INTEGRATIONS = new Set(["Console", "LocalVariables", "Replay", "ReplayCanvas", "Feedback", "CaptureConsole"]);

/**
 * Rebuild the SDK's default integrations with data collection switched off
 * at the source. Pass as `integrations: (defaults) => tuneSentryIntegrations(defaults, Sentry)`.
 */
export function tuneSentryIntegrations<I extends SentryIntegrationLike>(
  defaults: readonly I[],
  sdk: SentryIntegrationFactories = {},
): I[] {
  const out: I[] = [];
  for (const integration of defaults) {
    if (DROPPED_INTEGRATIONS.has(integration.name)) continue;
    if (integration.name === "Http" && sdk.httpIntegration) {
      out.push(sdk.httpIntegration({ maxIncomingRequestBodySize: "none" }) as I);
    } else if (integration.name === "RequestData" && sdk.requestDataIntegration) {
      out.push(
        sdk.requestDataIntegration({
          include: { cookies: false, data: false, headers: true, ip: false, query_string: false, url: true },
        }) as I,
      );
    } else if (integration.name === "Breadcrumbs" && sdk.breadcrumbsIntegration) {
      out.push(sdk.breadcrumbsIntegration({ console: false }) as I);
    } else {
      out.push(integration);
    }
  }
  return out;
}

export interface SentryEnvLike {
  [key: string]: string | undefined;
}

/** A DSN is configured only when it is a non-empty, non-placeholder URL. */
export function sentryDsnFrom(value: string | undefined | null): string | null {
  const dsn = (value ?? "").trim();
  if (!dsn) return null;
  if (!/^https?:\/\/[^\s/@]+@[^\s/]+\/\S+$/.test(dsn)) return null;
  return dsn;
}

export interface BuildSentryOptionsInput {
  /** Raw DSN value (e.g. process.env.SENTRY_DSN). Sentry stays off when empty. */
  dsn: string | undefined | null;
  /** Service / app name, attached as the `service` tag. */
  service: string;
  environment?: string | undefined;
  release?: string | undefined;
}

/** The options every init in the repo passes, before SDK-specific integrations. */
export interface BaseSentryOptions {
  dsn: string;
  environment?: string;
  release?: string;
  sendDefaultPii: false;
  sampleRate: 1;
  maxBreadcrumbs: number;
  attachStacktrace: true;
  includeLocalVariables: false;
  enableLogs: false;
  initialScope: { tags: { service: string } };
  beforeSend: typeof scrubSentryEvent;
  beforeSendTransaction: typeof scrubSentryEvent;
  beforeBreadcrumb: typeof scrubSentryBreadcrumb;
}

/** Null (Sentry off) unless a DSN is set; otherwise the scrubbed option set. */
export function buildSentryOptions(input: BuildSentryOptionsInput): BaseSentryOptions | null {
  const dsn = sentryDsnFrom(input.dsn);
  if (!dsn) return null;
  const environment = input.environment?.trim() || undefined;
  const release = input.release?.trim() && input.release.trim() !== "unknown" ? input.release.trim() : undefined;
  return {
    dsn,
    ...(environment ? { environment } : {}),
    ...(release ? { release } : {}),
    sendDefaultPii: false,
    // No tracesSampleRate on purpose: setting it (even to 0) turns tracing
    // on and loads the performance integrations; errors only.
    sampleRate: 1,
    maxBreadcrumbs: 30,
    attachStacktrace: true,
    includeLocalVariables: false,
    enableLogs: false,
    initialScope: { tags: { service: input.service } },
    beforeSend: scrubSentryEvent,
    beforeSendTransaction: scrubSentryEvent,
    beforeBreadcrumb: scrubSentryBreadcrumb,
  };
}

/**
 * Server-side env convention: SENTRY_DSN, SENTRY_ENVIRONMENT (default
 * AIVO_DEPLOY_ENV, then NODE_ENV), SENTRY_RELEASE (default GIT_SHA, then
 * GIT_COMMIT — both set by the image builds).
 */
export function buildSentryOptionsFromEnv(service: string, env: SentryEnvLike): BaseSentryOptions | null {
  return buildSentryOptions({
    dsn: env.SENTRY_DSN,
    service,
    environment: env.SENTRY_ENVIRONMENT || env.AIVO_DEPLOY_ENV || env.NODE_ENV,
    release: env.SENTRY_RELEASE || env.GIT_SHA || env.GIT_COMMIT,
  });
}

/** The slice of any Sentry SDK module `initSentryWith` needs. */
export interface SentrySdkLike extends SentryIntegrationFactories {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- each SDK types its own options
  init(options: any): unknown;
}

/**
 * Initialise any Sentry SDK (@sentry/nextjs server or browser, @sentry/node,
 * @sentry/react-native) with the scrubbed options and tuned integrations.
 * Returns false (and does nothing) when `options` is null, i.e. no DSN.
 */
export function initSentryWith(sdk: SentrySdkLike, options: BaseSentryOptions | null): boolean {
  if (!options) return false;
  sdk.init({
    ...options,
    integrations: (defaults: SentryIntegrationLike[]) => tuneSentryIntegrations(defaults, sdk),
  });
  return true;
}
