/**
 * Context-exchange client state machine (design contract screen X + §8,
 * exchange matrix 03).
 *
 * After Clerk verifies identity (setActive), the auth screens call
 * POST /api/auth/clerk/session — the server bridge that exchanges the Clerk
 * session for the AIVO session cookie. This module owns the CLIENT side of
 * that hop: timeouts, retries, offline detection, and mapping every error
 * envelope to a contract state. Success is only ever declared after BOTH
 * Clerk verification AND the AIVO exchange succeed.
 *
 * Retry policy (contract 01/03 — class decides, never the bare status):
 *   - transient (timeout, network-while-online, malformed 200, generic 5xx,
 *     identity_unreachable, identity_temporarily_unavailable): exponential
 *     backoff ×2, max 3 auto-retries, then the X.failed manual card;
 *   - 429 rate_limited: wait Retry-After (visible countdown via onWait),
 *     exactly 1 auto-retry, then the rate-limited card — and no auto-retry
 *     at all when Retry-After exceeds the bound;
 *   - deterministic faults (session_write_failed, bridge_failed,
 *     identity_unconfigured, or any envelope the server marked
 *     deterministic — e.g. exchange_failed with code=schema_missing): ZERO
 *     auto-retries — a missing secret or schema does not heal between
 *     backoffs. X.fault card with the support reference; manual "try once
 *     more" only;
 *   - 401: refresh the Clerk token once (injectable), retry ONCE uncounted,
 *     then "unauthorized" (UI restarts sign-in);
 *   - 409 identity_review / 403 lifecycle variants / disabled provider:
 *     terminal or user-state — never retried;
 *   - network failure while offline: the offline state; the runner resumes
 *     on the browser's online event (retry clock paused, nothing consumed).
 *
 * Every failure carries the typed `reason` (the contract's failure enum),
 * its `class`, the http status, and — for deterministic/terminal states —
 * the server's non-PII support reference, so the UI never collapses distinct
 * operator faults into one anonymous "failed".
 */
import { roleHome } from "./roles";
import { roleFromExchange } from "./clerk-session";
import { safeSameSitePath } from "./signed-return";
import { trackAuthEvent } from "./analytics";

/** Client-visible slice of the bridge's 200 response. */
export interface ExchangeSessionPayload {
  user: {
    id: string;
    email: string | null;
    name: string | null;
    role: string;
    tenantId: string | null;
    schoolId?: string;
  };
  availableRoles: string[];
  activeContext: { tenantId: string | null; tenantType: string | null; role: string; schoolId?: string };
  contexts: {
    workspaces: Array<{ tenantId: string; tenantName?: string; type?: string; role: string; current?: boolean }>;
    learners?: Array<{ id: string; name: string }>;
    schools?: string[];
  };
  onboarding: {
    state: "parent_onboarding" | "active";
    emailVerified: boolean;
    isNewUser: boolean;
    resolution: string;
    plan?: string;
  };
  state?: { returnTo?: string | null; plan?: string | null; invite?: string | null };
  /** Server-authorized destination (workstream 7) — validated same-site before use. */
  next?: string;
}

/** Contract states the exchange can land in when it does not succeed. */
export type ExchangeFailureKind =
  | "unauthorized" // K.session-expired → restart sign-in
  | "collision" // K.collision (409 identity_review)
  | "deactivated" // K.deactivated
  | "suspended" // K.tenant-suspended
  | "legacy_only" // tenant not yet migrated → route to legacy sign-in
  | "signup_disabled"
  | "mfa_required"
  | "platform_surface" // platform-plane identity → control-plane handoff, no customer session
  | "role_not_enabled" // provisionable role with no workspace yet → /signin/workspace-not-set-up
  | "account_unavailable" // K.unlinked
  | "rate_limited"
  | "offline" // offline banner, code/context intact
  | "unavailable" // 502/503 service state
  | "fault" // X.fault — deterministic operator fault, 0 auto-retries
  | "failed"; // X.failed card (timeout / unexpected)

/** The contract's failure-reason enum (analytics 08 + matrix 03). */
export type ExchangeFailureReason =
  | "exchange_failed"
  | "identity_unreachable"
  | "identity_temporarily_unavailable"
  | "rate_limited"
  | "offline"
  | "session_write_failed"
  | "bridge_failed"
  | "identity_unconfigured"
  | "identity_review"
  | "tenant_legacy_only"
  | "account_deactivated"
  | "tenant_suspended"
  | "signup_disabled"
  | "mfa_required"
  | "platform_surface_required"
  | "role_not_enabled"
  | "account_unavailable"
  | "auth_provider_unavailable"
  | "unauthorized";

export type ExchangeFailureClass = "transient" | "deterministic" | "terminal" | "user_state";

export interface ExchangeFailure {
  ok: false;
  kind: ExchangeFailureKind;
  reason: ExchangeFailureReason;
  class: ExchangeFailureClass;
  retryable: boolean;
  retryCount: number;
  httpStatus: number | null;
  /** Non-PII support reference from the server (deterministic/terminal states). */
  supportRef?: string;
  /** Server operator code (e.g. schema_missing) — diagnostics only, never rendered raw. */
  code?: string;
  /** Seconds the server asked us to wait (429). */
  retryAfterSeconds?: number;
}

export type ExchangeResult =
  | { ok: true; session: ExchangeSessionPayload; next: string }
  | ExchangeFailure;

export interface ExchangeDeps {
  fetchImpl?: typeof fetch;
  /** Force-refresh the Clerk session token before the single 401 retry. */
  refreshClerkToken?: () => Promise<void>;
  /** Injectable for tests. */
  sleep?: (ms: number) => Promise<void>;
  isOnline?: () => boolean;
  /** Exchange attempt timeout (contract §8: 15s). */
  timeoutMs?: number;
  /** Automatic retries after the first attempt (contract §8: max 3). */
  maxAutoRetries?: number;
  /** First backoff delay; doubles each retry (contract §8: ×2). */
  backoffBaseMs?: number;
  /** Rate-limit waits beyond this bound are not auto-retried (contract 01). */
  maxRetryAfterSeconds?: number;
  /** UI hook: the machine is waiting before its next attempt (countdown render). */
  onWait?: (info: { kind: "backoff" | "rate_limited"; seconds: number; attempt: number }) => void;
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const defaultIsOnline = () =>
  typeof navigator === "undefined" || typeof navigator.onLine !== "boolean" || navigator.onLine;

/** Bridge/identity error strings that are deterministic operator faults. */
const DETERMINISTIC_ERRORS: ReadonlySet<string> = new Set([
  "session_write_failed",
  "bridge_failed",
  "identity_unconfigured",
]);
/** identity-svc operator codes that mark an exchange_failed as deterministic. */
const DETERMINISTIC_CODES: ReadonlySet<string> = new Set([
  "schema_missing",
  "db_permission",
  // Clerk's Backend API refused the deployment's secret key (revoked/foreign)
  // — reseeding it is an operator action; retrying cannot succeed meanwhile.
  "clerk_key_invalid",
]);

interface MappedFailure {
  kind: ExchangeFailureKind;
  reason: ExchangeFailureReason;
  class: ExchangeFailureClass;
  retryable: boolean;
}

/** Map a non-200 bridge envelope to its contract state — error string first, status second. */
function mapFailure(status: number, error: string, deterministic: boolean): MappedFailure {
  if (deterministic || DETERMINISTIC_ERRORS.has(error)) {
    const reason: ExchangeFailureReason =
      error === "session_write_failed"
        ? "session_write_failed"
        : error === "identity_unconfigured"
          ? "identity_unconfigured"
          : error === "bridge_failed"
            ? "bridge_failed"
            : "exchange_failed";
    return { kind: "fault", reason, class: "deterministic", retryable: false };
  }
  if (status === 401) return { kind: "unauthorized", reason: "unauthorized", class: "user_state", retryable: false };
  if (status === 409) return { kind: "collision", reason: "identity_review", class: "user_state", retryable: false };
  if (status === 429) return { kind: "rate_limited", reason: "rate_limited", class: "transient", retryable: true };
  if (status === 403) {
    switch (error) {
      case "account_deactivated":
        return { kind: "deactivated", reason: "account_deactivated", class: "terminal", retryable: false };
      case "tenant_suspended":
        return { kind: "suspended", reason: "tenant_suspended", class: "terminal", retryable: false };
      case "tenant_legacy_only":
        return { kind: "legacy_only", reason: "tenant_legacy_only", class: "user_state", retryable: false };
      case "signup_disabled":
        return { kind: "signup_disabled", reason: "signup_disabled", class: "user_state", retryable: false };
      case "mfa_required":
        return { kind: "mfa_required", reason: "mfa_required", class: "user_state", retryable: false };
      case "platform_surface_required":
        // Platform-plane identity on the customer surface: terminal by
        // design — identity-svc refused to mint a customer session, so no
        // retry can succeed. The card renders the control-plane handoff
        // using the app's own configured URL (never a server-supplied one).
        return { kind: "platform_surface", reason: "platform_surface_required", class: "terminal", retryable: false };
      case "role_not_enabled":
        // Provisionable role with no workspace yet (D15 S1 / Finding 18):
        // redirect to the translated not-set-up page; never route to
        // identity_review ("a teammate will follow up") or generic unavailable.
        return { kind: "role_not_enabled", reason: "role_not_enabled", class: "user_state", retryable: false };
      default:
        return { kind: "account_unavailable", reason: "account_unavailable", class: "user_state", retryable: false };
    }
  }
  // Disabled provider (rollback posture) — a retry cannot open a closed door.
  if (error === "auth_provider_unavailable") {
    return { kind: "unavailable", reason: "auth_provider_unavailable", class: "terminal", retryable: false };
  }
  if (error === "identity_unreachable") {
    return { kind: "unavailable", reason: "identity_unreachable", class: "transient", retryable: true };
  }
  if (error === "identity_temporarily_unavailable") {
    return { kind: "unavailable", reason: "identity_temporarily_unavailable", class: "transient", retryable: true };
  }
  if (status === 502 || status === 503) {
    return { kind: "unavailable", reason: "identity_temporarily_unavailable", class: "transient", retryable: true };
  }
  return { kind: "failed", reason: "exchange_failed", class: "transient", retryable: true };
}

/**
 * Post-exchange destination (journey map §1): invite context resumes the
 * invitation; new parents land on the bootstrap; ambiguous context (0 roles,
 * n roles, n workspaces, parent with n learners, teacher with n schools) goes
 * to the chooser; a single unambiguous context continues straight to the
 * validated returnTo or the role home.
 */
export function nextRouteForExchange(session: ExchangeSessionPayload): string {
  const invite = session.state?.invite;
  if (invite) return `/invite/${encodeURIComponent(invite)}`;
  const returnTo = safeSameSitePath(session.state?.returnTo ?? null);
  if (returnTo?.startsWith("/accept-invite?")) {
    const query = new URLSearchParams(returnTo.slice("/accept-invite?".length));
    if (query.get("review") === "recipient" && query.get("token")) return returnTo;
  }
  if (session.onboarding.state === "parent_onboarding") {
    const plan = session.state?.plan ?? session.onboarding.plan;
    return plan ? `/welcome?plan=${encodeURIComponent(plan)}` : "/welcome";
  }
  const roles = session.availableRoles ?? [];
  const workspaces = session.contexts?.workspaces ?? [];
  const learners = session.contexts?.learners ?? [];
  const schools = session.contexts?.schools ?? [];
  const ambiguous =
    roles.length === 0 ||
    roles.length > 1 ||
    workspaces.length > 1 ||
    learners.length > 1 ||
    schools.length > 1;
  if (ambiguous) return "/context";
  if (returnTo) return returnTo;
  return roleHome(roleFromExchange(session.user.role));
}

/** Analytics destination class for a resolved route (contract 08 enum). */
export function destinationClass(next: string): "dashboard" | "chooser" | "welcome" | "invite" {
  if (next === "/context" || next.startsWith("/context?")) return "chooser";
  if (next === "/welcome" || next.startsWith("/welcome?")) return "welcome";
  if (next.startsWith("/invite/")) return "invite";
  return "dashboard";
}

/** Contract-08 surface enum for this module's two web surfaces. */
function exchangeSurface(): "web" | "mobile_web" {
  return typeof navigator !== "undefined" && /Mobi|Android/i.test(navigator.userAgent ?? "")
    ? "mobile_web"
    : "web";
}

function durationBucket(ms: number): "lt1s" | "lt3s" | "lt10s" | "gte10s" {
  if (ms < 1_000) return "lt1s";
  if (ms < 3_000) return "lt3s";
  if (ms < 10_000) return "lt10s";
  return "gte10s";
}

interface AttemptOutcome {
  status: number;
  body: unknown;
}

/** One attempt against the bridge, with its own timeout. */
async function attemptExchange(
  opts: { plan?: string | null; familySignup?: boolean },
  deps: Required<Pick<ExchangeDeps, "fetchImpl" | "timeoutMs">>,
): Promise<AttemptOutcome | { networkError: true }> {
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), deps.timeoutMs) : null;
  try {
    const res = await deps.fetchImpl("/api/auth/clerk/session", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...(opts.plan ? { plan: opts.plan } : {}), ...(opts.familySignup ? { intent: "family_signup" } : {}) }),
      ...(controller ? { signal: controller.signal } : {}),
    });
    let body: unknown = null;
    try {
      body = await res.json();
    } catch {
      body = null;
    }
    return { status: res.status, body };
  } catch {
    return { networkError: true };
  } finally {
    if (timer !== null) clearTimeout(timer);
  }
}

function bodyField(body: unknown, key: string): unknown {
  return typeof body === "object" && body !== null ? (body as Record<string, unknown>)[key] : undefined;
}

/**
 * Run the context exchange to a terminal state. Auto-retries only the
 * retryable outcomes with the class-appropriate policy; terminal failures
 * return immediately with the mapped contract state for the UI to render.
 */
export async function runContextExchange(
  opts: { plan?: string | null; familySignup?: boolean } = {},
  deps: ExchangeDeps = {},
): Promise<ExchangeResult> {
  // Never hold a bare reference to native fetch: attemptExchange invokes it as
  // deps.fetchImpl(...), and a method-style call gives native fetch a `this`
  // that is not the Window — Chromium then throws "Illegal invocation"
  // SYNCHRONOUSLY, before any request is dispatched. That single unbound
  // reference took down every Clerk login (2026-08-21): the throw was caught
  // as networkError, retried 4 times invisibly (nothing on the wire, nothing
  // in the console), and rendered X.failed. Unit tests never saw it because
  // they always inject a mock fetchImpl. The arrow keeps `this` out of the
  // call entirely (same idiom as server/services/integrations/remote.ts).
  const fetchImpl = deps.fetchImpl ?? ((...args: Parameters<typeof fetch>) => fetch(...args));
  const sleep = deps.sleep ?? defaultSleep;
  const isOnline = deps.isOnline ?? defaultIsOnline;
  const timeoutMs = deps.timeoutMs ?? 15_000;
  const maxAutoRetries = deps.maxAutoRetries ?? 3;
  const backoffBaseMs = deps.backoffBaseMs ?? 1_000;
  const maxRetryAfterSeconds = deps.maxRetryAfterSeconds ?? 120;

  const startedAt = Date.now();
  trackAuthEvent("auth_context_exchange_started", { surface: exchangeSurface() });

  let refreshed401 = false;
  let rateLimitRetried = false;
  let retryCount = 0;
  let lastRetryable: MappedFailure = {
    kind: "failed",
    reason: "exchange_failed",
    class: "transient",
    retryable: true,
  };
  let lastStatus: number | null = null;
  let lastSupportRef: string | undefined;
  let lastCode: string | undefined;
  let lastRetryAfter: number | undefined;

  const failed = (mapped: MappedFailure): ExchangeFailure => {
    const failure: ExchangeFailure = {
      ok: false,
      kind: mapped.kind,
      reason: mapped.reason,
      class: mapped.class,
      retryable: mapped.retryable,
      retryCount,
      httpStatus: lastStatus,
      ...(lastSupportRef ? { supportRef: lastSupportRef } : {}),
      ...(lastCode ? { code: lastCode } : {}),
      ...(lastRetryAfter !== undefined ? { retryAfterSeconds: lastRetryAfter } : {}),
    };
    trackAuthEvent("auth_context_exchange_failed", {
      reason: failure.reason,
      class: failure.class,
      retry_count: failure.retryCount,
      http_status: failure.httpStatus ?? 0,
    });
    return failure;
  };

  for (;;) {
    const attempt = await attemptExchange(opts, { fetchImpl, timeoutMs });

    if ("networkError" in attempt) {
      if (!isOnline()) {
        // Offline pauses the retry clock entirely — the runner resumes on the
        // online event without having consumed an attempt.
        return failed({ kind: "offline", reason: "offline", class: "transient", retryable: true });
      }
      lastStatus = null;
      lastRetryable = { kind: "failed", reason: "exchange_failed", class: "transient", retryable: true };
      // Timeout or transient network failure → backoff + auto-retry.
    } else if (attempt.status === 401 && !refreshed401 && deps.refreshClerkToken) {
      // Clerk token stale (near-expiry refusal): refresh once, retry once —
      // this does NOT consume an auto-retry.
      refreshed401 = true;
      try {
        await deps.refreshClerkToken();
      } catch {
        lastStatus = 401;
        return failed({ kind: "unauthorized", reason: "unauthorized", class: "user_state", retryable: false });
      }
      continue;
    } else if (attempt.status >= 200 && attempt.status < 300) {
      const session = attempt.body as ExchangeSessionPayload | null;
      if (session && typeof session.user?.role === "string" && session.onboarding) {
        // Prefer the SERVER-authorized destination; same-site validation is
        // defense-in-depth (the bridge never returns a cross-origin URL).
        const next = safeSameSitePath(session.next ?? null) ?? nextRouteForExchange(session);
        trackAuthEvent("auth_context_exchange_succeeded", {
          resolution: session.onboarding.resolution,
          destination_class: destinationClass(next),
          duration_bucket: durationBucket(Date.now() - startedAt),
        });
        return { ok: true, session, next };
      }
      // Malformed success → treat as retryable failure (contract 01 row 2).
      lastStatus = attempt.status;
      lastRetryable = { kind: "failed", reason: "exchange_failed", class: "transient", retryable: true };
    } else {
      lastStatus = attempt.status;
      const error = typeof bodyField(attempt.body, "error") === "string" ? (bodyField(attempt.body, "error") as string) : "";
      const deterministic = bodyField(attempt.body, "deterministic") === true ||
        (typeof bodyField(attempt.body, "code") === "string" &&
          DETERMINISTIC_CODES.has(bodyField(attempt.body, "code") as string));
      const ref = bodyField(attempt.body, "ref");
      const code = bodyField(attempt.body, "code");
      if (typeof ref === "string") lastSupportRef = ref;
      if (typeof code === "string") lastCode = code;

      const mapped = mapFailure(attempt.status, error, deterministic);
      if (!mapped.retryable) {
        return failed(mapped);
      }

      if (attempt.status === 429) {
        const retryAfterRaw = bodyField(attempt.body, "retryAfterSeconds");
        const retryAfter =
          typeof retryAfterRaw === "number" && Number.isFinite(retryAfterRaw)
            ? retryAfterRaw
            : 5;
        lastRetryAfter = retryAfter;
        // Exactly one auto-retry, and only when the wait is bounded.
        if (rateLimitRetried || retryAfter > maxRetryAfterSeconds) {
          return failed(mapped);
        }
        rateLimitRetried = true;
        deps.onWait?.({ kind: "rate_limited", seconds: retryAfter, attempt: retryCount + 1 });
        await sleep(retryAfter * 1000);
        continue; // does not consume a transient auto-retry
      }

      // retryable transient HTTP failure → fall through to backoff.
      lastRetryable = mapped;
    }

    if (retryCount >= maxAutoRetries) {
      return failed(lastRetryable);
    }
    const waitMs = backoffBaseMs * 2 ** retryCount;
    deps.onWait?.({ kind: "backoff", seconds: Math.ceil(waitMs / 1000), attempt: retryCount + 1 });
    await sleep(waitMs);
    retryCount += 1;
  }
}
