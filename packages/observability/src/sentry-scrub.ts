/**
 * Sentry event scrubber — the COPPA boundary for error telemetry.
 *
 * Every Sentry init in this repo (apps/web, apps/platform-admin,
 * apps/help-center, apps/shop, apps/mobile, the Fastify services through
 * sentry-node.ts) MUST route events through `scrubSentryEvent` via
 * `beforeSend` / `beforeSendTransaction`, and breadcrumbs through
 * `scrubSentryBreadcrumb` via `beforeBreadcrumb`. sentry-options.ts builds
 * those options; use it rather than wiring the hooks by hand. The platform
 * serves children: no learner identifier, email, name, IEP/medical text,
 * chat text or other free-form user content may leave the process inside an
 * error event. Treat changes here as security code — they are unit-tested in
 * sentry-scrub.test.ts.
 *
 * The scrubber is dependency-free and structural (it types the minimal
 * shape it touches) so the same implementation runs in Node, browser, and
 * React Native bundles without pulling any @sentry/* package in here.
 *
 * What it does:
 *   - user: only a hashed id survives;
 *   - request: cookies, body, query string and env are dropped, the query is
 *     cut from the URL, auth/cookie/IP headers are redacted;
 *   - contexts / extra / tags / breadcrumb data / span data / frame vars:
 *     values under sensitive keys (below) are redacted, bodies dropped;
 *   - console breadcrumbs (free-form log text) are dropped entirely;
 *   - EVERY string left anywhere in the event has email addresses, bearer
 *     tokens and JWTs replaced, so an address inside an error message or a
 *     breadcrumb message never leaves either.
 * Names inside free prose (an error message that interpolates a learner's
 * name) cannot be recognised structurally: code must not put them there,
 * and the keys that carry them are redacted.
 */

/**
 * Key families whose VALUES are always redacted wherever they appear.
 * Substring match on the lowercased key so camelCase / snake_case /
 * kebab-case all hit ("learnerId", "learner_ids", "x-learner-id").
 * Bias is deliberately toward over-scrubbing: an extra redacted field is
 * noise; a missed one is a COPPA incident.
 */
const SENSITIVE_KEY_FAMILIES = [
  "learner",
  "student",
  "guardian",
  "email",
  "displayname",
  "display_name",
  "username",
  "nickname",
  "surname",
  "firstname",
  "first_name",
  "lastname",
  "last_name",
  "fullname",
  "full_name",
  "iep",
  "medical",
  "diagnos",
  "accommodation",
  "transcript",
  "prompt",
  "utterance",
  "chat",
  "narrative",
  "password",
  "passwd",
  "token",
  "secret",
  "credential",
  "apikey",
  "api_key",
  "api-key",
  "signature",
  "csrf",
  "xsrf",
  "jwt",
  "bearer",
  "cookie",
  "authorization",
  "session",
  "forwarded",
  "birth",
  "address",
  "phone",
] as const;

/** Short keys that must match exactly (substring would over-fire wildly). */
const SENSITIVE_EXACT_KEYS = new Set(["dob", "ssn", "pin", "ip", "ip_address"]);

/**
 * Words that mark a key as holding a person's name or free-form content
 * (chat text, notes, answers…). Matched against the key split into words
 * (camelCase, snake_case, kebab-case, dotted), so "studentName",
 * "chat_message" and "reply.text" hit while "context" or "status" do not.
 */
const SENSITIVE_KEY_WORDS = new Set([
  "name",
  "names",
  "text",
  "texts",
  "message",
  "messages",
  "msg",
  "content",
  "contents",
  "body",
  "comment",
  "comments",
  "note",
  "notes",
  "reply",
  "replies",
  "answer",
  "answers",
  "question",
  "questions",
  "input",
  "inputs",
  "query",
  "completion",
  "completions",
  "summary",
  "description",
  "goal",
  "goals",
  "child",
  "kid",
]);

function keyWords(key: string): string[] {
  return key
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

/** Credential / identity families and exact keys — the rule for HTTP header names. */
function isSensitiveHeader(key: string): boolean {
  const lower = key.toLowerCase();
  if (SENSITIVE_EXACT_KEYS.has(lower)) return true;
  if (/(^|[-_])ip$/.test(lower)) return true; // x-real-ip, cf-connecting-ip, client_ip
  return SENSITIVE_KEY_FAMILIES.some((family) => lower.includes(family));
}

/** Header rule plus the name / free-text words — the rule for data keys. */
function isSensitiveKey(key: string): boolean {
  if (isSensitiveHeader(key)) return true;
  return keyWords(key).some((word) => SENSITIVE_KEY_WORDS.has(word));
}

/** Keys that are dropped entirely (subtrees can hold request bodies etc.). */
const DROPPED_KEYS = new Set(["cookies", "data", "body", "request_body"]);

/**
 * Contexts the SDK itself fills with product names (os.name = "Linux",
 * runtime.name = "node", browser.name = "Chrome"). Their `name`/`version`
 * fields are kept; every other rule still applies. `device` is NOT here:
 * a device name is often a person's name ("Sky's iPad").
 */
const SDK_PRODUCT_CONTEXTS = new Set(["os", "runtime", "browser", "culture", "cloud_resource"]);
const SDK_PRODUCT_FIELDS = new Set(["name", "version", "build", "kernel_version", "type", "locale", "timezone"]);

/** Breadcrumb data keys that hold URLs: their query string is cut. */
const URL_KEYS = new Set(["url", "to", "from", "http.url", "url.full", "http.target", "referer", "referrer"]);

const REDACTED = "[scrubbed]";

/** djb2 — stable, non-reversible-enough tag for correlating users across events. */
function anonHash(value: string): string {
  let hash = 5381;
  for (let i = 0; i < value.length; i += 1) {
    hash = ((hash << 5) + hash + value.charCodeAt(i)) | 0;
  }
  return `anon_${(hash >>> 0).toString(36)}`;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const EMAIL_RE = /[A-Z0-9._%+'-]+@[A-Z0-9-]+(?:\.[A-Z0-9-]+)*\.[A-Z]{2,}/gi;
const BEARER_RE = /\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]+/g;
const JWT_RE = /\beyJ[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]{4,}/g;

/** Replace email addresses, bearer/basic credentials and JWTs inside free text. */
function scrubString(value: string): string {
  return value
    .replace(JWT_RE, "[jwt]")
    .replace(BEARER_RE, "$1 [scrubbed]")
    .replace(EMAIL_RE, "[email]");
}

/** Cut the query string and fragment from a URL-ish string. */
function stripQuery(value: string): string {
  const cut = value.search(/[?#]/);
  return cut < 0 ? value : value.slice(0, cut);
}

interface ScrubOptions {
  /** Keys whose values are kept even though they match a sensitive word. */
  allowKeys?: ReadonlySet<string>;
}

function scrubValue(key: string, value: unknown, opts: ScrubOptions, depth: number): unknown {
  if (!opts.allowKeys?.has(key.toLowerCase()) && isSensitiveKey(key)) return REDACTED;
  if (typeof value === "string" && URL_KEYS.has(key.toLowerCase())) return scrubString(stripQuery(value));
  return scrubUnknown(value, {}, depth + 1);
}

function scrubUnknown(value: unknown, opts: ScrubOptions = {}, depth = 0): unknown {
  if (depth > 20) return REDACTED;
  if (typeof value === "string") return scrubString(value);
  if (Array.isArray(value)) return value.map((entry) => scrubUnknown(entry, {}, depth + 1));
  if (isPlainObject(value)) {
    const out: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value)) {
      if (DROPPED_KEYS.has(key.toLowerCase())) continue;
      out[key] = scrubValue(key, entry, opts, depth);
    }
    return out;
  }
  return value;
}

/** String-only pass over SDK-owned structure: keeps keys, scrubs text. */
function scrubStrings(value: unknown, depth = 0, ancestors = new Set<object>()): unknown {
  if (typeof value === "string") return scrubString(value);
  if (depth > 30 || typeof value !== "object" || value === null) return value;
  if (ancestors.has(value)) return undefined; // a cycle, not a shared reference
  if (!Array.isArray(value) && !isPlainObject(value)) return value;
  ancestors.add(value);
  try {
    if (Array.isArray(value)) return value.map((entry) => scrubStrings(entry, depth + 1, ancestors));
    const out: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value)) out[key] = scrubStrings(entry, depth + 1, ancestors);
    return out;
  } finally {
    ancestors.delete(value);
  }
}

function scrubContexts(contexts: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [name, ctx] of Object.entries(contexts)) {
    if (DROPPED_KEYS.has(name.toLowerCase())) continue;
    if (SDK_PRODUCT_CONTEXTS.has(name.toLowerCase())) {
      out[name] = scrubUnknown(ctx, { allowKeys: SDK_PRODUCT_FIELDS }, 1);
    } else {
      out[name] = scrubValue(name, ctx, {}, 0);
    }
  }
  return out;
}

/**
 * Minimal structural slice of a Sentry breadcrumb.
 */
export interface ScrubbableBreadcrumb {
  category?: string;
  message?: string;
  data?: unknown;
  [key: string]: unknown;
}

function isConsoleBreadcrumb(crumb: ScrubbableBreadcrumb): boolean {
  return typeof crumb.category === "string" && crumb.category.toLowerCase() === "console";
}

function scrubCrumb(crumb: ScrubbableBreadcrumb): ScrubbableBreadcrumb {
  const out: ScrubbableBreadcrumb = { ...crumb };
  if (typeof out.message === "string") out.message = scrubString(out.message);
  if (out.data !== undefined) out.data = scrubUnknown(out.data);
  return out;
}

/**
 * `beforeBreadcrumb` hook. Console breadcrumbs carry arbitrary log text
 * (chat turns, request payloads) and are dropped; everything else is
 * scrubbed like event data.
 */
export function scrubSentryBreadcrumb<B extends object>(breadcrumb: B): B | null {
  const crumb = breadcrumb as ScrubbableBreadcrumb;
  if (isConsoleBreadcrumb(crumb)) return null;
  return scrubCrumb(crumb) as B;
}

/**
 * Minimal structural slice of a Sentry event — enough to scrub without
 * depending on @sentry/types in this package.
 */
export interface ScrubbableSentryEvent {
  user?: {
    id?: string | number;
    email?: string;
    username?: string;
    ip_address?: string;
    [key: string]: unknown;
  };
  request?: {
    cookies?: unknown;
    data?: unknown;
    headers?: Record<string, string>;
    query_string?: unknown;
    url?: string;
    [key: string]: unknown;
  };
  contexts?: Record<string, unknown>;
  extra?: Record<string, unknown>;
  tags?: Record<string, unknown>;
  breadcrumbs?: Array<{ data?: unknown; message?: string; [key: string]: unknown }>;
  exception?: { values?: Array<Record<string, unknown>> };
  spans?: Array<Record<string, unknown>>;
  [key: string]: unknown;
}

function scrubException(exception: NonNullable<ScrubbableSentryEvent["exception"]>) {
  return {
    ...exception,
    values: exception.values?.map((value) => {
      const stacktrace = value.stacktrace as { frames?: Array<Record<string, unknown>> } | undefined;
      if (!stacktrace?.frames) return value;
      // Local variables (LocalVariables integration) are raw runtime data.
      const frames = stacktrace.frames.map(({ vars: _vars, ...frame }) => frame);
      return { ...value, stacktrace: { ...stacktrace, frames } };
    }),
  };
}

/**
 * Scrub a Sentry event in place-safe fashion (returns a new object for the
 * parts it touches). Pass directly as `beforeSend` — a `null` return is
 * never produced; we always deliver the (scrubbed) event so errors are not
 * silently lost.
 */
export function scrubSentryEvent<E extends object>(event: E): E {
  const out: ScrubbableSentryEvent = { ...(event as ScrubbableSentryEvent) };

  if (out.user) {
    const id = out.user.id;
    out.user = {
      // Hash the user id so events still correlate per-user without
      // carrying a real identifier. Everything else about the user goes.
      ...(id !== undefined && id !== null ? { id: anonHash(String(id)) } : {}),
    };
  }

  if (out.request) {
    const {
      cookies: _cookies,
      data: _data,
      query_string: _query,
      env: _env,
      headers,
      url,
      ...rest
    } = out.request;
    const scrubbedHeaders: Record<string, string> = {};
    for (const [key, value] of Object.entries(headers ?? {})) {
      if (isSensitiveHeader(key)) scrubbedHeaders[key] = REDACTED;
      else if (URL_KEYS.has(key.toLowerCase()) && typeof value === "string") scrubbedHeaders[key] = stripQuery(value);
      else scrubbedHeaders[key] = value;
    }
    out.request = {
      ...rest,
      ...(typeof url === "string" ? { url: stripQuery(url) } : {}),
      headers: scrubbedHeaders,
    };
  }

  if (out.contexts) out.contexts = scrubContexts(out.contexts);
  if (out.extra) out.extra = scrubUnknown(out.extra) as Record<string, unknown>;
  if (out.tags) out.tags = scrubUnknown(out.tags) as Record<string, unknown>;
  if (out.breadcrumbs) {
    out.breadcrumbs = out.breadcrumbs
      .filter((crumb) => !isConsoleBreadcrumb(crumb))
      .map((crumb) => scrubCrumb(crumb));
  }
  if (out.exception) out.exception = scrubException(out.exception);
  if (out.spans) {
    out.spans = out.spans.map((span) => ({
      ...span,
      ...(span.data !== undefined ? { data: scrubUnknown(span.data) } : {}),
    }));
  }

  // Last: no email address / credential survives anywhere in the event,
  // including the message, exception values and breadcrumb messages.
  return scrubStrings(out) as E;
}

/** Exported for tests + the observability audit. */
export const __scrubInternals = { isSensitiveKey, isSensitiveHeader, anonHash, scrubString, stripQuery };
