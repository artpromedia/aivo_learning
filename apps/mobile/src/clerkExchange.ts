/**
 * Clerk → AIVO session exchange — pure core (ADR 0022, phase 7).
 *
 * Everything here is dependency-injected (fetch + key-value store) so the
 * outcome mapping, retry-once, persistence and single-flight behavior are
 * node-testable without the React Native runtime; `src/auth.ts` instantiates
 * it with the real `fetch` + expo-secure-store and owns the in-memory session
 * mirrors on top.
 *
 * Contract (identity-svc POST /api/auth/clerk/exchange via the web BFF
 * passthrough):
 *   - The CLERK session token travels as `Authorization: Bearer …`; the AIVO
 *     access token comes back in the body. The AIVO UUID stays the `sub` of
 *     AIVO JWTs — nothing client-side ever asserts role/tenant; the server's
 *     response is the only source for both.
 *   - NO refresh token exists for Clerk-established sessions: the Clerk
 *     session is the durable credential and "refresh" = re-exchange. Any
 *     legacy `aivo.refreshToken` left on the device is deleted on success so
 *     a stale legacy credential can never resurrect a signed-out session.
 *   - 401 means the Clerk token expired mid-flight: refresh it ONCE through
 *     the injected source (skip-cache) and retry ONCE. A second 401 is
 *     terminal — the Clerk session itself is dead.
 */

// ---------------------------------------------------------------------------
// Storage contract
// ---------------------------------------------------------------------------

/** SecureStore-shaped async KV surface (memory-backed in tests). */
export interface ClerkKeyValueStore {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  deleteItem(key: string): Promise<void>;
}

/**
 * The SecureStore keys a Clerk exchange touches. `accessToken`/`refreshToken`/
 * `user`/`activeRole` are the EXISTING session keys `src/auth.ts` owns (the
 * literals must stay in lockstep — the clerk-auth contract test pins both
 * files); `authProvider` is new: it records HOW the current session was
 * established ("legacy" | "clerk") so ensureFreshToken knows whether to POST
 * /api/auth/refresh or to re-exchange a Clerk token.
 */
export const AUTH_STORAGE_KEYS = {
  accessToken: "aivo.accessToken",
  refreshToken: "aivo.refreshToken",
  user: "aivo.user",
  activeRole: "aivo.activeRole",
  authProvider: "aivo.authProvider",
} as const;

// ---------------------------------------------------------------------------
// Token source + outcome model
// ---------------------------------------------------------------------------

/**
 * Supplies the CURRENT Clerk session token. Registered by the React layer
 * (ClerkSessionBridge → useAuth().getToken). `forceRefresh` maps to Clerk's
 * skipCache — used exactly once, for the 401 retry.
 */
export type ClerkTokenSource = (opts?: { forceRefresh?: boolean }) => Promise<string | null>;

/** The 403 reasons identity-svc can refuse an exchange with (HTTP contract). */
export type ClerkTerminalReason =
  | "unauthorized"
  | "mfa_required"
  | "account_deactivated"
  | "tenant_suspended"
  | "tenant_legacy_only"
  | "signup_disabled"
  // Platform-plane identity: the control plane is desktop-only — copy must
  // direct the operator there, never deep-link it from mobile (WS-R1).
  | "platform_surface_required"
  | "account_unavailable"
  | "forbidden";

/** The user projection persisted under `aivo.user` — the same shape the rest
 *  of the app reads (`AuthUser` in src/auth.ts), with `role` widened to string
 *  here so this module stays free of React-Native-coupled imports. */
export interface StoredClerkUser {
  userId: string;
  role: string;
  tenantId?: string;
  name?: string;
  firstName?: string;
  availableRoles?: string[];
}

export type ClerkExchangeOutcome =
  /** Session established: token + user persisted, refresh token deleted. */
  | {
      status: "ok";
      accessToken: string;
      user: StoredClerkUser;
      /** identity-svc says this account should enter parent onboarding. */
      parentOnboarding: boolean;
      isNewUser: boolean;
      resolution: string | null;

    }
  | { status: "password-required" }
  /** The token source produced nothing — there is no Clerk session to exchange. */
  | { status: "no-clerk-session" }
  /** The server REFUSED the identity (401 twice / 403). Never retried. */
  | { status: "terminal"; reason: ClerkTerminalReason }
  /** 409 identity_review: ambiguous account match held for manual review. */
  | { status: "collision" }
  /** 429 — back off, alternate methods stay available. */
  | { status: "rate-limited" }
  /** Network error / 5xx / malformed body — NOT a verdict on the session. */
  | { status: "transient" };

// ---------------------------------------------------------------------------
// Role mapping
// ---------------------------------------------------------------------------

/**
 * identity-svc roles are UPPERCASE; the app's Role union is lowercase. Sponsor
 * -org admins (NGO/foundation) act as district admins — the same mapping
 * `roleFromIdentity` applies in src/auth.ts and web's mapIdentityRole.
 */
export function mapIdentityRoleToMobile(raw: string): string {
  const upper = (raw || "").toUpperCase();
  if (upper === "NONPROFIT_ADMIN" || upper === "FOUNDATION_ADMIN") return "district_admin";
  return upper.toLowerCase();
}

function mapAvailableRoles(base: string, raw: unknown): string[] {
  const mapped: string[] = [base];
  if (Array.isArray(raw)) {
    for (const r of raw) {
      if (typeof r !== "string" || !r) continue;
      const m = mapIdentityRoleToMobile(r);
      if (!mapped.includes(m)) mapped.push(m);
    }
  }
  return mapped;
}

// ---------------------------------------------------------------------------
// Exchange client
// ---------------------------------------------------------------------------

interface ExchangeResponseBody {
  accessToken?: string;
  error?: string;
  user?: {
    id?: string;
    email?: string;
    name?: string;
    role?: string;
    tenantId?: string;
  };
  availableRoles?: unknown;
  onboarding?: {
    state?: string;
    isNewUser?: boolean;
    resolution?: string;
    requiredActions?: string[];
  };
}

export interface ClerkExchangeOptions {
  plan?: string;
  intent?: "sign_in" | "family_signup";
}

export interface ClerkExchangeClient {
  /**
   * Exchange the current Clerk session for an AIVO session. SINGLE-FLIGHT:
   * concurrent callers (a screen's exchange, the AppState 'active' hook, and
   * restoreSession can all fire together) share ONE in-flight request — the
   * first caller's token source and plan win.
   */
  exchange(getClerkToken: ClerkTokenSource, opts?: ClerkExchangeOptions): Promise<ClerkExchangeOutcome>;
  /** Test hook: drop the in-flight guard. */
  _resetInFlight(): void;
}

/**
 * Injected transport, declared over the ONE call shape this client uses (a URL
 * string plus an init) instead of `typeof fetch`.
 *
 * The ambient `fetch` is overload-merged from the React Native and DOM lib
 * declarations, and the two disagree on whether `URL` is an acceptable input.
 * Anything derived from that shape — `Parameters<typeof fetch>` above all —
 * silently resolves to whichever overload happens to be declared last, so a
 * dependency bump that reorders them breaks the build with an error that
 * points at the call site rather than the cause. A contract we own does not
 * move when the lib declarations do.
 */
export type ExchangeFetch = (input: string, init?: RequestInit) => Promise<Response>;

export function createClerkExchangeClient(deps: {
  /** Injectable for tests; auth.ts passes the global fetch. */
  fetchFn: ExchangeFetch;
  store: ClerkKeyValueStore;
  /** Thunk so the API base URL is read per-request, not at import time. */
  exchangeUrl: () => string;
}): ClerkExchangeClient {
  const { fetchFn, store, exchangeUrl } = deps;

  async function attempt(clerkToken: string, opts?: ClerkExchangeOptions): Promise<Response> {
    return fetchFn(exchangeUrl(), {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
        // The raw Clerk token travels ONLY in this header — never logged,
        // never persisted, never echoed into an error message.
        Authorization: `Bearer ${clerkToken}`,
        // Cookieless-native marker (same convention as every legacy auth
        // exchange) so the BFF treats us as a token-in-body client.
        "x-aivo-client": "native",
      },
      body: JSON.stringify(opts ?? {}),
    });
  }

  async function persistSuccess(accessToken: string, user: StoredClerkUser): Promise<void> {
    try {
      await Promise.all([
        store.setItem(AUTH_STORAGE_KEYS.accessToken, accessToken),
        store.setItem(AUTH_STORAGE_KEYS.user, JSON.stringify(user)),
        store.setItem(AUTH_STORAGE_KEYS.activeRole, user.role),
        store.setItem(AUTH_STORAGE_KEYS.authProvider, "clerk"),
        // Clerk sessions have NO refresh token; a leftover legacy one must not
        // survive where it could rehydrate a session Clerk no longer backs.
        store.deleteItem(AUTH_STORAGE_KEYS.refreshToken),
      ]);
    } catch {
      /* storage unavailable — the caller keeps the session in memory */
    }
  }

  async function doExchange(
    getClerkToken: ClerkTokenSource,
    opts?: ClerkExchangeOptions,
  ): Promise<ClerkExchangeOutcome> {
    let clerkToken: string | null;
    try {
      clerkToken = await getClerkToken();
    } catch {
      clerkToken = null;
    }
    if (!clerkToken) return { status: "no-clerk-session" };

    let res: Response;
    try {
      res = await attempt(clerkToken, opts);
    } catch {
      // Offline / DNS / timeout: transient by definition — the Clerk session
      // AND any existing AIVO session must survive for retry.
      return { status: "transient" };
    }

    if (res.status === 401) {
      // The Clerk token likely expired in flight (60s cache). Refresh it once
      // — skip-cache — and retry ONCE. No loop: a second 401 is a verdict.
      let fresh: string | null;
      try {
        fresh = await getClerkToken({ forceRefresh: true });
      } catch {
        fresh = null;
      }
      if (!fresh) return { status: "no-clerk-session" };
      try {
        res = await attempt(fresh, opts);
      } catch {
        return { status: "transient" };
      }
      if (res.status === 401) return { status: "terminal", reason: "unauthorized" };
    }

    const body = (await res.json().catch(() => null)) as ExchangeResponseBody | null;

    if (res.status === 403) {
      const reason = body?.error;
      const known: ClerkTerminalReason[] = [
        "mfa_required",
        "account_deactivated",
        "tenant_suspended",
        "tenant_legacy_only",
        "signup_disabled",
        "platform_surface_required",
        "account_unavailable",
      ];
      return {
        status: "terminal",
        reason: known.includes(reason as ClerkTerminalReason) ? (reason as ClerkTerminalReason) : "forbidden",
      };
    }
    if (res.status === 409) return { status: "collision" };
    if (res.status === 429) return { status: "rate-limited" };
    if (!res.ok) {
      // 5xx from identity-svc, 502/503 from the BFF, unknown 4xx: server-side
      // trouble, not a session verdict — keep everything for retry.
      return { status: "transient" };
    }

    const rawUser = body?.user;
    if (
      typeof body?.accessToken !== "string" ||
      !body.accessToken ||
      typeof rawUser?.id !== "string" ||
      !rawUser.id ||
      typeof rawUser.role !== "string" ||
      !rawUser.role
    ) {
      // A 200 without the contract shape is a broken proxy, not a session.
      return { status: "transient" };
    }

    if (opts?.intent && body.onboarding?.requiredActions?.includes("set_migrated_password")) return { status: "password-required" };
    const role = mapIdentityRoleToMobile(rawUser.role);
    const name = typeof rawUser.name === "string" && rawUser.name.trim() ? rawUser.name.trim() : undefined;
    const user: StoredClerkUser = {
      userId: rawUser.id,
      role,
      ...(typeof rawUser.tenantId === "string" && rawUser.tenantId ? { tenantId: rawUser.tenantId } : {}),
      ...(name ? { name, firstName: name.split(/\s+/)[0] } : {}),
      availableRoles: mapAvailableRoles(role, body.availableRoles),
    };
    await persistSuccess(body.accessToken, user);
    return {
      status: "ok",
      accessToken: body.accessToken,
      user,
      parentOnboarding: body.onboarding?.state === "parent_onboarding",
      isNewUser: body.onboarding?.isNewUser === true,
      resolution: typeof body.onboarding?.resolution === "string" ? body.onboarding.resolution : null,
    };
  }

  // SINGLE-FLIGHT guard — the clerk twin of auth.ts's refreshInFlight.
  let exchangeInFlight: Promise<ClerkExchangeOutcome> | null = null;

  return {
    exchange(getClerkToken, opts) {
      if (!exchangeInFlight) {
        exchangeInFlight = doExchange(getClerkToken, opts).finally(() => {
          exchangeInFlight = null;
        });
      }
      return exchangeInFlight;
    },
    _resetInFlight() {
      exchangeInFlight = null;
    },
  };
}

// ---------------------------------------------------------------------------
// Identity-review intake (design contract spec/08, screen N1)
// ---------------------------------------------------------------------------

/**
 * Request a manual access review for the CURRENT Clerk identity — the one-tap
 * intake behind the exchange's 409 identity_review collision. Same transport
 * discipline as the exchange above: the Clerk token travels ONLY as the
 * Bearer header (never logged, never echoed), the native marker rides along,
 * and a 401 refreshes the token once (skip-cache) and retries once. The Clerk
 * session is KEPT throughout — requesting a review never signs anyone out.
 *
 * Returns the IR-XXXX-XXXX reference identity-svc answers with (shown for
 * support calls), or null on ANY failure — the caller keeps the button so the
 * request can be retried (web parity: IdentityReview.tsx#requestReview).
 */
export async function requestIdentityReview(
  getClerkToken: ClerkTokenSource,
  surface: string,
  deps: { fetchFn: ExchangeFetch; reviewUrl: () => string },
): Promise<string | null> {
  const attempt = async (token: string): Promise<Response | null> => {
    try {
      return await deps.fetchFn(deps.reviewUrl(), {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "application/json",
          Authorization: `Bearer ${token}`,
          "x-aivo-client": "native",
        },
        body: JSON.stringify({ surface }),
      });
    } catch {
      return null;
    }
  };

  let token: string | null;
  try {
    token = await getClerkToken();
  } catch {
    token = null;
  }
  if (!token) return null;

  let res = await attempt(token);
  if (res?.status === 401) {
    let fresh: string | null;
    try {
      fresh = await getClerkToken({ forceRefresh: true });
    } catch {
      fresh = null;
    }
    if (!fresh) return null;
    res = await attempt(fresh);
  }
  if (!res || !res.ok) return null;

  const body = (await res.json().catch(() => null)) as { reference?: string } | null;
  return typeof body?.reference === "string" && body.reference ? body.reference : null;
}
