/**
 * Mobile auth client.
 *
 * React Native can't use the web app's httpOnly session cookie, so we authenticate via
 * POST /api/auth/token (returns the identity-svc access token), persist it in expo-secure-store,
 * and attach it as `Authorization: Bearer <token>` to every shared-data-layer call through
 * `setAuthHeaderProvider`. The BFF verifies that token for cookieless clients.
 */
import * as SecureStore from "expo-secure-store";
import { apiUrl, setAuthHeaderProvider, type AuthHeaders } from "@/lib/api/wire/base";
import type { Role } from "@mobile/shared";

const TOKEN_KEY = "aivo.accessToken";
const USER_KEY = "aivo.user";
const ACTIVE_ROLE_KEY = "aivo.activeRole";

// The header the unified app sends so the server scopes a multi-role user to the
// role they're currently acting as (ADR 0020). Mirrors @aivo/security
// ACTIVE_ROLE_HEADER — hardcoded here because that package is server-side.
const ACTIVE_ROLE_HEADER = "x-aivo-active-role";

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

/** Decode the unverified `availableRoles` claim from a JWT (no signature check —
 *  the token came from a trusted call; the server re-validates the active role). */
function decodeAvailableRoles(token: string): Role[] {
  try {
    const part = token.split(".")[1];
    if (!part) return [];
    const json = (typeof atob === "function"
      ? atob(part.replace(/-/g, "+").replace(/_/g, "/"))
      : Buffer.from(part, "base64").toString("utf8"));
    const payload = JSON.parse(json) as { availableRoles?: unknown };
    if (!Array.isArray(payload.availableRoles)) return [];
    return payload.availableRoles.filter((r): r is Role => typeof r === "string");
  } catch {
    return [];
  }
}

/** Switch the active role (must be one the token grants). Persisted so it
 *  survives a cold start. Returns false if the role isn't available. */
export async function setActiveRole(role: Role, available: readonly Role[]): Promise<boolean> {
  if (!available.includes(role)) return false;
  activeRole = role;
  try { await SecureStore.setItemAsync(ACTIVE_ROLE_KEY, role); } catch { /* keep in memory */ }
  return true;
}

/** Rehydrate a persisted session on cold start. Returns the stored user, or null. */
export async function restoreSession(): Promise<AuthUser | null> {
  try {
    const [tok, userJson] = await Promise.all([
      SecureStore.getItemAsync(TOKEN_KEY),
      SecureStore.getItemAsync(USER_KEY),
    ]);
    if (!tok || !userJson) return null;
    accessToken = tok;
    const user = JSON.parse(userJson) as AuthUser;
    const available = user.availableRoles ?? [user.role];
    const storedActive = (await SecureStore.getItemAsync(ACTIVE_ROLE_KEY)) as Role | null;
    activeRole = storedActive && available.includes(storedActive) ? storedActive : user.role;
    return user;
  } catch {
    return null;
  }
}

export type SignInResult =
  | { ok: true; user: AuthUser }
  | { ok: false; status: number; message: string };

/** Exchange email/password for an access token (POST /api/auth/token) and persist the session. */
export async function signIn(email: string, password: string): Promise<SignInResult> {
  let res: Response;
  try {
    res = await fetch(apiUrl("/api/auth/token"), {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ email, password }),
    });
  } catch {
    return { ok: false, status: 0, message: "Network error — check your connection and the API URL." };
  }
  const body = (await res.json().catch(() => null)) as
    | { status?: string; data?: { userId: string; role: Role; tenantId?: string; accessToken: string }; error?: { message?: string } }
    | null;
  if (!res.ok || !body || body.status !== "success" || !body.data) {
    const message =
      res.status === 503
        ? "Sign-in isn't available yet (identity service not configured)."
        : body?.error?.message ?? "Sign-in failed. Check your email and password.";
    return { ok: false, status: res.status, message };
  }
  accessToken = body.data.accessToken;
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

/** Learner PIN sign-in: verify the kid's PIN (identity-svc /api/auth/pin-login via the BFF) and
 *  persist the learner session token. parentId = the family's parent user id. */
export async function pinLogin(parentId: string, learnerId: string, pin: string): Promise<SignInResult> {
  let res: Response;
  try {
    res = await fetch(apiUrl("/api/bff/identity/api/auth/pin-login"), {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ parentId, learnerId, pin }),
    });
  } catch {
    return { ok: false, status: 0, message: "Network error — check your connection." };
  }
  const body = (await res.json().catch(() => null)) as
    | { user?: { id: string; learnerId?: string; name?: string; tenantId?: string }; accessToken?: string; error?: string }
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

/** Clear the session token from memory + secure storage. */
export async function signOut(): Promise<void> {
  accessToken = null;
  activeRole = null;
  try {
    await Promise.all([
      SecureStore.deleteItemAsync(TOKEN_KEY),
      SecureStore.deleteItemAsync(USER_KEY),
      SecureStore.deleteItemAsync(ACTIVE_ROLE_KEY),
    ]);
  } catch {
    /* ignore */
  }
}
