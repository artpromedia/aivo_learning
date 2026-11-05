import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { displayNameFor, initialsFrom } from "@aivo/identity-display";
import type { Role, User } from "@/lib/contracts/types";
import { newSessionId, openSessionEnvelope, sealSessionEnvelope, type SessionEnvelopeMeta } from "./cookie-crypto";
import { authProviderMode } from "./provider-mode";
import { evaluateEnvelope, impersonationExpired, sessionLifetime } from "./session-policy";
import { checkSessionRevocation, isSessionRevoked, revokeSessionId } from "./session-revocation";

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
 * The admin's own session while they are in "View As" (red team 4 Nov 2026,
 * S1). Written at impersonation start with the ADMIN's lifetime, so when the
 * impersonation cookie dies at `imp_exp` the admin can be restored instead of
 * being left holding the subject's identity or signed out. Only
 * resolveSession() reads it, and only to restore the admin; it never
 * authorizes a request by itself.
 */
export const IMPERSONATOR_RESTORE_COOKIE = "aivo_impersonator";

interface ImpersonatorRestore {
  admin: SessionData;
  impEndsAt: number;
  impSessionId?: string;
  subjectUserId: string;
}

const nowSeconds = () => Math.floor(Date.now() / 1000);

type CookieStore = Awaited<ReturnType<typeof cookies>>;

export interface WriteSessionOptions {
  /**
   * Cookie lifetime override. Clerk-backed sessions pass the identity token
   * TTL + a short re-exchange grace so the cookie can never outlive its token
   * authority by more than minutes. Never extends past the envelope expiry.
   */
  maxAgeSeconds?: number;
  /**
   * Continue an existing login session (idle-stamp refresh, workspace
   * switch, Clerk re-exchange of the same Clerk session, admin restore):
   * keep its sid, issue time and absolute expiry instead of starting a new
   * lifetime. Omitted → a new session with a new sid.
   */
  continueFrom?: Pick<SessionEnvelopeMeta, "sid" | "issuedAt" | "expiresAt">;
  /** Hard cap on the envelope expiry (impersonation: the token's imp_exp). */
  expiresAtMost?: number;
}

function cookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: Math.max(0, Math.floor(maxAge)),
  };
}

function envelopeFor(data: SessionData, opts: WriteSessionOptions | undefined): SessionEnvelopeMeta {
  const now = nowSeconds();
  const meta: SessionEnvelopeMeta = opts?.continueFrom
    ? { ...opts.continueFrom, lastSeenAt: now }
    : { sid: newSessionId(), issuedAt: now, expiresAt: now + sessionLifetime(data.role).absoluteSeconds, lastSeenAt: now };
  if (opts?.expiresAtMost != null) meta.expiresAt = Math.min(meta.expiresAt, opts.expiresAtMost);
  return meta;
}

/**
 * Write the session cookie. Signed (HS256 JWS via cookie-crypto) so it cannot be
 * forged/tampered — `getSession` rejects anything whose signature doesn't verify
 * (F-01). httpOnly always; `secure` in production so it never rides plain HTTP
 * (F-51). Every cookie carries a session id, an absolute expiry and an idle
 * stamp that the server checks on each read (S6). Returns the envelope.
 */
export async function writeSession(data: SessionData, opts?: WriteSessionOptions): Promise<SessionEnvelopeMeta> {
  const store = await cookies();
  const meta = envelopeFor(data, opts);
  const sealed = await sealSessionEnvelope(data, meta);
  const remaining = meta.expiresAt - nowSeconds();
  store.set(SESSION_COOKIE, sealed, cookieOptions(Math.min(opts?.maxAgeSeconds ?? remaining, remaining)));
  return meta;
}

/**
 * Read + VERIFY the session cookie (server components / actions). Returns null on
 * any signature/verification failure so a forged or tampered cookie is rejected
 * (F-01, fail closed), and on an expired, idle, or revoked session (S6).
 */
export async function getSession(opts: Pick<ResolveSessionOptions, "revocationOutage"> = {}): Promise<SessionData | null> {
  return (await resolveSession(opts)).session;
}

export interface ResolveSessionOptions {
  verifyClerk?: boolean;
  /**
   * What to do when production cannot reach the revocation store (no
   * REDIS_URL, Redis down). "refuse" (the default, everywhere) treats the
   * session as revoked for this request. "allow_unverified" is for the
   * urgent safety notice ONLY (h4: a store outage must not make that page
   * unreadable for recipients whose authority it checks itself): an
   * unexpired, non-impersonation session is accepted with
   * `revocationUnverified: true`. A session the store says is revoked is
   * refused either way.
   */
  revocationOutage?: "refuse" | "allow_unverified";
}

export interface SessionResolution {
  session: SessionData | null;
  meta: SessionEnvelopeMeta | null;
  /**
   * True when THIS read ended a "View As" session at its hard expiry and
   * restored the admin. Callers that were acting for the subject (the BFF,
   * getActor) must refuse the in-flight request rather than run it as the
   * admin; the next request runs as the admin.
   */
  impersonationEnded: boolean;
  /**
   * True when the session was accepted without a revocation answer
   * (`revocationOutage: "allow_unverified"` during a store outage).
   */
  revocationUnverified?: boolean;
}

/**
 * The single validation path for the session cookie: signature, absolute
 * expiry, idle timeout, revocation, impersonation hard expiry, and (unless
 * `verifyClerk: false`) the live Clerk binding.
 */
export async function resolveSession(opts: ResolveSessionOptions = {}): Promise<SessionResolution> {
  const store = await cookies();
  const raw = store.get(SESSION_COOKIE)?.value;
  const opened = await openSessionEnvelope<SessionData>(raw);
  const now = nowSeconds();

  if (!opened || typeof opened.data?.userId !== "string" || typeof opened.data?.role !== "string") {
    // No usable aivo_session. If an impersonation cookie just died at its
    // hard expiry, the admin's restore cookie is what is left: restore them.
    const restored = await restoreImpersonator(store, null);
    if (restored) return { session: restored.session, meta: restored.meta, impersonationEnded: true };
    if (raw) clearCookie(store, SESSION_COOKIE);
    return { session: null, meta: null, impersonationEnded: false };
  }

  const parsed = opened.data;
  const verdict = evaluateEnvelope(opened, parsed.role, now);
  if (!verdict.ok) {
    clearCookie(store, SESSION_COOKIE);
    if (parsed.impersonator) {
      const restored = await restoreImpersonator(store, parsed);
      if (restored) return { session: restored.session, meta: restored.meta, impersonationEnded: true };
    }
    return { session: null, meta: null, impersonationEnded: false };
  }

  const revocation = await checkSessionRevocation({ sid: opened.sid, userId: parsed.userId, issuedAt: opened.issuedAt });
  if (revocation === "revoked") {
    clearCookie(store, SESSION_COOKIE);
    return { session: null, meta: null, impersonationEnded: false };
  }
  // An outage is not a revocation: refuse this request but keep the cookie,
  // so the session works again once the store answers.
  const revocationUnverified = revocation === "unavailable";
  if (revocationUnverified && (opts.revocationOutage !== "allow_unverified" || parsed.impersonator)) {
    return { session: null, meta: null, impersonationEnded: false };
  }

  // A cookie sealed before envelopes existed is upgraded in place: it keeps
  // its original issue time, so the absolute limit still counts from login.
  const meta: SessionEnvelopeMeta = opened.sid
    ? { sid: opened.sid, issuedAt: opened.issuedAt!, expiresAt: opened.expiresAt!, lastSeenAt: opened.lastSeenAt ?? opened.issuedAt! }
    : {
        sid: newSessionId(),
        issuedAt: opened.issuedAt!,
        expiresAt: opened.issuedAt! + sessionLifetime(parsed.role).absoluteSeconds,
        lastSeenAt: now,
      };

  if (parsed.impersonator && impersonationExpired(parsed.accessToken, now)) {
    await revokeQuietly(meta.sid);
    clearCookie(store, SESSION_COOKIE);
    const restored = await restoreImpersonator(store, parsed);
    return { session: restored?.session ?? null, meta: restored?.meta ?? null, impersonationEnded: true };
  }

  if (parsed.provider === "clerk" && opts.verifyClerk !== false) {
    const verified = await verifyClerkBackedSession(parsed, meta);
    // A Clerk-backed cookie that failed verification (Clerk gone, wrong
    // identity, failed re-exchange, rollback) is DEAD — clear it wherever
    // cookie mutation is allowed so it stops riding every request
    // (red-team round 4, gap C). Null already fails closed either way.
    if (!verified) {
      await clearStaleSessionCookie(store);
      return { session: null, meta: null, impersonationEnded: false };
    }
    return { session: verified.session, meta: verified.meta, impersonationEnded: false, ...(revocationUnverified ? { revocationUnverified: true } : {}) };
  }

  if (revocationUnverified) {
    console.warn(JSON.stringify({ level: "warn", msg: "session_accepted_revocation_unverified" }));
    return { session: parsed, meta, impersonationEnded: false, revocationUnverified: true };
  }
  if (verdict.touch) {
    await rewriteQuietly(store, parsed, meta);
  }
  return { session: parsed, meta: { ...meta, lastSeenAt: verdict.touch ? now : meta.lastSeenAt }, impersonationEnded: false };
}

/** Server components may not mutate cookies; the next route call does it. */
function clearCookie(store: CookieStore, name: string): void {
  try {
    store.delete(name);
  } catch {
    /* read-only cookie context */
  }
}

async function rewriteQuietly(store: CookieStore, data: SessionData, meta: SessionEnvelopeMeta): Promise<void> {
  try {
    const next = { ...meta, lastSeenAt: nowSeconds() };
    const sealed = await sealSessionEnvelope(data, next);
    store.set(SESSION_COOKIE, sealed, cookieOptions(next.expiresAt - nowSeconds()));
  } catch {
    /* read-only cookie context: the stamp is refreshed on the next writable request */
  }
}

async function revokeQuietly(sid: string): Promise<void> {
  try {
    await revokeSessionId(sid);
  } catch (err) {
    console.error(JSON.stringify({ level: "error", msg: "session_revoke_failed", err: String(err) }));
  }
}

async function clearStaleSessionCookie(store: CookieStore): Promise<void> {
  clearCookie(store, SESSION_COOKIE);
}

/**
 * Write the admin's restore cookie at impersonation start. It carries the
 * admin's own envelope (sid, issue time, absolute expiry), so a restore
 * continues the admin's original login session and never extends it.
 */
export async function writeImpersonatorRestore(
  admin: SessionData,
  adminMeta: SessionEnvelopeMeta,
  impersonation: { impEndsAt: number; impSessionId?: string; subjectUserId: string },
): Promise<void> {
  const store = await cookies();
  const payload: ImpersonatorRestore = { admin, ...impersonation };
  const sealed = await sealSessionEnvelope(payload, { ...adminMeta, lastSeenAt: nowSeconds() });
  store.set(IMPERSONATOR_RESTORE_COOKIE, sealed, cookieOptions(adminMeta.expiresAt - nowSeconds()));
}

/**
 * End a "View As" session and put the admin's own session back. Used at the
 * hard expiry (from resolveSession) and by the explicit stop route. Sources,
 * in order: the restore cookie (keeps the admin's envelope), then the
 * snapshot inside an impersonation cookie sealed before restore cookies
 * existed (starts a fresh admin lifetime). Returns null when there is no
 * admin to restore or the admin's own session is revoked or expired.
 */
export async function restoreImpersonator(
  store: CookieStore,
  impersonationSession: SessionData | null,
  opts: { audit?: boolean } = {},
): Promise<{ session: SessionData; meta: SessionEnvelopeMeta } | null> {
  const opened = await openSessionEnvelope<ImpersonatorRestore>(store.get(IMPERSONATOR_RESTORE_COOKIE)?.value);
  const now = nowSeconds();
  let admin: SessionData | null = null;
  let continueFrom: WriteSessionOptions["continueFrom"];
  let subjectUserId = impersonationSession?.userId ?? "";
  let impSessionId = impersonationSession?.impSessionId;

  if (opened?.data?.admin && typeof opened.data.admin.userId === "string" && opened.sid && opened.expiresAt) {
    const verdict = evaluateEnvelope(opened, opened.data.admin.role, now);
    const revoked = await isSessionRevoked({ sid: opened.sid, userId: opened.data.admin.userId, issuedAt: opened.issuedAt });
    if (verdict.ok && !revoked) {
      admin = opened.data.admin;
      continueFrom = { sid: opened.sid, issuedAt: opened.issuedAt!, expiresAt: opened.expiresAt };
      subjectUserId = opened.data.subjectUserId || subjectUserId;
      impSessionId = opened.data.impSessionId ?? impSessionId;
    }
  } else if (impersonationSession?.impersonator) {
    const snap = impersonationSession.impersonator;
    admin = {
      userId: snap.userId,
      role: snap.role,
      accessToken: snap.accessToken,
      tenantId: snap.tenantId,
      ...(snap.permissions != null ? { permissions: snap.permissions } : {}),
    };
  }
  clearCookie(store, IMPERSONATOR_RESTORE_COOKIE);
  if (!admin) return null;

  let meta: SessionEnvelopeMeta;
  try {
    meta = await writeSession(admin, continueFrom ? { continueFrom } : undefined);
  } catch {
    // Read-only cookie context (server component): serve nothing for the
    // subject; a route handler or action on the next request restores.
    return null;
  }
  // The stop route writes its own impersonate.stop row; expiry is audited here.
  if (opts.audit !== false) await auditImpersonationExpired(admin, subjectUserId, impSessionId);
  return { session: admin, meta };
}

async function auditImpersonationExpired(admin: SessionData, subjectUserId: string, impSessionId: string | undefined): Promise<void> {
  if (!admin.tenantId) return;
  try {
    const { getDb } = await import("@/server/db/client");
    const { appendAudit } = await import("@/server/core/audit");
    const db = await getDb();
    await appendAudit(db, {
      tenantId: admin.tenantId,
      actorId: admin.userId,
      actorRole: admin.role,
      action: "impersonate.expired",
      resource: `user/${subjectUserId}`,
      subjectId: subjectUserId,
      outcome: "OK",
      details: { impSessionId: impSessionId ?? "" },
    });
  } catch {
    /* audit append must never strand the admin in the subject session */
  }
}

/** Revoke the current cookie's session id and clear both session cookies (sign-out). */
export async function endCurrentSession(): Promise<SessionResolution & { admin: SessionData | null }> {
  const resolution = await resolveSession({ verifyClerk: false });
  const store = await cookies();
  if (resolution.meta?.sid) await revokeQuietly(resolution.meta.sid);
  const restore = await openSessionEnvelope<ImpersonatorRestore>(store.get(IMPERSONATOR_RESTORE_COOKIE)?.value);
  if (restore?.sid) await revokeQuietly(restore.sid);
  clearCookie(store, SESSION_COOKIE);
  clearCookie(store, IMPERSONATOR_RESTORE_COOKIE);
  // While viewing as someone, the admin's own login (and its identity-svc
  // refresh family) is in the restore cookie, not in the session cookie.
  return { ...resolution, admin: restore?.data?.admin ?? null };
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
async function verifyClerkBackedSession(
  parsed: SessionData,
  meta: SessionEnvelopeMeta,
): Promise<{ session: SessionData; meta: SessionEnvelopeMeta } | null> {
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
    return { session: parsed, meta };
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
    // Same Clerk identity and session → the same AIVO login session
    // continues (its sid and absolute expiry are kept); a different binding
    // starts a new one.
    const continueFrom = boundToCurrentIdentity
      ? { sid: meta.sid, issuedAt: meta.issuedAt, expiresAt: meta.expiresAt }
      : undefined;
    let refreshedMeta: SessionEnvelopeMeta = continueFrom
      ? { ...continueFrom, lastSeenAt: Math.floor(Date.now() / 1000) }
      : meta;
    try {
      refreshedMeta = await writeSession(refreshed, {
        maxAgeSeconds: clerkSessionMaxAgeSeconds(result.data.expiresIn),
        ...(continueFrom ? { continueFrom } : {}),
      });
    } catch {
      // Server components may not write cookies — the refreshed session still
      // serves THIS request; the next route-handler/action call persists it.
    }
    return { session: refreshed, meta: refreshedMeta };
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
 * Route guard. Redirects to /signin when unauthenticated; otherwise returns
 * the user and whether their role is permitted (the caller renders the
 * PermissionDenied state when `allowed` is false).
 */
export async function requireRole(allowed: Role[]): Promise<{ user: User; allowed: boolean }> {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  return { user, allowed: allowed.includes(user.role) };
}
