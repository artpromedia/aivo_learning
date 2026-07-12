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
 */
import * as SecureStore from "expo-secure-store";
import { apiUrl, setAuthHeaderProvider, type AuthHeaders } from "@/lib/api/wire/base";
import type { Role } from "@mobile/shared";
import { availableRolesFromToken, decodeJwtPayload } from "@mobile/jwt";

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

// Install the provider once at import: every api.* call carries the Bearer token
// when signed in, plus the active-role hint when the user has switched role.
setAuthHeaderProvider((): AuthHeaders => {
  if (!accessToken) return {};
  return activeRole
    ? { Authorization: `Bearer ${accessToken}`, [ACTIVE_ROLE_HEADER]: activeRole }
    : { Authorization: `Bearer ${accessToken}` };
});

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
    res = await fetch(apiUrl("/api/bff/identity/api/auth/refresh"), {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json", ...NATIVE_CLIENT_HEADER },
      body: JSON.stringify({ refreshToken: token }),
    });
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

/**
 * Swap a (nearly) expired access token for a fresh one. Concurrent calls share
 * one in-flight request (single-flight). Returns true only when a new access
 * token was installed. Fail closed: a 401/403 from the server clears the whole
 * session before returning false; a network error returns false WITHOUT
 * clearing anything (transient — the session must survive for retry).
 */
export async function refreshAccessToken(): Promise<boolean> {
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
  const outcome = await runRefresh();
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
export async function restoreSession(): Promise<AuthUser | null> {
  try {
    const [tok, refreshTok, userJson] = await Promise.all([
      SecureStore.getItemAsync(TOKEN_KEY),
      SecureStore.getItemAsync(REFRESH_TOKEN_KEY),
      SecureStore.getItemAsync(USER_KEY),
    ]);
    if (!tok || !userJson) return null;
    accessToken = tok;
    refreshToken = refreshTok;
    // "signed-out" here means the refresh was terminally rejected (or the
    // token is dead with nothing to refresh with) and every credential has
    // already been cleared — report no session, fail closed. A transient
    // "stale" keeps the session: the app comes up and retries on first use.
    if ((await ensureFreshToken()) === "signed-out") return null;
    const user = JSON.parse(userJson) as AuthUser;
    const available = user.availableRoles ?? [user.role];
    const storedActive = (await SecureStore.getItemAsync(ACTIVE_ROLE_KEY)) as Role | null;
    activeRole = storedActive && available.includes(storedActive) ? storedActive : user.role;
    return user;
  } catch {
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
  | { ok: false; mfaPending?: false; status: number; message: string };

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
        ? "Sign-in isn't available yet (identity service not configured)."
        : body?.error?.message ?? "Sign-in failed. Check your email and password.";
    return { ok: false, status: res.status, message };
  }
  accessToken = body.data.accessToken;
  // The BFF only includes refreshToken for native-flagged logins; persist it
  // so silent refresh can outlive the 15m access token.
  await storeRefreshToken(body.data.refreshToken);
  const available = decodeAvailableRoles(body.data.accessToken);
  activeRole = body.data.role; // start acting as the base role
  const profile = await fetchProfileName();
  const user: AuthUser = {
    userId: body.data.userId,
    role: body.data.role,
    tenantId: body.data.tenantId,
    name: profile?.name,
    firstName: profile?.firstName,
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
async function fetchProfileName(): Promise<{ name?: string; firstName?: string } | null> {
  if (!accessToken) return null;
  try {
    const res = await fetch(apiUrl("/api/bff/identity/api/users/me"), {
      headers: { accept: "application/json", Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) return null;
    const body = (await res.json().catch(() => null)) as { name?: string } | null;
    if (!body?.name) return null;
    const first = body.name.trim().split(/\s+/)[0];
    return { name: body.name, firstName: first || undefined };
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
  const available = decodeAvailableRoles(body.accessToken);
  const role = roleFromIdentity(body.user.role);
  activeRole = role;
  const user: AuthUser = {
    userId: body.user.id,
    role,
    tenantId: body.user.tenantId,
    name: body.user.name,
    firstName: body.user.name ? body.user.name.trim().split(/\s+/)[0] : undefined,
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
    res = await fetch(apiUrl("/api/bff/identity/api/auth/pin-login"), {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json", ...NATIVE_CLIENT_HEADER },
      body: JSON.stringify({ parentId, learnerId, pin }),
    });
  } catch {
    return { ok: false, status: 0, message: "Network error — check your connection." };
  }
  const body = (await res.json().catch(() => null)) as
    | { user?: { id: string; learnerId?: string; name?: string; tenantId?: string }; accessToken?: string; refreshToken?: string; error?: string }
    | null;
  if (!res.ok || !body?.accessToken || !body.user) {
    const message =
      res.status === 401 ? "That PIN didn't match — try again."
      : res.status === 429 ? "Too many tries — take a short break, then try again."
      : res.status === 404 ? "No PIN set yet — ask a grown-up to set one up."
      : "Couldn't sign in — try again.";
    return { ok: false, status: res.status, message };
  }
  accessToken = body.accessToken;
  // Learner tokens live 2h; the refresh token lets the kid's session survive
  // past that without re-entering the PIN (native-only field).
  await storeRefreshToken(body.refreshToken);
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
export type PreviewResult = { ok: true; invite: InvitePreview } | { ok: false; status: number; message: string };

/** Preview a password-based identity invite (staff or school/NGO-provisioned
 *  guardian) by token — via the BFF, no prior session needed. */
export async function previewInvite(token: string): Promise<PreviewResult> {
  let res: Response;
  try {
    res = await fetch(apiUrl(`/api/bff/identity/api/auth/invite/${encodeURIComponent(token)}`), {
      headers: { accept: "application/json" },
    });
  } catch {
    return { ok: false, status: 0, message: "Network error — check your connection." };
  }
  const body = (await res.json().catch(() => null)) as { invite?: InvitePreview; error?: string } | null;
  if (!res.ok || !body?.invite) {
    return { ok: false, status: res.status, message: body?.error ?? "This invitation link is invalid." };
  }
  return { ok: true, invite: body.invite };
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
  const available = decodeAvailableRoles(body.accessToken);
  const role = body.user.role.toLowerCase() as Role;
  activeRole = role;
  const user: AuthUser = {
    userId: body.user.id,
    role,
    tenantId: body.user.tenantId,
    name: body.user.name,
    firstName: body.user.name ? body.user.name.trim().split(/\s+/)[0] : undefined,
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
 *  may survive that could rehydrate a dead session. */
export async function signOut(): Promise<void> {
  accessToken = null;
  refreshToken = null;
  activeRole = null;
  try {
    await Promise.all([
      SecureStore.deleteItemAsync(TOKEN_KEY),
      SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY),
      SecureStore.deleteItemAsync(USER_KEY),
      SecureStore.deleteItemAsync(ACTIVE_ROLE_KEY),
    ]);
  } catch {
    /* ignore */
  }
}
