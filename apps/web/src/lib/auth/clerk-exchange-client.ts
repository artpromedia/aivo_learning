/**
 * Context-exchange client state machine (design contract screen X + §8).
 *
 * After Clerk verifies identity (setActive), the auth screens call
 * POST /api/auth/clerk/session — the server bridge that exchanges the Clerk
 * session for the AIVO session cookie. This module owns the CLIENT side of
 * that hop: timeouts, retries, offline detection, and mapping every error
 * envelope to a contract state. Success is only ever declared after BOTH
 * Clerk verification AND the AIVO exchange succeed.
 *
 *   - 401 → refresh the Clerk token once (injectable), retry ONCE, then
 *     "unauthorized" (UI restarts sign-in).
 *   - 409 identity_review → collision lifecycle screen.
 *   - 403 variants → deactivated / suspended / legacy-only / signup-disabled /
 *     unavailable lifecycle screens.
 *   - network failure while offline → offline banner state (retryable).
 *   - 15s timeout / 5xx → exponential backoff ×2, max 3 auto-retries, then
 *     the failed card with a manual retry (the Clerk session is KEPT — only
 *     the exchange retries).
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
}

/** Contract states the exchange can land in when it does not succeed. */
export type ExchangeFailureKind =
  | "unauthorized" // K.session-expired → restart sign-in
  | "collision" // K.collision (409 identity_review)
  | "deactivated" // K.deactivated
  | "suspended" // K.tenant-suspended
  | "legacy_only" // tenant not yet migrated → route to legacy sign-in
  | "signup_disabled"
  | "account_unavailable" // K.unlinked
  | "rate_limited"
  | "offline" // offline banner, code/context intact
  | "unavailable" // 502/503 service state
  | "failed"; // X.failed card (timeout / unexpected)

export type ExchangeResult =
  | { ok: true; session: ExchangeSessionPayload; next: string }
  | { ok: false; kind: ExchangeFailureKind; retryable: boolean; retryCount: number };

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
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const defaultIsOnline = () =>
  typeof navigator === "undefined" || typeof navigator.onLine !== "boolean" || navigator.onLine;

/** Map a non-200 bridge status/error to its contract state. */
function mapFailure(status: number, error: string): { kind: ExchangeFailureKind; retryable: boolean } {
  if (status === 401) return { kind: "unauthorized", retryable: false };
  if (status === 409) return { kind: "collision", retryable: false };
  if (status === 429) return { kind: "rate_limited", retryable: true };
  if (status === 403) {
    switch (error) {
      case "account_deactivated":
        return { kind: "deactivated", retryable: false };
      case "tenant_suspended":
        return { kind: "suspended", retryable: false };
      case "tenant_legacy_only":
        return { kind: "legacy_only", retryable: false };
      case "signup_disabled":
        return { kind: "signup_disabled", retryable: false };
      default:
        return { kind: "account_unavailable", retryable: false };
    }
  }
  if (status === 502 || status === 503) return { kind: "unavailable", retryable: true };
  return { kind: "failed", retryable: true };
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
  const returnTo = safeSameSitePath(session.state?.returnTo ?? null);
  if (returnTo) return returnTo;
  return roleHome(roleFromExchange(session.user.role));
}

/** One attempt against the bridge, with its own timeout. */
async function attemptExchange(
  plan: string | null | undefined,
  deps: Required<Pick<ExchangeDeps, "fetchImpl" | "timeoutMs">>,
): Promise<{ status: number; body: unknown } | { networkError: true }> {
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), deps.timeoutMs) : null;
  try {
    const res = await deps.fetchImpl("/api/auth/clerk/session", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(plan ? { plan } : {}),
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

/**
 * Run the context exchange to a terminal state. Auto-retries only the
 * retryable outcomes (timeout, network-while-online, 429, 5xx) with
 * exponential backoff; terminal failures return immediately with the mapped
 * contract state for the UI to render.
 */
export async function runContextExchange(
  opts: { plan?: string | null } = {},
  deps: ExchangeDeps = {},
): Promise<ExchangeResult> {
  const fetchImpl = deps.fetchImpl ?? fetch;
  const sleep = deps.sleep ?? defaultSleep;
  const isOnline = deps.isOnline ?? defaultIsOnline;
  const timeoutMs = deps.timeoutMs ?? 15_000;
  const maxAutoRetries = deps.maxAutoRetries ?? 3;
  const backoffBaseMs = deps.backoffBaseMs ?? 1_000;

  let refreshed401 = false;
  let retryCount = 0;
  let lastRetryableKind: ExchangeFailureKind = "failed";

  for (;;) {
    const attempt = await attemptExchange(opts.plan, { fetchImpl, timeoutMs });

    if ("networkError" in attempt) {
      if (!isOnline()) {
        return { ok: false, kind: "offline", retryable: true, retryCount };
      }
      lastRetryableKind = "failed";
      // Timeout or transient network failure → backoff + auto-retry.
    } else if (attempt.status === 401 && !refreshed401 && deps.refreshClerkToken) {
      // Clerk token stale (near-expiry refusal): refresh once, retry once —
      // this does NOT consume an auto-retry.
      refreshed401 = true;
      try {
        await deps.refreshClerkToken();
      } catch {
        return { ok: false, kind: "unauthorized", retryable: false, retryCount };
      }
      continue;
    } else if (attempt.status >= 200 && attempt.status < 300) {
      const session = attempt.body as ExchangeSessionPayload | null;
      if (session && typeof session.user?.role === "string" && session.onboarding) {
        return { ok: true, session, next: nextRouteForExchange(session) };
      }
      // Malformed success → treat as retryable failure.
      lastRetryableKind = "failed";
    } else {
      const error =
        typeof attempt.body === "object" &&
        attempt.body !== null &&
        typeof (attempt.body as { error?: unknown }).error === "string"
          ? ((attempt.body as { error: string }).error)
          : "";
      const mapped = mapFailure(attempt.status, error);
      if (!mapped.retryable) {
        trackAuthEvent("auth_context_exchange_failed", { retry_count: retryCount });
        return { ok: false, ...mapped, retryCount };
      }
      // retryable HTTP failure (429/5xx) → fall through to backoff.
      lastRetryableKind = mapped.kind;
    }

    if (retryCount >= maxAutoRetries) {
      trackAuthEvent("auth_context_exchange_failed", { retry_count: retryCount });
      return { ok: false, kind: lastRetryableKind, retryable: true, retryCount };
    }
    await sleep(backoffBaseMs * 2 ** retryCount);
    retryCount += 1;
  }
}
