/**
 * identity-svc login client (M4 auth). Pure + injectable fetch so it unit-tests without a network.
 * Exchanges email/password for the real identity-svc access token + tenant UUID, which the session
 * then carries and the BFF forwards. This is what resolves the session → tenant-UUID gap: the token
 * identity-svc mints already carries the services' UUID `tenant_id`.
 */
import { isPlatformRole } from "@aivo/security/platform";
import type { Role } from "@/lib/contracts/types";
import { clientIpFromHeaders } from "@/lib/client-ip";

/** identity-svc roles are UPPERCASE; map to the frontend's lowercase Role union. */
const ROLE_MAP: Record<string, Role> = {
  PARENT: "parent",
  CAREGIVER: "caregiver",
  TEACHER: "teacher",
  THERAPIST: "therapist",
  COUNSELOR: "counselor",
  PARAPROFESSIONAL: "paraprofessional",
  CASE_MANAGER: "case_manager",
  LEARNER: "learner",
  PLATFORM_ADMIN: "platform_admin",
  DISTRICT_ADMIN: "district_admin",
  SCHOOL_ADMIN: "school_admin",
  SPED_LEAD: "sped_lead",
  NONPROFIT_ADMIN: "district_admin",
  FOUNDATION_ADMIN: "district_admin",
  COMMUNITY_FACILITATOR: "community_facilitator",
};

/**
 * Prompt J2.2: Unknown roles fail closed with a clear explanation and NEVER
 * silently default to `"parent"`.
 */
export function mapIdentityRole(role: string): Role {
  const mapped = ROLE_MAP[role];
  if (!mapped) {
    throw new Error(
      `Your account role ("${role || "unknown"}") is not enabled for this workspace. Contact your school or district administrator.`,
    );
  }
  return mapped;
}

/**
 * Strict variant returning null for unrecognized roles so login/MFA/token
 * handlers can return a clean 403 error message without throwing.
 */
export function mapIdentityRoleStrict(role: string): Role | null {
  return ROLE_MAP[role] ?? null;
}

export interface IdentityLoginOk {
  ok: true;
  userId: string;
  role: Role;
  /** Raw identity-svc role (UPPERCASE) before web mapping — see IdentityMfaVerifyOk.rawRole. */
  rawRole?: string;
  tenantId: string;
  accessToken: string;
  /** From the login response's `user` object — carried into the session so the
   *  UI greets people by name instead of falling back to their email. */
  name?: string;
  /**
   * Effective permissions decoded from the access-token claims. identity-svc
   * mints every token with `permissions: permissionsForCurrentRole(role)`; we
   * extract them here so the session cookie can carry them without forcing
   * every request handler to decode the JWT (ADMIN-RBAC-002).
   */
  permissions?: readonly string[];
  /** School-scope claims (Round 3): primary pin + durable assignment set. */
  schoolId?: string;
  availableSchoolIds?: readonly string[];
  /**
   * Raw refresh token — ONLY present when the login was forwarded with
   * `x-aivo-client: native` (see the mobile token route). identity-svc keeps
   * web sessions cookie-only, but a cookieless native app needs the token in
   * the body to drive silent refresh (POST /api/auth/refresh with a
   * `{ refreshToken }` body). Web login paths never pass the header, never
   * see this field, and never expose the token to browser JS.
   */
  refreshToken?: string;
}
export interface IdentityLoginErr {
  ok: false;
  /** Discriminator vs. IdentityLoginMfaPending — plain failures never carry a challenge. */
  mfaPending?: false;
  status: number;
  error: string;
  /** Structured refusal code when identity-svc authenticated a role not yet enabled on web (D15 S1). */
  code?: "role_not_enabled";
  /** Raw UPPERCASE identity-svc role when `code === "role_not_enabled"`. */
  rawRole?: string;
  /**
   * Tenant display name accompanying 403 `clerk_required` ONLY — disclosed
   * by identity-svc strictly AFTER a successful credential check (spec/05:
   * naming the tenant then reveals nothing the caller hasn't proven).
   */
  org?: string;
  /**
   * Control-plane door accompanying 403 `platform_surface_required` ONLY —
   * the typed wrong-surface contract every customer door answers with for a
   * credential-verified platform identity (red-team round 3). Web ignores it
   * (it renders /platform-handoff); the mobile token route relays it.
   */
  next?: string;
  /**
   * Cooldown accompanying a 429 ONLY (identity-svc's auth abuse guard sends
   * `Retry-After` and `retryAfterSeconds`). The BFF routes relay it as
   * `Retry-After` so a client waits the exact window instead of backing off
   * blind (the staging fixture controller spent whole 90 s budgets guessing).
   */
  retryAfterSeconds?: number;
}
/**
 * The account requires a second factor. NOT an error and NOT a session: the
 * caller must complete `verifyMfa` with this challenge token before any
 * session may be written (fail closed — no accessToken exists yet).
 */
export interface IdentityLoginMfaPending {
  ok: false;
  mfaPending: true;
  /** Short-lived (15m) challenge JWT minted by identity-svc; pass to verifyMfa / resendMfaCode. */
  mfaToken: string;
  /** Which factor the challenge was issued for ("email" OTP is resendable; "totp"/"webauthn" are not). */
  mfaMethod: IdentityMfaMethod;
}
export type IdentityLoginResult = IdentityLoginOk | IdentityLoginMfaPending | IdentityLoginErr;

/** Mirrors identity-svc services/mfa-initiate.ts MfaMethod. */
export type IdentityMfaMethod = "email" | "totp" | "webauthn";

/** identity-svc always names one of the three factors; default the (never-observed) absent case to email, the baseline factor. */
function normalizeMfaMethod(raw: unknown): IdentityMfaMethod {
  return raw === "totp" || raw === "webauthn" ? raw : "email";
}

/**
 * Which identity surface to hit.
 *
 * identity-svc strictly partitions login endpoints by audience: family/learner
 * roles use `/api/auth/login`, internal staff (PLATFORM_ADMIN, SALES, SUPPORT,
 * …) MUST use `/api/auth/admin-login`, and DISTRICT_ADMIN MUST use
 * `/api/auth/district-login`. A platform identity posting to a customer
 * surface gets the typed 403 platform_surface_required contract — even when
 * the request originates from admin.aivolearning.com — so the web app picks
 * the endpoint up front based on the requested role.
 */
export type LoginSurface = "public" | "admin" | "district";

const LOGIN_PATH_BY_SURFACE: Record<LoginSurface, string> = {
  public: "/api/auth/login",
  admin: "/api/auth/admin-login",
  district: "/api/auth/district-login",
};

/** A cooldown in whole seconds from a 429's `Retry-After` header (delta-seconds) or body, or null when neither is usable. */
function retryAfterSecondsFrom(header: string | null, bodySeconds: unknown): number | null {
  const fromHeader = header && /^\d+$/.test(header.trim()) ? Number(header.trim()) : NaN;
  const fromBody = typeof bodySeconds === "number" && Number.isFinite(bodySeconds) ? Math.ceil(bodySeconds) : NaN;
  const seconds = Number.isFinite(fromHeader) ? fromHeader : fromBody;
  return Number.isFinite(seconds) && seconds > 0 ? seconds : null;
}

export async function loginWithIdentity(
  baseUrl: string,
  email: string,
  password: string,
  fetchImpl: typeof fetch = fetch,
  surface: LoginSurface = "public",
  // Extra headers forwarded verbatim to identity-svc (same pattern as
  // webauthnLoginOptions). The mobile token route passes
  // `x-aivo-client: native` here so identity-svc includes the refresh token
  // in the JSON body; web login routes omit it and behave exactly as before.
  forwardHeaders: Record<string, string> = {},
): Promise<IdentityLoginResult> {
  const path = LOGIN_PATH_BY_SURFACE[surface] ?? LOGIN_PATH_BY_SURFACE.public;
  let res: Response;
  try {
    res = await fetchImpl(`${baseUrl.replace(/\/+$/, "")}${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", ...forwardHeaders },
      body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
    });
  } catch {
    return { ok: false, status: 502, error: "identity-svc unreachable" };
  }
  const body = (await res.json().catch(() => null)) as
    | {
        user?: { id: string; name?: string | null; role: string; tenantId: string };
        accessToken?: string;
        refreshToken?: string;
        error?: string;
        org?: string;
        next?: string;
        mfaPending?: boolean;
        mfaToken?: string;
        mfaMethod?: string;
        retryAfterSeconds?: number;
      }
    | null;
  if (!res.ok || !body) {
    const retryAfter = res.status === 429 ? retryAfterSecondsFrom(res.headers.get("retry-after"), body?.retryAfterSeconds) : null;
    return {
      ok: false,
      status: res.status,
      error: body?.error ?? "Login failed",
      ...(typeof body?.org === "string" ? { org: body.org } : {}),
      // Only the platform_surface_required contract carries a door, and only
      // an absolute https one is ever relayed onward (mirrors the Clerk bridge).
      ...(body?.error === "platform_surface_required" &&
      typeof body?.next === "string" &&
      /^https:\/\//.test(body.next)
        ? { next: body.next }
        : {}),
      ...(retryAfter !== null ? { retryAfterSeconds: retryAfter } : {}),
    };
  }
  if (body.mfaPending) {
    // Credentials were correct but a second factor stands between us and a
    // session. Surface the challenge instead of a dead error; a malformed
    // challenge (no token) still fails closed.
    if (typeof body.mfaToken !== "string" || !body.mfaToken) {
      return { ok: false, status: 502, error: "identity-svc returned an unexpected response" };
    }
    return {
      ok: false,
      mfaPending: true,
      mfaToken: body.mfaToken,
      mfaMethod: normalizeMfaMethod(body.mfaMethod),
    };
  }
  if (!body.user || !body.accessToken) {
    return { ok: false, status: 502, error: "identity-svc returned an unexpected response" };
  }
  const mappedRole = mapIdentityRoleStrict(body.user.role);
  if (!mappedRole) {
    return {
      ok: false,
      status: 403,
      error: "role_not_enabled",
      code: "role_not_enabled",
      rawRole: body.user.role || "UNKNOWN",
    };
  }
  const permissions = extractTokenPermissions(body.accessToken);
  const schoolScope = extractSchoolScopeClaims(body.accessToken);
  return {
    ok: true,
    userId: body.user.id,
    role: mappedRole,
    rawRole: body.user.role,
    tenantId: body.user.tenantId,
    accessToken: body.accessToken,
    ...(body.user.name ? { name: body.user.name } : {}),
    ...(permissions != null ? { permissions } : {}),
    ...schoolScope,
    // Only ever present for native-flagged logins (see forwardHeaders above);
    // identity-svc omits it entirely for cookie-based web logins.
    ...(typeof body.refreshToken === "string" && body.refreshToken
      ? { refreshToken: body.refreshToken }
      : {}),
  };
}

/**
 * The signed-in user's identity profile (GET /api/users/me). Used to resolve a
 * display name for sessions minted before login carried `name` — so the UI can
 * heal legacy sessions instead of greeting people with their email address.
 */
export async function fetchIdentityMe(
  baseUrl: string,
  accessToken: string,
  fetchImpl: typeof fetch = fetch,
): Promise<{ id: string; email: string | null; name: string | null } | null> {
  let res: Response;
  try {
    res = await fetchImpl(`${baseUrl.replace(/\/+$/, "")}/api/users/me`, {
      headers: { authorization: `Bearer ${accessToken}` },
    });
  } catch {
    return null;
  }
  if (!res.ok) return null;
  const body = (await res.json().catch(() => null)) as {
    id?: string;
    email?: string | null;
    name?: string | null;
  } | null;
  if (!body || typeof body.id !== "string") return null;
  return { id: body.id, email: body.email ?? null, name: body.name ?? null };
}

// ── MFA challenge completion (login step 2) ─────────────────────────────────

export interface IdentityMfaVerifyOk {
  ok: true;
  userId: string;
  role: Role;
  /**
   * The RAW identity-svc role (UPPERCASE wire dialect) before the web
   * mapping. Surface guards key on this, never on the mapped `role`: the
   * mapping falls unknown/scoped staff roles back to "parent", which is
   * exactly the disguise a customer-session guard must see through.
   */
  rawRole?: string;
  tenantId: string;
  accessToken: string;
  /** From the verify-mfa response's `user` object (the login body itself doesn't carry these). */
  email?: string;
  name?: string;
  /** Same claim extraction as loginWithIdentity (ADMIN-RBAC-002). */
  permissions?: readonly string[];
  /** School-scope claims (Round 3): primary pin + durable assignment set. */
  schoolId?: string;
  availableSchoolIds?: readonly string[];
  /** True when the challenge was satisfied with a recovery code (the UI may want to warn). */
  usedRecoveryCode?: boolean;
}
export interface IdentityMfaVerifyErr {
  ok: false;
  status: number;
  error: string;
  code?: "role_not_enabled";
  rawRole?: string;
  /** 429 lockout — seconds until the lock lifts, when identity-svc provides it. */
  retryAfterSeconds?: number;
  /** 400 wrong code — attempts left before lockout, when identity-svc provides it. */
  attemptsRemaining?: number;
}
export type IdentityMfaVerifyResult = IdentityMfaVerifyOk | IdentityMfaVerifyErr;

/**
 * Complete an MFA challenge: POST /api/auth/verify-mfa with the challenge
 * token from `loginWithIdentity` plus the user's code (6-digit email OTP,
 * 6-digit TOTP, or a recovery code — identity-svc dispatches on shape/method).
 * Success maps EXACTLY like login (role mapping + token permission claims) so
 * the caller can write the same session it would after a non-MFA login.
 *
 * Error statuses from identity-svc:
 *  - 400 wrong/expired code (may carry `attemptsRemaining`)
 *  - 401 challenge token expired/invalid → restart login
 *  - 429 locked out (may carry `retryAfterSeconds`)
 */
export async function verifyMfa(
  baseUrl: string,
  mfaToken: string,
  code: string,
  fetchImpl: typeof fetch = fetch,
): Promise<IdentityMfaVerifyResult> {
  let res: Response;
  try {
    res = await fetchImpl(`${baseUrl.replace(/\/+$/, "")}/api/auth/verify-mfa`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ mfaToken, code }),
    });
  } catch {
    return { ok: false, status: 502, error: "identity-svc unreachable" };
  }
  const body = (await res.json().catch(() => null)) as
    | {
        user?: { id: string; email?: string; name?: string; role: string; tenantId: string };
        accessToken?: string;
        usedRecoveryCode?: boolean;
        error?: string;
        retryAfterSeconds?: number;
        attemptsRemaining?: number;
      }
    | null;
  if (!res.ok || !body) {
    return {
      ok: false,
      status: res.status,
      error: body?.error ?? "Verification failed",
      ...(typeof body?.retryAfterSeconds === "number"
        ? { retryAfterSeconds: body.retryAfterSeconds }
        : {}),
      ...(typeof body?.attemptsRemaining === "number"
        ? { attemptsRemaining: body.attemptsRemaining }
        : {}),
    };
  }
  return mapMfaVerifySuccess(body);
}

/**
 * Shared success mapper for MFA completion responses. Both completion
 * endpoints (POST /api/auth/verify-mfa and POST
 * /api/auth/mfa/webauthn/login/verify) return the identical payload
 * `{user:{id,email,name,role,tenantId}, accessToken, mustChangePassword}`, so
 * a verified passkey maps to EXACTLY the same session inputs as a verified
 * code: role mapping + token permission claims (ADMIN-RBAC-002). A 200
 * missing user/accessToken fails closed as a 502.
 */
function mapMfaVerifySuccess(body: {
  user?: { id: string; email?: string; name?: string; role: string; tenantId: string };
  accessToken?: string;
  usedRecoveryCode?: boolean;
}): IdentityMfaVerifyResult {
  if (!body.user || !body.accessToken) {
    return { ok: false, status: 502, error: "identity-svc returned an unexpected response" };
  }
  const mappedRole = mapIdentityRoleStrict(body.user.role);
  if (!mappedRole) {
    // Platform-plane staff roles (e.g. SUPPORT, SALES, SECURITY) are handled by
    // redirectIfPlatformIdentity in actions.ts (which redirects to /platform-handoff
    // without ever writing a customer session). Any other unknown role fails closed.
    if (isPlatformRole(body.user.role)) {
      return {
        ok: true,
        userId: body.user.id,
        role: "platform_admin",
        rawRole: body.user.role,
        tenantId: body.user.tenantId,
        accessToken: body.accessToken,
        ...(body.user.email ? { email: body.user.email } : {}),
        ...(body.user.name ? { name: body.user.name } : {}),
        ...(body.usedRecoveryCode ? { usedRecoveryCode: true } : {}),
      };
    }
    return {
      ok: false,
      status: 403,
      error: "role_not_enabled",
      code: "role_not_enabled",
      rawRole: body.user.role || "UNKNOWN",
    };
  }
  const permissions = extractTokenPermissions(body.accessToken);
  const schoolScope = extractSchoolScopeClaims(body.accessToken);
  return {
    ok: true,
    userId: body.user.id,
    role: mappedRole,
    rawRole: body.user.role,
    tenantId: body.user.tenantId,
    accessToken: body.accessToken,
    ...(body.user.email ? { email: body.user.email } : {}),
    ...(body.user.name ? { name: body.user.name } : {}),
    ...(permissions != null ? { permissions } : {}),
    ...schoolScope,
    ...(body.usedRecoveryCode ? { usedRecoveryCode: true } : {}),
  };
}

// ── WebAuthn (passkey) MFA completion ───────────────────────────────────────

export type IdentityWebauthnOptionsResult =
  | {
      ok: true;
      /**
       * simplewebauthn `PublicKeyCredentialRequestOptionsJSON` — opaque here
       * (binary fields are base64url strings); the browser layer
       * (`webauthn-browser.ts`) decodes it for `navigator.credentials.get`.
       */
      options: Record<string, unknown>;
      challengeToken: string;
    }
  | { ok: false; status: number; error: string };

/**
 * Start the passkey step of an MFA login: POST
 * /api/auth/mfa/webauthn/login/options with the challenge token from
 * `loginWithIdentity`. Returns the authentication options plus the short-lived
 * (5m) challenge token that must accompany the assertion in
 * `webauthnLoginVerify`.
 *
 * `forwardHeaders` MUST carry the BROWSER-facing x-forwarded-host /
 * x-forwarded-proto of the incoming request: identity-svc derives the
 * WebAuthn RP ID and expected origin from those headers in non-production
 * (services/identity-svc/src/services/mfa-webauthn.ts), so a server-side call
 * that omits them would pin the ceremony to the identity-svc host and every
 * assertion would fail its origin check.
 *
 * Error statuses from identity-svc:
 *  - 400 no passkey enrolled for the account
 *  - 401 challenge token expired/invalid → restart login
 *  - 429 MFA locked out
 */
export async function webauthnLoginOptions(
  baseUrl: string,
  mfaToken: string,
  forwardHeaders: Record<string, string> = {},
  fetchImpl: typeof fetch = fetch,
): Promise<IdentityWebauthnOptionsResult> {
  let res: Response;
  try {
    res = await fetchImpl(`${baseUrl.replace(/\/+$/, "")}/api/auth/mfa/webauthn/login/options`, {
      method: "POST",
      headers: { "content-type": "application/json", ...forwardHeaders },
      body: JSON.stringify({ mfaToken }),
    });
  } catch {
    return { ok: false, status: 502, error: "identity-svc unreachable" };
  }
  const body = (await res.json().catch(() => null)) as
    | { options?: unknown; challengeToken?: unknown; error?: string }
    | null;
  if (!res.ok || !body) {
    return { ok: false, status: res.status, error: body?.error ?? "Could not start passkey sign-in" };
  }
  if (
    typeof body.challengeToken !== "string" ||
    !body.challengeToken ||
    typeof body.options !== "object" ||
    body.options === null
  ) {
    // Fail closed on a malformed 200 — no options means no ceremony.
    return { ok: false, status: 502, error: "identity-svc returned an unexpected response" };
  }
  return { ok: true, options: body.options as Record<string, unknown>, challengeToken: body.challengeToken };
}

/**
 * Finish the passkey step: POST /api/auth/mfa/webauthn/login/verify with the
 * challenge token from `webauthnLoginOptions` plus the browser assertion
 * serialized by `webauthn-browser.ts` `serializeAssertion`. Success maps
 * EXACTLY like `verifyMfa` (same payload, same mapper) so the caller writes
 * the same session as any other login. `forwardHeaders` carries the same
 * browser-facing x-forwarded-host/-proto as the options call — the verify
 * step re-derives RP ID/origin from the request too.
 *
 * Error statuses from identity-svc:
 *  - 400 failed/unknown credential or expired challenge (records an MFA
 *    failure → lockout counters)
 *  - 429 MFA locked out
 */
export async function webauthnLoginVerify(
  baseUrl: string,
  challengeToken: string,
  assertionResponse: Record<string, unknown>,
  forwardHeaders: Record<string, string> = {},
  fetchImpl: typeof fetch = fetch,
): Promise<IdentityMfaVerifyResult> {
  let res: Response;
  try {
    res = await fetchImpl(`${baseUrl.replace(/\/+$/, "")}/api/auth/mfa/webauthn/login/verify`, {
      method: "POST",
      headers: { "content-type": "application/json", ...forwardHeaders },
      body: JSON.stringify({ challengeToken, response: assertionResponse }),
    });
  } catch {
    return { ok: false, status: 502, error: "identity-svc unreachable" };
  }
  const body = (await res.json().catch(() => null)) as
    | {
        user?: { id: string; email?: string; name?: string; role: string; tenantId: string };
        accessToken?: string;
        error?: string;
        retryAfterSeconds?: number;
      }
    | null;
  if (!res.ok || !body) {
    return {
      ok: false,
      status: res.status,
      error: body?.error ?? "Passkey verification failed",
      ...(typeof body?.retryAfterSeconds === "number"
        ? { retryAfterSeconds: body.retryAfterSeconds }
        : {}),
    };
  }
  return mapMfaVerifySuccess(body);
}

export type IdentityMfaResendResult =
  | { ok: true; resendsRemaining?: number }
  | { ok: false; status: number; error: string };

/**
 * Ask identity-svc to email a fresh login OTP for an open challenge
 * (POST /api/auth/mfa/resend). Only valid for email-method challenges —
 * the service refuses TOTP/WebAuthn resends (downgrade protection) with a
 * 400, caps resends at 3 (429), and returns 401 when the challenge expired.
 */
export async function resendMfaCode(
  baseUrl: string,
  mfaToken: string,
  fetchImpl: typeof fetch = fetch,
): Promise<IdentityMfaResendResult> {
  let res: Response;
  try {
    res = await fetchImpl(`${baseUrl.replace(/\/+$/, "")}/api/auth/mfa/resend`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ mfaToken }),
    });
  } catch {
    return { ok: false, status: 502, error: "identity-svc unreachable" };
  }
  const body = (await res.json().catch(() => null)) as
    | { success?: boolean; resendsRemaining?: number; error?: string }
    | null;
  if (!res.ok || !body?.success) {
    return { ok: false, status: res.status, error: body?.error ?? "Could not resend the code" };
  }
  return {
    ok: true,
    ...(typeof body.resendsRemaining === "number"
      ? { resendsRemaining: body.resendsRemaining }
      : {}),
  };
}

// ── Invite preview + acceptance (district_admin_invites; staff + guardian) ──
// The password-based acceptance surface for invites issued by identity-svc
// (district/school/sponsor admins AND school/NGO-provisioned guardians). Distinct
// from the family-svc collaboration accept (already-signed-in caregiver/teacher/
// therapist) — these create OR activate the account from the token + a password.

export interface IdentityInvitePreview {
  email: string;
  name: string | null;
  role: string;
  schoolName: string | null;
  districtName: string | null;
  expiresAt: string;
}

export type IdentityInvitePreviewResult =
  | { ok: true; invite: IdentityInvitePreview }
  | {
      ok: false;
      status: number;
      error: string;
      /** Machine-readable error code from the response body when identity-svc
       *  provides one (e.g. `NOT_IDENTITY_INVITE` on a 404 for a token that
       *  belongs to the family-svc collaboration flow — AIVO-DR-0021-C §02.5).
       *  Null when the body carried no code. */
      code: string | null;
    };

export async function previewIdentityInvite(
  baseUrl: string,
  token: string,
  fetchImpl: typeof fetch = fetch,
  requestHeaders?: Pick<Headers, "get">,
): Promise<IdentityInvitePreviewResult> {
  let res: Response;
  try {
    res = await fetchImpl(`${baseUrl.replace(/\/+$/, "")}/api/auth/invite/${encodeURIComponent(token)}`, {
      headers: requestHeaders ? { "x-forwarded-for": clientIpFromHeaders(requestHeaders) } : undefined,
    });
  } catch {
    return { ok: false, status: 502, error: "identity-svc unreachable", code: null };
  }
  const body = (await res.json().catch(() => null)) as
    | { invite?: IdentityInvitePreview; error?: string; code?: string }
    | null;
  if (!res.ok || !body?.invite) {
    return {
      ok: false,
      status: res.status,
      error: body?.error ?? "This invitation link is invalid.",
      code: typeof body?.code === "string" && body.code ? body.code : null,
    };
  }
  return { ok: true, invite: body.invite };
}

export interface IdentityAcceptOk {
  ok: true;
  userId: string;
  role: Role;
  /** Raw identity-svc role (UPPERCASE) before web mapping — see IdentityMfaVerifyOk.rawRole. */
  rawRole?: string;
  tenantId: string;
  accessToken: string;
  email: string;
  name?: string;
  permissions?: readonly string[];
  /** School-scope claims (Round 3): primary pin + durable assignment set. */
  schoolId?: string;
  availableSchoolIds?: readonly string[];
  /** Guardian onboarding handoff — present when the invite was bound to a learner. */
  onboarding?: { learnerId: string; next: string; learnerName?: string };
}
/** Platform-operator invite: activation only — no customer session is minted. */
export interface IdentityAcceptActivated {
  ok: true;
  activated: true;
}
export interface IdentityAcceptReset {
  ok: true;
  reset: true;
}
export type IdentityAcceptResult =
  | IdentityAcceptOk
  | IdentityAcceptActivated
  | IdentityAcceptReset
  | {
      ok: false;
      status: number;
      error: string;
      code?: "role_not_enabled";
      rawRole?: string;
      reasons?: string[];
      minLength?: number;
    };

export async function acceptIdentityInvite(
  baseUrl: string,
  token: string,
  password: string,
  fetchImpl: typeof fetch = fetch,
  requestHeaders?: Pick<Headers, "get">,
): Promise<IdentityAcceptResult> {
  let res: Response;
  try {
    res = await fetchImpl(`${baseUrl.replace(/\/+$/, "")}/api/auth/accept-invite`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(requestHeaders ? { "x-forwarded-for": clientIpFromHeaders(requestHeaders) } : {}),
      },
      body: JSON.stringify({ token, password }),
    });
  } catch {
    return { ok: false, status: 502, error: "identity-svc unreachable" };
  }
  const body = (await res.json().catch(() => null)) as
    | {
        ok?: boolean;
        accessToken?: string;
        user?: { id: string; email: string; name?: string; role: string; tenantId: string };
        onboarding?: { learnerId: string; next: string; learnerName?: string };
        activated?: boolean;
        reset?: boolean;
        error?: string;
        reasons?: string[];
        minLength?: number;
      }
    | null;
  if (res.ok && body?.activated === true && !body.user && !body.accessToken) return { ok: true, activated: true };
  if (res.ok && body?.reset === true && !body.user && !body.accessToken) return { ok: true, reset: true };
  if (!res.ok || !body?.user || !body.accessToken) {
    return {
      ok: false,
      status: res.status,
      error: body?.error ?? "Could not accept this invitation.",
      // Password-policy rejections carry structured reasons + the role's
      // minimum length so the form can explain the rejection specifically.
      ...(Array.isArray(body?.reasons) ? { reasons: body.reasons } : {}),
      ...(typeof body?.minLength === "number" ? { minLength: body.minLength } : {}),
    };
  }
  const mappedRole = mapIdentityRoleStrict(body.user.role);
  if (!mappedRole) {
    return {
      ok: false,
      status: 403,
      error: "role_not_enabled",
      code: "role_not_enabled",
      rawRole: body.user.role || "UNKNOWN",
    };
  }
  const permissions = extractTokenPermissions(body.accessToken);
  const schoolScope = extractSchoolScopeClaims(body.accessToken);
  return {
    ok: true,
    userId: body.user.id,
    role: mappedRole,
    rawRole: body.user.role,
    tenantId: body.user.tenantId,
    accessToken: body.accessToken,
    email: body.user.email,
    name: body.user.name,
    ...(permissions != null ? { permissions } : {}),
    ...schoolScope,
    ...(body.onboarding ? { onboarding: body.onboarding } : {}),
  };
}

/**
 * Decode the unverified payload of a JWT to peek at its `permissions` claim.
 * No signature check — we just received the token over a trusted call to
 * identity-svc (which we authenticated by URL), and we re-verify the token
 * proper anywhere it's actually USED (BFF forward, `verifyServiceToken`,
 * service-side `verifyJWT`). Returns undefined on any decode failure or
 * when the claim is missing/malformed.
 */
function extractTokenPermissions(token: string): readonly string[] | undefined {
  try {
    const payload = decodeTokenPayload(token) as { permissions?: unknown };
    if (!Array.isArray(payload.permissions)) return undefined;
    // Canonical policy (Phase 1): an explicitly EMPTY bag is a decision
    // ("no permissions"), so it round-trips as [] — collapsing it to
    // undefined here used to hand the session back the full role baseline.
    return payload.permissions.filter((p): p is string => typeof p === "string");
  } catch {
    return undefined;
  }
}

function decodeTokenPayload(token: string): unknown {
  const part = token.split(".")[1];
  if (!part) throw new Error("malformed token");
  const padded = part.replace(/-/g, "+").replace(/_/g, "/");
  const json = typeof Buffer !== "undefined"
    ? Buffer.from(padded, "base64").toString("utf8")
    : atob(padded);
  return JSON.parse(json);
}

/**
 * School-scope claims (Round 3): identity-svc mints `schoolId` (primary
 * pin) and `availableSchoolIds` (the durable school_admin_assignments set)
 * for SCHOOL_ADMIN / SPED_LEAD tokens. Same trust rationale as
 * extractTokenPermissions — decoded from a token we received DIRECTLY from
 * identity-svc, and every server-side consumer that acts on a school id
 * re-verifies via hasSchoolAssignment. Undefined on any decode failure.
 */
export function extractSchoolScopeClaims(
  token: string,
): { schoolId?: string; availableSchoolIds?: readonly string[] } {
  try {
    const payload = decodeTokenPayload(token) as {
      schoolId?: unknown;
      availableSchoolIds?: unknown;
    };
    const out: { schoolId?: string; availableSchoolIds?: readonly string[] } = {};
    if (typeof payload.schoolId === "string" && payload.schoolId) out.schoolId = payload.schoolId;
    if (Array.isArray(payload.availableSchoolIds)) {
      const ids = payload.availableSchoolIds.filter(
        (v): v is string => typeof v === "string" && v.length > 0,
      );
      if (ids.length > 0) out.availableSchoolIds = ids;
    }
    return out;
  } catch {
    return {};
  }
}
