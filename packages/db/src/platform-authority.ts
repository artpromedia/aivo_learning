/**
 * Per-request access-token authority (owner-approved R7, ported from
 * 56949f94da220ec09f9db57f46b13809958a420f on
 * origin/fix/admin-saas-authority-repairs).
 *
 * A signed access token lives for up to 15 minutes (2 h for a learner). A
 * valid signature proves only what was true at mint time; a session
 * deletion, a deactivation, a role change or a membership revocation made
 * since then is invisible to a signature-only validator. Services that own
 * the identity store call `installPlatformAuthority(db)` at boot, and every
 * `verifyJWT` of an access token then re-reads the current state.
 *
 * Token shapes (every mint site on main, see docs/security/access-token-authority.md):
 *
 *  - native session: `sid` is a sessions row id (uuid). Password, MFA,
 *    platform admin-login, SAML/OIDC SSO, OIDC RP, learner PIN, refresh,
 *    platform admin SSO exchange, workspace switch (keeps the login sid),
 *    web BFF stand-in (copies the sid), e2e test helpers. Requires a live,
 *    unexpired sessions row owned by `sub`, plus the account check.
 *  - Clerk session: `sid` is `clerk:<id>`. Customer roles only (the Clerk
 *    doors refuse platform roles). The Clerk session's liveness is Clerk's;
 *    the account check still applies.
 *  - session-less user token: uuid `sub`, no `sid` (pre-round-9 tokens,
 *    the legacy /api/admin/impersonate token, fixture tokens). Customer
 *    roles only; the account check applies. A legacy impersonation token
 *    (`impersonatedBy`) additionally requires the operator account to be
 *    active and still hold a platform role, and, when it names the
 *    operator's login session (`impersonatorSid`), that session to be live.
 *  - support access / View-As: `imp === true`. Validated by its own durable
 *    support-session verifier (verifySupportRead in production) and by the
 *    imp_exp/act/imp_sid shape check in verifyJWT; passed through here for
 *    customer roles, refused for platform roles.
 *  - service token: `sub` is not a uuid (e.g. `system:integration-svc:…`)
 *    and there is no user session to check. Passed through for customer
 *    roles (documented); refused for platform roles.
 *  - anything else (a platform role without a uuid sid, an unknown sid
 *    format): refused.
 *
 * Account check (one indexed read, one round trip): the user exists and is
 * not deactivated; for a home-tenant or platform token, users.role and
 * users.tenant_id equal the claims; for a switched-workspace token, an
 * active tenant_memberships row for (sub, tenantId) carries the claimed
 * role. `availableRoles` is then narrowed to the claimed role plus the
 * user's current user_roles rows in the token's tenant on the same plane
 * (staff vs customer); it never gains a role.
 *
 * Fail closed: a store error refuses the token (AccessTokenAuthorityUnavailable,
 * no query text in the message). No cache: the check reads current state
 * on every verification.
 */
import { sql } from "drizzle-orm";
import { installAccessTokenAuthority, isPlatformRole } from "@aivo/security";
import type { Database } from "./index.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type AccessTokenShape =
  | "native-session"
  | "clerk-session"
  | "sessionless-user"
  | "impersonation"
  | "service"
  | "unsupported";

/** A token whose authority no longer holds (or whose shape is refused). */
export class AccessTokenRevoked extends Error {
  readonly code = "access_token_revoked";
  constructor(readonly reason: string) {
    super(`access token refused: ${reason}`);
    this.name = "AccessTokenRevoked";
  }
}

/** The authority store could not answer; the token is refused (fail closed). */
export class AccessTokenAuthorityUnavailable extends Error {
  readonly code = "access_token_authority_unavailable";
  constructor() {
    super("access token authority store is unavailable");
    this.name = "AccessTokenAuthorityUnavailable";
  }
}

function claimString(v: unknown): string | null {
  return typeof v === "string" && v.length > 0 ? v : null;
}

/** Classify a verified access-token payload by the mint site that produced it. */
export function classifyAccessToken(payload: Record<string, unknown>): AccessTokenShape {
  const platform = isPlatformRole(claimString(payload.role));
  if (payload.imp === true) return platform ? "unsupported" : "impersonation";
  const sub = claimString(payload.sub);
  if (!sub || !UUID.test(sub)) return platform ? "unsupported" : "service";
  const sid = payload.sid;
  if (sid === undefined || sid === null) return platform ? "unsupported" : "sessionless-user";
  if (typeof sid !== "string") return "unsupported";
  if (UUID.test(sid)) return "native-session";
  if (sid.startsWith("clerk:") && sid.length > "clerk:".length) {
    return platform ? "unsupported" : "clerk-session";
  }
  return "unsupported";
}

interface AuthorityRow {
  role: string | null;
  tenant_id: string | null;
  deactivated: boolean;
  session_live: boolean | null;
  membership_role: string | null;
  learner_tenant_id: string | null;
  extra_roles: string[] | null;
  impersonator_role: string | null;
  impersonator_deactivated: boolean | null;
  impersonator_session_live: boolean | null;
}

function rowsOf(result: unknown): AuthorityRow[] {
  if (Array.isArray(result)) return result as AuthorityRow[];
  const rows = (result as { rows?: unknown } | null)?.rows;
  return Array.isArray(rows) ? (rows as AuthorityRow[]) : [];
}

/**
 * Decide one verified access-token payload against current state. Throws
 * AccessTokenRevoked or AccessTokenAuthorityUnavailable; narrows
 * `payload.availableRoles` in place on success.
 */
export async function checkAccessTokenAuthority(
  db: Database,
  payload: Record<string, unknown>,
): Promise<void> {
  const shape = classifyAccessToken(payload);
  if (shape === "impersonation" || shape === "service") return;
  if (shape === "unsupported") throw new AccessTokenRevoked("unsupported_token_shape");

  const sub = String(payload.sub);
  const role = claimString(payload.role);
  if (!role) throw new AccessTokenRevoked("role_missing");
  const platform = isPlatformRole(role);
  const tenantId = claimString(payload.tenantId);
  if (tenantId !== null && !UUID.test(tenantId)) throw new AccessTokenRevoked("tenant_invalid");
  const sid = shape === "native-session" ? String(payload.sid) : null;
  const learnerId = role === "LEARNER" ? claimString(payload.learnerId) : null;
  // Legacy /api/admin/impersonate token: it acts AS the customer, so the
  // account check reads the subject; the OPERATOR behind it is re-read too,
  // so deactivating the operator, taking away the platform role or ending
  // the operator login session that started it ends the impersonation at
  // once instead of at the token's expiry.
  const hasImpersonator = payload.impersonatedBy !== undefined && payload.impersonatedBy !== null;
  const impersonatedBy = hasImpersonator ? claimString(payload.impersonatedBy) : null;
  if (hasImpersonator && (!impersonatedBy || !UUID.test(impersonatedBy))) {
    throw new AccessTokenRevoked("unsupported_token_shape");
  }
  const hasImpersonatorSid = payload.impersonatorSid !== undefined && payload.impersonatorSid !== null;
  const impersonatorSid = hasImpersonatorSid ? claimString(payload.impersonatorSid) : null;
  if (hasImpersonatorSid && (!impersonatedBy || !impersonatorSid || !UUID.test(impersonatorSid))) {
    throw new AccessTokenRevoked("unsupported_token_shape");
  }

  let rows: AuthorityRow[];
  try {
    rows = rowsOf(
      await db.execute(sql`
        SELECT u.role::text AS role,
               u.tenant_id::text AS tenant_id,
               (u.deactivated_at IS NOT NULL) AS deactivated,
               ${
                 sid
                   ? sql`EXISTS (SELECT 1 FROM sessions s
                          WHERE s.id = ${sid}::uuid AND s.user_id = u.id
                            AND s.expires_at > (CURRENT_TIMESTAMP AT TIME ZONE 'UTC'))`
                   : sql`NULL::boolean`
               } AS session_live,
               ${
                 tenantId
                   ? sql`(SELECT m.role FROM tenant_memberships m
                          WHERE m.user_id = u.id AND m.tenant_id = ${tenantId}::uuid
                            AND m.status = 'active' LIMIT 1)`
                   : sql`NULL::text`
               } AS membership_role,
               ${
                 learnerId && UUID.test(learnerId)
                   ? sql`(SELECT l.tenant_id::text FROM learners l
                          WHERE l.id = ${learnerId}::uuid AND l.user_id = u.id LIMIT 1)`
                   : role === "LEARNER" && tenantId
                     ? // A learner token without a learnerId claim (the web
                       // BFF stand-in for a PIN session): the learner row of
                       // this user in the claimed tenant, read only for a
                       // legacy user row with no tenant.
                       sql`CASE WHEN u.tenant_id IS NULL THEN
                            (SELECT l.tenant_id::text FROM learners l
                              WHERE l.user_id = u.id AND l.tenant_id = ${tenantId}::uuid LIMIT 1)
                          END`
                     : sql`NULL::text`
               } AS learner_tenant_id,
               ${
                 tenantId && Array.isArray(payload.availableRoles)
                   ? sql`ARRAY(SELECT r.role::text FROM user_roles r
                          WHERE r.user_id = u.id AND r.tenant_id = ${tenantId}::uuid)`
                   : sql`ARRAY[]::text[]`
               } AS extra_roles,
               ${
                 impersonatedBy
                   ? sql`(SELECT o.role::text FROM users o WHERE o.id = ${impersonatedBy}::uuid)`
                   : sql`NULL::text`
               } AS impersonator_role,
               ${
                 impersonatedBy
                   ? sql`(SELECT (o.deactivated_at IS NOT NULL) FROM users o WHERE o.id = ${impersonatedBy}::uuid)`
                   : sql`NULL::boolean`
               } AS impersonator_deactivated,
               ${
                 impersonatedBy && impersonatorSid
                   ? sql`EXISTS (SELECT 1 FROM sessions os
                          WHERE os.id = ${impersonatorSid}::uuid AND os.user_id = ${impersonatedBy}::uuid
                            AND os.expires_at > (CURRENT_TIMESTAMP AT TIME ZONE 'UTC'))`
                   : sql`NULL::boolean`
               } AS impersonator_session_live
          FROM users u
         WHERE u.id = ${sub}::uuid
         LIMIT 1
      `),
    );
  } catch {
    throw new AccessTokenAuthorityUnavailable();
  }
  const current = rows[0];
  if (!current) throw new AccessTokenRevoked("account_missing");
  if (current.deactivated) throw new AccessTokenRevoked("account_deactivated");
  if (sid && current.session_live !== true) throw new AccessTokenRevoked("session_revoked");
  if (impersonatedBy) {
    if (current.impersonator_deactivated !== false || !isPlatformRole(current.impersonator_role)) {
      throw new AccessTokenRevoked("impersonator_revoked");
    }
    if (impersonatorSid && current.impersonator_session_live !== true) {
      throw new AccessTokenRevoked("impersonator_revoked");
    }
  }

  // A learner account created before users.tenant_id was always stamped
  // gets its tenant from the learner row the token names (pin login and
  // refresh mint `users.tenant_id ?? learners.tenant_id`).
  const homeTenant = current.tenant_id ?? current.learner_tenant_id ?? null;
  if (platform) {
    if (homeTenant !== tenantId || current.role !== role) {
      throw new AccessTokenRevoked("platform_authority_changed");
    }
  } else if (homeTenant === tenantId) {
    if (current.role !== role) throw new AccessTokenRevoked("role_changed");
  } else {
    // Workspace switching keeps the login sid: the authority for a token
    // scoped to another tenant is the active membership there.
    if (!tenantId || current.membership_role !== role) {
      throw new AccessTokenRevoked("membership_revoked");
    }
  }

  // Never add a role to an old bearer; drop revoked ones before any
  // active-role consumer reads the signed snapshot. Staff and customer
  // planes never mix.
  if (Array.isArray(payload.availableRoles)) {
    const allowed = new Set<string>([role]);
    for (const extra of current.extra_roles ?? []) {
      if (isPlatformRole(extra) === platform) allowed.add(extra);
    }
    payload.availableRoles = payload.availableRoles.filter(
      (r): r is string => typeof r === "string" && allowed.has(r),
    );
  }
}

/**
 * Install the current-state authority check into `@aivo/security`'s
 * verifyJWT for this process. Returns a restore function (tests).
 */
export function installPlatformAuthority(db: Database): () => void {
  return installAccessTokenAuthority((payload) => checkAccessTokenAuthority(db, payload));
}
