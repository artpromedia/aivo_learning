/**
 * Mobile auth client.
 *
 * React Native can't use the web app's httpOnly session cookie, so we authenticate via
 * POST /api/auth/token (returns the identity-svc access token), persist it in expo-secure-store,
 * and attach it as `Authorization: Bearer <token>` to every shared-data-layer call through
 * `setAuthHeaderProvider`. The BFF verifies that token for cookieless clients.
 *
 * Access tokens are short-lived (15m adult / 2h learner), so every sign-in path also sends
 * `x-aivo-client: native` — identity-svc then returns its refresh token in the JSON body
 * (the cookie it sets never reaches the device) for storage alongside the access token.
 * `ensureFreshToken()` / `refreshAccessToken()` silently swap a (nearly) expired access token
 * for a fresh one via POST /api/auth/refresh; a terminally rejected refresh clears the whole
 * session (fail closed), while a network blip keeps it for retry.
 *
 * ADR 0022: adults may instead authenticate through CLERK. Those sessions come from
 * POST /api/auth/clerk/exchange (Clerk session token in → AIVO access token out), carry NO
 * refresh token, and renew by re-exchanging a live Clerk token (see `exchangeClerkSession` +
 * the `aivo.authProvider` key). Learners never touch Clerk — pinLogin is byte-identical.
 */
import * as SecureStore from "@mobile/lib/secureSessionStorage";
import { clearAvailabilityCache } from "@/lib/api/effective-availability";
import { apiUrl, setAuthHeaderProvider, setUnauthorizedHandler, type AuthHeaders } from "@/lib/api/wire/base";
import type { Role } from "@mobile/shared";
import { availableRolesFromToken, decodeJwtPayload } from "@mobile/jwt";
import {
  createClerkExchangeClient,
  requestIdentityReview,
  type ClerkExchangeOutcome,
  type ClerkTerminalReason,
  type ClerkTokenSource,
} from "@mobile/clerkExchange";
import { LAUNCH_RETRY_MS } from "./launch/launchState";
import { fetchRetryingLostConnection } from "./net/retry-lost-connection";

/**
 * identity-svc roles are UPPERCASE; the app's Role union is lowercase (same
 * convention acceptInviteWithPassword uses). Sponsor-org admins (NGO /
 * foundation) act as district admins, mirroring the web's mapIdentityRole.
 */
function roleFromIdentity(raw: string): Role {
  const upper = (raw || "").toUpperCase();
  if (upper === "NONPROFIT_ADMIN" || upper === "FOUNDATION_ADMIN") return "district_admin";
  return upper.toLowerCase() as Role;
}

const TOKEN_KEY = "aivo.accessToken";
const REFRESH_TOKEN_KEY = "aivo.refreshToken";
const USER_KEY = "aivo.user";
const ACTIVE_ROLE_KEY = "aivo.activeRole";
// How the CURRENT session was established: "legacy" (password/MFA/PIN/invite —
// refreshable via /api/auth/refresh) or "clerk" (ADR 0022 — no refresh token
// exists; a stale access token is renewed by RE-EXCHANGING a live Clerk
// session token). Absent = legacy, so sessions from before this key shipped
// keep refreshing exactly as they always did. The literal must stay in
// lockstep with AUTH_STORAGE_KEYS.authProvider in src/clerkExchange.ts.
const AUTH_PROVIDER_KEY = "aivo.authProvider";

// The header the unified app sends so the server scopes a multi-role user to the
// role they're currently acting as (ADR 0020). Mirrors @aivo/security
// ACTIVE_ROLE_HEADER — hardcoded here because that package is server-side.
const ACTIVE_ROLE_HEADER = "x-aivo-active-role";

// Sent on every auth exchange (sign-in, MFA, PIN, invite accept, refresh) so
// identity-svc — and the web BFF's /api/auth/token route — know the caller is
// the cookieless native app and return the refresh token in the JSON body
// instead of relying on the httpOnly cookie a device can never round-trip.
// Browsers never send this header, so web cookie behavior is untouched.
const NATIVE_CLIENT_HEADER = { "x-aivo-client": "native" } as const;

export interface AuthUser {
  userId: string;
  role: Role;
  tenantId?: string;
  /** Best-effort full name from /api/users/me; used for personalized greetings. */
  name?: string;
  /** First token of `name`. Cached so screens render without an extra fetch. */
  firstName?: string;
  /** The account's sign-in address — the credential that authenticated, or the
   *  server-reported address. Used by the invitation account-mismatch check
   *  (DDR-0001 §02.4); best-effort, absence never fabricates a mismatch. */
  email?: string;
  /** All roles this user may act as (from the token's `availableRoles` claim). */
  availableRoles?: Role[];
}

let accessToken: string | null = null;
// The long-lived refresh token (identity-svc `sessions` table; 30d family /
// 12h staff). Mirrored in memory beside the SecureStore copy so the refresh
// hot path doesn't need an async read. null when signed out — or for a legacy
// session persisted before refresh support shipped, which simply can't refresh.
let refreshToken: string | null = null;
// The role the user is currently acting as (one of availableRoles). Sent as the
// active-role header so the server validates + scopes per request — no re-auth.
let activeRole: Role | null = null;
// In-memory mirror of AUTH_PROVIDER_KEY so the refresh hot path never needs an
// async read. null when signed out.
let sessionProvider: "legacy" | "clerk" | null = null;

/** Persist which provider established the session (best-effort, memory wins). */
async function recordSessionProvider(provider: "legacy" | "clerk"): Promise<void> {
  sessionProvider = provider;
  try { await SecureStore.setItemAsync(AUTH_PROVIDER_KEY, provider); } catch { /* keep in memory */ }
}

// Install the provider once at import: every api.* call carries the Bearer token
// when signed in, plus the active-role hint when the user has switched role.
setAuthHeaderProvider((): AuthHeaders => {
  if (!accessToken) return {};
  return activeRole
    ? { Authorization: `Bearer ${accessToken}`, [ACTIVE_ROLE_HEADER]: activeRole }
    : { Authorization: `Bearer ${accessToken}` };
});

// RT-27: a 401 mid-session gets ONE single-flight refresh and one retry
// (transport.ts). A terminal refresh clears the session as before.
setUnauthorizedHandler(async () => (accessToken ? refreshAccessToken() : false));

/** Epoch ms at which the current access token expires, or null. */
export function accessTokenExpiresAt(): number | null {
  if (!accessToken) return null;
  const exp = decodeJwtPayload(accessToken)?.exp;
  return typeof exp === "number" ? exp * 1000 : null;
}

/** The current bearer token if signed in (handy for 401 checks / debugging). */
export function currentToken(): string | null {
  return accessToken;
}

/** The role the user is currently acting as (after any role switch). */
export function currentActiveRole(): Role | null {
  return activeRole;
}

/** Roles the token grants (unverified decode; the server re-validates the active
 *  role). Thin wrapper over the pure, unit-tested `availableRolesFromToken`. */
function decodeAvailableRoles(token: string): Role[] {
  return availableRolesFromToken(token) as Role[];
}

/** Switch the active role (must be one the token grants). Persisted so it
 *  survives a cold start. Returns false if the role isn't available. */
export async function setActiveRole(role: Role, available: readonly Role[]): Promise<boolean> {
  if (!available.includes(role)) return false;
  activeRole = role;
  try { await SecureStore.setItemAsync(ACTIVE_ROLE_KEY, role); } catch { /* keep in memory */ }
  return true;
}

// ── Silent access-token refresh ──────────────────────────────────────────────

/** Refresh when the access token is within this window of its `exp` (or past
 *  it). 60s absorbs clock skew and request latency so a call fired "just
 *  before expiry" doesn't 401 mid-flight with a token that dies en route. */
const REFRESH_SKEW_MS = 60_000;

/** True when the token's `exp` is within `windowMs` of now. A token whose
 *  payload can't be decoded is treated as expired — never trusted (fail closed). */
function expiresWithin(token: string, windowMs: number): boolean {
  const exp = decodeJwtPayload(token)?.exp;
  if (typeof exp !== "number") return true;
  return exp * 1000 <= Date.now() + windowMs;
}

/**
 * How a refresh attempt ended — this drives fail-closed vs. keep-and-retry:
 *  - "refreshed": a new access token is installed (memory + SecureStore).
 *  - "terminal":  identity-svc REJECTED the refresh token (401/403 — expired,
 *                 revoked, or account deactivated). The session can never
 *                 recover, so every credential was cleared (full signOut
 *                 semantics) before this was returned.
 *  - "transient": network error / 5xx / malformed response. NOT a verdict on
 *                 the session — tokens are kept so a later retry can succeed.
 *  - "no-token":  we hold no refresh token at all (signed out, or a session
 *                 persisted before refresh support shipped). Nothing cleared.
 */
type RefreshOutcome = "refreshed" | "terminal" | "transient" | "no-token";

// Native fetch and the provider token source can both outlive a disconnected
// launch. Release single-flight on timeout so the visible Retry actually
// starts a new attempt; a timeout is a transport failure, never sign-out.
function boundedRenewal<T>(work: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const controller = new AbortController();
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      controller.abort();
      reject(new Error("Session renewal timed out"));
    }, LAUNCH_RETRY_MS);
    void Promise.resolve().then(() => work(controller.signal)).then(resolve, reject)
      .finally(() => clearTimeout(timer));
  });
}


// SINGLE-FLIGHT guard: concurrent callers (a screen's fetch hitting 401, the
// AppState 'active' hook, and restoreSession can all fire together) share ONE
// in-flight request instead of racing identity-svc with the same token.
// Cleared in .finally so the next expiry can refresh again.
let refreshInFlight: Promise<RefreshOutcome> | null = null;

function runRefresh(): Promise<RefreshOutcome> {
  if (!refreshInFlight) {
    refreshInFlight = doRefresh().finally(() => { refreshInFlight = null; });
  }
  return refreshInFlight;
}

/** The actual exchange. Never call directly — go through runRefresh() so the
 *  single-flight guard holds. */
async function doRefresh(): Promise<RefreshOutcome> {
  // Prefer the in-memory copy; fall back to SecureStore for callers that race
  // ahead of restoreSession on a cold start.
  let token = refreshToken;
  if (!token) {
    try { token = await SecureStore.getItemAsync(REFRESH_TOKEN_KEY); } catch { token = null; }
    if (token) refreshToken = token;
  }
  if (!token) return "no-token";

  let res: Response;
  try {
    // identity-svc POST /api/auth/refresh via the BFF passthrough (same
    // unauthenticated transport as pin-login/verify-mfa). The `{ refreshToken }`
    // body is the native variant of the web's cookie — the server funnels both
    // into the identical sessions-table lookup.
    res = await boundedRenewal(signal => fetch(apiUrl("/api/bff/identity/api/auth/refresh"), {
      signal,
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json", ...NATIVE_CLIENT_HEADER },
      body: JSON.stringify({ refreshToken: token }),
    }));
  } catch {
    // Offline / DNS / timeout: transient by definition. Keep the session so
    // the next foreground or API call can retry — clearing here would sign
    // people out for riding through a tunnel.
    return "transient";
  }
  if (res.status === 401 || res.status === 403) {
    // The server refused the refresh token itself. Fail closed: this session
    // is dead and can never recover, so clear EVERYTHING (exactly signOut
    // semantics) rather than leave revoked credentials on the device.
    await signOut();
    return "terminal";
  }
  const body = (await res.json().catch(() => null)) as
    | { accessToken?: string; refreshToken?: string }
    | null;
  if (!res.ok || typeof body?.accessToken !== "string" || !body.accessToken) {
    // 5xx from identity-svc, 502/503 from the BFF, or a malformed 200: server
    // trouble, not a session verdict — keep tokens for retry.
    return "transient";
  }
  accessToken = body.accessToken;
  try { await SecureStore.setItemAsync(TOKEN_KEY, body.accessToken); } catch { /* keep in memory */ }
  // Rotation-ready: today identity-svc re-uses the session row (no new refresh
  // token in the response), but if it ever starts rotating we persist the
  // replacement here and the old one simply stops being presented.
  await storeRefreshToken(body.refreshToken);
  return "refreshed";
}

// ── Clerk-established sessions (ADR 0022) ────────────────────────────────────
//
// Adults may authenticate through Clerk; the AIVO access token then comes from
// POST /api/auth/clerk/exchange (Clerk session token in, AIVO token out) and
// there is NO refresh token — the Clerk session is the durable credential, so
// "refresh" = re-exchange. The exchange core (HTTP mapping, retry-once,
// persistence, single-flight) lives in src/clerkExchange.ts with injected
// fetch/store so it is unit-tested without this module's RN imports.

const clerkExchangeClient = createClerkExchangeClient({
  // Deferred, not `fetchFn: fetch`: resolving the global per call keeps any
  // later instrumentation of `fetch` in effect for the exchange transport.
  fetchFn: (input, init) => boundedRenewal(signal => fetch(input, { ...init, signal })),
  store: {
    getItem: (k) => SecureStore.getItemAsync(k),
    setItem: (k, v) => SecureStore.setItemAsync(k, v),
    deleteItem: (k) => SecureStore.deleteItemAsync(k),
  },
  // The web BFF passthrough for identity-svc's Clerk exchange (same transport
  // as every other cookieless-native auth call). Read per-request, not at
  // import time, so config loads first.
  exchangeUrl: () => apiUrl("/api/auth/clerk/exchange"),
});

// Registered by the React layer (ClerkSessionBridge under ClerkProvider):
// the ONLY way this module can read a Clerk session token, and the Clerk-side
// sign-out to fire when the AIVO session ends. Both are null while the Clerk
// tree is unmounted (legacy builds, or before ClerkProvider loads).
let clerkTokenSource: ClerkTokenSource | null = null;
const clerkReadyListeners = new Set<() => void>();
let clerkSignOutCallback: (() => Promise<void>) | null = null;

/** Register/clear the Clerk token source (React layer only). */
export function setClerkTokenSource(fn: ClerkTokenSource | null): void {
  clerkTokenSource = fn;
  if (fn) for (const notify of clerkReadyListeners) notify();
}
export function whenClerkReady(notify: () => void): () => void {
  clerkReadyListeners.add(notify);
  if (clerkTokenSource) queueMicrotask(() => { if (clerkReadyListeners.has(notify)) notify(); });
  return () => { clerkReadyListeners.delete(notify); };
}

/** Register/clear the Clerk-side sign-out callback (React layer only). */
export function setClerkSignOut(fn: (() => Promise<void>) | null): void {
  clerkSignOutCallback = fn;
}

/** How exchangeClerkSession ended, with `user` narrowed to the app's shape. */
export type ClerkSessionOutcome =
  | { status: "ok"; user: AuthUser; parentOnboarding: boolean; isNewUser: boolean }
  | { status: "password-required" }
  | { status: "no-clerk-session" }
  | { status: "terminal"; reason: ClerkTerminalReason }
  | { status: "collision" }
  | { status: "rate-limited" }
  | { status: "transient" };

/**
 * Exchange the live Clerk session for an AIVO session and install it under the
 * SAME keys/memory every legacy sign-in path uses — so the rest of the app
 * (header provider, role switch, restore) cannot tell the providers apart.
 * Stores NO refresh token (and deletes any leftover legacy one). Concurrent
 * callers — sign-in interstitial, foreground refresh, cold start — share ONE
 * in-flight exchange (single-flight, same discipline as runRefresh).
 */
export async function exchangeClerkSession(
  getClerkToken?: ClerkTokenSource,
  opts?: import("@mobile/clerkExchange").ClerkExchangeOptions,
): Promise<ClerkSessionOutcome> {
  const source = getClerkToken ?? clerkTokenSource;
  if (!source) return { status: "no-clerk-session" };
  const outcome: ClerkExchangeOutcome = await clerkExchangeClient.exchange(source, opts);
  if (outcome.status !== "ok") return outcome;
  // Install the in-memory session (the core already persisted SecureStore).
  accessToken = outcome.accessToken;
  refreshToken = null; // Clerk sessions never carry one
  const user: AuthUser = {
    userId: outcome.user.userId,
    role: outcome.user.role as Role,
    tenantId: outcome.user.tenantId,
    name: outcome.user.name,
    firstName: outcome.user.firstName,
    availableRoles: (outcome.user.availableRoles ?? [outcome.user.role]) as Role[],
  };
  activeRole = user.role;
  sessionProvider = "clerk";
  return { status: "ok", user, parentOnboarding: outcome.parentOnboarding, isNewUser: outcome.isNewUser };
}

/**
 * One-tap identity-review intake (spec/08 screen N1): forwards the live Clerk
 * token to POST /api/auth/clerk/review over the SAME transport the exchange
 * uses and returns the IR reference, or null on any failure (the screen keeps
 * its button for retry). The Clerk session is KEPT — never a sign-out.
 */
export async function requestClerkIdentityReview(
  getClerkToken?: ClerkTokenSource,
  surface = "exchange",
): Promise<string | null> {
  const source = getClerkToken ?? clerkTokenSource;
  if (!source) return null;
  return requestIdentityReview(source, surface, {
    fetchFn: (input, init) => fetch(input, init),
    reviewUrl: () => apiUrl("/api/auth/clerk/review"),
  });
}

/**
 * The Clerk twin of the legacy refresh path, collapsed onto RefreshOutcome
 * semantics so ensureFreshToken treats both providers identically:
 *   - ok → "refreshed"
 *   - terminal / collision / no-clerk-session → the session can never recover
 *     (account refused, identity under review, or Clerk itself holds no
 *     session any more): clear EVERYTHING (signOut semantics) → "terminal".
 *   - transient / rate-limited → keep the session for retry → "transient".
 *   - no token source registered yet (cold start races the React tree, or a
 *     legacy-mode build restoring a Clerk session) → "transient": NEVER fail
 *     closed on a wiring race — the next foreground/401 retries once the
 *     bridge has mounted.
 */
async function runClerkRefresh(): Promise<RefreshOutcome> {
  if (!clerkTokenSource) return "transient";
  const source = clerkTokenSource;
  let sourceFailed = false;
  const outcome = await exchangeClerkSession(async opts => {
    try { return await boundedRenewal(() => source(opts)); }
    catch { sourceFailed = true; return null; }
  });
  // Losing connectivity to the provider cannot revoke a saved AIVO session.
  if (sourceFailed && outcome.status === "no-clerk-session") return "transient";
  if (outcome.status === "ok") return "refreshed";
  if (outcome.status === "terminal" || outcome.status === "collision" || outcome.status === "no-clerk-session") {
    await signOut();
    return "terminal";
  }
  return "transient";
}

/**
 * Swap a (nearly) expired access token for a fresh one. Concurrent calls share
 * one in-flight request (single-flight). Returns true only when a new access
 * token was installed. Fail closed: a 401/403 from the server clears the whole
 * session before returning false; a network error returns false WITHOUT
 * clearing anything (transient — the session must survive for retry).
 * Clerk-established sessions renew by re-exchange, never via /api/auth/refresh.
 */
export async function refreshAccessToken(): Promise<boolean> {
  if (sessionProvider === "clerk") return (await runClerkRefresh()) === "refreshed";
  return (await runRefresh()) === "refreshed";
}

/** Outcome of `ensureFreshToken` — what the app shell needs to react to.
 *  "fresh"/"refreshed": a usable token is in place. "stale": couldn't refresh
 *  but the session survives (transient failure, or a not-yet-expired token
 *  with nothing to refresh with). "signed-out": no session remains — every
 *  credential has been cleared and the app must return to Login. */
export type FreshTokenStatus = "fresh" | "refreshed" | "stale" | "signed-out";

/**
 * Make sure the in-memory access token is usable, refreshing when it is within
 * 60s of expiry (or already past it). Safe to call from anywhere at any time —
 * concurrent calls collapse into the single-flight refresh — and designed for
 * the AppState 'active' hook: a phone that slept through the token's 15m/2h
 * lifetime recovers silently here instead of 401-ing its first writes.
 *
 * Fail closed: when the access token is dead AND the refresh path is
 * terminally rejected (or there is nothing to refresh with), the session is
 * fully cleared and reported "signed-out" — never left half-alive.
 */
export async function ensureFreshToken(): Promise<FreshTokenStatus> {
  if (!accessToken) return "signed-out"; // no session at all
  if (!expiresWithin(accessToken, REFRESH_SKEW_MS)) return "fresh";
  const hardExpired = expiresWithin(accessToken, 0);
  // Clerk-established sessions converge on the SAME single-flight re-exchange
  // (cold start + foreground + 401 recovery all land here) instead of the
  // legacy refresh endpoint — there is no refresh token to present.
  const outcome = sessionProvider === "clerk" ? await runClerkRefresh() : await runRefresh();
  if (outcome === "refreshed") return "refreshed";
  if (outcome === "terminal") return "signed-out"; // doRefresh already cleared everything
  if (outcome === "no-token" && hardExpired) {
    // Dead access token and nothing to refresh with: the session can never
    // recover. Clear it rather than let a zombie session fail every write.
    await signOut();
    return "signed-out";
  }
  // Transient failure (offline / 5xx) — or a still-valid token inside the
  // 60s window with no refresh token (legacy session): keep the session; the
  // next ensureFreshToken/refreshAccessToken call retries.
  return "stale";
}

/** Persist a refresh token to memory + SecureStore. Ignores anything that
 *  isn't a non-empty string, so callers can pass `body.refreshToken`
 *  unchecked (web-shaped responses simply don't carry the field). */
async function storeRefreshToken(token: unknown): Promise<void> {
  if (typeof token !== "string" || !token) return;
  refreshToken = token;
  try { await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, token); } catch { /* keep in memory */ }
}

/**
 * Rehydrate a persisted session on cold start. The access token's expiry is
 * checked (decoded `exp`) BEFORE the user is handed back: an expired or
 * nearly-expired token is refreshed through identity-svc first, and a session
 * whose refresh is terminally rejected is cleared and yields null — the app
 * never boots into a dead session that would silently fail every write.
 * Returns the stored user, or null.
 */
/**
 * One-shot flag (doc 04 secure-persistence-cleared): the last restoreSession
 * found UNREADABLE persisted state (a SecureStore read threw, or the stored
 * user payload failed to parse) — as opposed to nothing persisted. The UI
 * says so once on sign-in ("we reset your saved sign-in"); nothing else is
 * deleted proactively, and the flag clears on read.
 */
let persistenceClearedFlag = false;
export function consumePersistenceCleared(): boolean {
  const v = persistenceClearedFlag;
  persistenceClearedFlag = false;
  return v;
}

export type RestoreIssue = "storage" | "renewing" | "provider" | "unavailable";
export async function restoreSession(onIssue?: (issue: RestoreIssue) => void, isCurrent: () => boolean = () => true): Promise<AuthUser | null> {
  persistenceClearedFlag = false;
  let savedSignInExisted = false;
  try {
    const reads = await Promise.allSettled([
      SecureStore.getItemAsync(TOKEN_KEY),
      SecureStore.getItemAsync(REFRESH_TOKEN_KEY),
      SecureStore.getItemAsync(USER_KEY),
      SecureStore.getItemAsync(AUTH_PROVIDER_KEY),
    ]);
    if (!isCurrent()) return null;
    savedSignInExisted = reads.slice(0, 3).some((read) => read.status === "fulfilled" && read.value != null);
    if (reads.some((read) => read.status === "rejected")) {
      onIssue?.("storage");
      return null; // A locked keychain does not prove the remaining records are corrupt.
    }
    const [tok, refreshTok, userJson, provider] = reads.map((read) => read.status === "fulfilled" ? read.value : null);
    if (!tok || !userJson) {
      if (savedSignInExisted) throw new Error("Incomplete saved session");
      return null;
    }
    const user = JSON.parse(userJson) as AuthUser;
    if (!user || typeof user.userId !== "string" || !user.userId || typeof user.role !== "string" || !user.role) {
      throw new Error("Invalid saved user");
    }
    accessToken = tok;
    refreshToken = refreshTok;
    // Absent/unknown = legacy: sessions persisted before the provider key
    // shipped keep refreshing through /api/auth/refresh unchanged. This is
    // set BEFORE ensureFreshToken so a stale Clerk session re-exchanges
    // instead of presenting a refresh token it never had.
    sessionProvider = provider === "clerk" ? "clerk" : "legacy";
    // "signed-out" here means the refresh was terminally rejected (or the
    // token is dead with nothing to refresh with) and every credential has
    // already been cleared — report no session, fail closed. A transient
    // "stale" keeps the session: the app comes up and retries on first use.
    if (expiresWithin(tok, 0)) {
      if (sessionProvider === "clerk" && !clerkTokenSource && onIssue) {
        onIssue("provider");
        return null;
      }
      onIssue?.("renewing");
    }
    const freshness = await ensureFreshToken();
    if (!isCurrent()) return null;
    if (freshness === "signed-out") return null;
    if (freshness === "stale" && expiresWithin(tok, 0)) {
      onIssue?.("unavailable");
      return null;
    }
    // A renewed provider session may belong to a different person, tenant or
    // seat than the retained display record. Never combine their identities.
    const claims = decodeJwtPayload(accessToken ?? "");
    const subject = claims?.sub;
    const learner = user.role === "learner" && typeof claims?.learnerId === "string" ? claims.learnerId : null;
    if ((typeof subject === "string" && subject !== user.userId && learner !== user.userId) ||
      (typeof claims?.role === "string" && roleFromIdentity(claims.role) !== user.role) ||
      (typeof claims?.tenantId === "string" && user.tenantId && claims.tenantId !== user.tenantId) ||
      (claims?.token_use != null && claims.token_use !== "access")) {
      onIssue?.("storage");
      return null;
    }
    const verifiedRoles = accessToken ? decodeAvailableRoles(accessToken) : [];
    const available = verifiedRoles.length ? [...new Set(verifiedRoles.map(roleFromIdentity))] : [user.role];
    let storedActive: Role | null;
    try {
      storedActive = await SecureStore.getItemAsync(ACTIVE_ROLE_KEY) as Role | null;
    } catch {
      onIssue?.("storage");
      return null;
    }
    if (!isCurrent()) return null;
    activeRole = storedActive && available.includes(storedActive) ? storedActive : user.role;
    return { ...user, userId: learner ?? user.userId, availableRoles: available };
  } catch {
    // A storage exception alone is not evidence that a saved sign-in existed.
    if (savedSignInExisted) {
      await signOut();
      try {
        const remaining = await Promise.all([TOKEN_KEY, REFRESH_TOKEN_KEY, USER_KEY].map((key) => SecureStore.getItemAsync(key)));
        persistenceClearedFlag = remaining.every((value) => value == null);
      } catch { /* A reset cannot be confirmed while storage is unavailable. */ }
    }
    if (!persistenceClearedFlag) onIssue?.("storage");
    return null;
  }
}

/** Which second factor an MFA challenge was issued for. Mirrors identity-svc. */
export type MfaMethod = "email" | "totp" | "webauthn";

export type SignInResult =
  | { ok: true; user: AuthUser }
  /**
   * Correct password, second factor outstanding — NO token was issued yet.
   * The screen must collect a code and call `verifyMfa(mfaToken, code)`;
   * `message` is a fallback for callers that don't render the challenge.
   */
  | { ok: false; mfaPending: true; mfaToken: string; mfaMethod: MfaMethod; status: number; message: string }
  | { ok: false; mfaPending?: false; status: number; message: string; retryAfterSeconds?: number };

/** Exchange email/password for an access token (POST /api/auth/token) and persist the session. */
export async function signIn(email: string, password: string): Promise<SignInResult> {
  let res: Response;
  try {
    res = await fetch(apiUrl("/api/auth/token"), {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json", ...NATIVE_CLIENT_HEADER },
      body: JSON.stringify({ email, password }),
    });
  } catch {
    return { ok: false, status: 0, message: "Network error — check your connection and the API URL." };
  }
  const body = (await res.json().catch(() => null)) as
    | {
        status?: string;
        data?: { userId: string; role: Role; tenantId?: string; accessToken: string; refreshToken?: string };
        mfa?: { mfaToken?: string; mfaMethod?: string };
        error?: { message?: string };
      }
    | null;
  if (body?.status === "mfa_required" && typeof body.mfa?.mfaToken === "string" && body.mfa.mfaToken) {
    // The account needs a second factor; the BFF held back the access token.
    const method: MfaMethod =
      body.mfa.mfaMethod === "totp" || body.mfa.mfaMethod === "webauthn" ? body.mfa.mfaMethod : "email";
    return {
      ok: false,
      mfaPending: true,
      mfaToken: body.mfa.mfaToken,
      mfaMethod: method,
      status: res.status,
      message: "Additional verification is required to sign in.",
    };
  }
  if (!res.ok || !body || body.status !== "success" || !body.data) {
    const message =
      res.status === 503
        ? "Sign-in is unavailable (identity service not configured)."
        : body?.error?.message ?? "Sign-in failed. Check your email and password.";
    return { ok: false, status: res.status, message };
  }
  accessToken = body.data.accessToken;
  // The BFF only includes refreshToken for native-flagged logins; persist it
  // so silent refresh can outlive the 15m access token.
  await storeRefreshToken(body.data.refreshToken);
  await recordSessionProvider("legacy");
  const available = decodeAvailableRoles(body.data.accessToken);
  activeRole = body.data.role; // start acting as the base role
  const profile = await fetchProfileName();
  const user: AuthUser = {
    userId: body.data.userId,
    role: body.data.role,
    tenantId: body.data.tenantId,
    name: profile?.name,
    firstName: profile?.firstName,
    // The credential that just authenticated IS this account's address; the
    // profile read's server-reported value wins when present.
    email: profile?.email ?? email.trim(),
    availableRoles: available.length > 0 ? available : [body.data.role],
  };
  try { await SecureStore.setItemAsync(ACTIVE_ROLE_KEY, body.data.role); } catch { /* memory only */ }
  try {
    await Promise.all([
      SecureStore.setItemAsync(TOKEN_KEY, accessToken),
      SecureStore.setItemAsync(USER_KEY, JSON.stringify(user)),
    ]);
  } catch {
    /* keep the token in memory for this session even if the secure-storage write fails */
  }
  return { ok: true, user };
}

/**
 * Best-effort fetch of the signed-in user's display name from identity-svc
 * (via the BFF). Used to populate `AuthUser.firstName` for personalized
 * greetings; absence is non-fatal — the UI falls back to a generic salutation.
 */
async function fetchProfileName(): Promise<{ name?: string; firstName?: string; email?: string } | null> {
  if (!accessToken) return null;
  try {
    const res = await fetch(apiUrl("/api/bff/identity/api/users/me"), {
      headers: { accept: "application/json", Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) return null;
    const body = (await res.json().catch(() => null)) as { name?: string; email?: string } | null;
    if (!body?.name && !body?.email) return null;
    const first = body.name ? body.name.trim().split(/\s+/)[0] : undefined;
    return { name: body.name, firstName: first || undefined, email: body.email };
  } catch {
    return null;
  }
}

/**
 * Complete an MFA challenge (identity-svc POST /api/auth/verify-mfa via the
 * BFF passthrough — same unauthenticated transport as pin-login/accept-invite).
 * Success yields the REAL access token, which we persist exactly like signIn;
 * until then no token exists on the device (fail closed).
 */
export async function verifyMfa(mfaToken: string, code: string): Promise<SignInResult> {
  let res: Response;
  try {
    res = await fetch(apiUrl("/api/bff/identity/api/auth/verify-mfa"), {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json", ...NATIVE_CLIENT_HEADER },
      body: JSON.stringify({ mfaToken, code }),
    });
  } catch {
    return { ok: false, status: 0, message: "Network error — check your connection." };
  }
  const body = (await res.json().catch(() => null)) as
    | {
        user?: { id: string; email?: string; name?: string; role: string; tenantId?: string };
        accessToken?: string;
        refreshToken?: string;
        error?: string;
        retryAfterSeconds?: number;
        attemptsRemaining?: number;
      }
    | null;
  if (!res.ok || !body?.accessToken || !body.user) {
    const message =
      res.status === 400
        ? typeof body?.attemptsRemaining === "number"
          ? `That code didn't work. ${body.attemptsRemaining} ${body.attemptsRemaining === 1 ? "attempt" : "attempts"} left before a temporary lock.`
          : body?.error ?? "That code didn't work — check it and try again."
        : res.status === 401
          ? "This sign-in attempt expired. Please sign in again."
          : res.status === 429
            ? typeof body?.retryAfterSeconds === "number"
              ? `Too many attempts. Try again in ${Math.max(1, Math.ceil(body.retryAfterSeconds / 60))} min.`
              : "Too many attempts. Your account is temporarily locked — try again later."
            : body?.error ?? "Couldn't verify the code — try again.";
    return { ok: false, status: res.status, message };
  }
  accessToken = body.accessToken;
  await storeRefreshToken(body.refreshToken); // native-only field, see NATIVE_CLIENT_HEADER
  await recordSessionProvider("legacy");
  const available = decodeAvailableRoles(body.accessToken);
  const role = roleFromIdentity(body.user.role);
  activeRole = role;
  const user: AuthUser = {
    userId: body.user.id,
    role,
    tenantId: body.user.tenantId,
    name: body.user.name,
    firstName: body.user.name ? body.user.name.trim().split(/\s+/)[0] : undefined,
    email: body.user.email,
    availableRoles: available.length > 0 ? available : [role],
  };
  try {
    await Promise.all([
      SecureStore.setItemAsync(TOKEN_KEY, accessToken),
      SecureStore.setItemAsync(USER_KEY, JSON.stringify(user)),
      SecureStore.setItemAsync(ACTIVE_ROLE_KEY, role),
    ]);
  } catch {
    /* keep the token in memory for this session even if the secure-storage write fails */
  }
  return { ok: true, user };
}

/**
 * Resend the emailed login OTP for an open challenge (identity-svc
 * POST /api/auth/mfa/resend via the BFF). Email-method challenges only —
 * the service refuses TOTP/WebAuthn resends (downgrade protection), and the
 * screen hides the button for those methods.
 */
export async function resendMfa(mfaToken: string): Promise<{ ok: true } | { ok: false; message: string }> {
  let res: Response;
  try {
    res = await fetch(apiUrl("/api/bff/identity/api/auth/mfa/resend"), {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ mfaToken }),
    });
  } catch {
    return { ok: false, message: "Network error — check your connection." };
  }
  const body = (await res.json().catch(() => null)) as { success?: boolean; error?: string } | null;
  if (!res.ok || !body?.success) {
    const message =
      res.status === 429
        ? "You've reached the resend limit. Please sign in again."
        : res.status === 401
          ? "This sign-in attempt expired. Please sign in again."
          : body?.error ?? "Couldn't send a new code — try again.";
    return { ok: false, message };
  }
  return { ok: true };
}

/** Learner PIN sign-in: verify the kid's PIN (identity-svc /api/auth/pin-login via the BFF) and
 *  persist the learner session token. parentId = the family's parent user id. */
export async function pinLogin(parentId: string, learnerId: string, pin: string): Promise<SignInResult> {
  let res: Response;
  try {
    res = await fetchRetryingLostConnection(apiUrl("/api/bff/identity/api/auth/pin-login"), {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json", ...NATIVE_CLIENT_HEADER },
      body: JSON.stringify({ parentId, learnerId, pin }),
    });
  } catch {
    return { ok: false, status: 0, message: "Network error — check your connection." };
  }
  const body = (await res.json().catch(() => null)) as
    | { user?: { id: string; learnerId?: string; name?: string; tenantId?: string }; accessToken?: string; refreshToken?: string; error?: string; retryAfterSeconds?: number }
    | null;
  if (!res.ok || !body?.accessToken || !body.user) {
    const message =
      res.status === 401 ? "That PIN didn't match — try again."
      : res.status === 429 ? "Too many tries — take a short break, then try again."
      : res.status === 404 ? "No PIN set yet — ask a grown-up to set one up."
      : "Couldn't sign in — try again.";
    const retryAfterSeconds = body?.retryAfterSeconds;
    return { ok: false, status: res.status, message, ...(res.status === 429 && typeof retryAfterSeconds === "number" && Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0 ? {retryAfterSeconds} : {}) };
  }
  accessToken = body.accessToken;
  // Learner tokens live 2h; the refresh token lets the kid's session survive
  // past that without re-entering the PIN (native-only field). A learner
  // session is ALWAYS legacy-provider: the PIN world never routes through the
  // adult identity provider (ADR 0022), and this marker also OVERWRITES a
  // stale adult marker when a signed-in parent hands the device to a learner
  // (LearnerDetail PIN hand-off) — otherwise the learner token would be
  // "renewed" through the parent's identity on the next refresh.
  await storeRefreshToken(body.refreshToken);
  await recordSessionProvider("legacy");
  const user: AuthUser = { userId: body.user.learnerId ?? body.user.id, role: "learner", tenantId: body.user.tenantId };
  try {
    await Promise.all([
      SecureStore.setItemAsync(TOKEN_KEY, accessToken),
      SecureStore.setItemAsync(USER_KEY, JSON.stringify(user)),
    ]);
  } catch {
    /* keep the token in memory for this session */
  }
  return { ok: true, user };
}

export interface InvitePreview {
  email: string;
  name: string | null;
  role: string;
  schoolName: string | null;
  districtName: string | null;
}

/**
 * Machine reason for the invitation gate (DDR-0001, handoff §02.1) — the UI
 * never interprets prose. `unknown` and `invalid` are enumeration-safe
 * (identical copy); the server's 404 `code:"NOT_IDENTITY_INVITE"` only tells
 * the client which SURFACE to draw for a collaboration-system token.
 */
export type InviteReason =
  | "identity_valid"      // recognized identity invite → set-password Welcome
  | "collaboration"       // not an identity token → sign-in required, then acceptance
  | "invalid"             // malformed/unparseable token
  | "unknown"             // 404 — enumeration-safe, identical copy to invalid
  | "expired"             // 410
  | "consumed"            // 409
  | "revoked"             // 403 with revoked marker
  | "rate_limited"        // 429
  | "offline"             // no network
  | "server_error";       // 5xx / unreadable body

export type PreviewResult =
  | { ok: true; reason: "identity_valid"; invite: InvitePreview }
  | { ok: false; reason: InviteReason; status: number; message: string; retryAfterSec?: number };

/** Preview a password-based identity invite (staff or school/NGO-provisioned
 *  guardian) by token — via the BFF, no prior session needed. */
export async function previewInvite(token: string): Promise<PreviewResult> {
  if (!token || token.length < 8) {
    return { ok: false, reason: "invalid", status: 0, message: "" };
  }
  let res: Response;
  try {
    res = await fetch(apiUrl(`/api/bff/identity/api/auth/invite/${encodeURIComponent(token)}`), {
      headers: { accept: "application/json" },
    });
  } catch {
    return { ok: false, reason: "offline", status: 0, message: "" };
  }
  if (res.ok) {
    const body = (await res.json().catch(() => null)) as { invite?: InvitePreview } | null;
    if (body?.invite) return { ok: true, reason: "identity_valid", invite: body.invite };
    return { ok: false, reason: "server_error", status: res.status, message: "" };
  }
  const retryAfterSec = Number(res.headers.get("Retry-After")) || undefined;
  const body = (await res.json().catch(() => null)) as { error?: string; code?: string } | null;
  const reason: InviteReason =
    res.status === 404 ? (body?.code === "NOT_IDENTITY_INVITE" ? "collaboration" : "unknown")
    : res.status === 409 ? "consumed"
    : res.status === 410 ? "expired"
    : res.status === 403 ? "revoked"
    : res.status === 429 ? "rate_limited"
    : res.status >= 500 ? "server_error"
    : "invalid";
  return { ok: false, reason, status: res.status, message: body?.error ?? "", retryAfterSec };
}

/**
 * Ask the server to rotate + resend an invitation (handoff §02.2). A real
 * mutation: it notifies the inviter and rotates the token server-side —
 * enumeration-safe (unknown tokens still answer ok) and rate-limited there.
 */
export async function requestNewInvite(token: string): Promise<boolean> {
  try {
    const res = await fetch(apiUrl("/api/bff/identity/api/auth/invite/request-new"), {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ token }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export type AcceptInviteResult =
  | { ok: true; user: AuthUser; onboarding?: { learnerId: string; next: string; learnerName?: string } }
  | { ok: false; status: number; message: string };

/** Accept a password-based identity invite: creates/activates the account, sets
 *  the password, and establishes the mobile session (mirrors signIn). Returns the
 *  guardian onboarding hand-off when the invite was bound to a learner. */
export async function acceptInviteWithPassword(token: string, password: string): Promise<AcceptInviteResult> {
  let res: Response;
  try {
    res = await fetch(apiUrl("/api/bff/identity/api/auth/accept-invite"), {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json", ...NATIVE_CLIENT_HEADER },
      body: JSON.stringify({ token, password }),
    });
  } catch {
    return { ok: false, status: 0, message: "Network error — check your connection." };
  }
  const body = (await res.json().catch(() => null)) as
    | { ok?: boolean; accessToken?: string; refreshToken?: string; user?: { id: string; email: string; name?: string; role: string; tenantId: string }; onboarding?: { learnerId: string; next: string; learnerName?: string }; error?: string }
    | null;
  if (!res.ok || !body?.accessToken || !body.user) {
    const message =
      res.status === 409 ? "An account already exists for this email. Sign in instead."
      : res.status === 410 ? "This invitation has expired. Ask your administrator to resend it."
      : body?.error ?? "Couldn't accept this invitation.";
    return { ok: false, status: res.status, message };
  }
  accessToken = body.accessToken;
  await storeRefreshToken(body.refreshToken); // native-only field, see NATIVE_CLIENT_HEADER
  await recordSessionProvider("legacy");
  const available = decodeAvailableRoles(body.accessToken);
  const role = body.user.role.toLowerCase() as Role;
  activeRole = role;
  const user: AuthUser = {
    userId: body.user.id,
    role,
    tenantId: body.user.tenantId,
    name: body.user.name,
    firstName: body.user.name ? body.user.name.trim().split(/\s+/)[0] : undefined,
    email: body.user.email,
    availableRoles: available.length > 0 ? available : [role],
  };
  try {
    await Promise.all([
      SecureStore.setItemAsync(TOKEN_KEY, accessToken),
      SecureStore.setItemAsync(USER_KEY, JSON.stringify(user)),
      SecureStore.setItemAsync(ACTIVE_ROLE_KEY, role),
    ]);
  } catch {
    /* keep in memory for this session */
  }
  return { ok: true, user, onboarding: body.onboarding };
}

/** Clear the session tokens (access + refresh) from memory + secure storage.
 *  Also the fail-closed teardown for a terminally rejected refresh — nothing
 *  may survive that could rehydrate a dead session. For a Clerk-established
 *  session this ALSO ends the Clerk session (via the registered callback):
 *  leaving Clerk signed in after an AIVO sign-out would silently re-establish
 *  the session on the next exchange. */
export async function signOut(): Promise<void> {
  clearAvailabilityCache();
  accessToken = null;
  refreshToken = null;
  activeRole = null;
  const wasClerk = sessionProvider === "clerk";
  sessionProvider = null;
  try {
    await Promise.all([
      SecureStore.deleteItemAsync(TOKEN_KEY),
      SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY),
      SecureStore.deleteItemAsync(USER_KEY),
      SecureStore.deleteItemAsync(ACTIVE_ROLE_KEY),
      SecureStore.deleteItemAsync(AUTH_PROVIDER_KEY),
    ]);
  } catch {
    /* ignore */
  }
  if (wasClerk && clerkSignOutCallback) {
    try { await clerkSignOutCallback(); } catch { /* Clerk-side teardown is best-effort */ }
  }
}
