import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { displayNameFor, initialsFrom } from "@aivo/identity-display";
import type { Role, User } from "@/lib/contracts/types";
import { sealSession, openSession } from "./cookie-crypto";
import { authProviderMode } from "./provider-mode";
import { impersonationExpired, isImpersonationSessionData } from "./impersonation-policy";

export const SESSION_COOKIE = "aivo_session";

/**
 * IX04: the LTI launch a session came from (sealed by
 * /api/integrations/lti/session from integration-svc's signed
 * aivo_lti_session). `platformSub` is the LMS's own user id — the AGS
 * gradebook addresses the learner by it; the session's `userId` is the
 * JIT-linked AIVO user. No profile data lives here.
 */
export interface LtiSessionLink {
  issuer: string;
  platformSub: string;
  deploymentId?: string;
  resourceLinkDbId?: string | null;
  contextDbId?: string | null;
  classroomId?: string | null;
  /** The LMS assignment this launch opened, when the link is an AIVO assignment. */
  assignmentId?: string | null;
}

export interface SessionData {
  userId: string;
  role: Role;
  /**
   * Real identity-svc access token (M4). Present after a live login; the BFF forwards it verbatim
   * to the services (identity-svc is the token authority). Absent for the mock/dev session, where
   * the BFF mints a stand-in token instead.
   */
  accessToken?: string;
  /** Real tenant UUID from identity-svc (matches the services' `tenant_id`). */
  tenantId?: string;
  /** Identity-svc email claim — used by services for email-keyed lookups (invite acceptance, etc.). */
  email?: string;
  /** Display name from identity-svc, when available. */
  name?: string;
  /**
   * Effective permissions decoded from the access-token claims (or supplied
   * by a custom flow). When present, the BFF's `getActor` forwards them to
   * `Actor.permissions`, making `can()` grant-aware (ADMIN-RBAC-002 /
   * section 2.5 of the admin-review plan). When absent, callers fall back
   * to the role default. Stored as opaque strings to interoperate with the
   * `@aivo/security` Permission enum values.
   */
  permissions?: readonly string[];
  /**
   * The admin's primary school (identity token `schoolId` claim) and their
   * FULL durable in-tenant school-assignment set (`availableSchoolIds`,
   * minted for SCHOOL_ADMIN / SPED_LEAD from school_admin_assignments —
   * Round 3). Decoded from the identity-svc token at session mint, the
   * same trust path as `permissions`; every consumer that ACTS on a school
   * id still re-verifies against `hasSchoolAssignment` server-side. The
   * campus scope switcher renders only when this set truly has ≥2 entries.
   */
  schoolId?: string;
  availableSchoolIds?: readonly string[];
  /**
   * Set while this admin is impersonating another user ("View As", M4). `accessToken`/`role`/
   * `userId`/`tenantId` above describe the SUBJECT (so the BFF forwards the impersonation token and
   * the UI renders as them); `impersonator` snapshots the admin's own session so /impersonate/stop
   * can restore it. `impSessionId` is the identity-svc session id for the stop call.
   * `permissions` snapshots the admin's grant-aware permission set too — without it, restoring an
   * admin who had session-supplied grants would lose those grants and fall back to the role default
   * (ADMIN-RBAC-002).
   */
  impersonator?: {
    userId: string;
    role: Role;
    accessToken?: string;
    tenantId?: string;
    permissions?: readonly string[];
  };
  impSessionId?: string;
  /**
   * Which upstream authenticated this session (ADR 0022 Phase 6). Absent or
   * "legacy" = identity-svc password/SSO/PIN flows (unchanged behaviour —
   * additive so the e2e cookie forge keeps working). "clerk" = minted by the
   * Clerk exchange bridge; getSession then REQUIRES a live Clerk session and
   * silently re-exchanges an expired embedded access token.
   */
  provider?: "legacy" | "clerk";
  /**
   * The EXACT Clerk identity this session was minted from (red-team P1-2:
   * identity binding between the two authorities). provider:"clerk" only.
   * getSession refuses to serve the cookie when the live Clerk context's
   * user or session differs — a browser that switched Clerk accounts must
   * re-exchange as the CURRENT identity, never silently keep the prior one.
   * Issuer is not stored: identity-svc pins a single issuer per deployment,
   * so subject+session fully identify the minting identity here.
   */
  clerk?: { subject: string; sessionId: string };
  /**
   * IX04: the AIVO learner id of an LTI-launched LEARNER session (the
   * learners row identity-svc linked at launch). Absent for every other
   * session kind.
   */
  learnerId?: string;
  /** IX04: present only on sessions minted from a verified LTI launch. */
  lti?: LtiSessionLink;
}

/**
 * Write the session cookie. Signed (HS256 JWS via cookie-crypto) so it cannot be
 * forged/tampered — `getSession` rejects anything whose signature doesn't verify
 * (F-01). httpOnly always; `secure` in production so it never rides plain HTTP
 * (F-51). Shared by the mock actions and the real login route.
 */
export async function writeSession(
  data: SessionData,
  opts?: {
    /**
     * Cookie lifetime override. Clerk-backed sessions pass the identity token
     * TTL + a short re-exchange grace (NOT the 7-day default) so the cookie
     * can never outlive its token authority by more than minutes.
     */
    maxAgeSeconds?: number;
  },
): Promise<void> {
  const store = await cookies();
  const sealed = await sealSession(data);
  store.set(SESSION_COOKIE, sealed, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: opts?.maxAgeSeconds ?? 60 * 60 * 24 * 7,
  });
}

/**
 * Read + VERIFY the session cookie (server components / actions). Returns null on
 * any signature/verification failure so a forged or tampered cookie is rejected
 * (F-01, fail closed).
 */
export async function getSession(): Promise<SessionData | null> {
  return (await resolveSession()).session;
}

/**
 * The verified session plus whether a "View As" session reached its hard
 * expiry on THIS read (red team 4 Nov 2026, S1).
 *
 * An impersonation session ends at the earlier of its token's `imp_exp` and
 * `exp` (lib/auth/impersonation-policy.ts); the BFF never re-mints it. When
 * it has ended, the admin's own session is restored from the `impersonator`
 * snapshot (written back to the cookie wherever cookie mutation is allowed,
 * and audited as impersonate.expired once that write lands) and returned as
 * `session`, with `impersonationEnded: true` so callers acting for the
 * SUBJECT (the BFF, getActor) refuse the in-flight request instead of
 * running it as the admin. A session that cannot be restored (no snapshot)
 * is cleared and resolves to null.
 *
 * A Clerk-backed cookie is always re-verified live; there is no option to
 * skip that check.
 */
export interface SessionResolution {
  session: SessionData | null;
  impersonationEnded: boolean;
}

/**
 * B2.1 backward-compat for sessions already issued before `sponsor_admin`
 * existed: a cookie carrying `role: "district_admin"` whose signed identity
 * JWT claims `NONPROFIT_ADMIN` or `FOUNDATION_ADMIN` resolves as
 * `"sponsor_admin"` so existing sponsor sessions keep working without re-login.
 */
export function normalizeLegacySponsorSession(session: SessionData): SessionData {
  if (session.role !== "district_admin" || !session.accessToken) return session;
  const parts = session.accessToken.split(".");
  if (parts.length < 2) return session;
  try {
    const payload = JSON.parse(Buffer.from(parts[1]!, "base64url").toString("utf8")) as { role?: unknown };
    if (payload.role === "NONPROFIT_ADMIN" || payload.role === "FOUNDATION_ADMIN") {
      return { ...session, role: "sponsor_admin" };
    }
  } catch {
    // Malformed token payload: leave role unchanged so downstream verification decides.
  }
  return session;
}

export async function resolveSession(): Promise<SessionResolution> {
  const store = await cookies();
  const raw = store.get(SESSION_COOKIE)?.value;
  const parsed = await openSession<SessionData>(raw);
  if (parsed && typeof parsed.userId === "string" && typeof parsed.role === "string") {
    if (isImpersonationSessionData(parsed) && impersonationExpired(parsed.accessToken)) {
      return { session: await endExpiredImpersonation(store, parsed), impersonationEnded: true };
    }
    if (parsed.provider === "clerk") {
      const verified = await verifyClerkBackedSession(parsed);
      // A Clerk-backed cookie that failed verification (Clerk gone, wrong
      // identity, failed re-exchange, rollback) is DEAD — clear it wherever
      // cookie mutation is allowed so it stops riding every request
      // (red-team round 4, gap C). Null already fails closed either way.
      if (!verified) await clearStaleSessionCookie(store);
      return { session: verified ? normalizeLegacySponsorSession(verified) : null, impersonationEnded: false };
    }
    return { session: normalizeLegacySponsorSession(parsed), impersonationEnded: false };
  }
  return { session: null, impersonationEnded: false };
}

/** Restore the admin from an ended "View As" session (see resolveSession). */
async function endExpiredImpersonation(
  store: Awaited<ReturnType<typeof cookies>>,
  parsed: SessionData,
): Promise<SessionData | null> {
  const admin = parsed.impersonator;
  if (!admin || typeof admin.userId !== "string" || typeof admin.role !== "string") {
    await clearStaleSessionCookie(store);
    return null;
  }
  const restored: SessionData = {
    userId: admin.userId,
    role: admin.role,
    ...(admin.accessToken ? { accessToken: admin.accessToken } : {}),
    ...(admin.tenantId ? { tenantId: admin.tenantId } : {}),
    ...(admin.permissions != null ? { permissions: admin.permissions } : {}),
  };
  let persisted = false;
  try {
    await writeSession(restored);
    persisted = true;
  } catch {
    // Server components may not write cookies: THIS request is served as the
    // admin; the next route-handler call persists the restore.
  }
  if (persisted && admin.tenantId) {
    try {
      const [{ getDb }, { appendAudit }] = await Promise.all([
        import("@/server/db/client"),
        import("@/server/core/audit"),
      ]);
      await appendAudit(await getDb(), {
        tenantId: admin.tenantId,
        actorId: admin.userId,
        actorRole: admin.role,
        action: "impersonate.expired",
        resource: `user/${parsed.userId}`,
        subjectId: parsed.userId,
        outcome: "OK",
        details: { impSessionId: parsed.impSessionId ?? "" },
      });
    } catch {
      /* audit append must never block restoring the admin */
    }
  }
  return restored;
}

async function clearStaleSessionCookie(store: Awaited<ReturnType<typeof cookies>>): Promise<void> {
  try {
    store.delete(SESSION_COOKIE);
  } catch {
    // Server components may not mutate cookies — this request still sees
    // null (fail closed); the next route-handler/action call clears it.
  }
}

/**
 * A Clerk-backed cookie is only proof of auth while the Clerk session it was
 * minted from is still alive (ADR 0022 §session-bridge) AND still belongs to
 * the SAME Clerk identity (red-team P1-2). Signing out of Clerk, switching
 * Clerk accounts in another tab, session rotation, or an admin revocation
 * must never let the prior AIVO identity keep serving, so:
 *   - live Clerk session, SAME subject+session binding, fresh access token →
 *     session is valid;
 *   - live Clerk session with a DIFFERENT subject/session — or a cookie
 *     minted before bindings existed — → the cookie is never served as-is:
 *     ONE re-exchange as the CURRENT Clerk identity replaces it (Clerk user B
 *     gets B's AIVO session, never A's);
 *   - live Clerk session + EXPIRED access token → ONE silent re-exchange;
 *   - no Clerk session / Clerk unavailable → null (fail closed).
 * Under AUTH_PROVIDER=legacy every Clerk-backed cookie is INVALID (red-team
 * round 3, per ADR 0022's rollback contract): rollback means Clerk can no
 * longer be trusted or consulted, so a session anchored to it must not keep
 * serving un-revocably until cookie expiry — the person signs in again
 * through the legacy door. Plain legacy cookies (no provider field) are
 * untouched by this function.
 */
async function verifyClerkBackedSession(parsed: SessionData): Promise<SessionData | null> {
  if (authProviderMode() === "legacy") return null;

  let clerkUserId: string | null = null;
  let clerkSessionId: string | null = null;
  let getToken: (() => Promise<string | null>) | null = null;
  try {
    const { auth } = await import("@clerk/nextjs/server");
    const state = await auth();
    clerkUserId = state.userId;
    clerkSessionId = (state as { sessionId?: string | null }).sessionId ?? null;
    getToken = state.getToken;
  } catch {
    // clerkMiddleware didn't run / Clerk unresolvable → the cookie cannot be
    // re-anchored to a live Clerk session; treat as signed out.
    return null;
  }
  if (!clerkUserId) return null;
  // Exact binding (red-team round 3): a runtime that cannot name the live
  // Clerk SESSION cannot anchor a cookie to it — no serving, no re-binding.
  // Fail closed rather than fall back to subject-only comparison.
  if (!clerkSessionId) return null;

  // Identity binding (P1-2, tightened round 3): the cookie must have been
  // minted from THIS Clerk user AND THIS Clerk session — exact, non-empty
  // equality on both. A missing or partial binding (pre-upgrade cookie) or
  // any mismatch is never served — it forces the re-exchange below, which
  // mints fresh as the CURRENT identity.
  const boundToCurrentIdentity =
    !!parsed.clerk &&
    !!parsed.clerk.subject &&
    !!parsed.clerk.sessionId &&
    parsed.clerk.subject === clerkUserId &&
    parsed.clerk.sessionId === clerkSessionId;

  const { isAccessTokenExpired } = await import("./clerk-session");
  if (
    boundToCurrentIdentity &&
    parsed.accessToken &&
    !isAccessTokenExpired(parsed.accessToken)
  ) {
    return parsed;
  }

  // Expired token, foreign/absent binding: one re-exchange as the CURRENT
  // Clerk identity, then give up.
  const baseUrl = process.env.IDENTITY_SVC_URL;
  if (!baseUrl || !getToken) return null;
  try {
    const clerkToken = await getToken();
    if (!clerkToken) return null;
    const { exchangeClerkToken, sessionFromClerkExchange, clerkSessionMaxAgeSeconds } =
      await import("./clerk-session");
    const result = await exchangeClerkToken(baseUrl, clerkToken);
    if (!result.ok) return null;
    // Platform-plane identities never hold a customer session (WS-R1); the
    // exchange refuses them upstream, and this mirrors it if that regresses.
    const { isPlatformRole } = await import("@aivo/security");
    if (isPlatformRole(result.data.user.role)) return null;
    const refreshed: SessionData = {
      ...sessionFromClerkExchange(result.data),
      // clerkSessionId is non-empty here (checked above) — the binding is
      // always exact and complete.
      clerk: { subject: clerkUserId, sessionId: clerkSessionId },
    };
    try {
      await writeSession(refreshed, {
        maxAgeSeconds: clerkSessionMaxAgeSeconds(result.data.expiresIn),
      });
    } catch {
      // Server components may not write cookies — the refreshed session still
      // serves THIS request; the next route-handler/action call persists it.
    }
    return refreshed;
  } catch {
    return null;
  }
}

export async function getCurrentUser(): Promise<User | null> {
  const session = await getSession();
  if (!session) return null;
  const name =
    displayNameFor({ name: session.name, email: session.email, userId: session.userId }) ?? "";
  const initials = initialsFrom(name) || initialsFrom(session.email) || "?";
  return {
    id: session.userId,
    name,
    email: session.email ?? "",
    role: session.role,
    initials,
    tenantId: session.tenantId,
    locale: "en",
  };
}

/**
 * AU-21: Validate a same-site returnTo path so expired-session redirects can
 * return adults to the page they were on without open redirects or auth loops.
 */
export function sanitizeReturnTo(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return null;
  if (
    trimmed === "/signin" ||
    trimmed.startsWith("/signin/") ||
    trimmed.startsWith("/signin?") ||
    trimmed === "/signout" ||
    trimmed.startsWith("/signout/") ||
    trimmed.startsWith("/api/")
  ) {
    return null;
  }
  return trimmed;
}

/**
 * AU-21: Build the /signin redirect URL for an ended or missing session,
 * preserving a safe returnTo path and reason=expired for the status notice.
 */
export function buildExpiredSigninUrl(pathname: string | null | undefined): string {
  const safe = sanitizeReturnTo(pathname);
  const params = new URLSearchParams({ reason: "expired" });
  if (safe) params.set("returnTo", safe);
  return `/signin?${params.toString()}`;
}

/**
 * Route guard. Redirects to /signin?reason=expired&returnTo=... when
 * unauthenticated; otherwise returns the user and whether their role is
 * permitted (the caller renders the PermissionDenied state when `allowed`
 * is false).
 */
export async function requireRole(allowed: Role[]): Promise<{ user: User; allowed: boolean }> {
  const user = await getCurrentUser();
  if (!user) {
    let currentPath: string | null = null;
    try {
      const h = await headers();
      currentPath = h.get("x-aivo-pathname");
    } catch {
      // No request headers scope in unit tests; fall back to /signin?reason=expired.
    }
    redirect(buildExpiredSigninUrl(currentPath));
  }
  return { user, allowed: allowed.includes(user.role) };
}
