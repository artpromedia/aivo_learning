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

export interface AuthUser {
  userId: string;
  role: Role;
  tenantId?: string;
  /** Best-effort full name from /api/users/me; used for personalized greetings. */
  name?: string;
  /** First token of `name`. Cached so screens render without an extra fetch. */
  firstName?: string;
}

let accessToken: string | null = null;

// Install the provider once at import: every api.* call now carries the Bearer token when signed in.
setAuthHeaderProvider((): AuthHeaders => (accessToken ? { Authorization: `Bearer ${accessToken}` } : {}));

/** The current bearer token if signed in (handy for 401 checks / debugging). */
export function currentToken(): string | null {
  return accessToken;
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
    return JSON.parse(userJson) as AuthUser;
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
  const profile = await fetchProfileName();
  const user: AuthUser = {
    userId: body.data.userId,
    role: body.data.role,
    tenantId: body.data.tenantId,
    name: profile?.name,
    firstName: profile?.firstName,
  };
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
  try {
    await Promise.all([
      SecureStore.deleteItemAsync(TOKEN_KEY),
      SecureStore.deleteItemAsync(USER_KEY),
    ]);
  } catch {
    /* ignore */
  }
}
