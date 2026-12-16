import { isPausedProvisionableRole } from "../lib/provisionable-roles.js";
import { exchangeWorkforceSso } from "../lib/workforce-sso.js";
import { WorkforceRefusal } from "../lib/workforce-claims.js";
import { canonicalWebOrigin } from "../lib/auth-abuse.js";
import { FastifyInstance } from "fastify";
import { createLogger } from "@aivo/observability";
import {
  users,
  sessions,
  tenants,
  learners,
  mfaCodes,
  passwordResetTokens,
  emailVerificationTokens,
  webauthnCredentials,
  mfaRecoveryCodes,
  auditEvents,
  appendAudit,
  adminSessions,
  passwordHistory,
  districtAdminInvites,
  teacherParentInvites,
  schools,
  adminAuditLog,
  tenantMemberships,
  districtSettings,
  emailOutbox,
  consumedStepUpJtis,
  withTenantContext,
} from "@aivo/db";
import {
  evaluatePassword,
  minLengthFor,
  isPasswordRotationDue,
  isInternalRoleForPolicy,
  PASSWORD_HISTORY_DEPTH,
  PLATFORM_ADMIN_ROLES,
  isPlatformRole,
  isEnterpriseAdminRole,
  isProvisionableOperatorRole,
  internalServiceToken,
  internalServiceTokenCandidates,
  matchesInternalServiceToken,
  emailLogHash,
} from "@aivo/security";
import { platformAdminLoginUrl } from "../lib/platform-links.js";
import { errorCode, identityRouteLog } from "../lib/route-log.js";
import {
  decideTenantSessionAccess,
  tenantSessionRefusalBody,
} from "../lib/released-family.js";
import {
  signJWT,
  verifyJWT,
  ADMIN_ENTERPRISE,
  encryptSecret,
  decryptSecret,
  hashOtpCode,
  timingSafeEqualHex,
  looksLikeRecoveryCode,
  type MfaChallengeJWT,
  type AuthSurface,
} from "@aivo/security";
import { eq, and, sql, gt, lt, isNull, isNotNull, inArray } from "drizzle-orm";
import crypto from "crypto";
import argon2 from "argon2";
import QRCode from "qrcode";
import { audited } from "@aivo/audit-client";
import { setSurfaceCookie, clearSurfaceCookie } from "../lib/surface-cookie.js";
import { loadAvailableRoles } from "../lib/available-roles.js";
import { permissionsForCurrentRole } from "../lib/permissions.js";
import { loadSchoolAssignments } from "../lib/school-assignments.js";
import { resolveSwitchRole, buildWorkspaces } from "../lib/workspace-membership.js";
import {
  isInternalRole,
  refreshTtlMs,
  MFA_FRESHNESS_MS,
  recordAdminLogin,
  gateAdminRefresh,
  bumpAdminActivity,
  idleDeadline,
  mfaDeadline,
} from "../services/admin-session.js";
import {
  generateRegistrationOptions,
  verifyRegistrationResponse,
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
} from "@simplewebauthn/server";
import {
  generateTotpSecret,
  verifyTotpCode,
  matchTotpCode,
  buildOtpauthUrl,
} from "../services/mfa-totp.js";
import { initiateMfa, pickMfaMethod, type MfaMethod } from "../services/mfa-initiate.js";
import {
  regenerateRecoveryCodes,
  countActiveRecoveryCodes,
  findRedeemableRecoveryCode,
  consumeRecoveryCode,
} from "../services/mfa-recovery.js";
import {
  isMfaLocked,
  recordMfaFailure,
  clearMfaFailures,
  lockoutSecondsRemaining,
} from "../services/mfa-lockout.js";
import { totpFactorVersion } from "../services/step-up.js";
import {
  challengeAllowsEmailOtp,
  challengeAllowsEmailResend,
  userMayUseTotp,
} from "../services/mfa-method-policy.js";
import {
  getRpId,
  getRpName,
  getExpectedOrigin,
  signWebauthnChallenge,
  verifyWebauthnChallengeToken,
} from "../services/mfa-webauthn.js";
import { getAuthPublicKeySchema, updateAuthSessionHeartbeatSchema } from "./schemas.js";
import { orgSsoBlocksPasswordLogin } from "./org-sso.js";
import { recordDistrictInviteAccepted } from "../lib/district-onboarding-observability.js";
import {
  verifyLearnerPin,
  verifyLearnerPinByLearnerId,
  importLearnerPinCredential,
} from "../services/learner-pin.js";
import { authEntryV2, platformStaffSsoRequired } from "../lib/auth-entry.js";
import { invitationContext } from "../lib/invitation-context.js";
import { clerkEnabled } from "../lib/clerk/config.js";
import { recordLegacyAuthUsage } from "../lib/clerk-observability.js";
import {
  checkEndpointRateLimit,
  INVITE_PREVIEW_SCOPE,
  INVITE_REQUEST_NEW_SCOPE,
  INVITE_PREVIEW_HOUR_LIMIT,
  INVITE_PREVIEW_DAY_LIMIT,
  INVITE_REQUEST_NEW_HOUR_LIMIT,
  INVITE_REQUEST_NEW_DAY_LIMIT,
} from "../lib/invite-rate-limit.js";

/** The password hash register writes. Exported so the test-mode fixture
 *  register route (test-helpers.ts) hashes with the very same function. */
export async function hashPassword(password: string): Promise<string> {
  return argon2.hash(password);
}

/**
 * The tenant a self-serve registration provisions for its account: each
 * persona gets its own fresh tenant so the new account is isolated and can be
 * scoped/upgraded later (staff typically then join an existing org via the
 * invite flow). Tenant type drives the licensing model downstream (see
 * users.ts seat enforcement): B2C_FAMILY → parent-pay, B2B_* → seat-licensed.
 * Shared with the test-mode fixture register route so both name it alike.
 */
export function selfServeTenantSpec(
  role: string,
  name: string,
): { type: "B2C_FAMILY" | "B2B_SCHOOL" | "B2B_DISTRICT"; name: string } {
  const TENANT_FOR_ROLE: Record<
    string,
    { type: "B2C_FAMILY" | "B2B_SCHOOL" | "B2B_DISTRICT"; name: string }
  > = {
    PARENT: { type: "B2C_FAMILY", name: `${name}'s Family` },
    TEACHER: { type: "B2B_SCHOOL", name: `${name}'s School` },
    SCHOOL_ADMIN: { type: "B2B_SCHOOL", name: `${name}'s School` },
    DISTRICT_ADMIN: { type: "B2B_DISTRICT", name: `${name}'s District` },
  };
  return TENANT_FOR_ROLE[role] ?? TENANT_FOR_ROLE.PARENT;
}

/**
 * Build the cross-host login URL the consumer login page should redirect a
 * misrouted user to. Production hosts are pinned to admin.aivolearning.com /
 * district.aivolearning.com (defense-in-depth + middleware host allowlist),
 * so the rejection payload MUST be an absolute URL on the correct host -
 * a relative `/login` would stay on the consumer host once host pinning is
 * enforced.
 *
 * In development (replit dev domain, localhost) we fall back to the same-host
 * relative path so the dev preview pane keeps working.
 *
 * Override with WEB_ADMIN_LOGIN_URL / WEB_DISTRICT_LOGIN_URL when running
 * against alternative hosts (staging, sandbox).
 */
function buildSurfaceLoginUrl(
  req: { headers: Record<string, string | string[] | undefined> },
  envVar: "WEB_ADMIN_LOGIN_URL" | "WEB_DISTRICT_LOGIN_URL",
  prodDefault: string,
  devPath: string,
): string {
  const override = process.env[envVar];
  if (override) return override;
  if (process.env.NODE_ENV === "production") return prodDefault;
  const host = (req.headers["x-forwarded-host"] || req.headers.host) as string | undefined;
  if (host && /aivolearning\.com$/i.test(host)) return prodDefault;
  return devPath;
}

function districtLoginUrl(req: { headers: Record<string, string | string[] | undefined> }): string {
  return buildSurfaceLoginUrl(
    req,
    "WEB_DISTRICT_LOGIN_URL",
    "https://district.aivolearning.com/login",
    "/login",
  );
}

type AdminLoginStage = "lookup" | "password" | "role_gate" | "mfa" | "session";
type AdminLoginCause =
  | "user_not_found"
  | "no_password_hash"
  | "password_hash_unverifiable"
  | "password_mismatch"
  | "wrong_surface_district"
  | "role_not_platform"
  | "deactivated"
  | "mfa_pending"
  | "mfa_delivery_failed"
  | "session_issued"
  | "exception";

const adminLoginLog = createLogger("identity-svc.admin-login");

/**
 * One line per /api/auth/admin-login attempt under the request id (adopted
 * from the platform BFF's x-request-id). Distinct internal causes; the
 * caller still sees only the generic 401. Never the email, password, or
 * any token — userId is the internal UUID, present only once a row matched.
 */
function logAdminLogin(fields: {
  requestId: string;
  stage: AdminLoginStage;
  cause: AdminLoginCause;
  status: number;
  userId?: string;
  durationMs: number;
  [k: string]: unknown;
}): void {
  const data = { event: "admin_login", ...fields };
  if (fields.status >= 500) adminLoginLog.error("admin-login", data);
  else adminLoginLog.info("admin-login", data);
}

function errorName(err: unknown): string {
  return err instanceof Error ? err.name : typeof err;
}

/** Postgres SQLSTATE from a pg error or a Drizzle wrapper's cause. */
function pgCode(err: unknown): string | undefined {
  const pick = (e: unknown): unknown =>
    e && typeof e === "object" && "code" in e ? (e as { code: unknown }).code : undefined;
  const cause = err && typeof err === "object" && "cause" in err ? (err as { cause: unknown }).cause : undefined;
  const code = pick(err) ?? pick(cause);
  return typeof code === "string" && /^[0-9A-Z]{5}$/.test(code) ? code : undefined;
}

async function verifyPassword(hash: string, password: string): Promise<boolean> {
  return argon2.verify(hash, password);
}

// Public negative attempts perform the same Argon2 work as an ordinary stored
// password. The digest is a dummy credential; matching it never authenticates.
const DUMMY_PASSWORD_DIGEST = "$argon2id$v=19$m=65536,t=3,p=4$Z2liZXJyaXNo$iGXEpMBTDYQ8G/71tF0qGjxRHEmR3gpGULcE93zUJVU";

async function verifyNegativePassword(password: string): Promise<void> {
  await verifyPassword(DUMMY_PASSWORD_DIGEST, password);
}

function hashRefreshToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

/**
 * ADR 0022: true when this user's tenant has cut adult sign-in over to
 * Clerk-only. Only meaningful while AUTH_PROVIDER != legacy — with Clerk off
 * globally the tenant policy is inert so a stray column value can never lock
 * anyone out. Platform staff bypass (break-glass parity with org-SSO).
 */
async function tenantRequiresClerkLogin(
  db: any,
  user: { tenantId: string | null; role: string },
): Promise<false | { org: string | null }> {
  if (!clerkEnabled()) return false;
  if ((PLATFORM_ADMIN_ROLES as readonly string[]).includes(user.role)) return false;
  if (!user.tenantId) return false;
  const [tenant] = await db
    .select({ authProvider: tenants.authProvider, name: tenants.name })
    .from(tenants)
    .where(eq(tenants.id, user.tenantId))
    .limit(1);
  if (tenant?.authProvider !== "clerk") return false;
  // The tenant's display name for the "right password, wrong door" screen —
  // disclosed strictly AFTER the successful credential check above the call
  // sites, so naming it reveals nothing the caller hasn't already proven.
  return { org: typeof tenant.name === "string" && tenant.name ? tenant.name : null };
}

/**
 * True when the request self-identifies as the cookieless native app via
 * `x-aivo-client: native`.
 *
 * React Native has no usable cookie jar (and the web BFF passthrough never
 * forwards Set-Cookie back to the device), so the httpOnly `refreshToken`
 * cookie the web relies on can never round-trip from mobile. Token-issuing
 * flows therefore ALSO return the raw refresh token in the JSON body — but
 * ONLY when this header is present — for on-device storage in
 * expo-secure-store; the app later presents it back in the body of
 * POST /api/auth/refresh. Browsers never send this header, so every web
 * response stays byte-identical (cookie-only) and the raw token is never
 * exposed to page JavaScript.
 */
function isNativeClient(req: { headers: Record<string, string | string[] | undefined> }): boolean {
  const raw = req.headers["x-aivo-client"];
  const value = Array.isArray(raw) ? raw[0] : raw;
  return typeof value === "string" && value.trim().toLowerCase() === "native";
}

/**
 * D14: a learner's safety_concern adult alerts (and any restricted disclosure
 * excerpt attached to them) cannot be erased by the direct delete routes.
 */
async function safetyRecordDeletionBlocks(db: any, learnerIds: string[]): Promise<Array<{ learner_id: string; family_only: boolean }>> {
  const ids = learnerIds.filter((id) => /^[0-9a-f-]{36}$/i.test(id));
  if (ids.length === 0) return [];
  // A record of unknown context counts as a family record by 0501's test (the
  // one the learner delete trigger uses to place it since 0508): a B2C_FAMILY
  // tenant, and a learner with no school and no active enrollment there.
  const rows = await db.execute(
    sql`select a.learner_id,
          bool_and(t.type is not distinct from 'B2C_FAMILY' and (
            a.service_context is not distinct from 'family'
            or (a.service_context is null and l.id is not null and l.school_id is null and not exists (
              select 1 from classroom_enrollments e join classrooms c on c.id = e.classroom_id
               where e.learner_id = a.learner_id and c.tenant_id = a.tenant_id and e.removed_at is null))
          )) as family_only
        from learner_adult_alerts a
        left join tenants t on t.id = a.tenant_id
        left join learners l on l.id = a.learner_id and l.tenant_id = a.tenant_id
        where a.reason = 'safety_concern' and a.learner_id in (${sql.join(ids.map((id) => sql`${id}::uuid`), sql`, `)})
        group by a.learner_id`,
  );
  return rows.rows ?? rows;
}

export async function learnersWithSafetyRecords(db: any, learnerIds: string[]): Promise<string[]> {
  return (await safetyRecordDeletionBlocks(db, learnerIds)).map((row) => row.learner_id);
}

const SAFETY_RECORD_RETAINED = {
  error: "safety_record_retained",
  detail:
    "This learner has a safeguarding record that must be kept. Contact the school's designated safeguarding lead or support to arrange deletion.",
};

const DELETION_REQUEST_REQUIRED = {
  error: "deletion_request_required",
  detail: "Submit a deletion request in Privacy settings to continue.",
  deletionRequestPath: "/parent/privacy/delete",
};

async function safetyRecordDeletionResponse(db: any, learnerIds: string[]) {
  const blocks = await safetyRecordDeletionBlocks(db, learnerIds);
  if (blocks.length === 0) return null;
  return blocks.every((row) => row.family_only) ? DELETION_REQUEST_REQUIRED : SAFETY_RECORD_RETAINED;
}

class DirectDeleteBlocked extends Error {
  constructor(readonly body: unknown) {
    super("direct_delete_blocked");
  }
}

/** Run under the caller's tenant so forced-RLS safety rows are visible to the preflight. */
function inDeletionTenant<T>(db: any, tenantId: unknown, fn: (tx: any) => Promise<T>): Promise<T> {
  return typeof tenantId === "string" && /^[0-9a-f-]{36}$/i.test(tenantId)
    ? withTenantContext(db, tenantId, fn)
    : db.transaction(fn);
}

function isSafetyRetainedRefusal(err: any): boolean {
  return /safety_record_retained/.test(`${err?.message ?? ""} ${err?.cause?.message ?? ""}`);
}

export async function deleteLearnerCascade(db: any, learnerId: string) {
  const dependentTables = [
    "assessment_attempts",
    "avatar_inventory",
    "badges",
    "brain_insights",
    "brain_recommendations",
    "brain_state_snapshots",
    "brain_states",
    "break_activities",
    "causal_analyses",
    "challenge_participants",
    "collaboration_invites",
    "currency_transactions",
    "functional_milestones",
    "gradebook_entries",
    "homework_sessions",
    "homework_assignments",
    "iep_documents",
    "iep_goals",
    "iep_profiles",
    "language_profiles",
    "leaderboard_entries",
    "learner_caregivers",
    "learner_functioning_levels",
    "learner_teachers",
    "learner_therapists",
    "learning_paths",
    "lesson_plans",
    "lesson_sessions",
    "parent_assessments",
    "parent_reported_events",
    "quest_progress",
    "sel_checkins",
    "sensory_profiles",
    "streaks",
    "therapy_goals",
    "therapy_sessions",
    "transition_plans",
    "tutor_sessions",
    "virtual_currency",
    "xp_events",
  ];

  for (const t of dependentTables) {
    await db.execute(sql.raw(`DELETE FROM "${t}" WHERE learner_id = '${learnerId}'`));
  }
  // Non-safety adult alerts ("I need a break") go with the learner; their
  // recipients cascade. Callers refuse first when a safety record exists.
  await db.execute(
    sql`DELETE FROM learner_adult_alerts WHERE learner_id = ${learnerId}::uuid AND reason <> 'safety_concern'`,
  );
  await db.execute(sql.raw(`DELETE FROM "learners" WHERE id = '${learnerId}'`));
}

async function deleteUserCascade(db: any, userId: string) {
  await db.execute(
    sql.raw(
      `DELETE FROM "consent_records" WHERE parent_id = '${userId}' OR child_id = '${userId}'`,
    ),
  );
  await db.execute(sql.raw(`DELETE FROM "collaboration_invites" WHERE invited_by = '${userId}'`));
  await db.execute(
    sql.raw(
      `DELETE FROM "learner_caregivers" WHERE caregiver_user_id = '${userId}' OR invited_by = '${userId}'`,
    ),
  );
  await db.execute(
    sql.raw(
      `DELETE FROM "learner_teachers" WHERE teacher_user_id = '${userId}' OR invited_by = '${userId}'`,
    ),
  );
  await db.execute(
    sql.raw(
      `DELETE FROM "learner_therapists" WHERE therapist_user_id = '${userId}' OR invited_by = '${userId}'`,
    ),
  );
  await db.execute(sql.raw(`DELETE FROM "lesson_plans" WHERE teacher_user_id = '${userId}'`));
  // Sprint 4: audit_events is append-only (audit_no_mutate trigger). Rows
  // for the deleted user are intentionally retained as forensic history;
  // user_id is nullable with no FK so the orphan reference is harmless.
  await db.execute(sql.raw(`DELETE FROM "subscriptions" WHERE user_id = '${userId}'`));
  await db.execute(sql.raw(`DELETE FROM "tutor_subscriptions" WHERE user_id = '${userId}'`));
  await db.execute(sql.raw(`DELETE FROM "sessions" WHERE user_id = '${userId}'`));
  await db.execute(sql.raw(`DELETE FROM "users" WHERE id = '${userId}'`));
}

async function verifyGoogleToken(
  idToken: string,
): Promise<{ email: string; name: string; googleId: string } | null> {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) return null;

  try {
    const response = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`,
    );
    if (!response.ok) return null;
    const payload = (await response.json()) as {
      aud?: string;
      iss?: string;
      email?: string;
      email_verified?: string;
      exp?: string;
      name?: string;
      sub?: string;
    };
    if (payload.aud !== clientId) return null;
    if (payload.iss !== "accounts.google.com" && payload.iss !== "https://accounts.google.com")
      return null;
    if (!payload.email || payload.email_verified !== "true") return null;
    if (payload.exp && Number(payload.exp) * 1000 < Date.now()) return null;
    return {
      email: payload.email,
      name: payload.name || payload.email.split("@")[0],
      googleId: payload.sub || "",
    };
  } catch {
    return null;
  }
}

const IS_PROD_AUTH = process.env.NODE_ENV === "production";
function requireCommsUrl(): string {
  const v = process.env.COMMS_SVC_URL || process.env.COMMS_SERVICE_URL;
  if (v) return v;
  if (IS_PROD_AUTH) throw new Error("identity-svc: COMMS_SVC_URL must be set in production");
  return "http://localhost:3003";
}
const COMMS_URL = requireCommsUrl();

/**
 * Client-supplied emails are matched and stored case-insensitively. Register
 * stores the lowercased address; lookups compare on lower(email) so accounts
 * created before normalization (mixed-case rows) keep working. Without this,
 * a signup as "Jane.Doe@Gmail.com" was unreachable forever: login, resend-
 * verification, and forgot-password all lowercase their input and matched
 * verbatim — "Invalid credentials" with every recovery path silently no-oping.
 */
const normalizeEmail = (email: string): string => email.trim().toLowerCase();
const emailMatches = (email: string) => sql`lower(${users.email}) = ${normalizeEmail(email)}`;

/**
 * Timing-safe receiver check for `x-internal-key`, accepting the shared
 * secret under EITHER env name (INTERNAL_SERVICE_TOKEN / INTERNAL_SERVICE_KEY
 * — see @aivo/security internal-service-token). Keeps the constant-time
 * comparison the previous single-candidate checks used.
 */
function timingSafeInternalKeyMatch(provided: string): boolean {
  // Every candidate is compared over SHA-256 digests: neither which one
  // matched nor any secret's length shows in the response time.
  return matchesInternalServiceToken(provided);
}

/** Verification links are valid for 24h — long enough to survive a delayed
 *  inbox without leaving an indefinitely-redeemable credential around. */
const EMAIL_VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000;

/**
 * Deterministic outbox dedupe key for one verification token. identity-svc
 * writes the canonical row under this key and sends the same key to comms-svc,
 * whose enqueue collapses onto that row instead of creating a second one.
 */
export function verifyEmailDedupeKey(userId: string, tokenHash: string): string {
  return `verify-email|${userId}|${tokenHash.slice(0, 16)}`;
}

/**
 * Cancel still-undelivered verification emails whose token is no longer
 * redeemable (retired by a newer link, or already used). Rows already in
 * `sending` belong to a worker and are left alone. Joining on the retired
 * token — rather than "every row but mine" — keeps parallel resends from
 * cancelling each other's live link.
 */
export async function supersedeRetiredVerificationEmails(db: any, userId: string): Promise<number> {
  const result = await db.execute(sql`
    UPDATE email_outbox AS e
    SET status = 'superseded',
        last_error = 'verification link retired before delivery',
        updated_at = now()
    FROM email_verification_tokens AS t
    WHERE t.user_id = ${userId}::uuid
      AND t.used_at IS NOT NULL
      AND e.dedupe_key = 'verify-email|' || t.user_id::text || '|' || left(t.token_hash, 16)
      AND e.status IN ('pending', 'failed')
    RETURNING e.id
  `);
  const rows = Array.isArray(result) ? result : ((result as { rows?: unknown[] })?.rows ?? []);
  return rows.length;
}

/**
 * Mint a single-use email-verification token and queue its link for delivery.
 *
 * Only the sha256 of the token is stored, any earlier unused token for the
 * user is retired first, and a comms failure never throws — registration and
 * resend must not fail because email is down.
 *
 * Delivery contract (one canonical outbox row per token):
 *   - the token and its `email_outbox` row are written in one transaction, so
 *     a minted link is always drainable by the comms-svc worker;
 *   - comms-svc receives the same dedupe key and enqueues onto that row, so a
 *     retried or lost-response dispatch cannot create a second message;
 *   - an HTTP 200 from comms means accepted-for-delivery only. identity-svc
 *     never marks the row `sent`; the worker does, with the provider id.
 */
async function queueEmailVerification(
  tx: any,
  user: { id: string; email: string | null; name: string | null },
) {
  if (!user.email) throw new Error("verification_email_required");
  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
  // Verification links must use our configured site, never a request header.
  const verifyUrl = `${canonicalWebOrigin()}/verify-email?token=${rawToken}`;
  const dedupeKey = verifyEmailDedupeKey(user.id, tokenHash);
  const name = user.name ?? "there";

  // Registration, resends and redemption share a per-user transaction lock.
  await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`verify-email:${user.id}`}))`);
  const [current] = await tx.select({ emailVerified: users.emailVerified, email: users.email })
    .from(users).where(eq(users.id, user.id)).for("update");
  if (!current || current.emailVerified || current.email !== user.email) return null;
  await tx
    .update(emailVerificationTokens)
    .set({ usedAt: new Date() })
    .where(and(eq(emailVerificationTokens.userId, user.id), sql`used_at IS NULL`));

  await tx.insert(emailVerificationTokens).values({
    userId: user.id,
    tokenHash,
    expiresAt: new Date(Date.now() + EMAIL_VERIFICATION_TTL_MS),
  });

  // Template fields mirror comms-svc's verify_email render so the worker
  // drains this row unchanged.
  await tx
    .insert(emailOutbox)
    .values({
      dedupeKey,
      sendKind: "template",
      toEmail: user.email,
      templateAlias: "verify_email",
      templateModel: { verifyUrl, name } as any,
      tag: "verify_email",
      metadata: { userId: user.id } as any,
      status: "pending",
    } as any)
    .onConflictDoNothing({
      target: emailOutbox.dedupeKey,
      // dedupe_key's unique index is partial (WHERE dedupe_key IS NOT
      // NULL), so the ON CONFLICT arbiter must carry the same predicate.
      where: sql`${emailOutbox.dedupeKey} is not null`,
    } as any);

  // Same transaction as the retirement, so a worker cannot reserve the
  // retired link's row in between.
  await supersedeRetiredVerificationEmails(tx, user.id);

  return { userId: user.id, email: user.email, verifyUrl, name, dedupeKey };
}

// The outbox is already committed. A communications outage cannot roll
// back the account or make the registration response disclose its status.
async function dispatchEmailVerification(
  db: any,
  queued: NonNullable<Awaited<ReturnType<typeof queueEmailVerification>>>,
  dispatchBudgetMs?: number,
): Promise<void> {
  const { userId, email, verifyUrl, name, dedupeKey } = queued;
  try {
    const commsRes = await fetch(`${COMMS_URL}/api/comms/internal/verify-email`, {
      ...(dispatchBudgetMs ? { signal: AbortSignal.timeout(dispatchBudgetMs) } : {}),
      method: "POST",
      headers: { "Content-Type": "application/json", "x-internal-key": internalServiceToken() },
      body: JSON.stringify({ to: email, verifyUrl, name, dedupeKey }),
    }).catch(() => null);

    if (!commsRes || !commsRes.ok) {
      const detail = commsRes
        ? `comms-svc rejected verify-email dispatch: HTTP ${commsRes.status}`
        : "comms-svc unreachable for verify-email dispatch";
      identityRouteLog.logger.error({ userId, detail }, "Failed to send verification email");
      // The row stays pending, so the drain worker still delivers it; only
      // the diagnostic is recorded.
      await db
        .update(emailOutbox)
        .set({ lastError: detail, updatedAt: new Date() } as any)
        .where(and(eq(emailOutbox.dedupeKey, dedupeKey), eq(emailOutbox.status, "pending")));
    }
  } catch (err) {
    identityRouteLog.logger.error({ err: errorCode(err), userId }, "verification dispatch failed");
  }
}

function generateMfaCode(): string {
  return crypto.randomInt(100000, 999999).toString();
}

async function createAndSendMfaCode(
  db: any,
  userId: string,
  email: string,
  name: string,
  purpose = "login",
): Promise<string> {
  await db
    .update(mfaCodes)
    .set({ used: true, usedAt: new Date() })
    .where(and(eq(mfaCodes.userId, userId), eq(mfaCodes.used, false)));

  const code = generateMfaCode();
  const [mfaRecord] = await db
    .insert(mfaCodes)
    .values({
      userId,
      codeHash: hashOtpCode(code),
      purpose,
      expiresAt: new Date(Date.now() + 10 * 60 * 1000),
    })
    .returning();

  const commsRes = await fetch(`${COMMS_URL}/api/comms/internal/mfa-code`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-internal-key": internalServiceToken()},
    body: JSON.stringify({ to: email, code, name }),
  }).catch(() => null);

  if (!commsRes || !commsRes.ok) {
    throw new Error("Failed to send MFA code email");
  }

  return mfaRecord.id;
}

/**
 * Which surface a challenge issued OUTSIDE a login door (e.g. the
 * authenticated enable flow) belongs to, derived from the holder's role.
 * Login doors never use this — each stamps its own surface explicitly.
 */
function surfaceForRole(role: string): AuthSurface {
  if (isPlatformRole(role)) return "platform";
  if (role === "DISTRICT_ADMIN") return "customer-enterprise";
  return "customer-public";
}

async function signMfaToken(
  userId: string,
  email: string,
  surface: AuthSurface,
  method: MfaMethod = "email",
): Promise<string> {
  const claims: MfaChallengeJWT = {
    sub: userId,
    tenantId: "",
    role: "",
    email,
    purpose: "mfa",
    mfaMethod: method,
    authSurface: surface,
    // Round 8 (universality): EVERY purpose-"mfa" token carries a one-time
    // id — this enable-flow challenge is consumed at confirm-enable.
    jti: crypto.randomUUID(),
  };
  return signJWT<MfaChallengeJWT>(claims, "15m");
}

/**
 * Common MFA challenge initiation used by every login flow. Picks the
 * strongest enrolled factor (passkey when STRONG_MFA, then TOTP, then email)
 * and only side-effects (sends an email OTP) when the method is "email".
 * The issuing door names its surface; completion doors enforce it
 * (red-team round 3 — a platform challenge never completes on a customer
 * door, and vice versa).
 */
async function startMfaForLogin(
  db: any,
  user: { id: string; email: string; name: string; mfaMethod: string | null },
  surface: AuthSurface,
  /** Primary-auth provider (round 9): "password" for the credential doors,
   *  "google" for the Google door — stamped into the challenge so the
   *  completed session's amr is honest. */
  provider = "password",
): Promise<{ mfaToken: string; mfaMethod: MfaMethod }> {
  const { mfaToken, mfaMethod } = await initiateMfa(db, user, surface, provider);
  if (mfaMethod === "email") {
    await createAndSendMfaCode(db, user.id, user.email, user.name);
  }
  return { mfaToken, mfaMethod };
}

/**
 * Honest primary-auth method reference (round 9): the amr token for the
 * PRIMARY authentication that opened an MFA challenge. Google is OIDC;
 * everything else on these doors is a password. Used to build the
 * completed session's amr instead of hard-assuming "pwd".
 */
function primaryAmr(provider: string | undefined): string {
  return provider === "google" ? "oidc" : "pwd";
}

// Derived from the canonical platform-role registry so a new internal role
// family (ENGINEERING, SECURITY, …) is MFA-forced the day it exists — the
// hand-copied list this replaces had already drifted once.
const MFA_FORCED_ROLES: string[] = [...PLATFORM_ADMIN_ROLES, "DISTRICT_ADMIN"];

function roleForcesMfa(role: string): boolean {
  return MFA_FORCED_ROLES.includes(role) || (authEntryV2() && isEnterpriseAdminRole(role));
}

/**
 * Sprint 8: districts can opt every staff account in their tenant into
 * forced MFA via `district_settings.featureOverrides.forceMfa = true`.
 * Returns true if the user must complete MFA at login regardless of
 * their personal `mfaEnabled` flag. Pure-function override on top of
 * the role-based default — never *removes* a forced role.
 */
async function isTenantForcingMfa(db: any, tenantId: string | null | undefined): Promise<boolean> {
  if (!tenantId) return false;
  const { districtSettings } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [s] = await db
    .select({ overrides: districtSettings.featureOverrides })
    .from(districtSettings)
    .where(eq(districtSettings.tenantId, tenantId))
    .limit(1);
  return !!(s?.overrides as any)?.forceMfa;
}

async function policyRequiresMfa(
  db: any,
  user: { id?: string; role: string; mfaEnabled?: boolean | null; tenantId?: string | null },
): Promise<boolean> {
  if (roleForcesMfa(user.role)) return true;
  if (authEntryV2() && user.id && user.tenantId) {
    const roles = await loadAvailableRoles(db, user.id, user.role, user.tenantId);
    if (roles.some(isEnterpriseAdminRole)) return true;
  }
  // Tenant-wide force-MFA: applies to all non-anon users in the tenant
  // including TEACHER/THERAPIST/CAREGIVER who would otherwise be opt-in.
  return await isTenantForcingMfa(db, user.tenantId);
}

export async function mfaRequiredFor(
  db: any, user: { id?: string; role: string; mfaEnabled?: boolean | null; tenantId?: string | null },
): Promise<boolean> {
  return user.mfaEnabled === true || policyRequiresMfa(db, user);
}

/**
 * Drizzle returns timestamp columns as `Date` with the pg driver but as
 * ISO strings in some test/serialized paths. Normalize to a real `Date`
 * (or `null`) so password-policy helpers can rely on `.getTime()`.
 */
function toDate(value: Date | string | null | undefined): Date | null {
  if (!value) return null;
  if (value instanceof Date) return value;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * Returns true when the given user must change their password before
 * they're allowed to use any other surface. Mirrors the logic in
 * `/api/auth/refresh` so SPA and mobile callers can drive a forced-rotation
 * UX directly off the login response without needing a follow-up refresh.
 */
function computeMustChangePassword(user: {
  mustChangePassword?: boolean | null;
  passwordChangedAt?: Date | string | null;
  role: string;
}): boolean {
  return (
    !!user.mustChangePassword || isPasswordRotationDue(toDate(user.passwordChangedAt), user.role)
  );
}

type AccessTokenUser = {
  id: string;
  tenantId: string;
  role: string;
  email?: string | null;
  name?: string | null;
  schoolId?: string | null;
  learnerId?: string | null;
};

/**
 * Session context threaded into minted access tokens (ninth red-team
 * round): `sid` is the STABLE login-session id (the sessions row id, or
 * `clerk:<clerk session id>`), identical across every refresh and BFF
 * re-mint of the same login session; amr/acr/authTime preserve the
 * assurance context the session was ESTABLISHED with, so a federated
 * (SAML/OIDC) or MFA login never silently downgrades on refresh.
 */
export type AccessTokenSessionCtx = {
  sid?: string | null;
  amr?: string[] | null;
  acr?: string | null;
  /** Epoch ms when the primary authentication completed. */
  authTime?: number | Date | null;
};

function isRecentMfa(acr: unknown, authenticatedAt: number | undefined): boolean {
  if (acr !== "aal2" || authenticatedAt === undefined || !Number.isFinite(authenticatedAt)) return false;
  const elapsed = Date.now() - authenticatedAt;
  return elapsed >= 0 && elapsed < MFA_FRESHNESS_MS;
}

function sessionCtxClaims(ctx?: AccessTokenSessionCtx): Record<string, unknown> {
  if (!ctx) return {};
  const authTimeMs =
    ctx.authTime instanceof Date ? ctx.authTime.getTime() : ctx.authTime ?? null;
  return {
    ...(ctx.sid ? { sid: ctx.sid } : {}),
    ...(ctx.amr && ctx.amr.length ? { amr: ctx.amr } : {}),
    ...(ctx.acr ? { acr: ctx.acr } : {}),
    ...(authTimeMs ? { auth_time: Math.floor(authTimeMs / 1000) } : {}),
  };
}

export async function buildAccessTokenClaims(
  db: any,
  user: AccessTokenUser,
  sessionCtx?: AccessTokenSessionCtx,
) {
  // School-scoped admins (SCHOOL_ADMIN, SPED_LEAD) get the FULL set of their
  // active assignments in `availableSchoolIds` (ADMIN-SCOPE-001). Legacy
  // `schoolId` continues to be the primary school so nothing on the wire
  // breaks; the new claim is purely additive and absent for everyone else.
  const SCHOOL_SCOPED_ROLES = ["SCHOOL_ADMIN", "SPED_LEAD"];
  let availableSchoolIds: string[] | undefined;
  if (user.tenantId && SCHOOL_SCOPED_ROLES.includes(user.role)) {
    const assignments = await loadSchoolAssignments(
      db,
      user.id,
      user.tenantId,
      SCHOOL_SCOPED_ROLES,
    );
    if (assignments.length > 0) {
      availableSchoolIds = assignments.map((a) => a.schoolId);
    }
  }
  const allRoles = await loadAvailableRoles(db, user.id, user.role, authEntryV2() ? user.tenantId ?? null : undefined);
  const proofTime = sessionCtx?.authTime instanceof Date ? sessionCtx.authTime.getTime() : sessionCtx?.authTime ?? undefined;
  const availableRoles = authEntryV2() && !isPlatformRole(user.role)
    ? allRoles.filter(role => !isPlatformRole(role) && (role === user.role || !isEnterpriseAdminRole(role) || isRecentMfa(sessionCtx?.acr, proofTime)))
    : allRoles;
  return {
    sub: user.id,
    tenantId: user.tenantId,
    role: user.role,
    // Explicit token family (ninth red-team round): bearer validators'
    // default policy refuses any purpose-carrying token; this marks the
    // genuine article.
    token_use: "access" as const,
    availableRoles,
    permissions: permissionsForCurrentRole(user.role),
    email: user.email || undefined,
    name: user.name || undefined,
    ...(user.schoolId ? { schoolId: user.schoolId } : {}),
    ...(availableSchoolIds && availableSchoolIds.length > 0
      ? { availableSchoolIds }
      : {}),
    ...(user.learnerId ? { learnerId: user.learnerId } : {}),
    ...sessionCtxClaims(sessionCtx),
  };
}

export async function mintAccessToken(
  db: any,
  user: AccessTokenUser,
  expiresIn: string = "15m",
  sessionCtx?: AccessTokenSessionCtx,
): Promise<string> {
  return signJWT(await buildAccessTokenClaims(db, user, sessionCtx), expiresIn);
}

/**
 * TEST-ONLY mint-boundary hook (red-team round 5). The DB-backed suite sets
 * `beforeFinalMint` to flip the user's role between factor verification and
 * the locked final reauthorization, deterministically reproducing the race
 * the mint boundary closes. Consulted ONLY under the same predicate that
 * gates the test-only routes (IDENTITY_TEST_MODE=1 outside production) —
 * inert everywhere else.
 */
export const mfaMintBoundaryTestHook: {
  beforeFinalMint:
    | null
    | ((info: { door: "customer" | "platform"; userId: string }) => void | Promise<void>);
} = { beforeFinalMint: null };

/**
 * Why a single-use token (password reset, email verification) was refused,
 * for the log line (X19). Never returned to the caller, which always gets
 * the same "Invalid or expired" answer.
 */
export function tokenRejectionReason(
  record: { usedAt?: Date | string | null; expiresAt?: Date | string | null } | null | undefined,
  now: Date = new Date(),
): "token_unknown" | "token_used" | "token_expired" {
  if (!record) return "token_unknown";
  if (record.usedAt) return "token_used";
  return record.expiresAt && new Date(record.expiresAt) < now ? "token_expired" : "token_unknown";
}

// Accounts created through this flow need email proof before a password
// login. Preserve the pre-existing rules for legacy and federated accounts.
function awaitingRegistrationProof(user: { provisionedBy?: string | null; emailVerified?: boolean | null }): boolean {
  return user.provisionedBy === "self_registration" && !user.emailVerified;
}

export async function registerAuthRoutes(app: FastifyInstance) {
  app.addHook("onRequest", async (request, reply) => {
    if (request.method !== "POST") return;
    const path = request.url.split("?", 1)[0];
    if (authEntryV2() && clerkEnabled() && ["/api/auth/accept-invite", "/api/auth/join-organization"].includes(path)) {
      return reply.header("cache-control", "no-store").code(403).send({ error: "verified_invitation_required" });
    }
    // Platform staff password doors close only when workforce SSO is the
    // required staff sign-in (PLATFORM_STAFF_SSO_REQUIRED="true"). This is
    // deliberately not tied to AIVO_AUTH_ENTRY_V2 (customer account entry).
    if (platformStaffSsoRequired() && (path === "/api/auth/admin-login" || path === "/api/auth/admin/verify-mfa" ||
        path === "/api/auth/admin/mfa/resend" || path.startsWith("/api/auth/admin/mfa/webauthn/login/"))) {
      return reply.header("cache-control", "no-store").code(403).send({ error: "workforce_sso_required" });
    }
  });
  app.get("/api/auth/public-key", { schema: getAuthPublicKeySchema }, async (_req, reply) => {
    const { getPublicKeyPEM } = await import("@aivo/security");
    const pem = await getPublicKeyPEM();
    if (!pem) {
      return reply.status(503).send({ error: "Keys not initialized" });
    }
    return { publicKey: pem, algorithm: "RS256" };
  });

  app.post(
    "/api/auth/register",
    {
      schema: {
        tags: ["Auth"],
        body: {
          type: "object",
          required: ["email", "password", "name", "role"],
          properties: {
            email: { type: "string", format: "email" },
            password: { type: "string", minLength: 8 },
            name: { type: "string", minLength: 1 },
            // Self-serve personas. PARENT provisions a B2C_FAMILY tenant;
            // staff personas provision a B2B tenant (see TENANT_FOR_ROLE).
            role: {
              type: "string",
              enum: ["PARENT", "TEACHER", "SCHOOL_ADMIN", "DISTRICT_ADMIN"],
            },
          },
        },
      },
    },
    async (req, reply) => {
      if (authEntryV2()) {
        // Uniform response for every address/role. Family registration and
        // bot protection belong to the standalone Clerk signup surface.
        return reply.header("cache-control", "no-store").status(410).send({ error: "use_family_signup" });
      }
      const { email: rawEmail, password, name, role } = req.body as any;
      const email = normalizeEmail(rawEmail);
      const db = (app as any).db;

      // A public attempt never proves ownership. Evaluate the same policy and
      // perform the same expensive hash before consulting the account table.
      const policy = await evaluatePassword(password, { role, email, name });
      if (!policy.ok) {
        return reply.header("cache-control", "no-store").status(400).send({
          error: "Password does not meet our policy",
          reasons: policy.reasons,
          strengthScore: policy.strengthScore,
          minLength: minLengthFor(role),
        });
      }
      const newHash = await hashPassword(password);
      const started = performance.now();

      // Each self-serve persona gets its own freshly-provisioned tenant
      // (see selfServeTenantSpec).
      const tenantSpec = selfServeTenantSpec(role, name);

      let created: Awaited<ReturnType<typeof queueEmailVerification>>;
      try {
        created = await db.transaction(async (tx: any) => {
          // The lower(email) index is not unique. Serialize this specific
          // normalized address across instances before allocating a tenant.
          await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${"registration:" + email}, 0))`);
          const [existing] = await tx.select({ id: users.id }).from(users).where(emailMatches(email)).limit(1);
          if (existing) return null;
          const [tenant] = await tx.insert(tenants).values(tenantSpec).returning();
          const [user] = await tx.insert(users).values({
            tenantId: tenant.id,
            email,
            passwordHash: newHash,
            name,
            role,
            passwordChangedAt: new Date(),
            provisionedBy: "self_registration",
            emailVerified: false,
          }).returning();
          await tx.insert(passwordHistory).values({ userId: user.id, passwordHash: newHash });
          await appendAudit(tx, "audit_events", auditEvents, {
            tenantId: tenant.id,
            userId: user.id,
            eventType: "REGISTER",
            resourceType: "user",
            resourceId: user.id,
            details: { role, email, tenantType: tenantSpec.type },
            ipAddress: req.headers["x-forwarded-for"]?.toString().split(",")[0]?.trim() || req.ip || null,
            userAgent: (req.headers["user-agent"] as string) || null,
          });
          // Commit registration, proof and outbox together or none of them.
          const queued = await queueEmailVerification(tx, user);
          if (!queued) throw new Error("registration_verification_not_queued");
          return queued;
        });
      } catch (err) {
        identityRouteLog.logger.error({ err: errorCode(err), requestId: req.id }, "Registration write failed");
        return reply.header("cache-control", "no-store").status(503).send({ error: "Registration unavailable" });
      }

      if (created) {
        await dispatchEmailVerification(db, created, 400);
      } else {
        identityRouteLog.logger.info({ requestId: req.id }, "registration already on file");
      }
      // Bound the dispatch wait and absorb ordinary write-time differences.
      // Do not mint an access token, refresh session, or surface cookie here.
      const remaining = 650 - (performance.now() - started);
      if (remaining > 0) await new Promise((resolve) => setTimeout(resolve, remaining));
      return reply.header("cache-control", "no-store").status(200).send({ status: "check_email" });
    },
  );

  app.post(
    "/api/auth/login",
    {
      schema: {
        tags: ["Auth"],
        body: {
          type: "object",
          required: ["email", "password"],
          properties: {
            email: { type: "string", format: "email" },
            password: { type: "string" },
          },
        },
      },
    },
    async (req, reply) => {
      const { email, password } = req.body as any;
      const db = (app as any).db;

      const [user] = await db.select().from(users).where(emailMatches(email)).limit(1);
      if (!user || !user.passwordHash || awaitingRegistrationProof(user)) {
        await verifyNegativePassword(password);
        return reply.status(401).send({ error: "Invalid credentials" });
      }

      if (user.deactivatedAt && !authEntryV2()) {
        return reply.status(403).send({ error: "Account has been deactivated. Contact support." });
      }

      const valid = authEntryV2()
        ? await verifyPassword(user.passwordHash, password).catch(async () => { await verifyNegativePassword(password); return false; })
        : await verifyPassword(user.passwordHash, password);
      if (!valid) {
        return reply.status(401).send({ error: "Invalid credentials" });
      }

      if (user.deactivatedAt) {
        return reply.status(403).send({ error: "Account has been deactivated. Contact support." });
      }

      if (isPlatformRole(user.role)) {
        // Typed contract, one shape on every customer door (red-team round 3):
        // the credential was just verified, so naming the control plane
        // discloses nothing the caller hasn't proven (§17 carve-out) — and no
        // customer session, MFA challenge, or clerk policy hint ever follows.
        try {
          await appendAudit(db, "audit_events", auditEvents, {
            tenantId: user.tenantId || null,
            userId: user.id,
            eventType: "ADMIN_LOGIN_FAILURE",
            resourceType: "user",
            resourceId: user.id,
            details: { email, reason: "platform_surface", surface: "public" },
            ipAddress:
              req.headers["x-forwarded-for"]?.toString().split(",")[0]?.trim() || req.ip || null,
            userAgent: (req.headers["user-agent"] as string) || null,
          });
        } catch {
          // best-effort audit; the refusal itself must never depend on it
        }
        return reply.status(403).send({
          error: "platform_surface_required",
          next: platformAdminLoginUrl(),
        });
      }

      // Round 2 suspension enforcement: a suspended workspace refuses BEFORE
      // any MFA challenge is sent or session minted (shared decision; the
      // released-family exemption applies). After credential verification,
      // so the refusal discloses nothing to a caller without the password.
      const tenantAccess = await decideTenantSessionAccess(db, user);
      if (!tenantAccess.allowed) {
        return reply.status(tenantAccess.status).send(tenantSessionRefusalBody());
      }

      // ADR 0022 (per-tenant auth policy): a tenant cut over to Clerk-only
      // adult sign-in refuses legacy password login. Platform staff are
      // exempt (break-glass parity with org-SSO enforcement), and the
      // credential is intentionally verified FIRST so this branch stays
      // enumeration-safe. Legacy hashes are retained either way (rollback).
      const clerkDoor = await tenantRequiresClerkLogin(db, user);
      if (clerkDoor) {
        return reply.status(403).send({
          error: "clerk_required",
          message: "This account signs in with the new Aivo sign-in experience.",
          ...(clerkDoor.org ? { org: clerkDoor.org } : {}),
        });
      }
      recordLegacyAuthUsage("public");

      const mfaRequired = await mfaRequiredFor(db, user);
      if (mfaRequired) {
        if (!user.mfaEnabled && roleForcesMfa(user.role)) {
          await db.update(users).set({ mfaEnabled: true }).where(eq(users.id, user.id));
        }
        try {
          const challenge = await startMfaForLogin(db, {
            id: user.id,
            email: user.email!,
            name: user.name,
            mfaMethod: user.mfaMethod,
          }, "customer-public");
          return { mfaPending: true, mfaToken: challenge.mfaToken, mfaMethod: challenge.mfaMethod };
        } catch (err) {
          identityRouteLog.logger.error({ err }, "mfa: failed to start login challenge");
          return reply
            .status(502)
            .send({ error: "Failed to send verification code. Please try again." });
        }
      }

      const clientIp =
        req.headers["x-forwarded-for"]?.toString().split(",")[0]?.trim() || req.ip || null;
      await db
        .update(users)
        .set({
          lastLoginAt: new Date(),
          lastLoginIp: clientIp,
        })
        .where(eq(users.id, user.id));

      // Stable session id + auth context (round 9).
      const sessionId = crypto.randomUUID();
      const authTime = new Date();
      const accessToken = await mintAccessToken(db, user, "15m", {
        sid: sessionId,
        amr: ["pwd"],
        acr: "aal1",
        authTime,
      });

      const rawRefreshToken = crypto.randomUUID();
      const ttlMs = refreshTtlMs(user.role);
      await db.insert(sessions).values({
        id: sessionId,
        userId: user.id,
        refreshToken: hashRefreshToken(rawRefreshToken),
        expiresAt: new Date(Date.now() + ttlMs),
        provider: "password",
        amr: JSON.stringify(["pwd"]),
        acr: "aal1",
        authenticatedAt: authTime,
      });
      if (isInternalRole(user.role)) {
        await recordAdminLogin(
          db,
          user.id,
          hashRefreshToken(rawRefreshToken),
          req.headers,
          clientIp,
        );
      }

      reply.setCookie("refreshToken", rawRefreshToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: Math.floor(ttlMs / 1000),
      });
      await setSurfaceCookie(reply, user.role);

      return {
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
          tenantId: user.tenantId,
        },
        accessToken,
        mustChangePassword: computeMustChangePassword(user),
        // Native (cookieless) callers also receive the raw refresh token in
        // the body — see isNativeClient. Absent for web, whose responses
        // (and httpOnly cookie behavior above) are unchanged.
        ...(isNativeClient(req) ? { refreshToken: rawRefreshToken } : {}),
      };
    },
  );

  // Strict surface separation: /api/auth/admin-login is for INTERNAL staff
  // only. DISTRICT_ADMIN must use /api/auth/district-login (different host
  // in production: district.aivolearning.com). The middleware also enforces
  // this at the edge, but rejecting cleanly here gives a better UX with an
  // explicit redirect hint instead of a generic "Invalid credentials".
  // The canonical platform staff registry — one source, no drift.
  const ADMIN_ROLES: readonly string[] = PLATFORM_ADMIN_ROLES;

  app.post(
    "/api/auth/admin-login",
    {
      schema: {
        tags: ["Auth"],
        body: {
          type: "object",
          required: ["email", "password"],
          properties: {
            email: { type: "string", format: "email" },
            password: { type: "string" },
          },
        },
      },
    },
    async (req, reply) => {
      // Control-plane door: only the platform BFF (apps/platform-admin,
      // server-side) may call it, with the shared internal service key. The
      // public ingress routes /api/auth/* on customer hosts to this service,
      // so without this gate a staff password could be tested (and an MFA
      // email triggered) from outside the Cloudflare Access edge that guards
      // admin.aivolearning.com. Same check as /api/auth/admin/verify-mfa.
      const providedKey = (req.headers["x-internal-key"] as string | undefined) ?? "";
      if (internalServiceTokenCandidates().length === 0 || !timingSafeInternalKeyMatch(providedKey)) {
        reply.header("cache-control", "no-store");
        return reply.status(401).send({ error: "unauthorized" });
      }
      const { email, password } = req.body as any;
      const db = (app as any).db;

      const genericError = "Invalid credentials";
      const started = Date.now();
      let stage: AdminLoginStage = "lookup";
      let userId: string | undefined;
      reply.header("x-request-id", req.id);
      const outcome = (cause: AdminLoginCause, status: number, extra: Record<string, unknown> = {}) =>
        logAdminLogin({ requestId: req.id, stage, cause, status, userId, durationMs: Date.now() - started, ...extra });

      try {
        const [user] = await db.select().from(users).where(emailMatches(email)).limit(1);
        if (!user || !user.passwordHash || awaitingRegistrationProof(user)) {
          await verifyNegativePassword(password);
          userId = user?.id;
          outcome(user ? "no_password_hash" : "user_not_found", 401);
          return reply.status(401).send({ error: genericError });
        }
        userId = user.id;

        stage = "password";
        let validPw: boolean;
        try {
          validPw = await verifyPassword(user.passwordHash, password);
        } catch (err) {
          // argon2 throws on a hash it cannot parse (e.g. an imported
          // non-argon2 hash). Account-specific: refuse generically, name it
          // internally.
          await verifyNegativePassword(password);
          outcome("password_hash_unverifiable", 401, { errName: errorName(err) });
          return reply.status(401).send({ error: genericError });
        }
        if (!validPw) {
          outcome("password_mismatch", 401);
          return reply.status(401).send({ error: genericError });
        }

        stage = "role_gate";
        if (user.role === "DISTRICT_ADMIN") {
          outcome("wrong_surface_district", 403);
          // Wrong surface — bounce them to district sign-in with a clear hint.
          return reply.status(403).send({
            error: "District administrators must sign in at district.aivolearning.com.",
            redirectTo: districtLoginUrl(req),
            wrongSurface: "district",
          });
        }

        if (!ADMIN_ROLES.includes(user.role)) {
          outcome("role_not_platform", 401);
          return reply.status(401).send({ error: genericError });
        }

        if (user.deactivatedAt) {
          outcome("deactivated", 401);
          return reply.status(401).send({ error: genericError });
        }

        stage = "mfa";
        if (await mfaRequiredFor(db, user)) {
          if (!user.mfaEnabled) {
            await db
              .update(users)
              .set({ mfaEnabled: true, mfaMethod: "email" })
              .where(eq(users.id, user.id));
          }
          try {
            const challenge = await startMfaForLogin(db, {
              id: user.id,
              email: user.email!,
              name: user.name,
              mfaMethod: user.mfaMethod,
            }, "platform");
            outcome("mfa_pending", 200, { mfaMethod: challenge.mfaMethod });
            return { mfaPending: true, mfaToken: challenge.mfaToken, mfaMethod: challenge.mfaMethod };
          } catch (err) {
            outcome("mfa_delivery_failed", 503, { errName: errorName(err), dbCode: pgCode(err) });
            return reply
              .status(503)
              .send({ error: "Failed to send verification code. Please try again.", code: "MFA_DELIVERY_FAILED" });
          }
        }

        stage = "session";

        const clientIp =
          req.headers["x-forwarded-for"]?.toString().split(",")[0]?.trim() || req.ip || null;
        await db
          .update(users)
          .set({
            lastLoginAt: new Date(),
            lastLoginIp: clientIp,
          })
          .where(eq(users.id, user.id));

        // Stable session id + auth context (round 9).
        const sessionId = crypto.randomUUID();
        const authTime = new Date();
        const accessToken = await mintAccessToken(db, user, "15m", {
          sid: sessionId,
          amr: ["pwd"],
          acr: "aal1",
          authTime,
        });

        const rawRefreshToken = crypto.randomUUID();
        const ttlMs = refreshTtlMs(user.role);
        const hashedRT = hashRefreshToken(rawRefreshToken);
        await db.insert(sessions).values({
          id: sessionId,
          userId: user.id,
          refreshToken: hashedRT,
          expiresAt: new Date(Date.now() + ttlMs),
          provider: "password",
          amr: JSON.stringify(["pwd"]),
          acr: "aal1",
          authenticatedAt: authTime,
        });
        if (isInternalRole(user.role)) {
          await recordAdminLogin(db, user.id, hashedRT, req.headers, clientIp);
        }

        reply.setCookie("refreshToken", rawRefreshToken, {
          httpOnly: true,
          secure: process.env.NODE_ENV === "production",
          sameSite: "lax",
          path: "/",
          maxAge: Math.floor(ttlMs / 1000),
        });
        await setSurfaceCookie(reply, user.role);

        outcome("session_issued", 200);
        return {
          user: {
            id: user.id,
            email: user.email,
            name: user.name,
            role: user.role,
            tenantId: user.tenantId,
          },
          accessToken,
        };
      } catch (err) {
        // Anything above that threw (DB outage, missing column/table after a
        // bad migration, token-mint failure): generic 503 to the caller, the
        // failing stage + Postgres SQLSTATE in the log. Never err.message —
        // Drizzle embeds the query and its bound params (the email) there.
        outcome("exception", 503, { errName: errorName(err), dbCode: pgCode(err) });
        return reply
          .status(503)
          .send({ error: "Sign-in is temporarily unavailable.", code: "ADMIN_LOGIN_UNAVAILABLE" });
      }
    },
  );

  // Server-to-server exchange. Identity rechecks the original signed IdP assertion.
  app.post<{ Body: {idToken:string;nonce:string} }>("/api/auth/admin-sso-exchange", {
    schema:{tags:["Auth"],body:{type:"object",additionalProperties:false,required:["idToken","nonce"],
      properties:{idToken:{type:"string",minLength:32,maxLength:32768},nonce:{type:"string",minLength:16,maxLength:256}}}},
  },async(req,reply)=>{
    if (!internalServiceTokenCandidates().length) return reply.code(503).send({error:"identity_unavailable"});
    if (!timingSafeInternalKeyMatch(String(req.headers["x-internal-key"]??""))) return reply.code(401).send({error:"unauthorized"});
    try {
      return await exchangeWorkforceSso((app as any).db,req.body,req.id,
        async (tx,user,sid,authTime)=>signJWT({...(await buildAccessTokenClaims(tx,user,{sid,authTime})),
          aud:"aivo:workforce", workforceRealm:"workforce.v1"},"15m"));
    } catch(e) {
      if(e instanceof WorkforceRefusal) return reply.code(e.status).send({error:e.code});
      return reply.code(503).send({error:"workforce_authority_unavailable"});
    }
  });

  // district.aivolearning.com is the shared district-tier surface: it admits
  // DISTRICT_ADMIN, SCHOOL_ADMIN, and SPED_LEAD (the three tenant-scoped
  // admin roles that operate inside a school district).
  //
  // PLATFORM_ADMIN is deliberately NOT admitted (red-team close-out): the old
  // "support work" allowance minted a CUSTOMER session carrying a
  // platform-capable token — a confused deputy no customer surface may hold.
  // Support work enters customer consoles only via audited impersonation
  // (which arrives holding a customer role), and the control plane's own
  // break-glass is /api/auth/admin-login on the isolated platform app —
  // password + forced MFA, no Clerk dependency, so removing this lane
  // removes no continuity of access.
  //
  // Sponsor-org admins (NGO / nonprofit / foundation, §12) are tenant-scoped
  // admins of the same shape as a district admin — their sponsor tenant funds
  // learners the same way a district does — so they sign in on this same
  // surface. They can already ACCEPT their first-admin invite (see
  // INVITE_ACCEPT_ROLES) but were previously locked out of login here.
  const DISTRICT_ROLES = [
    "DISTRICT_ADMIN",
    "SCHOOL_ADMIN",
    "SPED_LEAD",
    "NONPROFIT_ADMIN",
    "FOUNDATION_ADMIN",
  ];

  app.post(
    "/api/auth/district-login",
    {
      schema: {
        tags: ["Auth"],
        body: {
          type: "object",
          required: ["email", "password"],
          properties: {
            email: { type: "string", format: "email" },
            password: { type: "string" },
          },
        },
      },
    },
    async (req, reply) => {
      const { email, password } = req.body as any;
      const db = (app as any).db;

      const genericError = "Invalid credentials";
      const failureIp =
        req.headers["x-forwarded-for"]?.toString().split(",")[0]?.trim() || req.ip || null;
      const failureUa = (req.headers["user-agent"] as string) || null;

      const emitDistrictLoginFailure = async (
        userIdForRow: string | null,
        tenantIdForRow: string | null,
        reason: string,
      ) => {
        try {
          await appendAudit(db, "audit_events", auditEvents, {
            tenantId: tenantIdForRow,
            userId: userIdForRow,
            eventType: "ADMIN_LOGIN_FAILURE",
            resourceType: "user",
            resourceId: userIdForRow,
            details: { email, reason },
            ipAddress: failureIp,
            userAgent: failureUa,
          });
        } catch {
          // best-effort audit; never block login response on audit write
        }
      };

      const [user] = await db.select().from(users).where(emailMatches(email)).limit(1);
      if (!user || !user.passwordHash || awaitingRegistrationProof(user)) {
        await verifyNegativePassword(password);
        await emitDistrictLoginFailure(null, null, "unknown_user");
        return reply.status(401).send({ error: genericError });
      }

      // Check credentials before any account-specific SSO hint in the new flow.
      if (authEntryV2() && !(await verifyPassword(user.passwordHash, password).catch(async () => {
        await verifyNegativePassword(password);
        return false;
      }))) {
        await emitDistrictLoginFailure(user.id, user.tenantId || null, "bad_password");
        return reply.status(401).send({ error: genericError });
      }

      // Packet A7: org-SSO enforcement gate. Once a tenant's org SSO is
      // `enforced`, a correct password must not mint a session for anyone
      // but the break-glass accounts — checked BEFORE the password result
      // is honoured. grace/testing/off change nothing.
      if (user.tenantId) {
        const [dsRow] = await db
          .select({ ssoConfig: districtSettings.ssoConfig })
          .from(districtSettings)
          .where(eq(districtSettings.tenantId, user.tenantId))
          .limit(1);
        if (dsRow && orgSsoBlocksPasswordLogin(dsRow.ssoConfig, user.email || email)) {
          await emitDistrictLoginFailure(user.id, user.tenantId, "sso_required");
          return reply.status(403).send({ error: "sso_required", redirect: "sso" });
        }
      }

      const validPw = authEntryV2() || await verifyPassword(user.passwordHash, password);
      if (!validPw) {
        await emitDistrictLoginFailure(user.id, user.tenantId || null, "bad_password");
        return reply.status(401).send({ error: genericError });
      }

      if (isPlatformRole(user.role)) {
        // Typed, and disclosed only to a caller who just proved the
        // credential (§17 carve-out): the one supported door for a
        // platform-plane identity is the isolated control plane. Never a
        // generic 401 — the operator must learn where to go, and never a
        // customer session — that is the boundary this exists to hold.
        await emitDistrictLoginFailure(user.id, user.tenantId || null, "platform_surface");
        return reply.status(403).send({
          error: "platform_surface_required",
          next: platformAdminLoginUrl(),
        });
      }

      if (!DISTRICT_ROLES.includes(user.role)) {
        await emitDistrictLoginFailure(user.id, user.tenantId || null, "not_district_role");
        return reply.status(401).send({ error: genericError });
      }

      if (user.deactivatedAt) {
        await emitDistrictLoginFailure(user.id, user.tenantId || null, "deactivated");
        return reply.status(401).send({ error: genericError });
      }

      // Round 2 suspension enforcement (shared decision), before any MFA
      // challenge or session.
      const tenantAccess = await decideTenantSessionAccess(db, user);
      if (!tenantAccess.allowed) {
        await emitDistrictLoginFailure(user.id, user.tenantId || null, tenantAccess.code);
        return reply.status(tenantAccess.status).send(tenantSessionRefusalBody());
      }

      // ADR 0022: district tenants cut over to Clerk refuse the legacy
      // password door (existing tenants default to legacy so nothing changes
      // until a tenant is explicitly migrated). Placed after credential
      // verification for enumeration safety. Platform staff never reach this
      // point — they were refused with platform_surface_required above.
      const clerkDoorDistrict = await tenantRequiresClerkLogin(db, user);
      if (clerkDoorDistrict) {
        await emitDistrictLoginFailure(user.id, user.tenantId || null, "clerk_required");
        return reply
          .status(403)
          .send({
            error: "clerk_required",
            ...(clerkDoorDistrict.org ? { org: clerkDoorDistrict.org } : {}),
          });
      }
      recordLegacyAuthUsage("district");

      if (await mfaRequiredFor(db, user)) {
        if (!user.mfaEnabled) {
          await db
            .update(users)
            .set({ mfaEnabled: true, mfaMethod: "email" })
            .where(eq(users.id, user.id));
        }
        try {
          const challenge = await startMfaForLogin(db, {
            id: user.id,
            email: user.email!,
            name: user.name,
            mfaMethod: user.mfaMethod,
          }, "customer-enterprise");
          return { mfaPending: true, mfaToken: challenge.mfaToken, mfaMethod: challenge.mfaMethod };
        } catch (err) {
          identityRouteLog.logger.error({ err }, "mfa: failed to start login challenge");
          return reply
            .status(502)
            .send({ error: "Failed to send verification code. Please try again." });
        }
      }

      const clientIp =
        req.headers["x-forwarded-for"]?.toString().split(",")[0]?.trim() || req.ip || null;
      await db
        .update(users)
        .set({
          lastLoginAt: new Date(),
          lastLoginIp: clientIp,
        })
        .where(eq(users.id, user.id));

      // Stable session id + auth context (round 9).
      const sessionId = crypto.randomUUID();
      const authTime = new Date();
      const accessToken = await mintAccessToken(db, user, "15m", {
        sid: sessionId,
        amr: ["pwd"],
        acr: "aal1",
        authTime,
      });

      const rawRefreshToken = crypto.randomUUID();
      const ttlMs = refreshTtlMs(user.role);
      const hashedRT = hashRefreshToken(rawRefreshToken);
      await db.insert(sessions).values({
        id: sessionId,
        userId: user.id,
        refreshToken: hashedRT,
        expiresAt: new Date(Date.now() + ttlMs),
        provider: "password",
        amr: JSON.stringify(["pwd"]),
        acr: "aal1",
        authenticatedAt: authTime,
      });
      if (isInternalRole(user.role)) {
        await recordAdminLogin(db, user.id, hashedRT, req.headers, clientIp);
      }

      reply.setCookie("refreshToken", rawRefreshToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: Math.floor(ttlMs / 1000),
      });
      await setSurfaceCookie(reply, user.role);

      await appendAudit(db, "audit_events", auditEvents, {
        tenantId: user.tenantId || null,
        userId: user.id,
        eventType: "ADMIN_LOGIN_SUCCESS",
        resourceType: "user",
        resourceId: user.id,
        details: { role: user.role, email: user.email },
        ipAddress: clientIp,
        userAgent: (req.headers["user-agent"] as string) || null,
      });

      return {
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
          tenantId: user.tenantId,
        },
        accessToken,
      };
    },
  );

  app.post(
    "/api/auth/google",
    {
      schema: {
        tags: ["Auth"],
        body: {
          type: "object",
          required: ["idToken"],
          properties: {
            idToken: { type: "string" },
            coppaConsent: { type: "boolean" },
            termsAccepted: { type: "boolean" },
          },
        },
      },
    },
    async (req, reply) => {
      const { idToken, coppaConsent, termsAccepted } = req.body as any;
      const db = (app as any).db;

      const googleUser = await verifyGoogleToken(idToken);
      if (!googleUser) {
        return reply.status(401).send({ error: "Invalid Google token" });
      }

      const [existingByGoogleId] = await db
        .select()
        .from(users)
        .where(eq(users.googleId, googleUser.googleId))
        .limit(1);

      // Same typed contract as every other customer door (red-team round 3).
      // Google just verified the caller controls this address (§17), so the
      // hand-off is disclosed — but the customer surface must never link a
      // Google identity onto a platform account or start MFA for one.
      const refusePlatformSurface = async (matched: any) => {
        try {
          await appendAudit(db, "audit_events", auditEvents, {
            tenantId: matched.tenantId || null,
            userId: matched.id,
            eventType: "ADMIN_LOGIN_FAILURE",
            resourceType: "user",
            resourceId: matched.id,
            details: { email: googleUser.email, reason: "platform_surface", surface: "google" },
            ipAddress:
              req.headers["x-forwarded-for"]?.toString().split(",")[0]?.trim() || req.ip || null,
            userAgent: (req.headers["user-agent"] as string) || null,
          });
        } catch {
          // best-effort audit; the refusal itself must never depend on it
        }
        return reply.status(403).send({
          error: "platform_surface_required",
          next: platformAdminLoginUrl(),
        });
      };

      let user;
      let isNewGoogleRegistration = false;
      if (authEntryV2() && !existingByGoogleId) {
        return reply.status(403).send({ error: "clerk_required" });
      }
      if (existingByGoogleId) {
        if (isPlatformRole(existingByGoogleId.role)) {
          return refusePlatformSurface(existingByGoogleId);
        }
        // Same refusal as password login: a deactivated account never gets a
        // session through Google either.
        if (existingByGoogleId.deactivatedAt) {
          return reply.status(403).send({ error: "Account has been deactivated. Contact support.", code: "account_deactivated" });
        }
        // Round 2 suspension enforcement (shared decision).
        const tenantAccess = await decideTenantSessionAccess(db, existingByGoogleId);
        if (!tenantAccess.allowed) {
          return reply.status(tenantAccess.status).send(tenantSessionRefusalBody());
        }
        user = existingByGoogleId;
      } else {
        const [existingByEmail] = await db
          .select()
          .from(users)
          .where(eq(users.email, googleUser.email))
          .limit(1);

        if (existingByEmail) {
          if (isPlatformRole(existingByEmail.role)) {
            return refusePlatformSurface(existingByEmail);
          }
          // Refuse before the Google id is linked to a deactivated account.
          if (existingByEmail.deactivatedAt) {
            return reply.status(403).send({ error: "Account has been deactivated. Contact support.", code: "account_deactivated" });
          }
          if (existingByEmail.googleId && existingByEmail.googleId !== googleUser.googleId) {
            return reply
              .status(409)
              .send({ error: "This email is already linked to a different Google account" });
          }
          // Round 2 suspension enforcement (shared decision), before the
          // Google identity is linked onto the account.
          const tenantAccess = await decideTenantSessionAccess(db, existingByEmail);
          if (!tenantAccess.allowed) {
            return reply.status(tenantAccess.status).send(tenantSessionRefusalBody());
          }
          if (!existingByEmail.googleId) {
            await db
              .update(users)
              .set({ googleId: googleUser.googleId })
              .where(eq(users.id, existingByEmail.id));
          }
          user = { ...existingByEmail, googleId: googleUser.googleId };
        } else {
          if (!coppaConsent || !termsAccepted) {
            return reply.status(400).send({
              error: "COPPA consent and terms acceptance required for new accounts",
              requiresConsent: true,
            });
          }

          const [tenant] = await db
            .insert(tenants)
            .values({
              name: `${googleUser.name}'s Family`,
              type: "B2C_FAMILY",
            })
            .returning();

          const [newUser] = await db
            .insert(users)
            .values({
              tenantId: tenant.id,
              email: googleUser.email,
              name: googleUser.name,
              role: "PARENT",
              googleId: googleUser.googleId,
            })
            .returning();
          user = newUser;
          isNewGoogleRegistration = true;
        }
      }

      if (authEntryV2() && (await tenantRequiresClerkLogin(db, user))) {
        return reply.status(403).send({ error: "clerk_required" });
      }
      const googleMfaRequired = await mfaRequiredFor(db, user);
      if (authEntryV2() && googleMfaRequired && !user.email) return reply.status(403).send({ error: "mfa_required" });
      if (googleMfaRequired && user.email) {
        if (!user.mfaEnabled && roleForcesMfa(user.role)) {
          await db.update(users).set({ mfaEnabled: true }).where(eq(users.id, user.id));
        }
        try {
          const challenge = await startMfaForLogin(
            db,
            {
              id: user.id,
              email: user.email,
              name: user.name,
              mfaMethod: user.mfaMethod,
            },
            "customer-public",
            // Round 9: the primary auth here was Google, not a password —
            // the completed session must claim "oidc", never "pwd".
            "google",
          );
          return { mfaPending: true, mfaToken: challenge.mfaToken, mfaMethod: challenge.mfaMethod };
        } catch (err) {
          identityRouteLog.logger.error({ err }, "mfa: failed to start login challenge");
          return reply
            .status(502)
            .send({ error: "Failed to send verification code. Please try again." });
        }
      }

      // Stable session id + auth context (round 9): Google sign-in is a
      // federated OIDC login — no password was verified here.
      const sessionId = crypto.randomUUID();
      const authTime = new Date();
      const accessToken = await mintAccessToken(db, user, "15m", {
        sid: sessionId,
        amr: ["oidc"],
        acr: "aal1",
        authTime,
      });

      const rawRefreshToken = crypto.randomUUID();
      const ttlMs = refreshTtlMs(user.role);
      const hashedRT = hashRefreshToken(rawRefreshToken);
      await db.insert(sessions).values({
        id: sessionId,
        userId: user.id,
        refreshToken: hashedRT,
        expiresAt: new Date(Date.now() + ttlMs),
        provider: "google",
        amr: JSON.stringify(["oidc"]),
        acr: "aal1",
        authenticatedAt: authTime,
      });
      if (isInternalRole(user.role)) {
        const clientIp =
          req.headers["x-forwarded-for"]?.toString().split(",")[0]?.trim() || req.ip || null;
        await recordAdminLogin(db, user.id, hashedRT, req.headers, clientIp);
      }

      reply.setCookie("refreshToken", rawRefreshToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: Math.floor(ttlMs / 1000),
      });
      await setSurfaceCookie(reply, user.role);

      await appendAudit(db, "audit_events", auditEvents, {
        tenantId: user.tenantId || null,
        userId: user.id,
        eventType: isNewGoogleRegistration ? "GOOGLE_REGISTER" : "GOOGLE_LOGIN",
        resourceType: "user",
        resourceId: user.id,
        details: { email: user.email, role: user.role },
        ipAddress:
          req.headers["x-forwarded-for"]?.toString().split(",")[0]?.trim() || req.ip || null,
        userAgent: (req.headers["user-agent"] as string) || null,
      });

      return {
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
          tenantId: user.tenantId,
        },
        accessToken,
        mustChangePassword: computeMustChangePassword(user),
      };
    },
  );

  app.post(
    "/api/auth/pin-login",
    {
      schema: {
        tags: ["Auth"],
        body: {
          type: "object",
          required: ["parentId", "learnerId", "pin"],
          properties: {
            parentId: { type: "string" },
            learnerId: { type: "string" },
            pin: { type: "string", minLength: 4, maxLength: 6 },
          },
        },
      },
    },
    async (req, reply) => {
      const { parentId, learnerId, pin } = req.body as any;
      const db = (app as any).db;

      const verified = await verifyLearnerPin(db, { parentId, learnerId, pin });
      if (!verified.ok) {
        if (verified.retryAfterSeconds) reply.header("retry-after", String(verified.retryAfterSeconds));
        return reply.status(verified.status).send({
          error: verified.error,
          retryAfterSeconds: verified.retryAfterSeconds,
        });
      }

      // Round 2 suspension enforcement (shared decision): a released
      // learner's own account keeps signing in; everyone else in a
      // suspended workspace is refused before any session is minted.
      const pinTenantAccess = await decideTenantSessionAccess(db, {
        id: verified.learnerUser.id,
        role: "LEARNER",
        tenantId: verified.learnerUser.tenantId ?? verified.learner.tenantId,
      });
      if (!pinTenantAccess.allowed) {
        return reply.status(pinTenantAccess.status).send(tenantSessionRefusalBody());
      }

      // Stable session id + auth context (round 9).
      const sessionId = crypto.randomUUID();
      const authTime = new Date();
      const accessToken = await mintAccessToken(
        db,
        {
          ...verified.learnerUser,
          tenantId: verified.learnerUser.tenantId ?? verified.learner.tenantId,
          learnerId: verified.learner.id,
        },
        "2h",
        { sid: sessionId, amr: ["pin"], acr: "aal1", authTime },
      );

      // Establish a refresh session so the learner's PIN sign-in survives the
      // 2h access-token expiry. It previously had no sessions row / refresh
      // cookie, so the session hard-died at 2h with no silent refresh.
      const rawRefreshToken = crypto.randomUUID();
      const ttlMs = refreshTtlMs("LEARNER");
      await db.insert(sessions).values({
        id: sessionId,
        userId: verified.learnerUser.id,
        refreshToken: hashRefreshToken(rawRefreshToken),
        expiresAt: new Date(Date.now() + ttlMs),
        provider: "pin",
        amr: JSON.stringify(["pin"]),
        acr: "aal1",
        authenticatedAt: authTime,
      });
      reply.setCookie("refreshToken", rawRefreshToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: Math.floor(ttlMs / 1000),
      });
      await setSurfaceCookie(reply, "LEARNER");

      await appendAudit(db, "audit_events", auditEvents, {
        tenantId: verified.learnerUser.tenantId || verified.learner.tenantId || null,
        userId: verified.learnerUser.id,
        eventType: "PIN_LOGIN_SUCCESS",
        resourceType: "learner",
        resourceId: verified.learner.id,
        details: { parentId, learnerId },
        ipAddress:
          req.headers["x-forwarded-for"]?.toString().split(",")[0]?.trim() || req.ip || null,
        userAgent: (req.headers["user-agent"] as string) || null,
      });

      return {
        user: {
          id: verified.learnerUser.id,
          learnerId: verified.learner.id,
          name: verified.learnerUser.name,
          role: "LEARNER",
          tenantId: verified.learnerUser.tenantId,
        },
        accessToken,
        // Native (cookieless) callers also receive the raw refresh token in
        // the body — see isNativeClient — so a kid's PIN session can silently
        // outlive the 2h access token on device too. Absent for web.
        ...(isNativeClient(req) ? { refreshToken: rawRefreshToken } : {}),
      };
    },
  );

  /**
   * Internal learner-id-only PIN verification for the kid-safe stage gate.
   *
   *   POST /api/auth/internal/learner-pin-login   { learnerId, pin }
   *
   * Service-to-service only (the web BFF's `signInLearner` calls it server-side
   * with the shared `x-internal-key`). There is no parent context at the gate,
   * so the learner is resolved by id and verified against the authoritative
   * `learner_pin_credentials` store (the single source of truth). The caller
   * mints its own session from the returned learner identity; we don't set a
   * cookie here. Lockout is enforced exactly as on the public pin-login.
   */
  app.post(
    "/api/auth/internal/learner-pin-login",
    {
      schema: {
        tags: ["Auth"],
        body: {
          type: "object",
          required: ["learnerId", "pin"],
          properties: {
            learnerId: { type: "string" },
            pin: { type: "string", minLength: 4, maxLength: 6 },
          },
        },
      },
    },
    async (req, reply) => {
      const provided = (req.headers["x-internal-key"] as string | undefined) ?? "";
      if (internalServiceTokenCandidates().length === 0) {
        return reply.status(503).send({ error: "internal key not configured" });
      }
      if (!timingSafeInternalKeyMatch(provided)) {
        return reply.status(401).send({ error: "unauthorized" });
      }

      const { learnerId, pin } = req.body as { learnerId: string; pin: string };
      const db = (app as any).db;
      const verified = await verifyLearnerPinByLearnerId(db, { learnerId, pin });
      if (!verified.ok) {
        if (verified.retryAfterSeconds) reply.header("retry-after", String(verified.retryAfterSeconds));
        return reply.status(verified.status).send({
          ok: false,
          error: verified.error,
          retryAfterSeconds: verified.retryAfterSeconds,
        });
      }

      // Round 2 suspension enforcement: the caller (web BFF) mints its own
      // session from this answer, so this IS a session door. Same shared
      // decision; `ok: false` keeps this route's envelope.
      const pinTenantAccess = await decideTenantSessionAccess(db, {
        id: verified.learnerUser.id,
        role: "LEARNER",
        tenantId: verified.learnerUser.tenantId ?? verified.learner.tenantId,
      });
      if (!pinTenantAccess.allowed) {
        return reply
          .status(pinTenantAccess.status)
          .send({ ok: false, ...tenantSessionRefusalBody() });
      }

      await appendAudit(db, "audit_events", auditEvents, {
        tenantId: verified.learnerUser.tenantId || verified.learner.tenantId || null,
        userId: verified.learnerUser.id,
        eventType: "PIN_LOGIN_SUCCESS",
        resourceType: "learner",
        resourceId: verified.learner.id,
        details: { learnerId, via: "internal" },
        ipAddress: req.headers["x-forwarded-for"]?.toString().split(",")[0]?.trim() || req.ip || null,
        userAgent: (req.headers["user-agent"] as string) || null,
      });

      return {
        ok: true,
        learner: {
          id: verified.learner.id,
          userId: verified.learnerUser.id,
          name: verified.learnerUser.name ?? verified.learner.name ?? null,
          tenantId: verified.learnerUser.tenantId ?? verified.learner.tenantId ?? null,
        },
      };
    },
  );

  /**
   * Internal one-time PIN migration: import a learner's pre-hashed credential
   * (the web BFF's legacy scrypt hash) into the authoritative store VERBATIM.
   *
   *   POST /api/auth/internal/learner-pin-import  { learnerId, pinHash }
   *
   * Service-to-service only (x-internal-key). Non-destructive: a learner that
   * already has a credential here is left untouched (imported:false). The
   * imported hash verifies via the multi-scheme check and upgrades to argon2 on
   * the learner's next login.
   */
  app.post(
    "/api/auth/internal/learner-pin-import",
    {
      schema: {
        tags: ["Auth"],
        body: {
          type: "object",
          required: ["learnerId", "pinHash"],
          properties: {
            learnerId: { type: "string" },
            pinHash: { type: "string", minLength: 8, maxLength: 512 },
          },
        },
      },
    },
    async (req, reply) => {
      const provided = (req.headers["x-internal-key"] as string | undefined) ?? "";
      if (internalServiceTokenCandidates().length === 0) {
        return reply.status(503).send({ error: "internal key not configured" });
      }
      if (!timingSafeInternalKeyMatch(provided)) {
        return reply.status(401).send({ error: "unauthorized" });
      }

      const { learnerId, pinHash } = req.body as { learnerId: string; pinHash: string };
      const db = (app as any).db;
      const [learner] = await db
        .select({ id: learners.id, userId: learners.userId })
        .from(learners)
        .where(eq(learners.id, learnerId))
        .limit(1);
      if (!learner?.userId) return reply.status(404).send({ error: "learner_not_found" });

      let result: { imported: boolean };
      try {
        result = await importLearnerPinCredential(db, learner.userId, pinHash);
      } catch {
        return reply.status(400).send({ error: "invalid_pin_hash" });
      }

      if (result.imported) {
        await appendAudit(db, "audit_events", auditEvents, {
          tenantId: null,
          userId: learner.userId,
          eventType: "LEARNER_PIN_IMPORTED",
          resourceType: "learner",
          resourceId: learner.id,
          details: { learnerId, via: "internal" },
          ipAddress:
            req.headers["x-forwarded-for"]?.toString().split(",")[0]?.trim() || req.ip || null,
          userAgent: (req.headers["user-agent"] as string) || null,
        });
      }

      return { ok: true, imported: result.imported };
    },
  );

  app.post(
    "/api/auth/refresh",
    {
      schema: { tags: ["Auth"] },
    },
    async (req, reply) => {
      // Web presents the httpOnly cookie; the native app (no cookie jar — see
      // isNativeClient) presents the SAME raw token as `{ refreshToken }` in
      // the JSON body instead. The cookie always wins when both are present,
      // so a crafted request body can never override a browser's own session;
      // the body is only consulted when no cookie reached us at all. Both
      // transports then funnel into the identical hash → sessions lookup →
      // gating logic below — there is exactly one refresh code path.
      const cookieToken = req.cookies.refreshToken;
      const bodyToken = (req.body as { refreshToken?: unknown } | null | undefined)?.refreshToken;
      const token =
        cookieToken || (typeof bodyToken === "string" && bodyToken ? bodyToken : undefined);
      if (!token) return reply.status(401).send({ error: "No refresh token" });

      const db = (app as any).db;
      const hashedToken = hashRefreshToken(token);
      const [session] = await db
        .select()
        .from(sessions)
        .where(eq(sessions.refreshToken, hashedToken))
        .limit(1);

      if (!session || new Date(session.expiresAt) < new Date()) {
        return reply.status(401).send({ error: "Invalid or expired refresh token" });
      }

      const [user] = await db.select().from(users).where(eq(users.id, session.userId)).limit(1);

      if (!user) return reply.status(401).send({ error: "User not found" });

      if (awaitingRegistrationProof(user)) {
        return reply.status(401).send({ error: "Invalid or expired refresh token" });
      }

      if (user.deactivatedAt) {
        await db.delete(sessions).where(eq(sessions.userId, user.id));
        reply.clearCookie("refreshToken", { path: "/" });
        clearSurfaceCookie(reply);
        return reply.status(401).send({ error: "Account has been deactivated" });
      }

      // Round 2 suspension enforcement (shared decision): a session
      // established before the workspace was suspended is NOT renewed. The
      // sessions row is kept (suspension is reversible; the session renews
      // again once the workspace is reactivated), but no token is minted.
      // A learner session is gated on the learner's tenant, matching the
      // mint below.
      let refreshTenantId = user.tenantId;
      if (user.role === "LEARNER" && !refreshTenantId) {
        const [lr] = await db
          .select({ tenantId: learners.tenantId })
          .from(learners)
          .where(eq(learners.userId, user.id))
          .limit(1);
        refreshTenantId = lr?.tenantId ?? null;
      }
      const refreshTenantAccess = await decideTenantSessionAccess(db, {
        id: user.id,
        role: user.role,
        tenantId: refreshTenantId,
      });
      if (!refreshTenantAccess.allowed) {
        return reply.status(refreshTenantAccess.status).send(tenantSessionRefusalBody());
      }

      if (authEntryV2() && !isPlatformRole(user.role) && user.role !== "LEARNER" &&
          await mfaRequiredFor(db, user) && !isRecentMfa(session.acr, toDate(session.authenticatedAt)?.getTime())) {
        return reply.status(403).send({ error: "mfa_required" });
      }

      // Sprint 5: enforce idle timeout, MFA freshness, and device-fingerprint
      // binding for internal roles. Lenient backfill creates the
      // admin_sessions row on first hit if one does not yet exist.
      if (isInternalRole(user.role)) {
        const ipAddress = (req.headers["x-forwarded-for"]?.toString().split(",")[0]?.trim() ||
          req.ip ||
          null) as string | null;
        const gate = await gateAdminRefresh(db, hashedToken, user.id, req.headers, ipAddress);
        if (!gate.ok) {
          // Sprint 5: gate failure must be terminal for this refresh token.
          // Without this, an attacker could simply retry refresh and let the
          // lenient backfill recreate the admin_sessions row, defeating idle/
          // device/MFA-freshness controls.
          await db.delete(sessions).where(eq(sessions.refreshToken, hashedToken));
          reply.clearCookie("refreshToken", { path: "/" });
          clearSurfaceCookie(reply);
          return reply.status(gate.status).send(gate.body);
        }
        await bumpAdminActivity(db, hashedToken);
      }

      // Sprint 7: surface mustChangePassword + rotation-due so the SPA can
      // redirect the user to /dashboard/change-password before doing anything
      // else. We do NOT block refresh on this — the user must be able to
      // load the change-password page itself.
      const rotationDue = isPasswordRotationDue(toDate(user.passwordChangedAt), user.role);

      // Learner sessions: minting from the users row alone would DROP the
      // `learnerId` claim (and the 2h TTL) that pin-login's original token
      // carried — learner-scoped endpoints key on that claim, so a refreshed
      // learner session would silently lose access mid-lesson. Recover the
      // learner row through the 1:1 users↔learners link and re-mint with the
      // same claims/TTL semantics as pin-login. A LEARNER user with no
      // learner row is a broken account — fail closed, never a claimless token.
      // Stable sid + preserved auth context (round 9): every refreshed
      // token carries the SAME sid (the sessions row id) as the login that
      // established the session, plus the amr/acr/auth_time recorded at
      // login — a SAML/OIDC/MFA session never downgrades on refresh.
      // Pre-rollout rows have no stored context and mint exactly as before.
      let storedAmr: string[] | null = null;
      try {
        const parsed = session.amr ? JSON.parse(session.amr) : null;
        if (Array.isArray(parsed) && parsed.every((m: unknown) => typeof m === "string")) {
          storedAmr = parsed;
        }
      } catch {
        storedAmr = null;
      }
      const sessionCtx = {
        sid: session.id as string,
        amr: storedAmr,
        acr: (session.acr as string | null) ?? null,
        authTime: session.authenticatedAt ? new Date(session.authenticatedAt) : null,
      };

      let accessToken: string;
      if (user.role === "LEARNER") {
        const [learnerRow] = await db
          .select({ id: learners.id, tenantId: learners.tenantId })
          .from(learners)
          .where(eq(learners.userId, user.id))
          .limit(1);
        if (!learnerRow) {
          return reply.status(401).send({ error: "Learner record not found for this session" });
        }
        accessToken = await mintAccessToken(
          db,
          { ...user, tenantId: user.tenantId ?? learnerRow.tenantId, learnerId: learnerRow.id },
          "2h",
          sessionCtx,
        );
      } else {
        accessToken = await mintAccessToken(db, user, "15m", sessionCtx);
      }

      // NOTE: this handler re-uses the sessions row (no refresh-token
      // rotation), so there is no new refresh token to hand back — native
      // body-callers keep presenting the one they already hold, exactly like
      // the browser keeps re-sending the same cookie. If rotation is ever
      // introduced here, the replacement token must ALSO be returned in the
      // body for native callers (the mobile client already persists a
      // `refreshToken` field from this response when present).
      return {
        accessToken,
        mustChangePassword: !!user.mustChangePassword || rotationDue,
        passwordRotationDue: rotationDue,
      };
    },
  );

  /**
   * Sprint 5: client heartbeat. Internal-role sessions ping this every
   * minute (throttled) on user activity so the server can keep
   * `adminSessions.lastActivityAt` fresh. Returns the next idle/MFA
   * deadlines so the UI can drive a warning modal.
   */
  app.put(
    "/api/auth/session/heartbeat",
    { schema: updateAuthSessionHeartbeatSchema },
    async (req, reply) => {
      const auth = req.headers.authorization;
      if (!auth?.startsWith("Bearer "))
        return reply.status(401).send({ error: "Missing authorization header" });
      let payload: any;
      try {
        payload = await verifyJWT(auth.slice(7));
      } catch {
        return reply.status(401).send({ error: "Invalid token" });
      }
      if (!isInternalRole(payload.role)) {
        return { serverNow: Date.now(), idleDeadline: 0, mfaDeadline: 0 };
      }
      const cookieToken = req.cookies.refreshToken;
      if (!cookieToken) return reply.status(401).send({ error: "No refresh session" });
      const sessionId = hashRefreshToken(cookieToken);
      const db = (app as any).db;
      const [row] = await db
        .select()
        .from(adminSessions)
        .where(eq(adminSessions.sessionId, sessionId))
        .limit(1);
      if (!row) {
        const ipAddress = (req.headers["x-forwarded-for"]?.toString().split(",")[0]?.trim() ||
          req.ip ||
          null) as string | null;
        await (
          await import("../services/admin-session.js")
        ).recordAdminLogin(db, payload.sub, sessionId, req.headers, ipAddress);
      }
      const updated = await bumpAdminActivity(db, sessionId);
      const fresh = row ?? { mfaVerifiedAt: updated };
      return {
        serverNow: Date.now(),
        idleDeadline: idleDeadline(updated),
        mfaDeadline: mfaDeadline(fresh.mfaVerifiedAt),
      };
    },
  );

  app.post(
    "/api/auth/logout",
    {
      schema: { tags: ["Auth"] },
    },
    async (req, reply) => {
      const token = req.cookies.refreshToken;
      if (token) {
        const db = (app as any).db;
        const hashed = hashRefreshToken(token);
        await db.delete(sessions).where(eq(sessions.refreshToken, hashed));
        await db.delete(adminSessions).where(eq(adminSessions.sessionId, hashed));
      }
      reply.clearCookie("refreshToken", { path: "/" });
      clearSurfaceCookie(reply);
      return { success: true };
    },
  );

  app.post(
    "/api/auth/forgot-password",
    {
      schema: {
        tags: ["Auth"],
        body: {
          type: "object",
          required: ["email"],
          properties: { email: { type: "string", format: "email" } },
        },
      },
    },
    async (request, reply) => {
      const { email } = request.body as { email: string };
      const db = (request.server as any).db;
      const normalizedEmail = email.trim().toLowerCase();

      const genericResponse = {
        ok: true,
        message: "If that email is registered, a reset link has been sent.",
      };

      // Send the acknowledgement before any user-specific lookup or delivery
      // and finish the existing work inside the request's async handler.
      const acknowledged = authEntryV2();
      if (acknowledged) reply.header("cache-control", "no-store").send(genericResponse);

      try {
        const [user] = await db
          .select()
          .from(users)
          .where(emailMatches(normalizedEmail))
          .limit(1);

        // Always return success to avoid account enumeration
        if (!user) {
          return acknowledged ? reply : genericResponse;
        }

        const rawToken = crypto.randomBytes(32).toString("hex");
        const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");

        await db
          .update(passwordResetTokens)
          .set({ usedAt: new Date() })
          .where(and(eq(passwordResetTokens.userId, user.id), sql`used_at IS NULL`));

        await db.insert(passwordResetTokens).values({
          userId: user.id,
          tokenHash,
          expiresAt: new Date(Date.now() + 60 * 60 * 1000),
        });

        const webOrigin = canonicalWebOrigin();
        const resetUrl = `${webOrigin}/reset-password?token=${rawToken}`;

        const commsRes = await fetch(`${COMMS_URL}/api/comms/internal/password-reset`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-internal-key": internalServiceToken()},
          body: JSON.stringify({ to: user.email, resetUrl, name: user.name }),
        }).catch(() => null);

        if (!commsRes || !commsRes.ok) {
          // X19: never the address. The user id is known here.
          identityRouteLog.logger.error({ userId: user.id }, "Failed to send password reset email");
        }
      } catch (err) {
        // errorCode, not the error: a Drizzle query error carries the query
        // parameters (this address) in its message and its params field.
        identityRouteLog.logger.error(
          { err: errorCode(err), emailHash: emailLogHash(normalizedEmail) },
          "forgot-password handler error",
        );
      }

      return acknowledged ? reply : genericResponse;
    },
  );

  app.post(
    "/api/auth/reset-password",
    {
      schema: {
        tags: ["Auth"],
        body: {
          type: "object",
          required: ["token", "newPassword"],
          properties: {
            token: { type: "string", minLength: 32 },
            newPassword: { type: "string", minLength: 8, maxLength: 128 },
          },
        },
      },
    },
    async (request, reply) => {
      const { token, newPassword } = request.body as { token: string; newPassword: string };
      const db = (request.server as any).db as import("@aivo/db").Database;

      const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
      const [record] = await db
        .select()
        .from(passwordResetTokens)
        .where(eq(passwordResetTokens.tokenHash, tokenHash))
        .limit(1);

      if (!record || record.usedAt || record.expiresAt < new Date()) {
        // X19: a refused reset is logged (it used to be silent) with the
        // reason and the ids only: never the token, its hash or an address.
        identityRouteLog.logger.warn(
          {
            reason: tokenRejectionReason(record),
            resetRecordId: record?.id ?? null,
            userId: record?.userId ?? null,
          },
          "password reset rejected",
        );
        return reply.status(400).send({ error: "Invalid or expired reset link" });
      }

      const [user] = await db.select().from(users).where(eq(users.id, record.userId)).limit(1);
      if (!user) {
        identityRouteLog.logger.warn(
          { reason: "user_missing", resetRecordId: record.id, userId: record.userId },
          "password reset rejected",
        );
        return reply.status(400).send({ error: "Invalid or expired reset link" });
      }

      const recent = await db
        .select()
        .from(passwordHistory)
        .where(eq(passwordHistory.userId, user.id))
        .orderBy(sql`${passwordHistory.createdAt} DESC`)
        .limit(PASSWORD_HISTORY_DEPTH);
      const policy = await evaluatePassword(newPassword, {
        role: user.role,
        email: user.email,
        name: user.name,
        historyVerifier: async (cand) => {
          for (const h of recent) {
            try {
              if (await verifyPassword(h.passwordHash, cand)) return true;
            } catch {
              /*skip*/
            }
          }
          return false;
        },
      });
      if (!policy.ok) {
        identityRouteLog.logger.warn(
          { reason: "password_policy", userId: user.id, policyReasons: policy.reasons },
          "password reset rejected",
        );
        return reply.status(400).send({
          error: "Password does not meet our policy",
          reasons: policy.reasons,
          strengthScore: policy.strengthScore,
          minLength: minLengthFor(user.role),
        });
      }

      const newHash = await hashPassword(newPassword);
      // Keep slow password work outside row locks. Revalidate the policy inputs
      // after waiting so a concurrent password change cannot use stale history.
      const committed = await db.transaction(async (tx) => {
        const [current] = await tx.select().from(users).where(eq(users.id, user.id)).for("update");
        if (
          !current ||
          current.passwordHash !== user.passwordHash ||
          current.role !== user.role ||
          current.email !== user.email ||
          current.name !== user.name ||
          current.tenantId !== user.tenantId
        ) return false;

        const [held] = await tx
          .select()
          .from(passwordResetTokens)
          .where(
            and(
              eq(passwordResetTokens.id, record.id),
              eq(passwordResetTokens.userId, user.id),
              eq(passwordResetTokens.tokenHash, tokenHash),
              isNull(passwordResetTokens.usedAt),
            ),
          )
          .for("update");
        const now = new Date();
        if (!held || held.expiresAt < now) return false;
        await tx
          .update(passwordResetTokens)
          .set({ usedAt: now })
          .where(eq(passwordResetTokens.id, held.id));
        await tx
          .update(users)
          .set({
            passwordHash: newHash,
            passwordChangedAt: now,
            mustChangePassword: false,
            updatedAt: now,
          })
          .where(eq(users.id, record.userId));
        await tx.insert(passwordHistory).values({ userId: user.id, passwordHash: newHash });
        // Trim history beyond the depth so we don't grow forever.
        await tx.execute(sql`
        DELETE FROM password_history
        WHERE user_id = ${user.id}
          AND id NOT IN (
            SELECT id FROM password_history
            WHERE user_id = ${user.id}
            ORDER BY created_at DESC
            LIMIT ${PASSWORD_HISTORY_DEPTH}
          )
      `);
        await tx.delete(sessions).where(eq(sessions.userId, record.userId));

        await appendAudit(tx, "audit_events", auditEvents, {
          tenantId: user.tenantId || null,
          userId: user.id,
          eventType: "PASSWORD_RESET_COMPLETED",
          resourceType: "user",
          resourceId: user.id,
          details: { email: user.email },
          ipAddress:
            request.headers["x-forwarded-for"]?.toString().split(",")[0]?.trim() ||
            request.ip ||
            null,
          userAgent: (request.headers["user-agent"] as string) || null,
        });

        return true;
      });
      if (!committed) {
        identityRouteLog.logger.warn(
          { reason: "reset_no_longer_valid", resetRecordId: record.id, userId: user.id },
          "password reset rejected",
        );
        return reply.status(400).send({ error: "Invalid or expired reset link" });
      }
      return { ok: true };
    },
  );

  // --- EMAIL VERIFICATION ------------------------------------------
  // A registration mints an `email_verification_tokens` row and emails the
  // link; redeeming it flips `users.email_verified`. The token is single-use,
  // 24h-lived, and only its sha256 is stored (the raw value lives only in the
  // emailed link), mirroring the password-reset token handling above.
  app.post(
    "/api/auth/verify-email",
    {
      schema: {
        tags: ["Auth"],
        body: {
          type: "object",
          required: ["token"],
          properties: { token: { type: "string", minLength: 32 } },
        },
      },
    },
    async (request, reply) => {
      const { token } = request.body as { token: string };
      const db = (request.server as any).db;

      const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
      const [record] = await db
        .select()
        .from(emailVerificationTokens)
        .where(eq(emailVerificationTokens.tokenHash, tokenHash))
        .limit(1);

      if (!record || record.usedAt || record.expiresAt < new Date()) {
        // X19: logged with the reason and ids, never the token or address.
        identityRouteLog.logger.warn(
          {
            reason: tokenRejectionReason(record),
            verificationRecordId: record?.id ?? null,
            userId: record?.userId ?? null,
          },
          "email verification rejected",
        );
        return reply.status(400).send({ error: "Invalid or expired verification link" });
      }

      // The earlier lookup only identifies the lock. A concurrent resend or
      // redemption may have retired this link by the time the lock is ours.
      const user = await db.transaction(async (tx: any) => {
        await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`verify-email:${record.userId}`}))`);
        const [current] = await tx.select().from(users).where(eq(users.id, record.userId)).for("update");
        if (!current) {
          identityRouteLog.logger.warn(
            { reason: "user_missing", verificationRecordId: record.id, userId: record.userId },
            "email verification rejected",
          );
          return null;
        }
        const now = new Date();
        const [redeemed] = await tx.update(emailVerificationTokens).set({ usedAt: now })
          .where(and(
            eq(emailVerificationTokens.id, record.id),
            eq(emailVerificationTokens.userId, current.id),
            isNull(emailVerificationTokens.usedAt),
            gt(emailVerificationTokens.expiresAt, now),
          )).returning({ id: emailVerificationTokens.id });
        if (!redeemed) return null;
        if (!current.emailVerified) {
          await tx.update(users).set({ emailVerified: true, updatedAt: now }).where(eq(users.id, current.id));
          await appendAudit(tx, "audit_events", auditEvents, {
            tenantId: current.tenantId || null,
            userId: current.id,
            eventType: "EMAIL_VERIFIED",
            resourceType: "user",
            resourceId: current.id,
            details: { email: current.email },
            ipAddress: request.headers["x-forwarded-for"]?.toString().split(",")[0]?.trim() || request.ip || null,
            userAgent: (request.headers["user-agent"] as string) || null,
          });
        }
        await supersedeRetiredVerificationEmails(tx, current.id);
        return current;
      });
      if (!user) return reply.status(400).send({ error: "Invalid or expired verification link" });

      return { ok: true, email: user.email };
    },
  );

  app.post(
    "/api/auth/send-verification-email",
    {
      schema: {
        tags: ["Auth"],
        body: {
          type: "object",
          required: ["email"],
          properties: { email: { type: "string", format: "email" } },
        },
      },
    },
    async (request, reply) => {
      const { email } = request.body as { email: string };
      const db = (request.server as any).db;
      const normalizedEmail = email.trim().toLowerCase();

      // Generic response regardless of outcome — never reveal whether an
      // address is registered or already verified (account-enumeration guard,
      // same posture as forgot-password).
      const genericResponse = {
        ok: true,
        message: "If that account exists and is unverified, a verification link has been sent.",
      };

      // Send the acknowledgement before any user-specific lookup or delivery
      // and finish the existing work inside the request's async handler.
      const acknowledged = authEntryV2();
      if (acknowledged) reply.header("cache-control", "no-store").send(genericResponse);

      try {
        const [user] = await db
          .select()
          .from(users)
          .where(emailMatches(normalizedEmail))
          .limit(1);

        if (user && !user.emailVerified) {
          const queued = await db.transaction((tx: any) => queueEmailVerification(tx, user));
          if (queued) await dispatchEmailVerification(db, queued);
        }
      } catch (err) {
        identityRouteLog.logger.error(
          { err: errorCode(err), emailHash: emailLogHash(normalizedEmail) },
          "send-verification-email handler error",
        );
      }

      return acknowledged ? reply : genericResponse;
    },
  );

  // --- STAFF INVITE PREVIEW + ACCEPTANCE ---------------------------
  // Sprint 1 (invite-flows): staff invites (DISTRICT_ADMIN / SCHOOL_ADMIN /
  // TEACHER) created via the district/school admin consoles land the
  // invitee on the web `/accept-invite?token=…` page. These two public,
  // token-keyed endpoints let that page (a) preview who the invite is for
  // and (b) set a password — which creates the real user account and marks
  // the invite accepted. This is the production token-acceptance step that
  // previously only existed in test-helpers; without it, invited staff had
  // no way to actually get an account.
  // PARENT is accepted here (Sprint 2): a district/school admin invites a parent
  // INTO the district tenant; acceptance creates the PARENT users row under the
  // invite's tenantId (the district), with a self-chosen password.
  // Inc 41 (DIST-INVITE-001) extends the list to THERAPIST / CAREGIVER /
  // SPED_LEAD so the district-staff onboarding can swap its old temp-password
  // path for the same token-hashed invitation flow.
  const INVITE_ACCEPT_ROLES = [
    "DISTRICT_ADMIN",
    "SCHOOL_ADMIN",
    "TEACHER",
    "PARENT",
    "THERAPIST",
    "CAREGIVER",
    "SPED_LEAD",
    "INTERVENER",
    "SCHOOL_NURSE",
    // Sponsor-org first-admin invites (§12.3).
    "NONPROFIT_ADMIN",
    "FOUNDATION_ADMIN",
  ] as const;

  function hashInviteToken(raw: string): string {
    return crypto.createHash("sha256").update(raw).digest("hex");
  }

  type InviteLookup =
    | { ok: true; invite: any }
    | { ok: false; status: number; error: string; code?: string };

  /**
   * ENUMERATION-SAFE not-found copy (AIVO-DR-0021-C §02 / DDR-0001): a token
   * that belongs to a collaboration invite store and a token that matches
   * nothing MUST produce byte-identical user-facing copy. The only difference
   * is the machine-readable `code` ("NOT_IDENTITY_INVITE"), which tells the
   * client which surface to draw — it reveals only what the token holder
   * already proved by possessing the token. No failure body may carry
   * learner/school/district fields.
   */
  const INVITE_NOT_FOUND_ERROR =
    "We couldn't find that invitation. Check the link, or ask the person who invited you for a new one.";

  /**
   * Does this raw token belong to a NON-identity (collaboration) invite
   * store? identity-svc's DB handle is the shared Postgres, so every
   * family-svc token table is reachable: teacher_parent_invites (the primary
   * teacher→parent flow) plus the care-team seat tables, the parent-issued
   * access_invitations (caregiver/therapist), and the legacy
   * collaboration_invites (which stores the raw token, not a hash). All the
   * hashed stores share the same sha256-hex scheme as districtAdminInvites.
   * Existence only — deliberately returns no row data.
   *
   * access_invitations is matched on `consumed_token_hash` too: acceptance /
   * decline / cancel clear `token_hash`, and without the consumed fingerprint
   * a recipient reopening their link (a lost 201, a revoked invite) fell to
   * the generic "unknown" dead end instead of the signed-in collaboration
   * surface that can show them the exact outcome. Recognition only — the
   * consumed token cannot accept anything (family-svc gates on status).
   */
  async function collaborationTokenExists(db: any, token: string): Promise<boolean> {
    const tokenHash = hashInviteToken(token);
    const result = await db.execute(sql`
      SELECT (
        EXISTS (SELECT 1 FROM teacher_parent_invites WHERE token_hash = ${tokenHash})
        OR EXISTS (SELECT 1 FROM learner_teachers WHERE token_hash = ${tokenHash})
        OR EXISTS (SELECT 1 FROM learner_caregivers WHERE token_hash = ${tokenHash})
        OR EXISTS (SELECT 1 FROM learner_therapists WHERE token_hash = ${tokenHash})
        OR EXISTS (SELECT 1 FROM learner_parents WHERE token_hash = ${tokenHash})
        OR EXISTS (SELECT 1 FROM access_invitations WHERE token_hash = ${tokenHash} OR consumed_token_hash = ${tokenHash})
        OR EXISTS (SELECT 1 FROM collaboration_invites WHERE token = ${token})
      ) AS is_collab
    `);
    const rows = Array.isArray(result) ? result : (result?.rows ?? []);
    return Boolean(rows[0]?.is_collab);
  }

  async function lookupValidInvite(db: any, token: string): Promise<InviteLookup> {
    const tokenHash = hashInviteToken(token);
    const [invite] = await db
      .select()
      .from(districtAdminInvites)
      .where(eq(districtAdminInvites.tokenHash, tokenHash))
      .limit(1);
    if (!invite) {
      // Token classes are machine-readable (DDR-0001): a collaboration-store
      // token gets the same copy as garbage plus a `code` so the invite gate
      // can route the holder to the right surface instead of a dead end.
      if (await collaborationTokenExists(db, token)) {
        return { ok: false, status: 404, error: INVITE_NOT_FOUND_ERROR, code: "NOT_IDENTITY_INVITE" };
      }
      return { ok: false, status: 404, error: INVITE_NOT_FOUND_ERROR };
    }
    if (invite.revokedAt) {
      return {
        ok: false,
        status: 403,
        error: "This invitation is no longer active. Ask your administrator for a new one.",
        code: "REVOKED",
      };
    }
    if (invite.acceptedAt) {
      return {
        ok: false,
        status: 409,
        error: "This invitation has already been accepted. Sign in instead.",
      };
    }
    if (invite.expiresAt < new Date()) {
      return {
        ok: false,
        status: 410,
        error: "This invitation has expired. Ask your administrator to resend it.",
      };
    }
    return { ok: true, invite };
  }

  /** Send an invite-lookup failure without ever attaching invite details —
   *  bodies carry only the generic copy and (when present) the status code. */
  function sendInviteLookupFailure(
    reply: any,
    found: Extract<InviteLookup, { ok: false }>,
  ): any {
    return reply
      .status(found.status)
      .send({ error: found.error, ...(found.code ? { code: found.code } : {}) });
  }

  /** sha256 of the caller's IP — rate-limit subject for the public
   *  token-keyed invite endpoints (never a raw IP; mirrors affiliation.ts). */
  function inviteIpHashOf(req: any): string {
    const ip =
      req.headers["x-forwarded-for"]?.toString().split(",")[0]?.trim() || req.ip || "unknown";
    return crypto.createHash("sha256").update(String(ip)).digest("hex");
  }

  /** 429 + Retry-After using the service's durable endpoint limiter. Returns
   *  true when the request may proceed. */
  async function enforcePublicInviteRateLimit(
    db: any,
    req: any,
    reply: any,
    scope: string,
    limits: { hourLimit: number; dayLimit: number },
  ): Promise<boolean> {
    const rl = await checkEndpointRateLimit(db, scope, inviteIpHashOf(req), limits);
    if (rl.ok) return true;
    reply
      .code(429)
      .header("Retry-After", String(Math.ceil(rl.retryAfterMs / 1000)))
      .send({ error: "Too many requests. Try again later." });
    return false;
  }

  app.post<{ Body: {token: string} }>("/api/auth/invitations/context", {
    schema: { body: { type: "object", additionalProperties: false, required: ["token"],
      properties: { token: { type: "string", minLength: 16, maxLength: 512 } } } },
  }, async (req, reply) => {
    reply.header("cache-control", "no-store").header("referrer-policy", "no-referrer");
    if (!authEntryV2()) return reply.code(404).send({ error: "not_found" });
    const db = (app as any).db;
    if (!(await enforcePublicInviteRateLimit(db, req, reply, INVITE_PREVIEW_SCOPE, {
      hourLimit: INVITE_PREVIEW_HOUR_LIMIT, dayLimit: INVITE_PREVIEW_DAY_LIMIT,
    }))) return reply;
    const result = await invitationContext(db, req.body.token);
    if (result.status === 200 && "auditTenantId" in result) {
      // The bearer authorizes a pre-session disclosure. There is no signed-in
      // actor. Keep the secret, contact details and learner out of this receipt.
      await appendAudit(db, "audit_events", auditEvents, {
        tenantId: result.auditTenantId,
        eventType: "invitation_context_viewed",
        resourceType: "invitation",
      });
    }
    return reply.code(result.status).send(result.body);
  });

  // GET preview — public, keyed solely by the token (no bearer).
  app.get(
    "/api/auth/invite/:token",
    {
      schema: {
        tags: ["Auth"],
        params: {
          type: "object",
          required: ["token"],
          properties: { token: { type: "string", minLength: 16 } },
        },
      },
    },
    async (req, reply) => {
      const { token } = req.params as { token: string };
      const db = (app as any).db;
      // Durable per-IP-hash throttle before ANY token lookup — the preview is
      // public and token-keyed, so unthrottled it doubles as an enumeration
      // oracle.
      if (
        !(await enforcePublicInviteRateLimit(db, req, reply, INVITE_PREVIEW_SCOPE, {
          hourLimit: INVITE_PREVIEW_HOUR_LIMIT,
          dayLimit: INVITE_PREVIEW_DAY_LIMIT,
        }))
      ) {
        return reply;
      }
      const found = await lookupValidInvite(db, token);
      if (!found.ok) return sendInviteLookupFailure(reply, found);
      const invite = found.invite;

      let schoolName: string | null = null;
      if (invite.schoolId) {
        const [school] = await db
          .select({ name: schools.name })
          .from(schools)
          .where(eq(schools.id, invite.schoolId))
          .limit(1);
        schoolName = school?.name ?? null;
      }
      const [tenant] = await db
        .select({ name: tenants.name })
        .from(tenants)
        .where(eq(tenants.id, invite.tenantId))
        .limit(1);

      return {
        invite: {
          email: invite.email,
          name: invite.name,
          role: invite.role,
          schoolName,
          districtName: tenant?.name ?? null,
          expiresAt: invite.expiresAt,
        },
      };
    },
  );

  // POST accept — public; creates the account from the invite + the chosen
  // password, then auto-logs the new user in (mirrors registration).
  app.post(
    "/api/auth/accept-invite",
    {
      schema: {
        tags: ["Auth"],
        body: {
          type: "object",
          required: ["token", "password"],
          properties: {
            token: { type: "string", minLength: 16 },
            password: { type: "string", minLength: 8, maxLength: 128 },
          },
        },
      },
    },
    async (req, reply) => {
      const { token, password } = req.body as { token: string; password: string };
      const db = (app as any).db;

      const found = await lookupValidInvite(db, token);
      if (!found.ok) return sendInviteLookupFailure(reply, found);
      const invite = found.invite;

      const role = String(invite.role || "").toUpperCase();
      // P5 (D04): platform-staff v1 invitations ride this same hashed-token
      // flow. The invited OPERATOR account already exists (created pending,
      // no usable password, by POST /api/admin/staff/invitations), so
      // acceptance ACTIVATES it and routes to the platform door.
      const operatorInvite = isProvisionableOperatorRole(role);
      if (!operatorInvite && !(INVITE_ACCEPT_ROLES as readonly string[]).includes(role)) {
        return reply.status(400).send({ error: "This invitation has an unsupported role." });
      }
      // D15 Choice 7b: an invitation for a paused role (intervener, school
      // nurse) creates no account until that role's screens exist. Existing
      // users and their sessions are untouched; only acceptance is refused.
      if (isPausedProvisionableRole(role)) {
        return reply.status(400).send({
          error: "This invitation can't be accepted yet. Ask the person who invited you to try again later.",
          code: "invite_role_paused",
        });
      }

      const email = invite.email.trim().toLowerCase();

      // Guard against a race where the account was created between invite
      // issuance and acceptance (e.g. SSO/SCIM just-in-time provisioning).
      const [existing] = await db
        .select({
          id: users.id,
          passwordHash: users.passwordHash,
          name: users.name,
          role: users.role,
        })
        .from(users)
        .where(and(eq(users.tenantId, invite.tenantId), emailMatches(email)))
        .limit(1);

      // P5 (D04): the pending operator account the invitation created — same
      // role, no usable password — ACTIVATES here (set the password, close
      // the invite) and is routed to the platform surface to sign in. Only
      // the pending shape qualifies; any live platform account still gets
      // the collision refusal below.
      // The account's CURRENT role is authoritative (a role_change issued
      // after the invite wins); the invite only proves the email channel.
      const isPendingOperatorActivation =
        operatorInvite &&
        !!existing &&
        !existing.passwordHash &&
        isProvisionableOperatorRole(existing.role);
      if (isPendingOperatorActivation) {
        const policy = await evaluatePassword(password, { role, email, name: invite.name });
        if (!policy.ok) {
          return reply.status(400).send({
            error: "Password does not meet our policy",
            reasons: policy.reasons,
          });
        }
        const passwordHash = await argon2.hash(password, { type: argon2.argon2id });
        const ACTIVATION_INELIGIBLE = "__activation_ineligible__";
        const runActivation = () => db.transaction(async (tx: any) => {
          // Reconciliation correction 3: the claim re-verifies EVERYTHING the
          // earlier lookup saw — token hash (a resend between lookup and
          // claim rotated it), revocation, expiry — inside the transaction.
          // A stale lookup can never activate.
          const [claimed] = await tx
            .update(districtAdminInvites)
            .set({ acceptedAt: new Date(), acceptedUserId: existing!.id })
            .where(
              and(
                eq(districtAdminInvites.id, invite.id),
                eq(districtAdminInvites.tokenHash, hashInviteToken(token)),
                isNull(districtAdminInvites.acceptedAt),
                isNull(districtAdminInvites.revokedAt),
                gt(districtAdminInvites.expiresAt, new Date()),
              ),
            )
            .returning({ id: districtAdminInvites.id });
          if (!claimed) return null;
          // Account eligibility re-check in the SAME transaction: only a
          // still-passwordless account activates — a parallel accept (or a
          // concurrent credential set) leaves exactly one winner.
          const [user] = await tx
            .update(users)
            .set({
              passwordHash,
              passwordChangedAt: new Date(),
              mustChangePassword: false,
              emailVerified: true,
              updatedAt: new Date(),
            } as any)
            .where(and(eq(users.id, existing!.id), isNull(users.passwordHash)))
            .returning();
          // Throw (not return): the invite claim above must ROLL BACK when
          // the account turned ineligible under us.
          if (!user) throw new Error(ACTIVATION_INELIGIBLE);
          await tx.insert(passwordHistory).values({ userId: user.id, passwordHash });
          return user;
        });
        let activated: any = null;
        try {
          activated = await runActivation();
        } catch (err: any) {
          if (err?.message !== ACTIVATION_INELIGIBLE) throw err;
        }
        if (!activated) {
          return reply
            .status(409)
            .send({ error: "This invitation has already been accepted. Sign in instead." });
        }
        try {
          await appendAudit(db, "audit_events", auditEvents, {
            tenantId: activated.tenantId,
            userId: activated.id,
            onBehalfOfId: null,
            eventType: "PLATFORM_STAFF_INVITE_ACCEPTED",
            resourceType: "platform_staff",
            resourceId: activated.id,
            details: { inviteId: invite.id, role },
            ipAddress: req.ip ?? null,
            userAgent: (req.headers["user-agent"] as string) || null,
          });
        } catch (err) {
          identityRouteLog.logger.warn({ err: String(err) }, "operator invite-accept audit append failed");
        }
        // No session is minted on the customer door: platform operators sign
        // in on the platform surface, step-up and all.
        return reply.send({ activated: true, next: platformAdminLoginUrl() });
      }

      // Reconciliation correction 1 — ACTIVE-operator credential reset
      // redemption. staff-v1 `reset_credential` issues a hashed-token link
      // for an operator who already holds a password (nothing destructive at
      // issue time: the old credential stays valid until redemption).
      // Redeeming it here atomically consumes the token (full validity
      // re-check in the claim), enforces password policy + history, replaces
      // the credential, REVOKES every session and audits. Single use: a
      // second redemption finds the invite accepted and gets the 409 above.
      const isActiveOperatorReset =
        operatorInvite &&
        !!existing &&
        !!existing.passwordHash &&
        isProvisionableOperatorRole(existing.role);
      if (isActiveOperatorReset) {
        const recentHashes = await db
          .select()
          .from(passwordHistory)
          .where(eq(passwordHistory.userId, existing!.id))
          .orderBy(sql`${passwordHistory.createdAt} DESC`)
          .limit(PASSWORD_HISTORY_DEPTH);
        const policy = await evaluatePassword(password, {
          role: existing!.role,
          email,
          name: invite.name,
          historyVerifier: async (cand: string) => {
            for (const h of recentHashes) {
              try {
                if (await verifyPassword(h.passwordHash, cand)) return true;
              } catch {
                /* skip undecodable history rows */
              }
            }
            return false;
          },
        });
        if (!policy.ok) {
          return reply.status(400).send({
            error: "Password does not meet our policy",
            reasons: policy.reasons,
            minLength: minLengthFor(existing!.role),
          });
        }
        const newHash = await hashPassword(password);
        const RESET_INELIGIBLE = "__reset_ineligible__";
        let reset: any = null;
        try {
          reset = await db.transaction(async (tx: any) => {
            const [claimed] = await tx
              .update(districtAdminInvites)
              .set({ acceptedAt: new Date(), acceptedUserId: existing!.id })
              .where(
                and(
                  eq(districtAdminInvites.id, invite.id),
                  eq(districtAdminInvites.tokenHash, hashInviteToken(token)),
                  isNull(districtAdminInvites.acceptedAt),
                  isNull(districtAdminInvites.revokedAt),
                  gt(districtAdminInvites.expiresAt, new Date()),
                ),
              )
              .returning({ id: districtAdminInvites.id });
            if (!claimed) return null;
            // Eligibility re-check in the SAME transaction: the account must
            // still be an active (non-suspended) operator WITH a credential.
            const [user] = await tx
              .update(users)
              .set({
                passwordHash: newHash,
                passwordChangedAt: new Date(),
                mustChangePassword: false,
                updatedAt: new Date(),
              } as any)
              .where(
                and(
                  eq(users.id, existing!.id),
                  isNotNull(users.passwordHash),
                  isNull(users.deactivatedAt),
                ),
              )
              .returning();
            if (!user) throw new Error(RESET_INELIGIBLE);
            await tx.insert(passwordHistory).values({ userId: user.id, passwordHash: newHash });
            // The reset revokes every live session/refresh token: a captured
            // credential or token dies with the redemption.
            await tx.delete(sessions).where(eq(sessions.userId, user.id));
            return user;
          });
        } catch (err: any) {
          if (err?.message !== RESET_INELIGIBLE) throw err;
        }
        if (!reset) {
          return reply
            .status(409)
            .send({ error: "This reset link is no longer usable. Ask for a new one." });
        }
        try {
          await appendAudit(db, "audit_events", auditEvents, {
            tenantId: reset.tenantId,
            userId: reset.id,
            onBehalfOfId: null,
            eventType: "PLATFORM_STAFF_CREDENTIAL_RESET",
            resourceType: "platform_staff",
            resourceId: reset.id,
            details: { inviteId: invite.id, role: reset.role, sessionsRevoked: true },
            ipAddress: req.ip ?? null,
            userAgent: (req.headers["user-agent"] as string) || null,
          });
        } catch (err) {
          identityRouteLog.logger.warn({ err: String(err) }, "operator credential-reset audit append failed");
        }
        // No session on the customer door — the operator signs in afresh on
        // the platform surface with the new credential.
        return reply.send({ reset: true, next: platformAdminLoginUrl() });
      }

      // Defense in depth: INVITE_ACCEPT_ROLES already keeps platform roles
      // out of invites, but if the address collides with a platform-plane
      // account, acceptance must answer the typed contract — never "sign in
      // instead", which points a platform identity at a customer door. The
      // invite is closed either way so it can't be replayed as a probe.
      if (existing && isPlatformRole(existing.role)) {
        await db
          .update(districtAdminInvites)
          .set({ acceptedAt: new Date(), acceptedUserId: existing.id })
          .where(eq(districtAdminInvites.id, invite.id));
        return reply.status(403).send({
          error: "platform_surface_required",
          next: platformAdminLoginUrl(),
        });
      }

      // §24/§12 — a guardian invite (role PARENT bound to a provisioned learner)
      // creates a PENDING parent user up front. Acceptance ACTIVATES that pending
      // account (sets the password) rather than 409-ing, then routes the guardian
      // into the parent assessment + learner baseline for their child.
      const isPendingGuardianActivation =
        !!existing && !existing.passwordHash && role === "PARENT";

      if (existing && !isPendingGuardianActivation) {
        // Close the invite so it can't be reused, then point them at login.
        await db
          .update(districtAdminInvites)
          .set({ acceptedAt: new Date(), acceptedUserId: existing.id })
          .where(eq(districtAdminInvites.id, invite.id));
        return reply
          .status(409)
          .send({ error: "An account already exists for this email. Sign in instead." });
      }

      // Round 2 suspension enforcement (shared decision): acceptance
      // auto-signs-in, so a suspended workspace refuses BEFORE the invite is
      // claimed or the account written. The invite stays redeemable after a
      // reactivation. A pending guardian whose children are all released is
      // exempt like any released parent.
      const inviteTenantAccess = await decideTenantSessionAccess(db, {
        id: existing?.id ?? null,
        role,
        tenantId: invite.tenantId,
      });
      if (!inviteTenantAccess.allowed) {
        return reply.status(inviteTenantAccess.status).send(tenantSessionRefusalBody());
      }

      const policy = await evaluatePassword(password, { role, email, name: invite.name });
      if (!policy.ok) {
        return reply.status(400).send({
          error: "Password does not meet our policy",
          reasons: policy.reasons,
          strengthScore: policy.strengthScore,
          minLength: minLengthFor(role),
        });
      }

      const passwordHash = await hashPassword(password);
      // Claim the invite and create the account in one transaction: a concurrent
      // accept blocks on the claim row lock, then finds it taken and gets 409.
      const user: any = await db.transaction(async (tx: any) => {
        // Reconciliation correction 3: the claim re-verifies token hash,
        // revocation and expiry INSIDE the transaction — a rotation, revoke
        // or expiry between lookup and claim can never activate.
        const [claimed] = await tx
          .update(districtAdminInvites)
          .set({ acceptedAt: new Date() })
          .where(
            and(
              eq(districtAdminInvites.id, invite.id),
              eq(districtAdminInvites.tokenHash, hashInviteToken(token)),
              isNull(districtAdminInvites.acceptedAt),
              isNull(districtAdminInvites.revokedAt),
              gt(districtAdminInvites.expiresAt, new Date()),
            ),
          )
          .returning({ id: districtAdminInvites.id });
        if (!claimed) return null;
        let created: any;
        if (isPendingGuardianActivation) {
          [created] = await tx
            .update(users)
            .set({
              passwordHash,
              name: invite.name || existing!.name,
              passwordChangedAt: new Date(),
              mustChangePassword: false,
              emailVerified: true,
              schoolId: invite.schoolId ?? null,
            } as any)
            .where(and(eq(users.id, existing!.id), isNull(users.passwordHash)))
            .returning();
          // The pending account turned active under us: roll the claim back
          // (throwing aborts the transaction) instead of overwriting a
          // credential this invite never owned.
          if (!created) throw new Error("__guardian_activation_ineligible__");
        } else {
          [created] = await tx
            .insert(users)
            .values({
              tenantId: invite.tenantId,
              email,
              passwordHash,
              name: invite.name,
              role,
              schoolId: invite.schoolId ?? null,
              passwordChangedAt: new Date(),
              mustChangePassword: false,
            } as any)
            .returning();
        }
        await tx.insert(passwordHistory).values({ userId: created.id, passwordHash });
        await tx
          .update(districtAdminInvites)
          .set({ acceptedUserId: created.id })
          .where(eq(districtAdminInvites.id, invite.id));
        return created;
      }).catch((err: any) => {
        if (err?.message === "__guardian_activation_ineligible__") return null;
        throw err;
      });
      if (!user) {
        return reply
          .status(409)
          .send({ error: "This invitation has already been accepted. Sign in instead." });
      }

      // Bind the provisioned learner to the accepting guardian (idempotent — it
      // was already created with this user as parent when pending).
      if (role === "PARENT" && invite.learnerId) {
        try {
          await db
            .update(learners)
            .set({ parentId: user.id })
            .where(eq(learners.id, invite.learnerId));
        } catch (err) {
          identityRouteLog.logger.warn({ err: String(err) }, "guardian learner link on accept failed");
        }
      }

      recordDistrictInviteAccepted({
        inviteId: invite.id,
        tenantId: invite.tenantId,
        role,
      });

      // Audit: the new user is the actor of their own acceptance.
      try {
        await appendAudit(db, "admin_audit_log", adminAuditLog, {
          tenantId: invite.tenantId,
          action: "staff_invite.accepted",
          actorId: user.id,
          actorEmail: email,
          actorRole: role,
          onBehalfOfId: null,
          resourceType: "district_admin_invite",
          resourceId: invite.id,
          details: { role, schoolId: invite.schoolId ?? null },
          ipAddress: req.ip ?? null,
          userAgent: (req.headers["user-agent"] as string) ?? null,
        });
      } catch (err) {
        identityRouteLog.logger.warn({ err: String(err) }, "accept-invite audit append failed");
      }

      // Auto-login: mint access token + refresh session like registration
      // (the acceptance verified a password), with the round-9 stable sid
      // and recorded auth context.
      const sessionId = crypto.randomUUID();
      const authTime = new Date();
      const accessToken = await mintAccessToken(db, user, "15m", {
        sid: sessionId,
        amr: ["pwd"],
        acr: "aal1",
        authTime,
      });
      const rawRefreshToken = crypto.randomUUID();
      await db.insert(sessions).values({
        id: sessionId,
        userId: user.id,
        refreshToken: hashRefreshToken(rawRefreshToken),
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        provider: "password",
        amr: JSON.stringify(["pwd"]),
        acr: "aal1",
        authenticatedAt: authTime,
      });
      reply.setCookie("refreshToken", rawRefreshToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: 30 * 24 * 60 * 60,
      });

      // Guardian onboarding handoff: tell the client to route the freshly
      // activated parent into the assessment + baseline for their child.
      let onboarding: { learnerId: string; next: string; learnerName?: string } | undefined;
      if (role === "PARENT" && invite.learnerId) {
        let learnerName: string | undefined;
        try {
          const [lr] = await db
            .select({ name: learners.name })
            .from(learners)
            .where(eq(learners.id, invite.learnerId))
            .limit(1);
          learnerName = lr?.name ?? undefined;
        } catch {
          // name is decorative — routing only needs the id
        }
        onboarding = { learnerId: invite.learnerId, next: "parent_assessment", learnerName };
      }

      return {
        ok: true,
        accessToken,
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
          tenantId: user.tenantId,
          schoolId: user.schoolId ?? null,
        },
        ...(onboarding ? { onboarding } : {}),
        // Native (cookieless) callers also receive the raw refresh token in
        // the body — see isNativeClient. Absent for web.
        ...(isNativeClient(req) ? { refreshToken: rawRefreshToken } : {}),
      };
    },
  );

  // --- INVITE REQUEST-NEW (DDR-0001 §02) ---------------------------
  // A holder of a stale/expired invite link asks for a fresh one. The token
  // is rotated SERVER-SIDE (new random token + hash, TTL reset) and the
  // INVITER is notified through comms-svc so the fresh link travels only
  // through their normal resend flow — the response NEVER carries the token,
  // and every outcome (rotated, consumed, unknown) answers the same
  // 202 {ok:true} so the endpoint cannot be used to enumerate tokens.

  /** Both invite systems mint 72h tokens (district-invitations.ts and
   *  family-svc's collaboration routes use INVITE_TTL_HOURS = 72). */
  const INVITE_ROTATE_TTL_HOURS = 72;

  /** Tell the inviter (via comms-svc's internal rail — same x-internal-key
   *  pattern as verify-email/mfa-code above) that a fresh link was requested.
   *  Best-effort: a comms outage must never change the public response. */
  async function notifyInviterOfRequestNew(
    req: any,
    payload: {
      to: string | null | undefined;
      inviterName: string | null;
      inviteeEmail: string;
      inviteKind: "staff" | "teacher_parent";
    },
  ): Promise<boolean> {
    if (!payload.to) return false;
    const res = await fetch(`${COMMS_URL}/api/comms/internal/invite-request-new`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-internal-key": internalServiceToken() },
      body: JSON.stringify({
        to: payload.to,
        inviterName: payload.inviterName ?? undefined,
        inviteeEmail: payload.inviteeEmail,
        inviteKind: payload.inviteKind,
      }),
    }).catch(() => null);
    if (!res || !res.ok) {
      identityRouteLog.logger.warn(
        { status: res?.status ?? null, inviteKind: payload.inviteKind },
        "invite request-new: comms-svc notification failed",
      );
      return false;
    }
    return true;
  }

  /** Ledger entry for the rotation (mirrors the staff_invite.accepted append
   *  above). The public caller is anonymous, so the invite row itself is the
   *  acting principal: actorId is the invite id, actorEmail the invitee
   *  address the token was issued to. */
  async function appendRequestNewAudit(
    db: any,
    req: any,
    entry: {
      tenantId: string;
      action: string;
      resourceType: string;
      inviteId: string;
      inviteeEmail: string;
      inviterNotified: boolean;
    },
  ): Promise<void> {
    try {
      await appendAudit(db, "admin_audit_log", adminAuditLog, {
        tenantId: entry.tenantId,
        action: entry.action,
        actorId: entry.inviteId,
        actorEmail: entry.inviteeEmail,
        actorRole: "INVITEE",
        onBehalfOfId: null,
        resourceType: entry.resourceType,
        resourceId: entry.inviteId,
        details: { rotated: true, inviterNotified: entry.inviterNotified },
        ipAddress: req.ip ?? null,
        userAgent: (req.headers["user-agent"] as string) ?? null,
      });
    } catch (err) {
      identityRouteLog.logger.warn({ err: String(err) }, "invite request-new audit append failed");
    }
  }

  app.post(
    "/api/auth/invite/request-new",
    {
      schema: {
        tags: ["Auth"],
        body: {
          type: "object",
          required: ["token"],
          properties: { token: { type: "string", minLength: 16 } },
        },
      },
    },
    async (req, reply) => {
      const { token } = req.body as { token: string };
      const db = (app as any).db;
      // Stricter than the preview limiter: every allowed call can rotate a
      // token and email the inviter.
      if (
        !(await enforcePublicInviteRateLimit(db, req, reply, INVITE_REQUEST_NEW_SCOPE, {
          hourLimit: INVITE_REQUEST_NEW_HOUR_LIMIT,
          dayLimit: INVITE_REQUEST_NEW_DAY_LIMIT,
        }))
      ) {
        return reply;
      }

      // Enumeration-safe generic response for EVERY outcome below; the new
      // token is never in the body.
      const respond = () => reply.code(202).send({ ok: true });

      try {
        const tokenHash = hashInviteToken(token);
        const newRawToken = crypto.randomBytes(32).toString("base64url");
        const newTokenHash = hashInviteToken(newRawToken);
        const newExpiresAt = new Date(Date.now() + INVITE_ROTATE_TTL_HOURS * 3600 * 1000);

        // Identity store first.
        const [staffInvite] = await db
          .select()
          .from(districtAdminInvites)
          .where(eq(districtAdminInvites.tokenHash, tokenHash))
          .limit(1);
        if (staffInvite) {
          if (staffInvite.acceptedAt) return respond(); // consumed — nothing to rotate
          await db
            .update(districtAdminInvites)
            .set({ tokenHash: newTokenHash, expiresAt: newExpiresAt })
            .where(eq(districtAdminInvites.id, staffInvite.id));
          const [inviter] = await db
            .select({ email: users.email, name: users.name })
            .from(users)
            .where(eq(users.id, staffInvite.invitedBy))
            .limit(1);
          const inviterNotified = await notifyInviterOfRequestNew(req, {
            to: inviter?.email,
            inviterName: inviter?.name ?? null,
            inviteeEmail: staffInvite.email,
            inviteKind: "staff",
          });
          await appendRequestNewAudit(db, req, {
            tenantId: staffInvite.tenantId,
            action: "staff_invite.renew_requested",
            resourceType: "district_admin_invite",
            inviteId: staffInvite.id,
            inviteeEmail: staffInvite.email,
            inviterNotified,
          });
          return respond();
        }

        // Collaboration store second: teacher→parent invites carry the same
        // sha256 tokenHash + expiresAt shape, and the teacher is the inviter.
        const [tpInvite] = await db
          .select()
          .from(teacherParentInvites)
          .where(eq(teacherParentInvites.tokenHash, tokenHash))
          .limit(1);
        if (tpInvite) {
          if (tpInvite.acceptedAt) return respond(); // consumed — nothing to rotate
          await db
            .update(teacherParentInvites)
            .set({ tokenHash: newTokenHash, expiresAt: newExpiresAt })
            .where(eq(teacherParentInvites.id, tpInvite.id));
          const [inviter] = await db
            .select({ email: users.email, name: users.name })
            .from(users)
            .where(eq(users.id, tpInvite.teacherUserId))
            .limit(1);
          const inviterNotified = await notifyInviterOfRequestNew(req, {
            to: inviter?.email,
            inviterName: inviter?.name ?? null,
            inviteeEmail: tpInvite.parentEmail,
            inviteKind: "teacher_parent",
          });
          await appendRequestNewAudit(db, req, {
            tenantId: tpInvite.tenantId,
            action: "teacher_parent_invite.renew_requested",
            resourceType: "teacher_parent_invite",
            inviteId: tpInvite.id,
            inviteeEmail: tpInvite.parentEmail,
            inviterNotified,
          });
          return respond();
        }
        // Unknown token (including care-team stores with no rotation path
        // here): enumeration-safe no-op.
      } catch (err) {
        identityRouteLog.logger.error({ err: String(err) }, "invite request-new handler error");
      }
      return respond();
    },
  );

  // POST join-organization — authenticated. The self-serve onboarding funnel
  // gives every new staff signup its OWN freshly-provisioned tenant. When the
  // person was actually invited into an existing school/district, this lets
  // them paste the invite code from their email to MOVE their account into the
  // inviting org's tenant (+ school + the role the admin assigned) instead of
  // standing up a duplicate org. The self-serve tenant created at signup is
  // torn down afterwards. Differs from /accept-invite, which CREATES a brand
  // new account from the invite for people who never self-registered.
  const JOIN_ORG_ROLES = ["DISTRICT_ADMIN", "SCHOOL_ADMIN", "TEACHER"] as const;

  app.post(
    "/api/auth/join-organization",
    {
      schema: {
        tags: ["Auth"],
        body: {
          type: "object",
          required: ["code"],
          properties: {
            code: { type: "string", minLength: 16 },
            email: { type: "string" },
          },
        },
      },
    },
    async (req, reply) => {
      const ctx = await requireUser(app, req, reply);
      if (!ctx) return;
      const { user, db, payload } = ctx;
      if (awaitingRegistrationProof(user)) return reply.status(401).send({ error: "Invalid token" });
      const { code, email } = req.body as { code: string; email?: string };

      const found = await lookupValidInvite(db, code);
      if (!found.ok) return sendInviteLookupFailure(reply, found);
      const invite = found.invite;

      const role = String(invite.role || "").toUpperCase();
      if (!(JOIN_ORG_ROLES as readonly string[]).includes(role)) {
        return reply
          .status(400)
          .send({ error: "This invitation can't be used to join from here." });
      }

      // The invite is bound to a specific address: it must match the signed-in
      // account (so a code can't be redeemed by whoever holds it) and, when the
      // form sends one, the typed email (so a typo gives feedback).
      const inviteEmail = invite.email.trim().toLowerCase();
      const accountEmail = String(user.email || "")
        .trim()
        .toLowerCase();
      if (!accountEmail || inviteEmail !== accountEmail) {
        return reply.status(403).send({
          error:
            "This invitation was sent to a different email address. Sign in with that email to join.",
        });
      }
      if (email && inviteEmail !== email.trim().toLowerCase()) {
        return reply.status(403).send({
          error: "That email doesn't match this invitation. Use the email the invite was sent to.",
        });
      }

      // Round 2 suspension enforcement (shared decision): joining re-homes the
      // account into the inviting tenant and mints a session there, so a
      // suspended inviting workspace refuses before anything moves.
      const joinTenantAccess = await decideTenantSessionAccess(db, {
        id: user.id,
        role,
        tenantId: invite.tenantId,
      });
      if (!joinTenantAccess.allowed) {
        return reply.status(joinTenantAccess.status).send(tenantSessionRefusalBody());
      }

      const previousTenantId = user.tenantId;

      // Move the account into the inviting org's tenant + school + assigned role.
      const [updated] = await db
        .update(users)
        .set({
          tenantId: invite.tenantId,
          schoolId: invite.schoolId ?? null,
          role,
          updatedAt: new Date(),
        } as any)
        .where(eq(users.id, user.id))
        .returning();

      await db
        .update(districtAdminInvites)
        .set({ acceptedAt: new Date(), acceptedUserId: user.id })
        .where(eq(districtAdminInvites.id, invite.id));
      recordDistrictInviteAccepted({ inviteId: invite.id, tenantId: invite.tenantId, role });

      // Tear down the now-orphaned self-serve tenant — but only when nothing
      // else references it, so we never delete a shared org by mistake.
      if (previousTenantId && previousTenantId !== invite.tenantId) {
        try {
          const [otherUser] = await db
            .select({ id: users.id })
            .from(users)
            .where(eq(users.tenantId, previousTenantId))
            .limit(1);
          const [schoolRef] = await db
            .select({ id: schools.id })
            .from(schools)
            .where(eq(schools.tenantId, previousTenantId))
            .limit(1);
          if (!otherUser && !schoolRef) {
            await db.delete(tenants).where(eq(tenants.id, previousTenantId));
          }
        } catch (err) {
          identityRouteLog.logger.warn(
            { err: String(err) },
            "join-organization: orphan tenant cleanup skipped",
          );
        }
      }

      try {
        await appendAudit(db, "admin_audit_log", adminAuditLog, {
          tenantId: invite.tenantId,
          action: "staff_invite.joined",
          actorId: updated.id,
          actorEmail: accountEmail,
          actorRole: role,
          onBehalfOfId: null,
          resourceType: "district_admin_invite",
          resourceId: invite.id,
          details: { role, schoolId: invite.schoolId ?? null, fromTenantId: previousTenantId },
          ipAddress: req.ip ?? null,
          userAgent: (req.headers["user-agent"] as string) ?? null,
        });
      } catch (err) {
        identityRouteLog.logger.warn({ err: String(err) }, "join-organization audit append failed");
      }

      // Re-mint the access token (tenant + role claims changed) and refresh a
      // session so the surface cookie and tokens reflect the move. The new
      // sessions row is a NEW login session (fresh sid); the assurance
      // context carries over from the caller's verified bearer (round 9).
      const bearerAmr = Array.isArray((payload as any)?.amr)
        ? ((payload as any).amr as string[])
        : null;
      const sessionId = crypto.randomUUID();
      const authTime = (payload as any)?.auth_time
        ? new Date(Number((payload as any).auth_time) * 1000)
        : new Date();
      const accessToken = await mintAccessToken(db, updated, "15m", {
        sid: sessionId,
        amr: bearerAmr,
        acr: ((payload as any)?.acr as string | undefined) ?? null,
        authTime,
      });
      const rawRefreshToken = crypto.randomUUID();
      await db.insert(sessions).values({
        id: sessionId,
        userId: updated.id,
        refreshToken: hashRefreshToken(rawRefreshToken),
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        amr: bearerAmr ? JSON.stringify(bearerAmr) : null,
        acr: ((payload as any)?.acr as string | undefined) ?? null,
        authenticatedAt: authTime,
      });
      reply.setCookie("refreshToken", rawRefreshToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: 30 * 24 * 60 * 60,
      });
      await setSurfaceCookie(reply, role);

      return {
        ok: true,
        accessToken,
        user: {
          id: updated.id,
          email: updated.email,
          name: updated.name,
          role: updated.role,
          tenantId: updated.tenantId,
          schoolId: updated.schoolId ?? null,
        },
      };
    },
  );

  app.put(
    "/api/auth/password",
    {
      schema: {
        tags: ["Auth"],
        body: {
          type: "object",
          required: ["currentPassword", "newPassword"],
          properties: {
            currentPassword: { type: "string" },
            newPassword: { type: "string", minLength: 8 },
          },
        },
      },
    },
    async (req, reply) => {
      const auth = req.headers.authorization;
      if (!auth?.startsWith("Bearer "))
        return reply.status(401).send({ error: "Missing authorization", code: "unauthenticated" });

      let payload: any;
      try {
        payload = await verifyJWT(auth.slice(7));
      } catch {
        return reply.status(401).send({ error: "Invalid token", code: "unauthenticated" });
      }

      const db = (app as any).db;
      const { currentPassword, newPassword } = req.body as any;

      const [user] = await db.select().from(users).where(eq(users.id, payload.sub)).limit(1);
      // C8 (mobile ChangePassword): stable machine codes beside the existing
      // `error` strings (additive). `current_password_incorrect` is the one
      // the client keys its inline field error on; nothing about the stored
      // password is disclosed beyond that verdict.
      if (!user) return reply.status(404).send({ error: "User not found", code: "account_not_found" });
      if (!user.passwordHash) {
        // SSO / passwordless account: there is no current password to check.
        return reply.status(404).send({ error: "User not found", code: "password_not_set" });
      }

      const valid = await verifyPassword(user.passwordHash, currentPassword);
      if (!valid) {
        return reply.status(400).send({
          error: "Current password is incorrect",
          code: "current_password_incorrect",
          field: "currentPassword",
          retryable: false,
        });
      }

      const recent = await db
        .select()
        .from(passwordHistory)
        .where(eq(passwordHistory.userId, user.id))
        .orderBy(sql`${passwordHistory.createdAt} DESC`)
        .limit(PASSWORD_HISTORY_DEPTH);
      const policy = await evaluatePassword(newPassword, {
        role: user.role,
        email: user.email,
        name: user.name,
        historyVerifier: async (cand) => {
          for (const h of recent) {
            try {
              if (await verifyPassword(h.passwordHash, cand)) return true;
            } catch {
              /*skip*/
            }
          }
          try {
            if (await verifyPassword(user.passwordHash, cand)) return true;
          } catch {
            /*skip*/
          }
          return false;
        },
      });
      if (!policy.ok) {
        return reply.status(400).send({
          error: "Password does not meet our policy",
          code: "password_policy_violation",
          field: "newPassword",
          reasons: policy.reasons,
          strengthScore: policy.strengthScore,
          minLength: minLengthFor(user.role),
        });
      }
      const newHash = await hashPassword(newPassword);
      await db
        .update(users)
        .set({
          passwordHash: newHash,
          passwordChangedAt: new Date(),
          mustChangePassword: false,
        } as any)
        .where(eq(users.id, payload.sub));
      await db.insert(passwordHistory).values({ userId: user.id, passwordHash: newHash });
      await db.execute(sql`
      DELETE FROM password_history
      WHERE user_id = ${user.id}
        AND id NOT IN (
          SELECT id FROM password_history
          WHERE user_id = ${user.id}
          ORDER BY created_at DESC
          LIMIT ${PASSWORD_HISTORY_DEPTH}
        )
    `);
      await db.delete(sessions).where(eq(sessions.userId, payload.sub));

      await appendAudit(db, "audit_events", auditEvents, {
        tenantId: user.tenantId || null,
        userId: user.id,
        eventType: "PASSWORD_CHANGED",
        resourceType: "user",
        resourceId: user.id,
        details: {},
        ipAddress:
          req.headers["x-forwarded-for"]?.toString().split(",")[0]?.trim() || req.ip || null,
        userAgent: (req.headers["user-agent"] as string) || null,
      });

      return { success: true };
    },
  );

  // ---- Multi-workspace membership: list the caller's workspaces + switch ----
  //
  // An admin's home tenant is `users.tenant_id`; any EXTRA tenants they may
  // operate in are `tenant_memberships` rows (DISTRICT-ADMIN multi-tenant
  // switching). The memberships read returns home + active grants so a
  // single-tenant admin gets exactly one workspace (no switcher). Switching
  // re-scopes the access token to the target tenant, authorized SERVER-SIDE
  // against this table — a client can never widen its own scope.
  const clientIpOf = (req: import("fastify").FastifyRequest): string | null =>
    req.headers["x-forwarded-for"]?.toString().split(",")[0]?.trim() || req.ip || null;
  const userAgentOf = (req: import("fastify").FastifyRequest): string | null =>
    (req.headers["user-agent"] as string) || null;

  app.get("/api/auth/memberships", { schema: { tags: ["Auth"] } }, async (req, reply) => {
    const auth = req.headers.authorization;
    if (!auth?.startsWith("Bearer ")) return reply.status(401).send({ error: "Missing authorization" });
    let payload: any;
    try {
      payload = await verifyJWT(auth.slice(7));
    } catch {
      return reply.status(401).send({ error: "Invalid token" });
    }
    // An impersonation token reflects the SUBJECT, not the admin — never use it
    // to enumerate (or switch) workspaces.
    if (payload.imp === true) {
      return reply.status(403).send({ error: "Not available while viewing as another user" });
    }
    const db = (app as any).db;

    const [homeUser] = await db
      .select({ tenantId: users.tenantId, role: users.role })
      .from(users)
      .where(eq(users.id, payload.sub))
      .limit(1);
    const membershipRows = await db
      .select({ tenantId: tenantMemberships.tenantId, role: tenantMemberships.role })
      .from(tenantMemberships)
      .where(and(eq(tenantMemberships.userId, payload.sub), eq(tenantMemberships.status, "active")));

    const homeTenantId: string | null = homeUser?.tenantId ?? payload.tenantId ?? null;
    const ids = [
      ...new Set(
        [homeTenantId, ...(membershipRows as Array<{ tenantId: string }>).map((m) => m.tenantId)].filter(
          (x): x is string => !!x,
        ),
      ),
    ];
    if (ids.length === 0) return { workspaces: [] };
    const tRows = await db
      .select({ id: tenants.id, name: tenants.name, type: tenants.type, status: tenants.status })
      .from(tenants)
      .where(inArray(tenants.id, ids));

    return {
      workspaces: buildWorkspaces({
        homeTenantId,
        homeRole: homeUser?.role ?? payload.role,
        memberships: membershipRows as Array<{ tenantId: string; role: string }>,
        tenants: tRows as Array<{ id: string; name: string; type: string; status: string | null }>,
        currentTenantId: payload.tenantId ?? homeTenantId,
      }),
    };
  });

  app.post<{ Body: { tenantId?: string } }>(
    "/api/auth/switch-workspace",
    { schema: { tags: ["Auth"] } },
    async (req, reply) => {
      const auth = req.headers.authorization;
      if (!auth?.startsWith("Bearer ")) return reply.status(401).send({ error: "Missing authorization" });
      let payload: any;
      try {
        payload = await verifyJWT(auth.slice(7));
      } catch {
        return reply.status(401).send({ error: "Invalid token" });
      }
      if (payload.imp === true) {
        return reply.status(403).send({ error: "Cannot switch workspace while viewing as another user" });
      }
      const targetTenantId = req.body?.tenantId;
      if (!targetTenantId) return reply.status(400).send({ error: "tenantId is required" });
      const db = (app as any).db;

      const [user] = await db
        .select({
          id: users.id,
          tenantId: users.tenantId,
          role: users.role,
          email: users.email,
          name: users.name,
          schoolId: users.schoolId,
        })
        .from(users)
        .where(eq(users.id, payload.sub))
        .limit(1);
      if (!user) return reply.status(401).send({ error: "User not found" });

      // Authorize the target SERVER-SIDE. The only tenants a user may switch
      // into are their home tenant or a tenant where they hold an ACTIVE
      // membership row — the token's tenantId is never trusted as authority.
      const [membership] =
        targetTenantId === user.tenantId
          ? [null]
          : await db
              .select({ tenantId: tenantMemberships.tenantId, role: tenantMemberships.role, status: tenantMemberships.status })
              .from(tenantMemberships)
              .where(and(eq(tenantMemberships.userId, user.id), eq(tenantMemberships.tenantId, targetTenantId)))
              .limit(1);
      const decision = resolveSwitchRole({
        homeTenantId: user.tenantId,
        homeRole: user.role,
        targetTenantId,
        membership: (membership as { tenantId: string; role: string; status: string } | null) ?? null,
      });
      if (!decision.ok) {
        await appendAudit(db, "audit_events", auditEvents, {
          tenantId: payload.tenantId || null,
          userId: user.id,
          eventType: "WORKSPACE_SWITCH_DENIED",
          resourceType: "tenant",
          resourceId: targetTenantId,
          details: { reason: decision.reason },
          ipAddress: clientIpOf(req),
          userAgent: userAgentOf(req),
        });
        return reply.status(403).send({ error: "No active membership for the requested workspace" });
      }
      const targetRole = decision.role;
      if (authEntryV2() && isPlatformRole(targetRole)) {
        return reply.status(403).send({ error: "platform_surface_required", next: platformAdminLoginUrl() });
      }
      const freshMfa = isRecentMfa(payload.acr, Number(payload.auth_time) * 1000);
      if (authEntryV2() && !freshMfa &&
          await mfaRequiredFor(db, { id: user.id, role: targetRole, tenantId: targetTenantId })) {
        return reply.status(403).send({ error: "mfa_required" });
      }

      const [tenant] = await db
        .select({ id: tenants.id, name: tenants.name, status: tenants.status })
        .from(tenants)
        .where(eq(tenants.id, targetTenantId))
        .limit(1);
      if (!tenant) return reply.status(404).send({ error: "Workspace not found" });
      // Round 2 suspension enforcement (shared decision). Switching into a
      // membership tenant never gets an exemption; switching back HOME gets
      // the same answer as every other door (released family exempt).
      const switchTenantAccess = await decideTenantSessionAccess(
        db,
        { id: user.id, role: user.role, tenantId: user.tenantId },
        { actingTenantId: targetTenantId },
      );
      if (!switchTenantAccess.allowed) {
        return reply.status(switchTenantAccess.status).send(tenantSessionRefusalBody());
      }

      // Mint a fresh access token scoped to the TARGET tenant + the role held
      // there. The `schoolId` pin only applies in the home tenant, so it is
      // dropped when switching away — the claims builder re-derives school
      // scope (availableSchoolIds) for the new tenant.
      const token = await mintAccessToken(
        db,
        {
          id: user.id,
          tenantId: targetTenantId,
          role: targetRole,
          email: user.email,
          name: user.name,
          schoolId: targetTenantId === user.tenantId ? user.schoolId : null,
        },
        "15m",
        {
          // Same login session, different tenant context (round 9): the
          // stable sid and the login's assurance context carry over.
          sid: ((payload as any)?.sid as string | undefined) ?? null,
          amr: Array.isArray((payload as any)?.amr) ? ((payload as any).amr as string[]) : null,
          acr: ((payload as any)?.acr as string | undefined) ?? null,
          authTime: (payload as any)?.auth_time
            ? new Date(Number((payload as any).auth_time) * 1000)
            : null,
        },
      );

      await appendAudit(db, "audit_events", auditEvents, {
        tenantId: targetTenantId,
        userId: user.id,
        eventType: "WORKSPACE_SWITCH",
        resourceType: "tenant",
        resourceId: targetTenantId,
        details: { fromTenantId: payload.tenantId ?? null, role: targetRole },
        ipAddress: clientIpOf(req),
        userAgent: userAgentOf(req),
      });

      return { token, tenant: { id: tenant.id, name: tenant.name, role: targetRole } };
    },
  );

  // ---- Session management: list / revoke the current user's refresh sessions ----
  app.get("/api/auth/sessions", { schema: { tags: ["Auth"] } }, async (req, reply) => {
    const auth = req.headers.authorization;
    if (!auth?.startsWith("Bearer ")) return reply.status(401).send({ error: "Missing authorization" });
    let payload: any;
    try {
      payload = await verifyJWT(auth.slice(7));
    } catch {
      return reply.status(401).send({ error: "Invalid token" });
    }
    const db = (app as any).db;
    let rows: unknown[];
    try {
      rows = await db
        .select({ id: sessions.id, createdAt: sessions.createdAt, expiresAt: sessions.expiresAt })
        .from(sessions)
        .where(eq(sessions.userId, payload.sub))
        .orderBy(sql`${sessions.createdAt} DESC`);
    } catch (err) {
      // Redesign addendum C4: a failed read is a typed 503, never an empty
      // session list (which reads as "signed out everywhere").
      identityRouteLog.logger.error({ err: String(err) }, "sessions read failed");
      return reply.status(503).send({
        error: "temporarily_unavailable",
        code: "temporarily_unavailable",
        retryable: true,
        source: "sessions",
      });
    }
    return { sessions: rows, readAt: new Date().toISOString() };
  });

  app.delete<{ Params: { id: string } }>("/api/auth/sessions/:id", { schema: { tags: ["Auth"] } }, async (req, reply) => {
    const auth = req.headers.authorization;
    if (!auth?.startsWith("Bearer ")) return reply.status(401).send({ error: "Missing authorization" });
    let payload: any;
    try {
      payload = await verifyJWT(auth.slice(7));
    } catch {
      return reply.status(401).send({ error: "Invalid token" });
    }
    const db = (app as any).db;
    await db.delete(sessions).where(and(eq(sessions.id, req.params.id), eq(sessions.userId, payload.sub)));

    await appendAudit(db, "audit_events", auditEvents, {
      tenantId: payload.tenantId || null,
      userId: payload.sub,
      eventType: "SESSION_REVOKED",
      resourceType: "session",
      resourceId: req.params.id,
      details: { scope: "single" },
      ipAddress:
        req.headers["x-forwarded-for"]?.toString().split(",")[0]?.trim() || req.ip || null,
      userAgent: (req.headers["user-agent"] as string) || null,
    });

    return { revoked: true };
  });

  app.post("/api/auth/sessions/revoke-all", { schema: { tags: ["Auth"] } }, async (req, reply) => {
    const auth = req.headers.authorization;
    if (!auth?.startsWith("Bearer ")) return reply.status(401).send({ error: "Missing authorization" });
    let payload: any;
    try {
      payload = await verifyJWT(auth.slice(7));
    } catch {
      return reply.status(401).send({ error: "Invalid token" });
    }
    const db = (app as any).db;
    await db.delete(sessions).where(eq(sessions.userId, payload.sub));

    await appendAudit(db, "audit_events", auditEvents, {
      tenantId: payload.tenantId || null,
      userId: payload.sub,
      eventType: "SESSION_REVOKED",
      resourceType: "session",
      resourceId: payload.sub,
      details: { scope: "all" },
      ipAddress:
        req.headers["x-forwarded-for"]?.toString().split(",")[0]?.trim() || req.ip || null,
      userAgent: (req.headers["user-agent"] as string) || null,
    });

    return { revoked: true };
  });

  app.put(
    "/api/auth/profile",
    {
      schema: {
        tags: ["Auth"],
        body: {
          type: "object",
          properties: {
            name: { type: "string", minLength: 1 },
            email: { type: "string", format: "email" },
          },
        },
      },
    },
    async (req, reply) => {
      const auth = req.headers.authorization;
      if (!auth?.startsWith("Bearer "))
        return reply.status(401).send({ error: "Missing authorization" });

      let payload: any;
      try {
        payload = await verifyJWT(auth.slice(7));
      } catch {
        return reply.status(401).send({ error: "Invalid token" });
      }

      const db = (app as any).db;
      const { name, email } = req.body as any;
      const updates: any = {};
      if (name) updates.name = name;
      if (email) {
        const [existing] = await db.select().from(users).where(emailMatches(email)).limit(1);
        if (existing && existing.id !== payload.sub)
          return reply.status(409).send({ error: "Email already in use" });
        updates.email = normalizeEmail(email);
      }

      if (Object.keys(updates).length === 0)
        return reply.status(400).send({ error: "No fields to update" });

      await db.update(users).set(updates).where(eq(users.id, payload.sub));
      const [updated] = await db.select().from(users).where(eq(users.id, payload.sub)).limit(1);

      await appendAudit(db, "audit_events", auditEvents, {
        tenantId: updated.tenantId || null,
        userId: updated.id,
        eventType: "PROFILE_UPDATED",
        resourceType: "user",
        resourceId: updated.id,
        details: { changed: Object.keys(updates) },
        ipAddress:
          req.headers["x-forwarded-for"]?.toString().split(",")[0]?.trim() || req.ip || null,
        userAgent: (req.headers["user-agent"] as string) || null,
      });

      return {
        user: { id: updated.id, name: updated.name, email: updated.email, role: updated.role },
      };
    },
  );

  app.delete(
    "/api/auth/account",
    {
      schema: {
        tags: ["Auth"],
        body: {
          type: "object",
          required: ["password"],
          properties: {
            password: { type: "string" },
          },
        },
      },
    },
    async (req, reply) => {
      const auth = req.headers.authorization;
      if (!auth?.startsWith("Bearer "))
        return reply.status(401).send({ error: "Missing authorization" });

      let payload: any;
      try {
        payload = await verifyJWT(auth.slice(7));
      } catch {
        return reply.status(401).send({ error: "Invalid token" });
      }

      const db = (app as any).db;
      const { password } = req.body as any;

      const [user] = await inDeletionTenant<any[]>(db, payload.tenantId, (tx) =>
        tx.select().from(users).where(eq(users.id, payload.sub)).limit(1));
      if (!user || !user.passwordHash) return reply.status(404).send({ error: "User not found" });

      const valid = await verifyPassword(user.passwordHash, password);
      if (!valid) return reply.status(400).send({ error: "Incorrect password" });

      // Preflight and cascade share one tenant-bound transaction: a safety-record
      // refusal, from the preflight or the database, leaves the whole profile intact.
      let userLearners: any[];
      try {
        userLearners = await inDeletionTenant(db, user.tenantId ?? payload.tenantId, async (tx) => {
          const owned = await tx.select().from(learners).where(eq(learners.parentId, payload.sub));
          const block = await safetyRecordDeletionResponse(tx, owned.map((l: any) => l.id));
          if (block) throw new DirectDeleteBlocked(block);
          for (const l of owned) {
            await deleteLearnerCascade(tx, l.id);
            if (l.userId) {
              await deleteUserCascade(tx, l.userId);
            }
          }
          await deleteUserCascade(tx, payload.sub);
          return owned;
        });
      } catch (err: any) {
        if (err instanceof DirectDeleteBlocked) return reply.status(409).send(err.body);
        if (isSafetyRetainedRefusal(err)) return reply.status(409).send(SAFETY_RECORD_RETAINED);
        throw err;
      }

      reply.clearCookie("refreshToken", { path: "/" });
      clearSurfaceCookie(reply);

      await appendAudit(db, "audit_events", auditEvents, {
        tenantId: user.tenantId || null,
        userId: user.id,
        eventType: "ACCOUNT_DELETED",
        resourceType: "user",
        resourceId: user.id,
        details: { email: user.email, cascadedLearners: userLearners.length },
        ipAddress:
          req.headers["x-forwarded-for"]?.toString().split(",")[0]?.trim() || req.ip || null,
        userAgent: (req.headers["user-agent"] as string) || null,
      });

      return { success: true, deleted: true };
    },
  );

  app.delete(
    "/api/auth/learner/:learnerId",
    {
      schema: { tags: ["Auth"] },
    },
    async (req, reply) => {
      const auth = req.headers.authorization;
      if (!auth?.startsWith("Bearer "))
        return reply.status(401).send({ error: "Missing authorization" });

      let payload: any;
      try {
        payload = await verifyJWT(auth.slice(7));
      } catch {
        return reply.status(401).send({ error: "Invalid token" });
      }

      const db = (app as any).db;
      const { learnerId } = req.params as any;

      let learner: any;
      try {
        learner = await inDeletionTenant(db, payload.tenantId, async (tx) => {
          const [found] = await tx.select().from(learners).where(eq(learners.id, learnerId)).limit(1);
          if (!found || found.parentId !== payload.sub) return found ?? null;
          const block = await safetyRecordDeletionResponse(tx, [learnerId]);
          if (block) throw new DirectDeleteBlocked(block);
          await deleteLearnerCascade(tx, learnerId);
          if (found.userId) {
            await deleteUserCascade(tx, found.userId);
          }
          return found;
        });
        if (!learner) return reply.status(404).send({ error: "Learner not found" });
        if (learner.parentId !== payload.sub)
          return reply.status(403).send({ error: "You can only delete your own learners" });
      } catch (err: any) {
        if (err instanceof DirectDeleteBlocked) return reply.status(409).send(err.body);
        if (isSafetyRetainedRefusal(err)) return reply.status(409).send(SAFETY_RECORD_RETAINED);
        identityRouteLog.logger.error({ err: err.message, learnerId }, "Failed to delete learner");
        return reply.status(500).send({ error: "Failed to delete learner", detail: err.message });
      }

      await appendAudit(db, "audit_events", auditEvents, {
        tenantId: learner.tenantId || null,
        userId: payload.sub,
        eventType: "LEARNER_DELETED",
        resourceType: "learner",
        resourceId: learnerId,
        details: { parentId: payload.sub },
        ipAddress:
          req.headers["x-forwarded-for"]?.toString().split(",")[0]?.trim() || req.ip || null,
        userAgent: (req.headers["user-agent"] as string) || null,
      });

      return { success: true, deletedLearnerId: learnerId };
    },
  );

  /**
   * Complete MFA challenge. Accepts:
   *   - 6-digit email OTP (from `mfa_codes.code_hash`)
   *   - 6-digit TOTP code (verified against decrypted `users.totp_secret_encrypted`)
   *   - 12-char recovery code (e.g. "ABCD-EFGH-JKLM"; matched against argon2id hash)
   *
   * Counts every wrong submission against the per-user lockout window
   * (5 fails / 10 min => 15 min lock). Successful redemption clears it.
   *
   * Shared by the two MFA login doors (red-team round 3): "customer" is the
   * public door — it refuses a platform-stamped challenge OR a platform-role
   * holder with the typed wrong-surface contract; "platform" is the internal-
   * key-gated control-plane door — it completes ONLY platform-stamped
   * challenges held by platform-role identities, so neither plane's
   * challenge is redeemable on the other.
   */
  // ── Final mint boundary (red-team round 5) ─────────────────────────────
  // The ONLY place a verified MFA factor (code or passkey) may become a
  // session. Inside ONE transaction it reloads the user row FOR UPDATE,
  // re-runs the door authorization against that locked row, and only then
  // performs every side effect: factor consumption / authenticator counter
  // update (consumeFactor), lockout clearing, last-login stamp,
  // access-token mint, sessions insert and admin_sessions insert. A role or
  // surface change after factor verification therefore refuses BEFORE any
  // write — no token, no session rows, no cookies, no consumed factor — and
  // a mid-mint failure rolls everything back so the factor stays
  // redeemable. Callers must never mint from a user object loaded before
  // factor verification; they receive the locked row back in `minted.user`.
  const finalizeVerifiedMfaMint = async (opts: {
    req: any;
    db: any;
    door: "customer" | "platform";
    /** Door label stamped into the refusal audit (matches the door's
     *  pre-verification check). */
    auditSurface: string;
    authSurface: AuthSurface | undefined;
    userId: string;
    /**
     * Runs inside the transaction AFTER the locked reauthorization passes —
     * consume the factor here (mark the code used, bump the passkey
     * counter). Returning a response refuses the mint; its refusal guards
     * are compare-and-set arbiters that match ZERO rows / conflict when
     * they refuse. Precise commit semantics: a RETURNED refusal COMMITS
     * the transaction (drizzle rolls back only on throw), so earlier
     * in-tx consumes — the challenge jti insert — stand on a lost
     * double-spend race. That is deliberate: the arbiter refusals fire
     * exactly when a concurrent duplicate already minted, and the losing
     * duplicate's challenge SHOULD stay burned. A thrown mid-mint error
     * still rolls everything back.
     */
    consumeFactor?: (
      tx: any,
      freshUser: any,
    ) => Promise<{ status: number; body: Record<string, unknown> } | null>;
    /**
     * How this session authenticated (round 9): recorded on the sessions
     * row and stamped into the minted token (amr/acr/auth_time), so
     * refresh preserves the assurance the login actually established.
     * The completing door passes the factor that ACTUALLY verified.
     */
    assurance?: { provider: string; amr: string[]; acr: string; mfaAt: Date | null };
  }): Promise<
    | { refused: { status: number; body: Record<string, unknown>; reason: string } }
    | {
        minted: {
          user: any;
          accessToken: string;
          rawRefreshToken: string;
          ttlMs: number;
          clientIp: string | null;
        };
      }
  > => {
    const { req, db, door, authSurface, userId } = opts;

    // Deterministic race hook: the DB-backed suite flips the user's role
    // here — after factor verification, before the locked reauthorization.
    // Same test-mode predicate as the test-only routes; inert otherwise.
    if (
      mfaMintBoundaryTestHook.beforeFinalMint &&
      process.env.IDENTITY_TEST_MODE === "1" &&
      process.env.NODE_ENV !== "production"
    ) {
      await mfaMintBoundaryTestHook.beforeFinalMint({ door, userId });
    }

    const clientIp =
      req.headers["x-forwarded-for"]?.toString().split(",")[0]?.trim() || req.ip || null;

    const outcome: any = await db.transaction(async (tx: any) => {
      const [fresh] = await tx
        .select()
        .from(users)
        .where(eq(users.id, userId))
        .limit(1)
        .for("update");
      if (!fresh) {
        return {
          refused: { status: 404, body: { error: "User not found" }, reason: "user_missing" },
        };
      }

      // Lifecycle reauthorization on the LOCKED row (red-team round 6):
      // every account-status condition the initiating login depended on is
      // re-run before any factor consumption or write, so a deactivation,
      // lockout, or workspace suspension landing after factor verification
      // refuses with zero side effects. Deactivation first — the same
      // order as the login doors.
      if (fresh.deactivatedAt) {
        return {
          refused: {
            status: 403,
            body: { error: "Account has been deactivated. Contact support." },
            reason: "deactivated",
          },
        };
      }
      if (await isMfaLocked(tx, fresh.id)) {
        return {
          refused: {
            status: 429,
            body: {
              error: "Account temporarily locked",
              retryAfterSeconds: await lockoutSecondsRemaining(tx, fresh.id),
            },
            reason: "mfa_locked",
          },
        };
      }
      // Workspace suspension on the locked row: the shared decision every
      // session door uses (a vanished tenant row refuses too; a family the
      // district fully released is exempt; platform staff are not tenant
      // members).
      const mintTenantAccess = await decideTenantSessionAccess(tx, fresh);
      if (!mintTenantAccess.allowed) {
        return {
          refused: {
            status: mintTenantAccess.status,
            body: tenantSessionRefusalBody(),
            reason: mintTenantAccess.code,
          },
        };
      }

      // Final authorization on the LOCKED row. Refusals return before any
      // write, so the (empty) transaction commit changes nothing.
      if (door === "customer") {
        if (authSurface === "platform" || isPlatformRole(fresh.role)) {
          return {
            refused: {
              status: 403,
              body: { error: "platform_surface_required", next: platformAdminLoginUrl() },
              reason: "platform_surface",
              tenantId: fresh.tenantId || null,
            },
          };
        }
      } else if (authSurface !== "platform" || !isPlatformRole(fresh.role)) {
        return {
          refused: { status: 403, body: { error: "wrong_surface" }, reason: "wrong_surface" },
        };
      }

      if (opts.consumeFactor) {
        const refusal = await opts.consumeFactor(tx, fresh);
        if (refusal) {
          return { refused: { ...refusal, reason: "factor_consumption" } };
        }
      }

      await clearMfaFailures(tx, fresh.id);
      await tx
        .update(users)
        .set({ lastLoginAt: new Date(), lastLoginIp: clientIp })
        .where(eq(users.id, fresh.id));

      // Stable session id + auth context (round 9): pre-generated so the
      // token's sid and the sessions row id are the same value, both
      // written inside this transaction.
      const sessionId = crypto.randomUUID();
      const authTime = new Date();
      const accessToken = await mintAccessToken(tx, fresh, "15m", {
        sid: sessionId,
        amr: opts.assurance?.amr ?? null,
        acr: opts.assurance?.acr ?? null,
        authTime,
      });
      const rawRefreshToken = crypto.randomUUID();
      const ttlMs = refreshTtlMs(fresh.role);
      const hashedRT = hashRefreshToken(rawRefreshToken);
      await tx.insert(sessions).values({
        id: sessionId,
        userId: fresh.id,
        refreshToken: hashedRT,
        expiresAt: new Date(Date.now() + ttlMs),
        ...(opts.assurance
          ? {
              provider: opts.assurance.provider,
              amr: JSON.stringify(opts.assurance.amr),
              acr: opts.assurance.acr,
              authenticatedAt: authTime,
              mfaAt: opts.assurance.mfaAt,
            }
          : {}),
      });
      if (isInternalRole(fresh.role)) {
        await recordAdminLogin(tx, fresh.id, hashedRT, req.headers, clientIp);
      }
      return { minted: { user: fresh, accessToken, rawRefreshToken, ttlMs, clientIp } };
    });

    // A wrong-plane completion attempt is audited exactly like the same
    // door's pre-verification refusal (best-effort, after the refused
    // transaction returns — refusals return before any write, so that
    // transaction commits empty).
    if (outcome.refused?.reason === "platform_surface") {
      try {
        await appendAudit(db, "audit_events", auditEvents, {
          tenantId: outcome.refused.tenantId ?? null,
          userId,
          eventType: "ADMIN_LOGIN_FAILURE",
          resourceType: "user",
          resourceId: userId,
          details: {
            reason: "platform_surface",
            surface: opts.auditSurface,
            boundary: "final-mint",
          },
          ipAddress: clientIp,
          userAgent: (req.headers["user-agent"] as string) || null,
        });
      } catch {
        // best-effort audit; the refusal itself must never depend on it
      }
    }
    return outcome;
  };

  const completeMfaLogin = async (req: any, reply: any, door: "customer" | "platform") => {
      const { mfaToken, code } = req.body as any;
      const db = (app as any).db;

      let payload: any;
      try {
        payload = await verifyJWT<MfaChallengeJWT>(mfaToken, { tokenUse: "exchange" });
      } catch {
        return reply.status(401).send({ error: "MFA session expired. Please login again." });
      }
      if (payload.purpose !== "mfa") return reply.status(401).send({ error: "Invalid MFA token" });

      if (await isMfaLocked(db, payload.sub)) {
        const remaining = await lockoutSecondsRemaining(db, payload.sub);
        return reply.status(429).send({
          error: "Account temporarily locked due to too many failed attempts.",
          retryAfterSeconds: remaining,
        });
      }

      const [user] = await db.select().from(users).where(eq(users.id, payload.sub)).limit(1);
      if (!user) return reply.status(404).send({ error: "User not found" });

      if (door === "customer") {
        // Both checks on purpose: the claim catches a platform-stamped
        // challenge whatever the row now says, and the role catches
        // pre-rollout tokens minted without the claim.
        if (payload.authSurface === "platform" || isPlatformRole(user.role)) {
          try {
            await appendAudit(db, "audit_events", auditEvents, {
              tenantId: user.tenantId || null,
              userId: user.id,
              eventType: "ADMIN_LOGIN_FAILURE",
              resourceType: "user",
              resourceId: user.id,
              details: { reason: "platform_surface", surface: "verify-mfa" },
              ipAddress:
                req.headers["x-forwarded-for"]?.toString().split(",")[0]?.trim() || req.ip || null,
              userAgent: (req.headers["user-agent"] as string) || null,
            });
          } catch {
            // best-effort audit; the refusal itself must never depend on it
          }
          return reply.status(403).send({
            error: "platform_surface_required",
            next: platformAdminLoginUrl(),
          });
        }
      } else if (payload.authSurface !== "platform" || !isPlatformRole(user.role)) {
        // The control-plane door never completes a customer challenge —
        // and a platform challenge only for a (still) platform identity.
        return reply.status(403).send({ error: "wrong_surface" });
      }

      // One-time challenge (round 7): fail closed on a challenge without a
      // jti — only pre-rollout tokens lack one, and their TTL is 15
      // minutes. Ordered AFTER the surface gates so a pre-rollout platform
      // challenge still gets the typed wrong-surface contract; nothing can
      // mint without a jti either way (this precedes factor verification).
      if (!payload.jti) {
        return reply.status(401).send({ error: "MFA session expired. Please login again." });
      }

      const trimmed = String(code || "").trim();
      let success = false;
      let usedRecovery = false;
      // Matched factors are only CONSUMED inside the final mint transaction
      // (finalizeVerifiedMfaMint) — a refused or failed mint must leave the
      // email OTP / recovery code redeemable (red-team round 5).
      let consumableMfaCodeId: string | null = null;
      let consumableRecoveryCodeId: string | null = null;
      // Which factor actually verified — the mint boundary re-checks the
      // factor's freshness on the LOCKED row (red-team round 6).
      let verifiedFactor: "recovery" | "totp" | "email" | null = null;

      // 1. Recovery code (multi-char, alphanum-with-dashes) — verified
      //    here, burned inside the mint transaction.
      if (looksLikeRecoveryCode(trimmed)) {
        consumableRecoveryCodeId = await findRedeemableRecoveryCode(db, user.id, trimmed);
        success = consumableRecoveryCodeId !== null;
        usedRecovery = success;
        if (success) verifiedFactor = "recovery";
      }
      // 2. TOTP if user has an enrolled authenticator app. The MATCHED
      //    timestep is kept: the mint transaction accepts each user
      //    timestep at most once (round 7).
      let totpTimestep: number | null = null;
      if (!success && !looksLikeRecoveryCode(trimmed) && userMayUseTotp(user) && /^\d{6}$/.test(trimmed)) {
        try {
          const secret = decryptSecret(user.totpSecretEncrypted);
          totpTimestep = matchTotpCode(secret, trimmed);
          success = totpTimestep !== null;
        } catch {
          success = false;
        }
        if (success) verifiedFactor = "totp";
      }
      // 3. Email OTP — only when this MFA challenge was issued for the email
      //    method. This prevents downgrade attacks where a user challenged for
      //    WebAuthn or TOTP could submit an emailed code from a stale or
      //    attacker-influenced channel.
      else if (challengeAllowsEmailOtp(payload) && /^\d{6}$/.test(trimmed)) {
        const [mfaRecord] = await db
          .select()
          .from(mfaCodes)
          .where(
            and(
              eq(mfaCodes.userId, user.id),
              eq(mfaCodes.used, false),
              eq(mfaCodes.purpose, "login"),
            ),
          )
          .orderBy(sql`created_at DESC`)
          .limit(1);
        if (!mfaRecord)
          return reply.status(400).send({ error: "No active MFA code. Please login again." });
        if (new Date(mfaRecord.expiresAt) < new Date())
          return reply.status(400).send({ error: "Code expired. Please request a new one." });
        if (mfaRecord.attempts >= 5) {
          await db
            .update(mfaCodes)
            .set({ used: true, usedAt: new Date() })
            .where(eq(mfaCodes.id, mfaRecord.id));
          return reply.status(429).send({ error: "Too many attempts. Please login again." });
        }
        const expectedHash = hashOtpCode(trimmed);
        if (timingSafeEqualHex(mfaRecord.codeHash, expectedHash)) {
          // Consumption is DEFERRED to the end of the handler. Consuming here
          // turned any failure in the post-verify steps (session insert,
          // admin-session bookkeeping, token mint) into a burned code: the
          // first attempt 500'd AND invalidated the code, so the retry could
          // only ever get "No active MFA code" — a lockout the operator can
          // not self-serve out of.
          consumableMfaCodeId = mfaRecord.id;
          success = true;
          verifiedFactor = "email";
        } else {
          await db
            .update(mfaCodes)
            .set({ attempts: sql`${mfaCodes.attempts} + 1` })
            .where(and(eq(mfaCodes.id, mfaRecord.id), sql`${mfaCodes.attempts} < 5`));
        }
      }

      if (!success) {
        const fail = await recordMfaFailure(db, user.id);
        if (fail.locked) {
          return reply
            .status(429)
            .send({ error: "Too many failed attempts. Account locked for 15 minutes." });
        }
        return reply
          .status(400)
          .send({ error: "Invalid code", attemptsRemaining: Math.max(0, 5 - fail.attempts) });
      }

      // Factor verified. Every stateful step from here — factor
      // consumption, lockout clearing, last-login stamp, token mint,
      // session + admin-session inserts — happens behind the final mint
      // boundary: one transaction, on the freshly LOCKED user row, after
      // re-running the door authorization (red-team round 5).
      const outcome = await finalizeVerifiedMfaMint({
        req,
        db,
        door,
        auditSurface: "verify-mfa",
        authSurface: payload.authSurface,
        userId: user.id,
        // Honest session assurance (round 9): the PRIMARY method that
        // opened this challenge (payload.provider — "oidc" for a Google
        // login, "pwd" for a password login) plus the factor that ACTUALLY
        // completed here — "otp" for TOTP/email codes; a recovery code
        // contributes only "mfa" (no standard method value). No session
        // claims "pwd" without a verified password.
        assurance: {
          provider: payload.provider ?? "password",
          amr:
            verifiedFactor === "recovery"
              ? [primaryAmr(payload.provider), "mfa"]
              : [primaryAmr(payload.provider), "otp", "mfa"],
          acr: "aal2",
          mfaAt: new Date(),
        },
        consumeFactor: async (tx: any, freshUser: any) => {
          // Factor freshness (red-team round 6): the TOTP secret that just
          // verified must still be the enrolled factor on the LOCKED row —
          // a disable or rotation between verification and mint refuses
          // (the row comparison catches both: method flipped away, or a
          // different encrypted secret).
          if (verifiedFactor === "totp") {
            if (
              !freshUser.mfaEnabled ||
              !userMayUseTotp(freshUser) ||
              freshUser.totpSecretEncrypted !== user.totpSecretEncrypted
            ) {
              return {
                status: 401,
                body: { error: "MFA factor changed. Please sign in again." },
              };
            }
          }
          // One-time challenge (round 7): consume the challenge's jti
          // atomically with the mint — the same challenge can never mint a
          // second session, concurrent or sequential. Ordered AFTER the
          // freshness recheck so a freshness refusal leaves the challenge
          // retryable (the round-5/6 restore-and-retry contract), but
          // BEFORE any factor consumption.
          const consumedChallenge = await tx
            .insert(consumedStepUpJtis)
            .values({
              jti: `mfa-challenge:${payload.jti}`,
              userId: freshUser.id,
              // Prune horizon comfortably past the 15-minute challenge TTL.
              expiresAt: new Date(Date.now() + 30 * 60 * 1000),
            })
            .onConflictDoNothing()
            .returning({ jti: consumedStepUpJtis.jti });
          if (consumedChallenge.length === 0) {
            return {
              status: 401,
              body: { error: "MFA session expired. Please login again." },
            };
          }
          if (verifiedFactor === "totp") {
            // One accept per RFC-6238 timestep (round 7): the unique
            // ledger insert is the arbiter — the same code can never mint
            // twice inside its ±1-step window, even via a fresh challenge.
            const consumedStep = await tx
              .insert(consumedStepUpJtis)
              .values({
                // GLOBAL replay key (round 8): one accept per code across
                // ALL flows — login, step-up, enrollment confirm — with a
                // factor-version segment so rotation opens a fresh space.
                jti: `totp:${freshUser.id}:${totpFactorVersion(freshUser.totpSecretEncrypted)}:${totpTimestep}`,
                userId: freshUser.id,
                // Prune horizon past the widest window the validator
                // accepts (±1 step of 30s).
                expiresAt: new Date(Date.now() + 5 * 60 * 1000),
              })
              .onConflictDoNothing()
              .returning({ jti: consumedStepUpJtis.jti });
            if (consumedStep.length === 0) {
              return { status: 400, body: { error: "Invalid code" } };
            }
          }
          if (consumableRecoveryCodeId) {
            const burned = await consumeRecoveryCode(tx, consumableRecoveryCodeId);
            if (!burned) {
              // A concurrent redemption won the usedAt-IS-NULL guard.
              return { status: 400, body: { error: "Invalid code" } };
            }
            const remaining = await countActiveRecoveryCodes(tx, freshUser.id);
            // Atomic with the redemption: if this append fails, the whole
            // mint rolls back and the code stays redeemable.
            await appendAudit(tx, "audit_events", auditEvents, {
              tenantId: freshUser.tenantId,
              userId: freshUser.id,
              eventType: "MFA_RECOVERY_USED",
              resourceType: "user",
              resourceId: freshUser.id,
              details: { remainingRecoveryCodes: remaining },
              ipAddress:
                req.headers["x-forwarded-for"]?.toString().split(",")[0]?.trim() ||
                req.ip ||
                null,
              userAgent: (req.headers["user-agent"] as string) || null,
            });
          }
          if (consumableMfaCodeId) {
            const consumed = await tx
              .update(mfaCodes)
              .set({ used: true, usedAt: new Date() })
              .where(and(eq(mfaCodes.id, consumableMfaCodeId), eq(mfaCodes.used, false)))
              .returning({ id: mfaCodes.id });
            if (consumed.length === 0) {
              // A concurrent completion consumed this OTP first.
              return { status: 400, body: { error: "No active MFA code. Please login again." } };
            }
          }
          return null;
        },
      });

      if ("refused" in outcome) {
        return reply.status(outcome.refused.status).send(outcome.refused.body);
      }

      const { user: freshUser, accessToken, rawRefreshToken, ttlMs } = outcome.minted;

      if (usedRecovery) {
        // Best-effort notification email; never block login on comms failure.
        const remaining = await countActiveRecoveryCodes(db, freshUser.id);
        fetch(`${COMMS_URL}/api/comms/internal/mfa-recovery-used`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-internal-key": internalServiceToken()},
          body: JSON.stringify({ to: freshUser.email, name: freshUser.name, remaining }),
        }).catch(() => null);
      }

      reply.setCookie("refreshToken", rawRefreshToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: Math.floor(ttlMs / 1000),
      });
      await setSurfaceCookie(reply, freshUser.role);

      return {
        user: {
          id: freshUser.id,
          email: freshUser.email,
          name: freshUser.name,
          role: freshUser.role,
          tenantId: freshUser.tenantId,
        },
        accessToken,
        usedRecoveryCode: usedRecovery,
        mustChangePassword: computeMustChangePassword(freshUser),
        // Native (cookieless) callers also receive the raw refresh token in
        // the body — see isNativeClient. Absent for web.
        ...(isNativeClient(req) ? { refreshToken: rawRefreshToken } : {}),
      };
  };

  const verifyMfaSchema = {
    tags: ["Auth"],
    body: {
      type: "object",
      required: ["mfaToken", "code"],
      properties: {
        mfaToken: { type: "string" },
        code: { type: "string", minLength: 4, maxLength: 32 },
      },
    },
  };

  app.post("/api/auth/verify-mfa", { schema: verifyMfaSchema }, async (req, reply) => {
    // Pre-session door: the challenge JWT in the body is the credential —
    // completeMfaLogin verifyJWT's it (purpose "mfa") before any read/write
    // and audits refusals + recovery use.
    return completeMfaLogin(req, reply, "customer");
  });

  // Control-plane completion door: reachable only with the shared internal
  // service key (the platform BFF calls it server-side). The customer door
  // above refuses platform challenges, so this is the ONE place they redeem.
  app.post("/api/auth/admin/verify-mfa", { schema: verifyMfaSchema }, async (req, reply) => {
    const provided = (req.headers["x-internal-key"] as string | undefined) ?? "";
    if (internalServiceTokenCandidates().length === 0 || !timingSafeInternalKeyMatch(provided)) {
      return reply.status(401).send({ error: "unauthorized" });
    }
    return completeMfaLogin(req, reply, "platform");
  });

  // Same two-door split as completeMfaLogin: the public resend refuses
  // platform challenges; the internal-key-gated admin resend accepts only
  // them (red-team round 3).
  const resendMfaLoginCode = async (req: any, reply: any, door: "customer" | "platform") => {
      const { mfaToken } = req.body as any;
      const db = (app as any).db;

      let payload: any;
      try {
        payload = await verifyJWT<MfaChallengeJWT>(mfaToken, { tokenUse: "exchange" });
      } catch {
        return reply.status(401).send({ error: "MFA session expired. Please login again." });
      }
      if (payload.purpose !== "mfa") {
        return reply.status(401).send({ error: "Invalid MFA token" });
      }
      // Resend only applies to email-OTP challenges. Refusing here prevents
      // a downgrade attack against WebAuthn / TOTP challenges.
      if (!challengeAllowsEmailResend(payload)) {
        return reply.status(400).send({ error: "Resend is only available for email codes." });
      }

      const [user] = await db.select().from(users).where(eq(users.id, payload.sub)).limit(1);
      if (!user) return reply.status(404).send({ error: "User not found" });

      // Surface gate BEFORE the pending code is touched: a wrong-door call
      // must not burn the holder's active code (that would let anyone with
      // a stolen challenge token deny the real completion).
      if (door === "customer") {
        if (payload.authSurface === "platform" || isPlatformRole(user.role)) {
          return reply.status(403).send({
            error: "platform_surface_required",
            next: platformAdminLoginUrl(),
          });
        }
      } else if (payload.authSurface !== "platform" || !isPlatformRole(user.role)) {
        return reply.status(403).send({ error: "wrong_surface" });
      }

      const [existing] = await db
        .select()
        .from(mfaCodes)
        .where(and(eq(mfaCodes.userId, payload.sub), eq(mfaCodes.used, false)))
        .orderBy(sql`created_at DESC`)
        .limit(1);

      if (existing && existing.resends >= 3) {
        return reply.status(429).send({ error: "Maximum resends reached. Please login again." });
      }

      if (existing) {
        await db
          .update(mfaCodes)
          .set({ used: true, usedAt: new Date() })
          .where(eq(mfaCodes.id, existing.id));
      }

      const code = generateMfaCode();
      await db.insert(mfaCodes).values({
        userId: user.id,
        codeHash: hashOtpCode(code),
        purpose: existing?.purpose || "login",
        expiresAt: new Date(Date.now() + 10 * 60 * 1000),
        resends: (existing?.resends ?? 0) + 1,
      });

      const commsRes = await fetch(`${COMMS_URL}/api/comms/internal/mfa-code`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-internal-key": internalServiceToken()},
        body: JSON.stringify({ to: user.email, code, name: user.name }),
      }).catch(() => null);

      if (!commsRes || !commsRes.ok) {
        return reply
          .status(502)
          .send({ error: "Failed to send verification code. Please try again." });
      }

      await appendAudit(db, "audit_events", auditEvents, {
        tenantId: user.tenantId || null,
        userId: user.id,
        eventType: "MFA_CODE_RESENT",
        resourceType: "user",
        resourceId: user.id,
        details: {
          resendCount: (existing?.resends ?? 0) + 1,
          purpose: existing?.purpose || "login",
        },
        ipAddress:
          req.headers["x-forwarded-for"]?.toString().split(",")[0]?.trim() || req.ip || null,
        userAgent: (req.headers["user-agent"] as string) || null,
      });

      return { success: true, resendsRemaining: 2 - (existing?.resends ?? 0) };
  };

  const resendMfaSchema = {
    tags: ["Auth"],
    body: {
      type: "object",
      required: ["mfaToken"],
      properties: {
        mfaToken: { type: "string" },
      },
    },
  };

  app.post("/api/auth/mfa/resend", { schema: resendMfaSchema }, async (req, reply) => {
    // Pre-session door: challenge JWT verified in-core; resends are audited
    // (MFA_CODE_RESENT) and surface-gated before the pending code is touched.
    return resendMfaLoginCode(req, reply, "customer");
  });

  // Control-plane resend door — same internal-key gate as admin/verify-mfa.
  app.post("/api/auth/admin/mfa/resend", { schema: resendMfaSchema }, async (req, reply) => {
    const provided = (req.headers["x-internal-key"] as string | undefined) ?? "";
    if (internalServiceTokenCandidates().length === 0 || !timingSafeInternalKeyMatch(provided)) {
      return reply.status(401).send({ error: "unauthorized" });
    }
    return resendMfaLoginCode(req, reply, "platform");
  });

  app.post(
    "/api/auth/mfa/enable",
    {
      schema: {
        tags: ["Auth"],
        body: {
          type: "object",
          required: ["password"],
          properties: {
            password: { type: "string" },
          },
        },
      },
    },
    async (req, reply) => {
      const auth = req.headers.authorization;
      if (!auth?.startsWith("Bearer "))
        return reply.status(401).send({ error: "Missing authorization" });

      let payload: any;
      try {
        payload = await verifyJWT(auth.slice(7));
      } catch {
        return reply.status(401).send({ error: "Invalid token" });
      }

      const db = (app as any).db;
      const { password } = req.body as any;

      const [user] = await db.select().from(users).where(eq(users.id, payload.sub)).limit(1);
      if (!user || !user.passwordHash) return reply.status(404).send({ error: "User not found" });

      const valid = await verifyPassword(user.passwordHash, password);
      if (!valid) return reply.status(400).send({ error: "Incorrect password" });

      try {
        await createAndSendMfaCode(db, user.id, user.email!, user.name, "enable");
      } catch {
        return reply
          .status(502)
          .send({ error: "Failed to send verification code. Please try again." });
      }
      const mfaToken = await signMfaToken(user.id, user.email!, surfaceForRole(user.role));

      await appendAudit(db, "audit_events", auditEvents, {
        tenantId: user.tenantId || null,
        userId: user.id,
        eventType: "MFA_ENABLE_INITIATED",
        resourceType: "user",
        resourceId: user.id,
        details: { method: "email" },
        ipAddress:
          req.headers["x-forwarded-for"]?.toString().split(",")[0]?.trim() || req.ip || null,
        userAgent: (req.headers["user-agent"] as string) || null,
      });

      return { success: true, mfaPending: true, mfaToken };
    },
  );

  app.post(
    "/api/auth/mfa/confirm-enable",
    {
      schema: {
        tags: ["Auth"],
        body: {
          type: "object",
          required: ["mfaToken", "code"],
          properties: {
            mfaToken: { type: "string" },
            code: { type: "string" },
          },
        },
      },
    },
    async (req, reply) => {
      const { mfaToken, code } = req.body as any;
      const db = (app as any).db;

      let payload: any;
      try {
        payload = await verifyJWT<MfaChallengeJWT>(mfaToken, { tokenUse: "exchange" });
      } catch {
        return reply.status(401).send({ error: "Session expired" });
      }
      if (payload.purpose !== "mfa") return reply.status(401).send({ error: "Invalid token" });
      // Round 8 (universality): every purpose-"mfa" token is one-time. The
      // enable challenge consumes its jti on success below; a token
      // without one (pre-rollout, 15-minute TTL) fails closed here.
      if (!payload.jti) {
        return reply.status(401).send({ error: "Session expired" });
      }

      const [mfaRecord] = await db
        .select()
        .from(mfaCodes)
        .where(
          and(
            eq(mfaCodes.userId, payload.sub),
            eq(mfaCodes.used, false),
            eq(mfaCodes.purpose, "enable"),
          ),
        )
        .orderBy(sql`created_at DESC`)
        .limit(1);

      if (!mfaRecord) return reply.status(400).send({ error: "No pending code found" });
      if (new Date(mfaRecord.expiresAt) < new Date())
        return reply.status(400).send({ error: "Code expired" });
      if (mfaRecord.attempts >= 5) {
        await db
          .update(mfaCodes)
          .set({ used: true, usedAt: new Date() })
          .where(eq(mfaCodes.id, mfaRecord.id));
        return reply.status(429).send({ error: "Too many attempts" });
      }
      if (!timingSafeEqualHex(mfaRecord.codeHash, hashOtpCode(code))) {
        await db
          .update(mfaCodes)
          .set({ attempts: sql`${mfaCodes.attempts} + 1` })
          .where(and(eq(mfaCodes.id, mfaRecord.id), sql`${mfaCodes.attempts} < 5`));
        return reply.status(400).send({ error: "Invalid code" });
      }

      // One-time enable challenge (round 8): the guarded insert is the
      // arbiter — a replayed confirm with the same token refuses.
      const consumedEnable = await db
        .insert(consumedStepUpJtis)
        .values({
          jti: `mfa-challenge:${payload.jti}`,
          userId: payload.sub,
          expiresAt: new Date(Date.now() + 30 * 60 * 1000),
        })
        .onConflictDoNothing()
        .returning({ jti: consumedStepUpJtis.jti });
      if (consumedEnable.length === 0) {
        return reply.status(401).send({ error: "Session expired" });
      }

      await db
        .update(mfaCodes)
        .set({ used: true, usedAt: new Date() })
        .where(eq(mfaCodes.id, mfaRecord.id));
      await db
        .update(users)
        .set({ mfaEnabled: true, mfaMethod: "email" })
        .where(eq(users.id, payload.sub));

      const [confirmedUser] = await db
        .select({ id: users.id, tenantId: users.tenantId })
        .from(users)
        .where(eq(users.id, payload.sub))
        .limit(1);
      await appendAudit(db, "audit_events", auditEvents, {
        tenantId: confirmedUser?.tenantId || null,
        userId: payload.sub,
        eventType: "MFA_ENABLED",
        resourceType: "user",
        resourceId: payload.sub,
        details: { method: "email" },
        ipAddress:
          req.headers["x-forwarded-for"]?.toString().split(",")[0]?.trim() || req.ip || null,
        userAgent: (req.headers["user-agent"] as string) || null,
      });

      return { success: true, mfaEnabled: true };
    },
  );

  app.post(
    "/api/auth/mfa/disable",
    {
      schema: {
        tags: ["Auth"],
        body: {
          type: "object",
          required: ["password"],
          properties: {
            password: { type: "string" },
          },
        },
      },
    },
    async (req, reply) => {
      const auth = req.headers.authorization;
      if (!auth?.startsWith("Bearer "))
        return reply.status(401).send({ error: "Missing authorization" });

      let payload: any;
      try {
        payload = await verifyJWT(auth.slice(7));
      } catch {
        return reply.status(401).send({ error: "Invalid token" });
      }

      const db = (app as any).db;
      const { password } = req.body as any;

      const [user] = await db.select().from(users).where(eq(users.id, payload.sub)).limit(1);
      if (!user || !user.passwordHash) return reply.status(404).send({ error: "User not found" });

      if (authEntryV2() ? await policyRequiresMfa(db, user) : roleForcesMfa(user.role)) {
        return reply.status(403).send({ error: "MFA cannot be disabled for admin roles" });
      }

      const valid = await verifyPassword(user.passwordHash, password);
      if (!valid) return reply.status(400).send({ error: "Incorrect password" });

      await db.update(users).set({ mfaEnabled: false }).where(eq(users.id, user.id));

      await appendAudit(db, "audit_events", auditEvents, {
        tenantId: user.tenantId || null,
        userId: user.id,
        eventType: "MFA_DISABLED",
        resourceType: "user",
        resourceId: user.id,
        details: { previousMethod: user.mfaMethod || null },
        ipAddress:
          req.headers["x-forwarded-for"]?.toString().split(",")[0]?.trim() || req.ip || null,
        userAgent: (req.headers["user-agent"] as string) || null,
      });

      return { success: true, mfaEnabled: false };
    },
  );

  app.get(
    "/api/auth/mfa/status",
    {
      schema: { tags: ["Auth"] },
    },
    async (req, reply) => {
      const auth = req.headers.authorization;
      if (!auth?.startsWith("Bearer "))
        return reply.status(401).send({ error: "Missing authorization" });

      let payload: any;
      try {
        payload = await verifyJWT(auth.slice(7));
      } catch {
        return reply.status(401).send({ error: "Invalid token" });
      }

      const db = (app as any).db;
      const [user] = await db.select().from(users).where(eq(users.id, payload.sub)).limit(1);
      if (!user) return reply.status(404).send({ error: "User not found" });

      const passkeys = await db
        .select({ id: webauthnCredentials.id })
        .from(webauthnCredentials)
        .where(eq(webauthnCredentials.userId, user.id));
      const recoveryRemaining = await countActiveRecoveryCodes(db, user.id);
      const webauthnCount = passkeys.length;

      return {
        mfaEnabled: !!user.mfaEnabled,
        mfaMethod: user.mfaMethod || "email",
        mfaForced: authEntryV2() ? await policyRequiresMfa(db, user) : roleForcesMfa(user.role),
        hasTotp: !!user.totpSecretEncrypted && user.mfaMethod === "totp",
        hasPasskey: webauthnCount > 0,
        webauthnCount,
        recoveryRemaining,
        recoveryCodesRemaining: recoveryRemaining,
        strongMfaEnforced: !!ADMIN_ENTERPRISE.STRONG_MFA,
        strongMfaEnabled: !!ADMIN_ENTERPRISE.STRONG_MFA,
      };
    },
  );

  // ──────────────────────────────────────────────────────────────────────────
  // Sprint 2 — Phishing-resistant MFA: TOTP, WebAuthn passkeys, recovery codes.
  // All endpoints require a valid access token; password re-auth is required for
  // any state change that could lock a user out of their account.
  // ──────────────────────────────────────────────────────────────────────────

  function requireBearer(req: any): string | null {
    const auth = req.headers.authorization as string | undefined;
    if (!auth?.startsWith("Bearer ")) return null;
    return auth.slice(7);
  }
  async function requireUser(app: FastifyInstance, req: any, reply: any) {
    const token = requireBearer(req);
    if (!token) {
      reply.status(401).send({ error: "Missing authorization" });
      return null;
    }
    let payload: any;
    try {
      payload = await verifyJWT(token);
    } catch {
      reply.status(401).send({ error: "Invalid token" });
      return null;
    }
    const db = (app as any).db;
    const [user] = await db.select().from(users).where(eq(users.id, payload.sub)).limit(1);
    if (!user) {
      reply.status(404).send({ error: "User not found" });
      return null;
    }
    return { user, db, payload };
  }

  // ── TOTP enrollment ────────────────────────────────────────────────────────

  app.post(
    "/api/auth/mfa/totp/enroll",
    {
      schema: { tags: ["MFA"] },
      ...audited("identity.mfa.totp.enroll.initiated", {
        entityType: "user",
        entityId: (req) => ((req as any).user?.id as string | undefined) ?? "",
        detailsAllowlist: ["method"],
        details: () => ({ method: "totp" }),
      }),
    },
    async (req, reply) => {
      const ctx = await requireUser(app, req, reply);
      if (!ctx) return;
      const { user } = ctx;
      if (!user.email) return reply.status(400).send({ error: "Account has no email" });
      const { base32Secret, otpauthUrl } = generateTotpSecret(user.email);
      // Carry the unsaved secret in a short-lived JWT so we never persist
      // an unconfirmed secret.
      const enrollToken = await signJWT(
        {
          sub: user.id,
          tenantId: "",
          role: "",
          purpose: "totp-enroll",
          secret: base32Secret,
        } as any,
        "10m",
      );
      let qrDataUrl = "";
      try {
        qrDataUrl = await QRCode.toDataURL(otpauthUrl, { margin: 1, width: 240 });
      } catch {}
      return { enrollToken, otpauthUrl, base32Secret, qrDataUrl };
    },
  );

  app.post(
    "/api/auth/mfa/totp/confirm",
    {
      schema: {
        tags: ["MFA"],
        body: {
          type: "object",
          required: ["enrollToken", "code"],
          properties: {
            enrollToken: { type: "string" },
            code: { type: "string", minLength: 6, maxLength: 6 },
          },
        },
      },
    },
    async (req, reply) => {
      const ctx = await requireUser(app, req, reply);
      if (!ctx) return;
      const { user, db } = ctx;
      const { enrollToken, code } = req.body as any;
      let payload: any;
      try {
        payload = await verifyJWT(enrollToken, { tokenUse: "exchange" });
      } catch {
        return reply.status(400).send({ error: "Enrollment session expired" });
      }
      if (payload.purpose !== "totp-enroll" || payload.sub !== user.id) {
        return reply.status(400).send({ error: "Invalid enrollment token" });
      }
      const enrollStep = matchTotpCode(payload.secret, code);
      if (enrollStep === null) {
        return reply.status(400).send({ error: "Invalid code — please try again" });
      }
      // Encrypt ONCE: the ciphertext is both the stored secret and the
      // factor-version input for the global replay key below.
      const enrolledSecretEncrypted = encryptSecret(payload.secret);
      // GLOBAL replay key (round 8): the enrollment-confirm code occupies
      // the same per-timestep space as login and step-up, so the code the
      // user just typed to enroll can never be replayed to mint a session
      // in the same window.
      const consumedEnrollStep = await db
        .insert(consumedStepUpJtis)
        .values({
          jti: `totp:${user.id}:${totpFactorVersion(enrolledSecretEncrypted)}:${enrollStep}`,
          userId: user.id,
          expiresAt: new Date(Date.now() + 5 * 60 * 1000),
        })
        .onConflictDoNothing()
        .returning({ jti: consumedStepUpJtis.jti });
      if (consumedEnrollStep.length === 0) {
        return reply.status(400).send({ error: "Invalid code — please try again" });
      }
      await db
        .update(users)
        .set({
          totpSecretEncrypted: enrolledSecretEncrypted,
          mfaMethod: "totp",
          mfaEnabled: true,
        })
        .where(eq(users.id, user.id));
      const recoveryCodes = await regenerateRecoveryCodes(db, user.id);
      const clientIp =
        req.headers["x-forwarded-for"]?.toString().split(",")[0]?.trim() || req.ip || null;
      await appendAudit(db, "audit_events", auditEvents, {
        tenantId: user.tenantId,
        userId: user.id,
        eventType: "MFA_TOTP_ENROLLED",
        resourceType: "user",
        resourceId: user.id,
        ipAddress: clientIp,
        userAgent: (req.headers["user-agent"] as string) || null,
      });
      return { success: true, recoveryCodes };
    },
  );

  app.post(
    "/api/auth/mfa/totp/disable",
    {
      schema: {
        tags: ["MFA"],
        body: {
          type: "object",
          required: ["password"],
          properties: { password: { type: "string" } },
        },
      },
    },
    async (req, reply) => {
      const ctx = await requireUser(app, req, reply);
      if (!ctx) return;
      const { user, db } = ctx;
      if (ADMIN_ENTERPRISE.STRONG_MFA && (authEntryV2() ? await policyRequiresMfa(db, user) : roleForcesMfa(user.role))) {
        return reply
          .status(403)
          .send({ error: "TOTP cannot be disabled for admin roles when STRONG_MFA is enforced" });
      }
      const { password } = req.body as any;
      if (!user.passwordHash || !(await verifyPassword(user.passwordHash, password))) {
        return reply.status(400).send({ error: "Incorrect password" });
      }
      await db
        .update(users)
        .set({ totpSecretEncrypted: null, mfaMethod: "email" })
        .where(eq(users.id, user.id));
      await appendAudit(db, "audit_events", auditEvents, {
        tenantId: user.tenantId,
        userId: user.id,
        eventType: "MFA_TOTP_DISABLED",
        resourceType: "user",
        resourceId: user.id,
      });
      return { success: true };
    },
  );

  // ── WebAuthn passkeys ──────────────────────────────────────────────────────

  app.post(
    "/api/auth/mfa/webauthn/register/options",
    { schema: { tags: ["MFA"] } },
    async (req, reply) => {
      const ctx = await requireUser(app, req, reply);
      if (!ctx) return;
      const { user, db } = ctx;
      const existing = await db
        .select({
          credentialId: webauthnCredentials.credentialId,
          transports: webauthnCredentials.transports,
        })
        .from(webauthnCredentials)
        .where(eq(webauthnCredentials.userId, user.id));
      const options = await generateRegistrationOptions({
        rpName: getRpName(),
        rpID: getRpId(req),
        userID: Buffer.from(user.id),
        userName: user.email || user.id,
        userDisplayName: user.name,
        attestationType: "none",
        authenticatorSelection: {
          residentKey: "preferred",
          userVerification: "preferred",
        },
        excludeCredentials: existing.map((c: any) => ({
          id: c.credentialId,
          transports: c.transports ? c.transports.split(",") : undefined,
        })),
      });
      const challengeToken = await signWebauthnChallenge({
        userId: user.id,
        challenge: options.challenge,
        purpose: "register",
      });
      return { options, challengeToken };
    },
  );

  app.post(
    "/api/auth/mfa/webauthn/register/verify",
    {
      schema: {
        tags: ["MFA"],
        body: {
          type: "object",
          required: ["challengeToken", "response"],
          properties: {
            challengeToken: { type: "string" },
            response: { type: "object" },
            label: { type: "string" },
          },
        },
      },
    },
    async (req, reply) => {
      const ctx = await requireUser(app, req, reply);
      if (!ctx) return;
      const { user, db } = ctx;
      const { challengeToken, response, label } = req.body as any;
      let challenge: { userId: string; challenge: string };
      try {
        challenge = await verifyWebauthnChallengeToken(challengeToken, "register");
      } catch {
        return reply.status(400).send({ error: "Challenge expired or invalid" });
      }
      if (challenge.userId !== user.id)
        return reply.status(403).send({ error: "Challenge user mismatch" });

      let verification;
      try {
        verification = await verifyRegistrationResponse({
          response,
          expectedChallenge: challenge.challenge,
          expectedOrigin: getExpectedOrigin(req),
          expectedRPID: getRpId(req),
          requireUserVerification: false,
        });
      } catch (err: any) {
        identityRouteLog.logger.warn({ err: err.message }, "webauthn register verify failed");
        return reply.status(400).send({ error: err.message || "Registration failed" });
      }
      if (!verification.verified || !verification.registrationInfo) {
        return reply.status(400).send({ error: "Registration could not be verified" });
      }
      const info: any = verification.registrationInfo;
      const credential = info.credential ?? info; // simplewebauthn v10 vs v11
      const credentialId: string =
        credential.id ??
        Buffer.from(credential.credentialID || info.credentialID).toString("base64url");
      const publicKey: string = Buffer.from(
        credential.publicKey || info.credentialPublicKey,
      ).toString("base64");
      const counter: number = credential.counter ?? info.counter ?? 0;
      const transports: string | null = Array.isArray(response.response?.transports)
        ? response.response.transports.join(",")
        : null;
      const deviceType: string | null = info.credentialDeviceType || null;

      const isFirstCredential =
        (
          await db
            .select({ id: webauthnCredentials.id })
            .from(webauthnCredentials)
            .where(eq(webauthnCredentials.userId, user.id))
            .limit(1)
        ).length === 0;

      await db.insert(webauthnCredentials).values({
        userId: user.id,
        credentialId,
        publicKey,
        counter,
        transports,
        label: (label || "Passkey").slice(0, 120),
        deviceType,
        backedUp: !!info.credentialBackedUp,
      });

      let recoveryCodes: string[] | undefined;
      if (isFirstCredential) {
        // Bump method preference up to passkey, mint recovery codes.
        await db
          .update(users)
          .set({ mfaEnabled: true, mfaMethod: "webauthn" })
          .where(eq(users.id, user.id));
        recoveryCodes = await regenerateRecoveryCodes(db, user.id);
      }

      await appendAudit(db, "audit_events", auditEvents, {
        tenantId: user.tenantId,
        userId: user.id,
        eventType: "MFA_WEBAUTHN_REGISTERED",
        resourceType: "webauthn_credential",
        resourceId: credentialId,
        details: { label: label || "Passkey", deviceType },
      });

      return { success: true, credentialId, recoveryCodes };
    },
  );

  app.get(
    "/api/auth/mfa/webauthn/credentials",
    { schema: { tags: ["MFA"] } },
    async (req, reply) => {
      const ctx = await requireUser(app, req, reply);
      if (!ctx) return;
      const { user, db } = ctx;
      const rows = await db
        .select({
          id: webauthnCredentials.id,
          label: webauthnCredentials.label,
          deviceType: webauthnCredentials.deviceType,
          createdAt: webauthnCredentials.createdAt,
          lastUsedAt: webauthnCredentials.lastUsedAt,
        })
        .from(webauthnCredentials)
        .where(eq(webauthnCredentials.userId, user.id));
      return { credentials: rows };
    },
  );

  app.patch(
    "/api/auth/mfa/webauthn/credentials/:id",
    {
      schema: {
        tags: ["MFA"],
        params: { type: "object", properties: { id: { type: "string" } } },
        body: {
          type: "object",
          required: ["label"],
          properties: { label: { type: "string", minLength: 1, maxLength: 120 } },
        },
      },
    },
    async (req, reply) => {
      const ctx = await requireUser(app, req, reply);
      if (!ctx) return;
      const { user, db } = ctx;
      const { id } = req.params as any;
      const { label } = req.body as any;
      const result = await db
        .update(webauthnCredentials)
        .set({ label: String(label).slice(0, 120) })
        .where(and(eq(webauthnCredentials.id, id), eq(webauthnCredentials.userId, user.id)))
        .returning({ id: webauthnCredentials.id });
      if (!result.length) return reply.status(404).send({ error: "Credential not found" });

      await appendAudit(db, "audit_events", auditEvents, {
        tenantId: user.tenantId || null,
        userId: user.id,
        eventType: "MFA_WEBAUTHN_RELABELED",
        resourceType: "webauthn_credential",
        resourceId: id,
        details: { label: String(label).slice(0, 120) },
        ipAddress:
          req.headers["x-forwarded-for"]?.toString().split(",")[0]?.trim() || req.ip || null,
        userAgent: (req.headers["user-agent"] as string) || null,
      });

      return { success: true };
    },
  );

  app.delete(
    "/api/auth/mfa/webauthn/credentials/:id",
    { schema: { tags: ["MFA"] } },
    async (req, reply) => {
      const ctx = await requireUser(app, req, reply);
      if (!ctx) return;
      const { user, db } = ctx;
      const { id } = req.params as any;
      const result = await db
        .delete(webauthnCredentials)
        .where(and(eq(webauthnCredentials.id, id), eq(webauthnCredentials.userId, user.id)))
        .returning({ id: webauthnCredentials.id });
      if (!result.length) return reply.status(404).send({ error: "Credential not found" });
      // If user no longer has any passkey, fall back to TOTP if enrolled, else email.
      const remaining = await db
        .select({ id: webauthnCredentials.id })
        .from(webauthnCredentials)
        .where(eq(webauthnCredentials.userId, user.id))
        .limit(1);
      if (!remaining.length) {
        const fallback = user.totpSecretEncrypted ? "totp" : "email";
        await db.update(users).set({ mfaMethod: fallback }).where(eq(users.id, user.id));
      }
      await appendAudit(db, "audit_events", auditEvents, {
        tenantId: user.tenantId,
        userId: user.id,
        eventType: "MFA_WEBAUTHN_REVOKED",
        resourceType: "webauthn_credential",
        resourceId: id,
      });
      return { success: true };
    },
  );

  // ── WebAuthn login ─────────────────────────────────────────────────────────
  // Same two-door split as completeMfaLogin (red-team rounds 3–4): the public
  // doors refuse platform-plane ceremonies with the typed contract; the
  // internal-key-gated admin doors open ONLY platform-stamped ceremonies for
  // (still) platform-role holders. One shared core per hop so the planes
  // can never drift.

  const webauthnLoginOptionsCore = async (
    req: any,
    reply: any,
    door: "customer" | "platform",
  ) => {
      const { mfaToken } = req.body as any;
      const db = (app as any).db;
      let payload: any;
      try {
        payload = await verifyJWT<MfaChallengeJWT>(mfaToken, { tokenUse: "exchange" });
      } catch {
        return reply.status(401).send({ error: "MFA session expired" });
      }
      if (payload.purpose !== "mfa") return reply.status(401).send({ error: "Invalid MFA token" });
      if (await isMfaLocked(db, payload.sub))
        return reply.status(429).send({ error: "Account temporarily locked" });

      const [holder] = await db
        .select({ role: users.role })
        .from(users)
        .where(eq(users.id, payload.sub))
        .limit(1);
      if (door === "customer") {
        // Customer door: a platform-plane challenge (or holder) never even
        // opens a ceremony here (red-team round 3).
        if (holder && (payload.authSurface === "platform" || isPlatformRole(holder.role))) {
          return reply.status(403).send({
            error: "platform_surface_required",
            next: platformAdminLoginUrl(),
          });
        }
      } else if (
        payload.authSurface !== "platform" ||
        !holder ||
        !isPlatformRole(holder.role)
      ) {
        // Platform door: only a platform-stamped challenge held by a (still)
        // platform-role identity opens a ceremony.
        return reply.status(403).send({ error: "wrong_surface" });
      }

      const creds = await db
        .select({
          credentialId: webauthnCredentials.credentialId,
          transports: webauthnCredentials.transports,
        })
        .from(webauthnCredentials)
        .where(eq(webauthnCredentials.userId, payload.sub));
      if (!creds.length)
        return reply.status(400).send({ error: "No passkey enrolled for this account" });

      // One-time challenge lineage (round 7): a ceremony can only open from
      // a challenge that carries a jti — the verify door consumes that
      // parent atomically with the mint, so one MFA challenge yields at
      // most one session on this rail too.
      if (!payload.jti) {
        return reply.status(401).send({ error: "MFA session expired" });
      }

      const options = await generateAuthenticationOptions({
        rpID: getRpId(req),
        userVerification: "preferred",
        allowCredentials: creds.map((c: any) => ({
          id: c.credentialId,
          transports: c.transports ? c.transports.split(",") : undefined,
        })),
      });
      const challengeToken = await signWebauthnChallenge({
        userId: payload.sub,
        challenge: options.challenge,
        purpose: "login",
        authSurface: payload.authSurface,
        parentChallengeJti: payload.jti,
      });
      return { options, challengeToken };
  };

  const webauthnLoginVerifyCore = async (
    req: any,
    reply: any,
    door: "customer" | "platform",
  ) => {
      const { challengeToken, response } = req.body as any;
      const db = (app as any).db;
      let challenge: {
        userId: string;
        challenge: string;
        authSurface?: AuthSurface;
        jti?: string;
        parentChallengeJti?: string;
      };
      try {
        challenge = await verifyWebauthnChallengeToken(challengeToken, "login");
      } catch {
        return reply.status(400).send({ error: "Challenge expired or invalid" });
      }
      if (await isMfaLocked(db, challenge.userId))
        return reply.status(429).send({ error: "Account temporarily locked" });

      // Surface gate BEFORE touching the credential (no counter bump, no
      // session — red-team rounds 3–4).
      const [holder] = await db
        .select({ role: users.role })
        .from(users)
        .where(eq(users.id, challenge.userId))
        .limit(1);
      if (door === "customer") {
        if (holder && (challenge.authSurface === "platform" || isPlatformRole(holder.role))) {
          return reply.status(403).send({
            error: "platform_surface_required",
            next: platformAdminLoginUrl(),
          });
        }
      } else if (
        challenge.authSurface !== "platform" ||
        !holder ||
        !isPlatformRole(holder.role)
      ) {
        return reply.status(403).send({ error: "wrong_surface" });
      }

      // Fail closed on a ceremony token without a one-time id (round 6) or
      // without its parent challenge's jti (round 7): only in-flight tokens
      // minted before these revisions lack them, and their TTL is 5
      // minutes. Ordered AFTER the surface gate so cross-plane ceremonies
      // keep their typed refusals; nothing can mint without both ids
      // (this precedes signature verification and every write).
      if (!challenge.jti || !challenge.parentChallengeJti) {
        return reply.status(400).send({ error: "Challenge expired or invalid" });
      }

      const responseId =
        response?.id ||
        (response?.rawId && Buffer.from(response.rawId, "base64url").toString("base64url"));
      if (!responseId) return reply.status(400).send({ error: "Malformed response" });

      const [cred] = await db
        .select()
        .from(webauthnCredentials)
        .where(
          and(
            eq(webauthnCredentials.userId, challenge.userId),
            eq(webauthnCredentials.credentialId, responseId),
          ),
        )
        .limit(1);
      if (!cred) return reply.status(400).send({ error: "Unknown credential" });

      let verification;
      try {
        verification = await verifyAuthenticationResponse({
          response,
          expectedChallenge: challenge.challenge,
          expectedOrigin: getExpectedOrigin(req),
          expectedRPID: getRpId(req),
          credential: {
            id: cred.credentialId,
            publicKey: Buffer.from(cred.publicKey, "base64"),
            counter: Number(cred.counter || 0),
            transports: cred.transports ? cred.transports.split(",") : undefined,
          } as any,
          requireUserVerification: false,
        });
      } catch (err: any) {
        const fail = await recordMfaFailure(db, challenge.userId);
        identityRouteLog.logger.warn({ err: err.message, locked: fail.locked }, "webauthn login verify failed");
        return reply.status(400).send({ error: err.message || "Authentication failed" });
      }
      if (!verification.verified) {
        await recordMfaFailure(db, challenge.userId);
        return reply.status(400).send({ error: "Authentication could not be verified" });
      }

      // Signature verified. The authenticator counter update and every
      // session write now happen behind the final mint boundary: one
      // transaction, on the freshly LOCKED user row, after re-running the
      // door authorization — the pre-verification `holder` row is never
      // used to mint (red-team round 5).
      const outcome = await finalizeVerifiedMfaMint({
        req,
        db,
        door,
        auditSurface: "webauthn-login",
        authSurface: challenge.authSurface,
        userId: challenge.userId,
        // Honest session assurance (round 9): password at the login door,
        // then a WebAuthn assertion — proof-of-possession ("pop", RFC
        // 8176), never "hwk" (registration uses attestationType "none").
        assurance: {
          provider: "password",
          amr: ["pwd", "pop", "mfa"],
          acr: "aal2",
          mfaAt: new Date(),
        },
        consumeFactor: async (tx: any, freshUser: any) => {
          // One-time ceremony (round 6): durably consume the token's jti
          // INSIDE the mint transaction. A replay of the same assertion
          // conflicts on the primary key and refuses — the arbiter the
          // counter CAS below cannot be for authenticators that always
          // report counter 0. Rollback semantics are precise: a THROWN
          // mid-mint failure rolls the insert back (ceremony retryable),
          // while a returned refusal COMMITS it — deliberate for the CAS
          // refusal below, whose ceremony is doomed anyway (credential
          // gone/reassigned/counter moved) and must never be retryable.
          // Boundary refusals (lifecycle/surface) happen BEFORE this
          // insert, so they still consume nothing.
          const consumedJti = await tx
            .insert(consumedStepUpJtis)
            .values({
              jti: `webauthn-login:${challenge.jti}`,
              userId: freshUser.id,
              // Prune horizon comfortably past the 5-minute ceremony TTL.
              expiresAt: new Date(Date.now() + 15 * 60 * 1000),
            })
            .onConflictDoNothing()
            .returning({ jti: consumedStepUpJtis.jti });
          if (consumedJti.length === 0) {
            return { status: 400, body: { error: "Challenge expired or invalid" } };
          }

          // One-time PARENT challenge (round 7): the MFA challenge that
          // opened this ceremony is consumed in the same namespace as the
          // code door, so one challenge yields at most one session across
          // BOTH rails — a second ceremony opened from the same challenge
          // conflicts here and refuses.
          const consumedParent = await tx
            .insert(consumedStepUpJtis)
            .values({
              jti: `mfa-challenge:${challenge.parentChallengeJti}`,
              userId: freshUser.id,
              expiresAt: new Date(Date.now() + 30 * 60 * 1000),
            })
            .onConflictDoNothing()
            .returning({ jti: consumedStepUpJtis.jti });
          if (consumedParent.length === 0) {
            return { status: 400, body: { error: "Challenge expired or invalid" } };
          }

          // Credential CAS (round 6): one guarded UPDATE re-establishes,
          // under the row lock it takes, that the credential still exists,
          // still belongs to the LOCKED user, and still carries the exact
          // counter the signature was verified against — a deletion,
          // reassignment, or concurrent successful assertion makes this
          // match zero rows and the mint refuses.
          const expectedCounter = Number(cred.counter || 0);
          const cas = await tx
            .update(webauthnCredentials)
            .set({
              counter: verification.authenticationInfo.newCounter,
              lastUsedAt: new Date(),
            })
            .where(
              and(
                eq(webauthnCredentials.id, cred.id),
                eq(webauthnCredentials.userId, freshUser.id),
                eq(webauthnCredentials.counter, expectedCounter),
              ),
            )
            .returning({ id: webauthnCredentials.id });
          if (cas.length !== 1) {
            return { status: 400, body: { error: "Challenge expired or invalid" } };
          }
          return null;
        },
      });

      if ("refused" in outcome) {
        return reply.status(outcome.refused.status).send(outcome.refused.body);
      }

      const { user, accessToken, rawRefreshToken, ttlMs, clientIp } = outcome.minted;

      reply.setCookie("refreshToken", rawRefreshToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: Math.floor(ttlMs / 1000),
      });
      await setSurfaceCookie(reply, user.role);

      // A completed passkey login is a sign-in event like any other MFA
      // completion — audited with the door it came through (rounds 3–4).
      try {
        await appendAudit(db, "audit_events", auditEvents, {
          tenantId: user.tenantId || null,
          userId: user.id,
          eventType: "MFA_WEBAUTHN_LOGIN",
          resourceType: "user",
          resourceId: user.id,
          details: { door, credentialId: cred.credentialId },
          ipAddress: clientIp,
          userAgent: (req.headers["user-agent"] as string) || null,
        });
      } catch {
        // best-effort audit; sign-in must not break on the append
      }

      return {
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
          tenantId: user.tenantId,
        },
        accessToken,
        mustChangePassword: computeMustChangePassword(user),
      };
  };

  const webauthnOptionsSchema = {
    tags: ["MFA"],
    body: {
      type: "object",
      required: ["mfaToken"],
      properties: { mfaToken: { type: "string" } },
    },
  };
  const webauthnVerifySchema = {
    tags: ["MFA"],
    body: {
      type: "object",
      required: ["challengeToken", "response"],
      properties: { challengeToken: { type: "string" }, response: { type: "object" } },
    },
  };

  app.post("/api/auth/mfa/webauthn/login/options", { schema: webauthnOptionsSchema }, async (req, reply) => {
    // Pre-session door: challenge JWT verified in-core before the ceremony opens.
    return webauthnLoginOptionsCore(req, reply, "customer");
  });
  app.post("/api/auth/mfa/webauthn/login/verify", { schema: webauthnVerifySchema }, async (req, reply) => {
    // Pre-session door: the signed ceremony token is verified in-core; the
    // completed ceremony is audited (MFA_WEBAUTHN_LOGIN).
    return webauthnLoginVerifyCore(req, reply, "customer");
  });

  // Control-plane WebAuthn ceremony doors (red-team round 4, gap B): the
  // platform BFF completes a passkey second factor here — same internal-key
  // gate as admin/verify-mfa, same success contract, and only a
  // platform-stamped challenge held by a platform-role identity ever opens
  // or completes a ceremony.
  app.post(
    "/api/auth/admin/mfa/webauthn/login/options",
    { schema: webauthnOptionsSchema },
    async (req, reply) => {
      const provided = (req.headers["x-internal-key"] as string | undefined) ?? "";
      if (internalServiceTokenCandidates().length === 0 || !timingSafeInternalKeyMatch(provided)) {
        return reply.status(401).send({ error: "unauthorized" });
      }
      return webauthnLoginOptionsCore(req, reply, "platform");
    },
  );
  app.post(
    "/api/auth/admin/mfa/webauthn/login/verify",
    { schema: webauthnVerifySchema },
    async (req, reply) => {
      const provided = (req.headers["x-internal-key"] as string | undefined) ?? "";
      if (internalServiceTokenCandidates().length === 0 || !timingSafeInternalKeyMatch(provided)) {
        return reply.status(401).send({ error: "unauthorized" });
      }
      return webauthnLoginVerifyCore(req, reply, "platform");
    },
  );

  // ── Recovery codes ─────────────────────────────────────────────────────────

  app.get("/api/auth/mfa/recovery/status", { schema: { tags: ["MFA"] } }, async (req, reply) => {
    const ctx = await requireUser(app, req, reply);
    if (!ctx) return;
    const remaining = await countActiveRecoveryCodes(ctx.db, ctx.user.id);
    return { remaining, total: 10 };
  });

  app.post(
    "/api/auth/mfa/recovery/regenerate",
    {
      schema: {
        tags: ["MFA"],
        body: {
          type: "object",
          required: ["password"],
          properties: { password: { type: "string" } },
        },
      },
    },
    async (req, reply) => {
      const ctx = await requireUser(app, req, reply);
      if (!ctx) return;
      const { user, db } = ctx;
      const { password } = req.body as any;
      if (!user.passwordHash || !(await verifyPassword(user.passwordHash, password))) {
        return reply.status(400).send({ error: "Incorrect password" });
      }
      const codes = await regenerateRecoveryCodes(db, user.id);
      await appendAudit(db, "audit_events", auditEvents, {
        tenantId: user.tenantId,
        userId: user.id,
        eventType: "MFA_RECOVERY_REGENERATED",
        resourceType: "user",
        resourceId: user.id,
      });
      return { recoveryCodes: codes, codes };
    },
  );

  setInterval(
    async () => {
      // Independent try/catch per table (round 8): a failing mfa-code
      // prune must not skip the jti-ledger prune for that tick.
      try {
        const db = (app as any).db;
        await db
          .delete(mfaCodes)
          .where(lt(mfaCodes.expiresAt, new Date(Date.now() - 60 * 60 * 1000)));
      } catch {}
      try {
        const db = (app as any).db;
        // The consumed-jti ledger grows with every passkey login and MFA
        // completion (rounds 6-8) — prune expired rows; the expires index
        // makes this cheap.
        await db
          .delete(consumedStepUpJtis)
          .where(lt(consumedStepUpJtis.expiresAt, new Date()));
      } catch {}
    },
    60 * 60 * 1000,
    // unref: this opportunistic prune must never hold the process open. In
    // production the server keeps the loop alive anyway; in the test
    // runner this un-unref'd interval was the leaked handle that forced
    // --test-force-exit, which silently truncated suite execution
    // (sixth red-team round).
  ).unref();
}
