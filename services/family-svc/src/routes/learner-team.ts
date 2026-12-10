/**
 * Canonical per-learner care-team API (spec §19).
 *
 * One authoritative surface for parent-managed team membership and seats:
 *   GET    /api/learners/:learnerId/team/entitlements
 *   GET    /api/learners/:learnerId/team/members
 *   POST   /api/learners/:learnerId/team/parents/invite
 *   POST   /api/learners/:learnerId/team/caregivers/invite
 *   POST   /api/learners/:learnerId/team/teachers/invite
 *   POST   /api/learners/:learnerId/team/therapists/invite
 *   POST   /api/learners/:learnerId/team/invitations/:inviteId/resend
 *   POST   /api/learners/:learnerId/team/invitations/:inviteId/cancel
 *   POST   /api/learners/:learnerId/team/members/:memberId/suspend
 *   POST   /api/learners/:learnerId/team/members/:memberId/reactivate
 *   DELETE /api/learners/:learnerId/team/members/:memberId
 *   POST   /api/learners/:learnerId/team/upgrade-request
 *   GET    /api/learners/:learnerId/team/downgrade-impact
 *   POST   /api/learners/:learnerId/team/downgrade-selections
 *
 * Every mutation: authenticates, authorizes the parent-owner, resolves the
 * plan/contract, enforces the seat limit transactionally (advisory lock +
 * same-transaction commit), emits an audit event, and dispatches a durable
 * notification. Limit denials return the structured error envelope from
 * @aivo/billing-entitlements and open a durable upgrade request.
 */
import { internalSenderSecret } from "@aivo/security/internal-service-token";
import { emailLogHash } from "@aivo/security";
import { mayAutoAcceptInvite, type ExistingInvitee } from "../lib/invite-eligibility.js";
import { FastifyInstance, type FastifyRequest } from "fastify";
import { and, eq, inArray, sql } from "drizzle-orm";
import crypto from "node:crypto";
import {
  learners,
  users,
  learnerParents,
  learnerTeachers,
  learnerCaregivers,
  learnerTherapists,
  learnerUpgradeRequests,
  parentNotifications,
  emailOutbox,
  withoutTenantContext,
  type TenantTransaction,
} from "@aivo/db";
import {
  COLLABORATION_ROLES,
  isCollaborationRole,
  collaborationLimitForOffer,
  resolveAcquisitionOfferVersion,
  normalizeRelationshipStatus,
  normalizeRelationshipSource,
  toCollaborationLimitError,
  relationshipUpgradeReason,
  type CollaborationRole,
  type CollaborationEntitlementResult,
  type PlanId,
} from "@aivo/billing-entitlements";
import { authenticateRequest, isUuid, runScoped, verifyParentOwnership, type AuthUser } from "../auth.js";
import { emitFamilyAudit } from "../lib/audit.js";
import {
  withSeatReservation,
  resolveEntitlementForLearner,
  SeatLimitError,
  type LearnerPlanContext,
} from "../lib/collaboration-seats.js";
import { publishRelationshipEvent } from "../lib/relationship-events.js";
import { mirrorRelationshipLifecycle } from "../lib/relationship-outbox.js";
import { reconcileCoParentMembership } from "../lib/co-parent-membership.js";
import { familyRouteLog } from "../lib/route-log.js";

const INVITE_TTL_HOURS = 72;

/** The statuses of a live team seat: invited or seated, not ended. */
const LIVE_SEAT_STATUSES = ["PENDING", "ACCEPTED", "ACTIVE", "SUSPENDED"];

/**
 * The unique indexes over live team seats: one live invitation per address
 * while no account holds it, one live seat per account (migration 0414 for
 * teachers and caregivers, 0135 for parents; therapists have none).
 */
const LIVE_SEAT_UNIQUE_INDEXES: ReadonlySet<string> = new Set([
  "learner_teachers_live_pending_email_uq",
  "learner_teachers_live_account_uq",
  "learner_caregivers_live_pending_email_uq",
  "learner_caregivers_live_account_uq",
  "uniq_learner_parents_user_active",
]);

/**
 * An ORDER BY term that puts a live seat before every other row. The real
 * `status` columns are nullable, and `status IN (...)` is NULL for a row with
 * no status; in a descending sort PostgreSQL puts NULL before TRUE, so the
 * bare comparison would pick such a row over the live one. `IS TRUE` makes
 * the term a plain boolean: live first, everything else (ended or no status)
 * after.
 */
export function liveSeatFirst(statusColumn: unknown) {
  return sql`((${statusColumn} in ('PENDING', 'ACCEPTED', 'ACTIVE', 'SUSPENDED')) is true) desc`;
}

/**
 * Whether the database refused a write because the person already holds a
 * live seat on this learner's team. Drizzle wraps the driver's error, so the
 * cause chain is walked.
 */
export function isLiveSeatConflict(err: unknown): boolean {
  let e = err as { code?: unknown; constraint_name?: unknown; cause?: unknown } | null | undefined;
  for (let depth = 0; e && depth < 4; depth += 1) {
    if (String(e.code) === "23505" && LIVE_SEAT_UNIQUE_INDEXES.has(String(e.constraint_name ?? ""))) return true;
    e = e.cause as typeof e;
  }
  return false;
}
// Resolved at call time (not module load) so the fail-loud email path reflects
// the CURRENT env — a test/runtime that toggles NODE_ENV or COMMS_SVC_URL is
// honoured, and production genuinely fails loud when comms-svc is unset.
const isProd = () => process.env.NODE_ENV === "production";
/** Whether comms-svc is explicitly configured (an env URL was provided). */
const commsConfigured = () => !!(process.env.COMMS_SVC_URL || "").trim();
/** The comms-svc base URL to call: env, or the local dev default outside prod. */
const commsUrl = () => (process.env.COMMS_SVC_URL || (isProd() ? "" : "http://localhost:3010")).trim();
const appUrl = () => (process.env.APP_URL || (isProd() ? "" : "http://localhost:5000")).trim();
const internalKey = () =>
  internalSenderSecret("INTERNAL_SERVICE_KEY");

function hashInviteToken(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex");
}

// ── role ⇆ table plumbing ────────────────────────────────────────────────────

type RoleTable =
  | typeof learnerParents
  | typeof learnerTeachers
  | typeof learnerCaregivers
  | typeof learnerTherapists;

function tableForRole(role: CollaborationRole): RoleTable {
  switch (role) {
    case "parent":
      return learnerParents;
    case "teacher":
      return learnerTeachers;
    case "caregiver":
      return learnerCaregivers;
    case "therapist":
      return learnerTherapists;
  }
}

/** The role's email column name (varies per legacy table). */
function emailColumnFor(role: CollaborationRole): string {
  switch (role) {
    case "parent":
      return "parentEmail";
    case "teacher":
      return "teacherEmail";
    case "caregiver":
      return "caregiverEmail";
    case "therapist":
      return "therapistEmail";
  }
}

function userIdColumnFor(role: CollaborationRole): string {
  switch (role) {
    case "parent":
      return "userId";
    case "teacher":
      return "teacherUserId";
    case "caregiver":
      return "caregiverUserId";
    case "therapist":
      return "therapistUserId";
  }
}

export interface NormalizedMember {
  id: string;
  role: CollaborationRole;
  email: string | null;
  userId: string | null;
  status: string;
  canonicalStatus: string;
  source: string | null;
  invitedBy: string | null;
  isPrimary: boolean;
  permissions: unknown;
  expiresAt: Date | null;
  acceptedAt: Date | null;
  invitedAt: Date | null;
}

function normalizeRow(role: CollaborationRole, row: any): NormalizedMember {
  return {
    id: row.id,
    role,
    email: row[emailColumnFor(role)] ?? null,
    userId: row[userIdColumnFor(role)] ?? null,
    status: row.status,
    canonicalStatus: normalizeRelationshipStatus(row.status),
    source: row.source ?? null,
    invitedBy: row.invitedBy ?? null,
    isPrimary: role === "parent" ? !!row.isPrimary : false,
    permissions: row.permissions ?? row.permissionProfile ?? null,
    expiresAt: row.expiresAt ?? null,
    acceptedAt: row.acceptedAt ?? null,
    invitedAt: row.invitedAt ?? null,
  };
}

/** Load every team member for a learner across the four role tables. */
async function loadAllMembers(
  tx: TenantTransaction,
  learnerId: string,
): Promise<NormalizedMember[]> {
  const out: NormalizedMember[] = [];
  for (const role of COLLABORATION_ROLES) {
    const table = tableForRole(role);
    const rows = await tx
      .select()
      .from(table as any)
      .where(eq((table as any).learnerId, learnerId));
    for (const r of rows) out.push(normalizeRow(role, r));
  }
  return out;
}

/**
 * Find one member by id across the role tables (returns its role too). With
 * `onlyRole`, only that role's table is read: a caller that names the role
 * never reaches a row of another role that happens to share the id.
 */
async function findMember(
  tx: TenantTransaction,
  learnerId: string,
  memberId: string,
  onlyRole?: CollaborationRole,
): Promise<NormalizedMember | null> {
  for (const role of onlyRole ? [onlyRole] : COLLABORATION_ROLES) {
    const table = tableForRole(role);
    const [row] = await tx
      .select()
      .from(table as any)
      .where(and(eq((table as any).id, memberId), eq((table as any).learnerId, learnerId)))
      .limit(1);
    if (row) return normalizeRow(role, row);
  }
  return null;
}

/** Cross-tenant best-effort lookup of an existing user by email (auto-accept). */
async function findExistingUser(
  db: ReturnType<typeof import("@aivo/db").createDb>,
  emailLower: string,
): Promise<ExistingInvitee | null> {
  try {
    return await withoutTenantContext(
      db,
      "learner-team invite: cross-tenant user lookup by email",
      async (tx) => {
        const [u] = await tx
          .select({ id: users.id, role: users.role, emailVerified: users.emailVerified })
          .from(users)
          .where(eq(users.email, emailLower))
          .limit(1);
        return u ?? null;
      },
    );
  } catch {
    return null;
  }
}

/**
 * What actually happened to an invitation email — never more than is known:
 *
 *   sent      the messaging service says the provider accepted the message;
 *   queued    the messaging service accepted it into ITS queue; delivery to
 *             the provider has not been confirmed. It used to be reported as
 *             "sent";
 *   pending   this service queued it in its own outbox (no messaging service
 *             is configured here yet);
 *   not_sent  no email was or will be sent, with the reason — the messaging
 *             service has no provider (dev mode), or the invitee already has
 *             a matching account and was seated without an invitation;
 *   failed    the dispatch failed (set by the caller from the thrown error).
 */
export interface TeamInviteEmailDelivery {
  status: "sent" | "queued" | "pending" | "not_sent" | "failed";
  reason?: string;
}

// ── notifications + email (best-effort) ──────────────────────────────────────

async function notifyParent(
  db: ReturnType<typeof import("@aivo/db").createDb>,
  app: FastifyInstance,
  args: { parentId: string; learnerId: string; type: string; title: string },
) {
  if (!isUuid(args.parentId)) return;
  try {
    await db.insert(parentNotifications).values({
      parentId: args.parentId,
      learnerId: args.learnerId,
      type: args.type,
      title: args.title,
      actionUrl: `/parent/learners/${args.learnerId}/team`,
      urgency: "normal",
    } as any);
  } catch (err: any) {
    familyRouteLog.logger.warn({ err: err?.message }, "team notification failed");
  }
}

/** Thrown when a team-invite email cannot be dispatched (fail-loud, F-20). */
export class TeamInviteEmailError extends Error {
  constructor(
    message: string,
    readonly reason: "comms_unconfigured" | "comms_unreachable" | "comms_rejected",
  ) {
    super(message);
    this.name = "TeamInviteEmailError";
  }
}

/**
 * Dispatch a care-team invite email — F-20 (fail-loud, durable).
 *
 * A missing/broken comms-svc must NEVER be a silent drop. Every attempt is
 * recorded as a durable `email_outbox` row (so the send is visible, auditable,
 * and drainable by the comms-svc worker once configured), and the outcome is:
 *   - COMMS_SVC_URL set + delivered  → row `sent`
 *   - COMMS_SVC_URL set + failed     → row `failed`  + throw (loud)
 *   - COMMS_SVC_URL unset, prod      → row `pending` + throw (loud: comms-svc
 *                                       is REQUIRED in production)
 *   - COMMS_SVC_URL unset, dev       → row `pending` + clear warn log (the
 *                                       drain worker will send it later)
 *
 * The durable row means even the "unconfigured" path is a recoverable enqueue,
 * not a dropped email.
 *
 * Exported: access-grants.ts dispatches its caregiver/therapist access
 * invitations through this exact mechanism so every family-svc invite email
 * behaves identically (same comms-svc endpoint, template, outbox row, and
 * fail-loud semantics).
 */
export async function sendTeamInviteEmail(
  db: ReturnType<typeof import("@aivo/db").createDb>,
  app: FastifyInstance,
  payload: {
    to: string;
    role: string;
    learnerName: string;
    inviterName: string;
    token?: string;
    tenantId?: string | null;
    learnerId?: string | null;
  },
): Promise<TeamInviteEmailDelivery> {
  const base = appUrl();
  const acceptUrl = payload.token
    ? `${base}/accept-invite?token=${encodeURIComponent(payload.token)}&email=${encodeURIComponent(payload.to)}`
    : `${base}/accept-invite?email=${encodeURIComponent(payload.to)}`;

  const tenantId = payload.tenantId && isUuid(payload.tenantId) ? payload.tenantId : null;
  const metadata = {
    role: payload.role,
    learnerId: payload.learnerId ?? null,
    learnerName: payload.learnerName,
    inviterName: payload.inviterName,
    acceptUrl,
  };
  // Idempotent per (learner, recipient, role, token) so a resend re-enqueues
  // rather than duplicating; the token rotates on resend so a new attempt row
  // is created each time.
  const dedupeKey = [
    "team-invite",
    payload.learnerId ?? "",
    payload.to,
    payload.role,
    payload.token ?? "",
  ]
    .join("|")
    .slice(0, 400);

  async function recordOutbox(
    status: "pending" | "sent" | "queued" | "not_sent" | "failed",
    extra: { lastError?: string; providerMessageId?: string } = {},
  ): Promise<void> {
    const now = new Date();
    await db
      .insert(emailOutbox)
      .values({
        dedupeKey,
        sendKind: "template",
        toEmail: payload.to,
        // Align with the comms-svc template the internal endpoint renders, so a
        // pending row is drainable by comms-svc's outbox worker unchanged.
        templateAlias: "collaboration_invite",
        templateModel: {
          inviterName: payload.inviterName,
          learnerName: payload.learnerName,
          role: payload.role,
          acceptUrl,
        } as any,
        tag: "collaboration_invite",
        metadata: metadata as any,
        tenantId: tenantId as any,
        status,
        attempt: status === "pending" ? 0 : 1,
        ...(status === "sent" ? { sentAt: now } : {}),
        ...(status === "failed" ? { failedAt: now } : {}),
        ...(extra.lastError ? { lastError: extra.lastError } : {}),
        ...(extra.providerMessageId ? { providerMessageId: extra.providerMessageId } : {}),
      } as any)
      .onConflictDoUpdate({
        target: emailOutbox.dedupeKey,
        // dedupe_key's unique index is partial (WHERE dedupe_key IS NOT NULL),
        // so the ON CONFLICT arbiter must carry the same predicate.
        targetWhere: sql`${emailOutbox.dedupeKey} is not null`,
        set: {
          status,
          updatedAt: now,
          ...(status === "sent" ? { sentAt: now } : {}),
          ...(status === "failed" ? { failedAt: now, attempt: 1 } : {}),
          ...(extra.lastError ? { lastError: extra.lastError } : {}),
          ...(extra.providerMessageId ? { providerMessageId: extra.providerMessageId } : {}),
        },
      } as any);
  }

  // comms-svc not configured (COMMS_SVC_URL env genuinely unset). Enqueue
  // durably (recoverable) but never silently succeed: production REQUIRES
  // comms-svc, so surface a loud delivery error; dev logs clearly and leaves
  // the row pending for a later drain (no attempt against a likely-dead local
  // default, so the outcome is deterministic).
  if (!commsConfigured()) {
    await recordOutbox("pending", { lastError: "COMMS_SVC_URL not configured" });
    if (isProd()) {
      familyRouteLog.logger.error(
        { toHash: emailLogHash(payload.to), role: payload.role, learnerId: payload.learnerId },
        "team-invite email NOT sent: COMMS_SVC_URL is not configured (required in production); enqueued to email_outbox",
      );
      throw new TeamInviteEmailError(
        "Invite created, but the invitation email could not be sent because the messaging service (COMMS_SVC_URL) is not configured.",
        "comms_unconfigured",
      );
    }
    familyRouteLog.logger.warn(
      { toHash: emailLogHash(payload.to), role: payload.role, learnerId: payload.learnerId },
      "team-invite email enqueued to email_outbox (COMMS_SVC_URL unset in dev — will drain when comms-svc is configured)",
    );
    return { status: "pending" };
  }

  // comms-svc configured — dispatch and reconcile the outbox row with the outcome.
  const target = commsUrl();
  try {
    const res = await fetch(`${target}/api/comms/internal/team-invite`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-internal-key": internalKey() },
      body: JSON.stringify({ ...payload, acceptUrl }),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      await recordOutbox("failed", { lastError: `comms-svc HTTP ${res.status}: ${body.slice(0, 300)}` });
      familyRouteLog.logger.error(
        { toHash: emailLogHash(payload.to), role: payload.role, status: res.status },
        "team-invite email rejected by comms-svc",
      );
      throw new TeamInviteEmailError(
        `Invite created, but the invitation email was rejected by the messaging service (HTTP ${res.status}).`,
        "comms_rejected",
      );
    }
    // comms-svc returns 200 even for a provider-side failure (`status: "failed"`)
    // — treat that as a loud failure, not a silent success.
    const outcome = (await res.json().catch(() => null)) as
      | { status?: string; messageId?: string }
      | null;
    if (outcome?.status === "failed") {
      await recordOutbox("failed", { lastError: "comms-svc reported provider send failure" });
      familyRouteLog.logger.error({ toHash: emailLogHash(payload.to), role: payload.role }, "team-invite email failed at provider");
      throw new TeamInviteEmailError(
        "Invite created, but the messaging service could not deliver the invitation email.",
        "comms_rejected",
      );
    }
    const providerMessageId = outcome?.messageId ?? res.headers.get("x-message-id") ?? undefined;
    // Report what the messaging service actually said. Only an explicit
    // "sent" is a send; "dev_mode" means no provider is configured there and
    // nothing will go out; anything else is the service's own queue, where
    // delivery to the provider is not yet confirmed.
    if (outcome?.status === "sent") {
      await recordOutbox("sent", { providerMessageId });
      return { status: "sent" };
    }
    if (outcome?.status === "dev_mode") {
      await recordOutbox("not_sent", { lastError: "comms-svc has no email provider configured (dev mode)" });
      familyRouteLog.logger.warn({ toHash: emailLogHash(payload.to), role: payload.role }, "team-invite email not sent: comms-svc is in dev mode");
      return { status: "not_sent", reason: "provider_not_configured" };
    }
    await recordOutbox("queued", { providerMessageId });
    return { status: "queued" };
  } catch (err: any) {
    if (err instanceof TeamInviteEmailError) throw err;
    await recordOutbox("failed", { lastError: err?.message ?? "comms-svc unreachable" });
    familyRouteLog.logger.error({ err: err?.message, toHash: emailLogHash(payload.to) }, "team-invite email failed: comms-svc unreachable");
    throw new TeamInviteEmailError(
      "Invite created, but the invitation email could not be sent because the messaging service is unreachable.",
      "comms_unreachable",
    );
  }
}

// ── member removal (one implementation for both removal routes) ─────────────

/** The learner fields every team mutation needs, read in the caller's scope. */
export async function loadTeamLearnerContext(
  db: ReturnType<typeof import("@aivo/db").createDb>,
  claims: AuthUser,
  learnerId: string,
) {
  const rows = await runScoped(db, claims, (tx) =>
    tx
      .select({ tenantId: learners.tenantId, name: learners.name, parentId: learners.parentId })
      .from(learners)
      .where(eq(learners.id, learnerId))
      .limit(1),
  );
  return rows[0] ?? null;
}

/** What a removal found; the calling route maps it to its own reply. */
export type TeamMemberRemoval =
  | { code: 404 }
  | { code: 403 }
  | { code: 200; member: NormalizedMember };

/**
 * Remove one team member. The caller has already authorized the request.
 *
 * Soft delete: REVOKED keeps the row (history, provenance, and the therapy
 * sessions, goals and note entries that reference a therapist's row) and
 * releases the seat. We never hard-delete user contributions.
 *
 * One implementation for both removal routes, the current one below and the
 * older Team page route in collaboration.ts, so a removal has the same four
 * effects whichever URL the client used: the status write, the readiness
 * event in the same transaction, the audit row and the realtime event. The
 * older route once did only a row delete: it answered 500 for any member
 * another table referenced, and baseline readiness never heard of a removal.
 */
export async function removeTeamMember(
  db: ReturnType<typeof import("@aivo/db").createDb>,
  request: FastifyRequest,
  claims: AuthUser,
  args: { tenantId: string; learnerId: string; memberId: string; role?: CollaborationRole },
): Promise<TeamMemberRemoval> {
  const { tenantId, learnerId, memberId } = args;
  const outcome = await runScoped(db, claims, async (tx): Promise<TeamMemberRemoval> => {
    const member = await findMember(tx, learnerId, memberId, args.role);
    if (!member) return { code: 404 };
    if (member.isPrimary) return { code: 403 };
    const table = tableForRole(member.role);
    await tx
      .update(table as any)
      .set({ status: "REVOKED", revokedAt: new Date(), updatedAt: new Date() } as any)
      .where(eq((table as any).id, memberId));
    // Durable readiness mirror — same tx as the status write.
    await mirrorRelationshipLifecycle(tx, {
      tenantId,
      learnerId,
      relationshipId: memberId,
      role: member.role,
      userId: member.userId,
      kind: "revoked",
      reason: "parent_removed",
    });
    if (member.role === "parent") {
      await reconcileCoParentMembership(tx, {
        userId: member.userId,
        tenantId,
        actorId: claims.sub,
      });
    }
    return { code: 200, member };
  });
  if (outcome.code !== 200) return outcome;

  await emitFamilyAudit({
    db,
    request,
    eventType: "TEAM_MEMBER_REMOVED",
    tenantId,
    learnerId,
    resourceId: memberId,
    details: { role: outcome.member.role },
    actor: { userId: claims.sub, role: "parent" },
  });
  // Fan out so other services invalidate the revoked member's access
  // (live channels, caches). The per-request status gate already denies it.
  void publishRelationshipEvent({
    kind: "revoked",
    learnerId,
    memberId,
    userId: outcome.member.userId,
    role: outcome.member.role,
    reason: "parent_removed",
    tenantId,
  });
  return outcome;
}

// ── invitation reissue (one implementation for both resend routes) ──────────

/** What reissuing an invitation found; the calling route maps it to its own reply. */
type TeamInvitationReissue =
  | { code: 404 }
  | { code: 409; member: NormalizedMember }
  | { code: 200; member: NormalizedMember; rawToken: string };

/** Invitation states that ended without the invitee joining, and released the seat. */
const LAPSED_INVITATION_STATUSES = new Set(["EXPIRED", "DECLINED", "CANCELLED"]);

/**
 * Give an invitation a new single-use link and restart its expiry clock.
 *
 * `reopenLapsed` is the older route's contract, because the Team page offers
 * Remind on an expired row: an EXPIRED, DECLINED or CANCELLED invitation
 * becomes PENDING again. Those states released the seat, so reopening takes it
 * back under the same reservation as a new invitation and throws
 * SeatLimitError when the plan has no room. The current route never reopens.
 * A member who holds a seat (ACCEPTED, ACTIVE, SUSPENDED) or was removed is
 * never turned back into an invitation; that includes the primary parent's
 * own seat, which the Team page lists beside the invitations.
 *
 * Each write names the status it read, so an accept or a removal that commits
 * in between is not overwritten: the reissue then answers 409.
 */
async function reissueTeamInvitation(
  db: ReturnType<typeof import("@aivo/db").createDb>,
  claims: AuthUser,
  args: {
    tenantId: string;
    learnerId: string;
    inviteId: string;
    role?: CollaborationRole;
    reopenLapsed?: boolean;
  },
): Promise<TeamInvitationReissue> {
  const { tenantId, learnerId, inviteId } = args;
  const member = await runScoped(db, claims, (tx) => findMember(tx, learnerId, inviteId, args.role));
  if (!member) return { code: 404 };

  const table = tableForRole(member.role);
  const rawToken = crypto.randomBytes(32).toString("base64url");
  const link = () => ({
    tokenHash: hashInviteToken(rawToken),
    expiresAt: new Date(Date.now() + INVITE_TTL_HOURS * 3600 * 1000),
    updatedAt: new Date(),
  });
  const unchangedSinceRead = and(eq((table as any).id, inviteId), eq((table as any).status, member.status));

  if (member.canonicalStatus === "PENDING") {
    // A lapsed link can still say PENDING after another invite has taken
    // its seat. Serialize rotation with both invitation APIs and exclude the
    // invitee's own reservation so an ordinary live resend still fits.
    const written = await withSeatReservation(
      db, tenantId, learnerId, member.role,
      ({ tx }) => tx
        .update(table as any)
        .set({ ...link(), ...(args.reopenLapsed ? { invitedAt: new Date() } : {}) } as any)
        .where(unchangedSinceRead)
        .returning({ id: (table as any).id }),
      {
        source: normalizeRelationshipSource(member.source),
        action: "invite",
        userId: claims.sub,
        excludeId: inviteId,
        excludeIdentity: { userId: member.userId, email: member.email },
      },
    );
    return written.length > 0 ? { code: 200, member, rawToken } : { code: 409, member };
  }

  if (!args.reopenLapsed || !LAPSED_INVITATION_STATUSES.has(member.canonicalStatus)) {
    return { code: 409, member };
  }
  const reopened = await withSeatReservation(
    db,
    tenantId,
    learnerId,
    member.role,
    async ({ tx }) => {
      // The same rule as a new invitation: one live row per address and role.
      // A parent who invited the address again after the first link lapsed
      // reminds through that newer row, not by reviving the old one.
      if (member.email) {
        const live = await tx
          .select({ id: (table as any).id })
          .from(table as any)
          .where(
            and(
              eq((table as any).learnerId, learnerId),
              eq((table as any)[emailColumnFor(member.role)], member.email),
              inArray((table as any).status, ["PENDING", "ACCEPTED", "ACTIVE", "SUSPENDED"]),
            ),
          )
          .limit(1);
        if (live.length > 0) return false;
      }
      const written = await tx
        .update(table as any)
        .set({ ...link(), status: "PENDING", invitedAt: new Date() } as any)
        .where(unchangedSinceRead)
        .returning({ id: (table as any).id });
      return written.length > 0;
    },
    { source: "family_invitation", action: "invite", userId: claims.sub },
  );
  return reopened ? { code: 200, member: { ...member, status: "PENDING", canonicalStatus: "PENDING" }, rawToken } : { code: 409, member };
}

/** What a resend did; the calling route maps it to its own reply. */
export type TeamInvitationResend =
  | { code: 404 }
  | { code: 409; member: NormalizedMember }
  | { code: 200; member: NormalizedMember; emailDelivery: TeamInviteEmailDelivery };

/**
 * Resend one invitation: reissue its link, send the email, record the audit
 * row. The caller has already authorized the request.
 *
 * One implementation for both resend routes, the current one below and the
 * older Team page route in collaboration.ts. That route knew three of the
 * four role tables, so it refused every co-parent row, and it sent the email
 * without waiting for the outcome, so it answered success when nothing went
 * out. Both now return the same `emailDelivery`: what the messaging service
 * said, or "failed" with the reason. A failed send never undoes the reissue;
 * the parent can resend again.
 *
 * Throws SeatLimitError when renewing a link would exceed the seat limit.
 */
export async function resendTeamInvitation(
  db: ReturnType<typeof import("@aivo/db").createDb>,
  app: FastifyInstance,
  request: FastifyRequest,
  claims: AuthUser,
  args: {
    tenantId: string;
    learnerId: string;
    inviteId: string;
    role?: CollaborationRole;
    reopenLapsed?: boolean;
    learnerName: string;
    inviterName: string;
  },
): Promise<TeamInvitationResend> {
  const { tenantId, learnerId, inviteId } = args;
  const outcome = await reissueTeamInvitation(db, claims, {
    tenantId,
    learnerId,
    inviteId,
    role: args.role,
    reopenLapsed: args.reopenLapsed,
  });
  if (outcome.code !== 200) return outcome;

  // Re-dispatch the invite email and surface the delivery outcome (F-20):
  // a resend whose email is silently dropped is exactly the bug we are
  // fixing, so a missing/broken comms-svc must be visible here too.
  let emailDelivery: TeamInviteEmailDelivery = { status: "pending" };
  if (outcome.member.email) {
    try {
      emailDelivery = await sendTeamInviteEmail(db, app, {
        to: outcome.member.email,
        role: outcome.member.role,
        learnerName: args.learnerName,
        inviterName: args.inviterName,
        token: outcome.rawToken,
        tenantId,
        learnerId,
      });
    } catch (mailErr) {
      emailDelivery = {
        status: "failed",
        reason: mailErr instanceof Error ? mailErr.message : "email delivery failed",
      };
      familyRouteLog.logger.error(
        { err: mailErr instanceof Error ? mailErr.message : String(mailErr) },
        "team-invite resend email dispatch failed",
      );
    }
  }

  await emitFamilyAudit({
    db,
    request,
    eventType: "TEAM_INVITE_RESENT",
    tenantId,
    learnerId,
    resourceId: inviteId,
    details: { role: outcome.member.role, emailDelivery },
    actor: { userId: claims.sub, role: "parent" },
  });
  return { code: 200, member: outcome.member, emailDelivery };
}

// ── durable upgrade request (integrates with learner_upgrade_requests) ───────

async function openRelationshipUpgradeRequest(
  db: ReturnType<typeof import("@aivo/db").createDb>,
  app: FastifyInstance,
  args: {
    tenantId: string;
    learnerId: string;
    requestedBy: string;
    parentId: string;
    role: CollaborationRole;
    entitlement: CollaborationEntitlementResult;
  },
) {
  const { entitlement } = args;
  const dedupeKey = [args.learnerId, args.parentId, "relationship", args.role, entitlement.planId]
    .join("|")
    .slice(0, 200);
  try {
    await db
      .insert(learnerUpgradeRequests)
      .values({
        learnerId: args.learnerId,
        tenantId: args.tenantId,
        requestedByUserId: args.requestedBy,
        parentUserId: args.parentId,
        requestedRole: args.role,
        requestedRelationshipSource: entitlement.source,
        currentLimit: entitlement.limit ?? null,
        currentCount:
          entitlement.activeCount +
          entitlement.pendingReservedCount +
          entitlement.suspendedCount,
        currentPlanId: entitlement.planId,
        recommendedPlanId: entitlement.recommendedPlanId ?? null,
        reason: relationshipUpgradeReason(args.role),
        status: "pending",
        notificationStatus: "pending",
        dedupeKey,
      } as any)
      .onConflictDoNothing();
  } catch (err: any) {
    familyRouteLog.logger.warn({ err: err?.message }, "relationship upgrade request insert failed");
  }
}

// ── shared denial handling ───────────────────────────────────────────────────

export async function handleSeatDenial(
  reply: any,
  db: ReturnType<typeof import("@aivo/db").createDb>,
  app: FastifyInstance,
  request: any,
  args: {
    tenantId: string;
    learnerId: string;
    requestedBy: string;
    parentId: string;
    role: CollaborationRole;
    entitlement: CollaborationEntitlementResult;
  },
) {
  const err = toCollaborationLimitError(args.entitlement);
  // Durable upgrade request + audit + notification on a consumer limit denial.
  if (args.entitlement.recommendedPlanId) {
    await openRelationshipUpgradeRequest(db, app, args);
  }
  await emitFamilyAudit({
    db,
    request,
    eventType: "RELATIONSHIP_INVITE_DENIED_LIMIT",
    tenantId: args.tenantId,
    learnerId: args.learnerId,
    details: {
      role: args.role,
      denialReason: args.entitlement.denialReason,
      planId: args.entitlement.planId,
      recommendedPlanId: args.entitlement.recommendedPlanId,
    },
    actor: { userId: args.requestedBy, role: "parent" },
  });
  // 402 for "you must upgrade/pay", 409 for "seat full / role excluded",
  // 422 for org-routed (enterprise).
  const status =
    args.entitlement.denialReason === "subscription_inactive"
      ? 402
      : args.entitlement.denialReason === "contract_limit_reached" ||
          args.entitlement.denialReason === "organization_assignment_required"
        ? 422
        : 409;
  return reply.code(status).send({
    error: `Cannot add ${args.role}: ${args.entitlement.denialReason}`,
    ...err,
    entitlement: args.entitlement,
  });
}

// ── inline OpenAPI schemas (keep coverage gate green) ────────────────────────

const errorResponse = {
  type: "object",
  required: ["error"],
  additionalProperties: true,
  properties: { error: { type: "string" } },
} as const;
/**
 * 429 ONLY. @fastify/rate-limit's pre-handler refusal is
 * {statusCode, error, message}; Fastify serializes it through the route's 429
 * schema, and one naming only `error` reduced it to {"error":"Too Many
 * Requests"}, which the staging fixture controller cannot tell from a
 * handler's own 429 (so it never replayed a genuine pre-handler refusal).
 * Deliberately NOT errorResponse: that one also covers 5xx, where the
 * serializer must keep stripping internal error messages.
 */
const rateLimitedResponse = {
  type: "object",
  required: ["error"],
  additionalProperties: true,
  properties: { error: { type: "string" }, message: { type: "string" }, statusCode: { type: "integer" } },
} as const;

const passthroughObject = { type: "object", additionalProperties: true } as const;
const learnerParams = {
  type: "object",
  required: ["learnerId"],
  additionalProperties: true,
  properties: { learnerId: { type: "string" } },
} as const;
const memberParams = {
  type: "object",
  required: ["learnerId", "memberId"],
  additionalProperties: true,
  properties: { learnerId: { type: "string" }, memberId: { type: "string" } },
} as const;
const inviteParams = {
  type: "object",
  required: ["learnerId", "inviteId"],
  additionalProperties: true,
  properties: { learnerId: { type: "string" }, inviteId: { type: "string" } },
} as const;
const mutationResponses = {
  200: passthroughObject,
  201: passthroughObject,
  400: errorResponse,
  402: errorResponse,
  403: errorResponse,
  404: errorResponse,
  409: errorResponse,
  422: errorResponse,
  429: rateLimitedResponse,
} as const;
function schema(summary: string, params: unknown, withBody: boolean) {
  return {
    tags: ["LearnerTeam"],
    summary,
    params,
    ...(withBody ? { body: passthroughObject } : {}),
    response: mutationResponses,
  } as const;
}

// ── route registration ───────────────────────────────────────────────────────

export async function registerLearnerTeamRoutes(app: FastifyInstance) {
  const db = (app as unknown as { db: ReturnType<typeof import("@aivo/db").createDb> }).db;

  /** Authn + parent-owner authorization. Returns claims or null (reply sent). */
  async function requireParentOwner(
    request: any,
    reply: any,
    learnerId: string,
    purpose: "profile-write" | "read" | "plan-request" = "profile-write",
  ) {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return null;
    if (!isUuid(learnerId)) {
      reply.code(400).send({ error: "learnerId must be a UUID" });
      return null;
    }
    const isParent = await verifyParentOwnership(db, claims.tenantId, claims.sub, learnerId);
    // Platform oversight and the separate subscription request retain their
    // existing authority. Neither allows changes to child-profile membership.
    const oversight = purpose !== "profile-write" && claims.role === "PLATFORM_ADMIN";
    if (!isParent && !oversight) {
      reply.code(403).send({ error: "A current parent relationship is required to manage this learner's profile.", code: "parent_owner_required" });
      return null;
    }
    return claims;
  }

  const loadLearnerContext = (claims: AuthUser, learnerId: string) =>
    loadTeamLearnerContext(db, claims, learnerId);

  // ── GET entitlements (per-role seat snapshot) ──────────────────────────────
  app.get(
    "/api/learners/:learnerId/team/entitlements",
    { schema: schema("Per-learner team seat entitlements", learnerParams, false) },
    async (request, reply) => {
      const { learnerId } = request.params as { learnerId: string };
      const claims = await requireParentOwner(request, reply, learnerId, "read");
      if (!claims) return;

      reply.header("cache-control", "private, no-store");
      const result = await runScoped(db, claims, async (tx) => {
        const roles: Record<string, CollaborationEntitlementResult> = {};
        let planCtx: LearnerPlanContext | null = null;
        for (const role of COLLABORATION_ROLES) {
          const r = await resolveEntitlementForLearner(tx, learnerId, { role });
          roles[role] = r.entitlement;
          planCtx = r.planCtx;
        }
        return { roles, planCtx };
      });

      return {
        learnerId,
        planId: result.planCtx?.planId ?? "free",
        planVersion: result.planCtx?.planVersion,
        // The consumer offer whose caps apply to this learner: the offer the
        // family bought for a paid plan, the offer on sale for Free.
        offerVersion: result.roles.parent?.offerVersion ?? null,
        sponsorshipType: result.planCtx?.sponsorshipType ?? "free",
        roles: result.roles,
      };
    },
  );

  // ── GET members (across roles) + seat summary ──────────────────────────────
  app.get(
    "/api/learners/:learnerId/team/members",
    { schema: schema("List learner team members", learnerParams, false) },
    async (request, reply) => {
      const { learnerId } = request.params as { learnerId: string };
      const claims = await requireParentOwner(request, reply, learnerId, "read");
      if (!claims) return;

      // Member PII + seat state must never be served from a shared/edge cache,
      // so a revocation always takes effect on the next read.
      reply.header("cache-control", "private, no-store");
      const { members, seats } = await runScoped(db, claims, async (tx) => {
        const members = await loadAllMembers(tx, learnerId);
        const seats: Record<string, unknown> = {};
        for (const role of COLLABORATION_ROLES) {
          const { entitlement } = await resolveEntitlementForLearner(tx, learnerId, { role });
          seats[role] = {
            limit: entitlement.limit,
            activeCount: entitlement.activeCount,
            pendingReservedCount: entitlement.pendingReservedCount,
            suspendedCount: entitlement.suspendedCount,
            availableCount: entitlement.availableCount,
            allowed: entitlement.allowed,
            recommendedPlanId: entitlement.recommendedPlanId,
          };
        }
        return { members, seats };
      });

      // Hide raw token hashes; surface who controls each relationship.
      const sanitized = members.map((m) => ({
        id: m.id,
        role: m.role,
        email: m.email,
        userId: m.userId,
        status: m.canonicalStatus,
        rawStatus: m.status,
        source: m.source,
        isPrimary: m.isPrimary,
        controlledBy:
          m.source && !["parent_invited", "primary_parent", "family_invitation"].includes(m.source)
            ? "organization"
            : "primary_parent",
        permissions: m.permissions,
        expiresAt: m.expiresAt,
        acceptedAt: m.acceptedAt,
        invitedAt: m.invitedAt,
      }));

      return { members: sanitized, seats };
    },
  );

  // ── invite (one handler, four routes) ──────────────────────────────────────
  function registerInvite(role: CollaborationRole, path: string) {
    app.post(
      path,
      { schema: schema(`Invite a ${role}`, learnerParams, true) },
      async (request, reply) => {
        const { learnerId } = request.params as { learnerId: string };
        const claims = await requireParentOwner(request, reply, learnerId);
        if (!claims) return;

        const body = (request.body ?? {}) as Record<string, any>;
        const email = (body.email ?? "").trim().toLowerCase();
        if (!email) return reply.code(400).send({ error: "email is required" });

        const lctx = await loadLearnerContext(claims, learnerId);
        if (!lctx) return reply.code(404).send({ error: "Learner not found" });
        const tenantId = lctx.tenantId;

        // Idempotency: an active invite to the same email for this role short-
        // circuits (returns the existing row) rather than creating a duplicate.
        const table = tableForRole(role);
        const emailCol = emailColumnFor(role);
        const existingActive = await runScoped(db, claims, (tx) =>
          tx
            .select()
            .from(table as any)
            .where(
              and(
                eq((table as any).learnerId, learnerId),
                sql`lower(${(table as any)[emailCol]}) = ${email}`,
                inArray((table as any).status, ["PENDING", "ACCEPTED", "ACTIVE", "SUSPENDED"]),
              ),
            )
            .limit(1),
        );
        if (existingActive.length > 0) {
          return reply.code(200).send({ ...existingActive[0], idempotent: true });
        }

        // Seated at once only for an account that verified this address AND
        // already holds the invited role; any other existing account gets the
        // ordinary single-use invitation (mayAutoAcceptInvite).
        const foundUser = await findExistingUser(db, email);
        const autoAccept = mayAutoAcceptInvite(foundUser, role);
        const existingUser = autoAccept ? foundUser : null;
        const rawToken = autoAccept ? null : crypto.randomBytes(32).toString("base64url");
        const expiresAt = autoAccept
          ? null
          : new Date(Date.now() + INVITE_TTL_HOURS * 3600 * 1000);

        try {
          const record = await withSeatReservation(
            db,
            tenantId,
            learnerId,
            role,
            async ({ tx, planCtx }) => {
              const base: Record<string, any> = {
                tenantId,
                learnerId,
                invitedBy: claims.sub,
                status: autoAccept ? "ACCEPTED" : "PENDING",
                acceptedAt: autoAccept ? new Date() : null,
                source: role === "parent" ? "family_invitation" : "parent_invited",
                countsTowardPlan: true,
                planIdAtCreation: planCtx.planId,
                enterpriseContractId: planCtx.enterpriseContractId,
                tokenHash: rawToken ? hashInviteToken(rawToken) : null,
                expiresAt,
              };
              base[emailCol] = email;
              base[userIdColumnFor(role)] = existingUser?.id ?? null;
              if (role === "parent") {
                base.isPrimary = false;
                base.permissionProfile = body.permissionProfile ?? {};
              }
              if (role === "caregiver" && body.relationship) base.relationship = body.relationship;
              if (role === "therapist") {
                if (body.specialty) base.specialty = body.specialty;
                if (body.credentials) base.credentials = body.credentials;
              }
              const [row] = await tx
                .insert(table as any)
                .values(base)
                .returning();
              // An existing account is seated ACCEPTED immediately, so it never
              // reaches the accept-invite membership grant.
              if (role === "parent" && autoAccept) {
                await reconcileCoParentMembership(tx, {
                  userId: existingUser?.id,
                  tenantId,
                  actorId: claims.sub,
                });
              }
              return row;
            },
            { source: "family_invitation", action: "invite", userId: claims.sub },
          );

          // Dispatch the invite email and capture the delivery outcome. The
          // invite row / seat reservation already committed, so a delivery
          // failure must NOT roll it back — but it must be visible (F-20), not a
          // silent drop: we record the outcome on the audit row and surface it
          // to the caller so the parent can resend / fix the messaging config.
          let emailDelivery: TeamInviteEmailDelivery = { status: "pending" };
          if (!autoAccept) {
            try {
              emailDelivery = await sendTeamInviteEmail(db, app, {
                to: email,
                role,
                learnerName: lctx.name ?? "their learner",
                inviterName: claims.name ?? "A parent",
                token: rawToken ?? undefined,
                tenantId,
                learnerId,
              });
            } catch (mailErr) {
              const reason =
                mailErr instanceof TeamInviteEmailError ? mailErr.reason : "comms_unreachable";
              emailDelivery = {
                status: "failed",
                reason: mailErr instanceof Error ? mailErr.message : "email delivery failed",
              };
              familyRouteLog.logger.error(
                { err: mailErr instanceof Error ? mailErr.message : String(mailErr), reason },
                "team-invite email dispatch failed after invite creation",
              );
            }
          } else {
            // A matching, verified account was seated at once: NO invitation
            // email is sent, and the response and the audit say so (they used
            // to say "sent").
            emailDelivery = { status: "not_sent", reason: "seated_existing_account" };
          }

          await emitFamilyAudit({
            db,
            request,
            eventType: "RELATIONSHIP_INVITE_CREATED",
            tenantId,
            learnerId,
            resourceId: (record as any).id,
            details: { role, autoAccept, emailDelivery },
            actor: { userId: claims.sub, role: "parent" },
          });
          return reply.code(201).send({ ...record, emailDelivery });
        } catch (e) {
          if (e instanceof SeatLimitError) {
            const liveByEmail = await runScoped(db, claims, (tx) =>
              tx
                .select()
                .from(table as any)
                .where(
                  and(
                    eq((table as any).learnerId, learnerId),
                    sql`lower(${(table as any)[emailCol]}) = ${email}`,
                    inArray((table as any).status, LIVE_SEAT_STATUSES),
                  ),
                )
                .limit(1),
            );
            if (liveByEmail.length > 0) {
              return reply.code(200).send({ ...liveByEmail[0], idempotent: true });
            }
            if (existingUser?.id) {
              const liveByUser = await runScoped(db, claims, (tx) =>
                tx
                  .select()
                  .from(table as any)
                  .where(
                    and(
                      eq((table as any).learnerId, learnerId),
                      eq((table as any)[userIdColumnFor(role)], existingUser.id),
                      inArray((table as any).status, LIVE_SEAT_STATUSES),
                    ),
                  )
                  .limit(1),
              );
              if (liveByUser.length > 0) {
                return reply.code(409).send({
                  error: "This person already has a seat on this learner's team.",
                  code: "team_seat_exists",
                });
              }
            }
            return handleSeatDenial(reply, db, app, request, {
              tenantId,
              learnerId,
              requestedBy: claims.sub,
              parentId: lctx.parentId,
              role,
              entitlement: e.entitlement,
            });
          }
          if (isLiveSeatConflict(e)) {
            // The read at the top saw no live seat and the insert was then
            // refused by the live-seat index: another Send for the same
            // person committed in between, the stored address differs only
            // in letter case, or the account already holds a seat under
            // another address. The insert and its seat reservation rolled
            // back together. Answer what the read answers when it sees the
            // row; with no live row for this address the seat belongs to the
            // account, and that is a conflict the parent can be told about.
            const live = await runScoped(db, claims, (tx) =>
              tx
                .select()
                .from(table as any)
                .where(
                  and(
                    eq((table as any).learnerId, learnerId),
                    sql`lower(${(table as any)[emailCol]}) = ${email}`,
                    inArray((table as any).status, LIVE_SEAT_STATUSES),
                  ),
                )
                .limit(1),
            );
            if (live.length > 0) return reply.code(200).send({ ...live[0], idempotent: true });
            return reply.code(409).send({
              error: "This person already has a seat on this learner's team.",
              code: "team_seat_exists",
            });
          }
          throw e;
        }
      },
    );
  }

  registerInvite("parent", "/api/learners/:learnerId/team/parents/invite");
  registerInvite("caregiver", "/api/learners/:learnerId/team/caregivers/invite");
  registerInvite("teacher", "/api/learners/:learnerId/team/teachers/invite");
  registerInvite("therapist", "/api/learners/:learnerId/team/therapists/invite");

  // ── resend invitation ──────────────────────────────────────────────────────
  app.post(
    "/api/learners/:learnerId/team/invitations/:inviteId/resend",
    { schema: schema("Resend a pending invitation", inviteParams, false) },
    async (request, reply) => {
      const { learnerId, inviteId } = request.params as { learnerId: string; inviteId: string };
      const claims = await requireParentOwner(request, reply, learnerId);
      if (!claims) return;

      const lctx = await loadLearnerContext(claims, learnerId);
      if (!lctx) return reply.code(404).send({ error: "Learner not found" });

      let outcome: TeamInvitationResend;
      try {
        outcome = await resendTeamInvitation(db, app, request, claims, {
          tenantId: lctx.tenantId,
          learnerId,
          inviteId,
          learnerName: lctx.name ?? "their learner",
          inviterName: claims.name ?? "A parent",
        });
      } catch (e) {
        if (!(e instanceof SeatLimitError)) throw e;
        return handleSeatDenial(reply, db, app, request, {
          tenantId: lctx.tenantId,
          learnerId,
          requestedBy: claims.sub,
          parentId: lctx.parentId,
          role: e.entitlement.role,
          entitlement: e.entitlement,
        });
      }
      if (outcome.code === 404) return reply.code(404).send({ error: "Invitation not found" });
      if (outcome.code === 409)
        return reply.code(409).send({ error: "Only pending invitations can be resent" });
      const { emailDelivery } = outcome;
      return { status: "resent", emailDelivery };
    },
  );

  // ── cancel invitation (releases seat) ──────────────────────────────────────
  app.post(
    "/api/learners/:learnerId/team/invitations/:inviteId/cancel",
    { schema: schema("Cancel a pending invitation", inviteParams, false) },
    async (request, reply) => {
      const { learnerId, inviteId } = request.params as { learnerId: string; inviteId: string };
      const claims = await requireParentOwner(request, reply, learnerId);
      if (!claims) return;
      const lctx = await loadLearnerContext(claims, learnerId);
      if (!lctx) return reply.code(404).send({ error: "Learner not found" });

      const outcome = await runScoped(db, claims, async (tx) => {
        const member = await findMember(tx, learnerId, inviteId);
        if (!member) return { code: 404 as const };
        if (member.canonicalStatus !== "PENDING") return { code: 409 as const };
        const table = tableForRole(member.role);
        await tx
          .update(table as any)
          .set({ status: "CANCELLED", updatedAt: new Date() } as any)
          .where(eq((table as any).id, inviteId));
        return { code: 200 as const, member };
      });
      if (outcome.code === 404) return reply.code(404).send({ error: "Invitation not found" });
      if (outcome.code === 409)
        return reply.code(409).send({ error: "Only pending invitations can be cancelled" });

      await emitFamilyAudit({
        db,
        request,
        eventType: "TEAM_INVITE_REVOKED",
        tenantId: lctx.tenantId,
        learnerId,
        resourceId: inviteId,
        details: { role: outcome.member.role, action: "cancel" },
        actor: { userId: claims.sub, role: "parent" },
      });
      return { status: "cancelled" };
    },
  );

  // ── suspend member (retains seat) ──────────────────────────────────────────
  app.post(
    "/api/learners/:learnerId/team/members/:memberId/suspend",
    { schema: schema("Suspend a team member", memberParams, false) },
    async (request, reply) => {
      const { learnerId, memberId } = request.params as { learnerId: string; memberId: string };
      const claims = await requireParentOwner(request, reply, learnerId);
      if (!claims) return;
      const lctx = await loadLearnerContext(claims, learnerId);
      if (!lctx) return reply.code(404).send({ error: "Learner not found" });

      const outcome = await runScoped(db, claims, async (tx) => {
        const member = await findMember(tx, learnerId, memberId);
        if (!member) return { code: 404 as const };
        if (member.isPrimary) return { code: 403 as const };
        const table = tableForRole(member.role);
        await tx
          .update(table as any)
          .set({ status: "SUSPENDED", suspendedAt: new Date(), updatedAt: new Date() } as any)
          .where(eq((table as any).id, memberId));
        // Durable readiness mirror (ADR 0014 D4): same tx as the status write.
        await mirrorRelationshipLifecycle(tx, {
          tenantId: lctx.tenantId,
          learnerId,
          relationshipId: memberId,
          role: member.role,
          userId: member.userId,
          kind: "suspended",
          reason: "parent_suspended",
        });
        if (member.role === "parent") {
          await reconcileCoParentMembership(tx, {
            userId: member.userId,
            tenantId: lctx.tenantId,
            actorId: claims.sub,
          });
        }
        return { code: 200 as const, member };
      });
      if (outcome.code === 404) return reply.code(404).send({ error: "Member not found" });
      if (outcome.code === 403)
        return reply.code(403).send({ error: "The primary parent cannot be suspended" });

      await emitFamilyAudit({
        db,
        request,
        eventType: "RELATIONSHIP_SUSPENDED",
        tenantId: lctx.tenantId,
        learnerId,
        resourceId: memberId,
        details: { role: outcome.member.role },
        actor: { userId: claims.sub, role: "parent" },
      });
      // Fan out so other services drop the suspended member's live channels.
      void publishRelationshipEvent({
        kind: "suspended",
        learnerId,
        memberId,
        userId: outcome.member.userId,
        role: outcome.member.role,
        reason: "parent_suspended",
        tenantId: lctx.tenantId,
      });
      return { status: "suspended" };
    },
  );

  // ── reactivate member (re-checks capacity) ─────────────────────────────────
  app.post(
    "/api/learners/:learnerId/team/members/:memberId/reactivate",
    { schema: schema("Reactivate a suspended team member", memberParams, false) },
    async (request, reply) => {
      const { learnerId, memberId } = request.params as { learnerId: string; memberId: string };
      const claims = await requireParentOwner(request, reply, learnerId);
      if (!claims) return;
      const lctx = await loadLearnerContext(claims, learnerId);
      if (!lctx) return reply.code(404).send({ error: "Learner not found" });

      // Resolve the member's role first (no lock).
      const pre = await runScoped(db, claims, (tx) => findMember(tx, learnerId, memberId));
      if (!pre) return reply.code(404).send({ error: "Member not found" });
      if (pre.canonicalStatus !== "SUSPENDED")
        return reply.code(409).send({ error: "Only suspended members can be reactivated" });

      try {
        await withSeatReservation(
          db,
          lctx.tenantId,
          learnerId,
          pre.role,
          async ({ tx }) => {
            const table = tableForRole(pre.role);
            // Restore the pre-suspension state: a member who had accepted
            // returns to ACCEPTED (the state read endpoints authorize on); one
            // suspended while still a pending invite returns to PENDING.
            const restored = pre.userId ? "ACCEPTED" : "PENDING";
            await tx
              .update(table as any)
              .set({ status: restored, suspendedAt: null, updatedAt: new Date() } as any)
              .where(eq((table as any).id, memberId));
            // Durable readiness mirror — same tx as the status write.
            await mirrorRelationshipLifecycle(tx, {
              tenantId: lctx.tenantId,
              learnerId,
              relationshipId: memberId,
              role: pre.role,
              userId: pre.userId,
              kind: "reactivated",
              reason: "parent_reactivated",
            });
            if (pre.role === "parent") {
              await reconcileCoParentMembership(tx, {
                userId: pre.userId,
                tenantId: lctx.tenantId,
                actorId: claims.sub,
              });
            }
          },
          // Exclude the row being reactivated so the capacity check has room.
          { action: "reactivate", excludeId: memberId, userId: claims.sub },
        );
      } catch (e) {
        if (e instanceof SeatLimitError) {
          return handleSeatDenial(reply, db, app, request, {
            tenantId: lctx.tenantId,
            learnerId,
            requestedBy: claims.sub,
            parentId: lctx.parentId,
            role: pre.role,
            entitlement: e.entitlement,
          });
        }
        throw e;
      }

      await emitFamilyAudit({
        db,
        request,
        eventType: "RELATIONSHIP_REACTIVATED",
        tenantId: lctx.tenantId,
        learnerId,
        resourceId: memberId,
        details: { role: pre.role },
        actor: { userId: claims.sub, role: "parent" },
      });
      void publishRelationshipEvent({
        kind: "reactivated",
        learnerId,
        memberId,
        userId: pre.userId,
        role: pre.role,
        reason: "parent_reactivated",
        tenantId: lctx.tenantId,
      });
      return { status: "reactivated" };
    },
  );

  // ── remove member (soft delete, releases seat, preserves history) ──────────
  app.delete(
    "/api/learners/:learnerId/team/members/:memberId",
    { schema: schema("Remove a team member", memberParams, false) },
    async (request, reply) => {
      const { learnerId, memberId } = request.params as { learnerId: string; memberId: string };
      const claims = await requireParentOwner(request, reply, learnerId);
      if (!claims) return;
      const lctx = await loadLearnerContext(claims, learnerId);
      if (!lctx) return reply.code(404).send({ error: "Learner not found" });

      const outcome = await removeTeamMember(db, request, claims, {
        tenantId: lctx.tenantId,
        learnerId,
        memberId,
      });
      if (outcome.code === 404) return reply.code(404).send({ error: "Member not found" });
      if (outcome.code === 403)
        return reply
          .code(403)
          .send({ error: "The primary parent cannot be removed via team management" });
      return { status: "removed" };
    },
  );

  // ── upgrade request (explicit) ─────────────────────────────────────────────
  app.post(
    "/api/learners/:learnerId/team/upgrade-request",
    { schema: schema("Open a relationship-limit upgrade request", learnerParams, true) },
    async (request, reply) => {
      const { learnerId } = request.params as { learnerId: string };
      const claims = await requireParentOwner(request, reply, learnerId, "plan-request");
      if (!claims) return;
      const body = (request.body ?? {}) as Record<string, any>;
      const role = body.role;
      if (!isCollaborationRole(role))
        return reply.code(400).send({ error: "role must be parent|caregiver|therapist|teacher" });
      const lctx = await loadLearnerContext(claims, learnerId);
      if (!lctx) return reply.code(404).send({ error: "Learner not found" });

      const { entitlement } = await runScoped(db, claims, (tx) =>
        resolveEntitlementForLearner(tx, learnerId, { role }),
      );
      await openRelationshipUpgradeRequest(db, app, {
        tenantId: lctx.tenantId,
        learnerId,
        requestedBy: claims.sub,
        parentId: lctx.parentId,
        role,
        entitlement,
      });
      await emitFamilyAudit({
        db,
        request,
        eventType: "RELATIONSHIP_UPGRADE_REQUESTED",
        tenantId: lctx.tenantId,
        learnerId,
        details: { role, recommendedPlanId: entitlement.recommendedPlanId },
        actor: { userId: claims.sub, role: "parent" },
      });
      void notifyParent(db, app, {
        parentId: lctx.parentId,
        learnerId,
        type: "relationship_upgrade_requested",
        title: `Upgrade needed to add another ${role}`,
      });
      return reply.code(201).send({
        status: "requested",
        role,
        recommendedPlanId: entitlement.recommendedPlanId,
        entitlement,
      });
    },
  );

  // ── downgrade impact preview ───────────────────────────────────────────────
  app.get(
    "/api/learners/:learnerId/team/downgrade-impact",
    { schema: schema("Preview the impact of a plan downgrade on the team", learnerParams, false) },
    async (request, reply) => {
      const { learnerId } = request.params as { learnerId: string };
      const claims = await requireParentOwner(request, reply, learnerId, "read");
      if (!claims) return;
      const targetPlan = (request.query as { targetPlan?: string })?.targetPlan;
      if (!targetPlan || !["free", "pro", "premium", "enterprise"].includes(targetPlan))
        return reply.code(400).send({ error: "targetPlan must be free|pro|premium|enterprise" });

      const targetOfferVersion = resolveAcquisitionOfferVersion(process.env);
      const impact = await runScoped(db, claims, async (tx) => {
        const members = await loadAllMembers(tx, learnerId);
        const perRole: Record<string, unknown> = {};
        for (const role of COLLABORATION_ROLES) {
          // The target-plan limit for this role (consumer plans only). Moving
          // to another plan is a new sale, so the target's caps are those of
          // the offer ON SALE, not of the offer the family holds today.
          const limit = collaborationLimitForOffer(targetPlan as PlanId, role, targetOfferVersion);
          const occupying = members.filter(
            (m) =>
              m.role === role &&
              !m.isPrimary &&
              ["PENDING", "ACCEPTED", "ACTIVE", "SUSPENDED"].includes(m.canonicalStatus) &&
              (m.source == null ||
                ["parent_invited", "family_invitation", "primary_parent"].includes(m.source)),
          );
          const primary = members.filter((m) => m.role === role && m.isPrimary);
          const keep = limit == null ? occupying.length : Math.max(0, limit - primary.length);
          const overflow = limit == null ? [] : occupying.slice(keep);
          perRole[role] = {
            limit,
            currentCount: occupying.length + primary.length,
            mustChoose: overflow.length > 0,
            overflowCount: overflow.length,
            candidates: occupying.map((m) => ({ id: m.id, email: m.email, status: m.canonicalStatus })),
          };
        }
        return perRole;
      });

      return { learnerId, targetPlan, targetOfferVersion, impact };
    },
  );

  // ── apply downgrade selections (suspend the rest) ──────────────────────────
  app.post(
    "/api/learners/:learnerId/team/downgrade-selections",
    { schema: schema("Apply downgrade retain/suspend selections", learnerParams, true) },
    async (request, reply) => {
      const { learnerId } = request.params as { learnerId: string };
      const claims = await requireParentOwner(request, reply, learnerId);
      if (!claims) return;
      const body = (request.body ?? {}) as { retain?: Record<string, string[]> };
      const retain = body.retain ?? {};
      const lctx = await loadLearnerContext(claims, learnerId);
      if (!lctx) return reply.code(404).send({ error: "Learner not found" });

      const suspended = await runScoped(db, claims, async (tx) => {
        const members = await loadAllMembers(tx, learnerId);
        const out: { id: string; userId: string | null; role: CollaborationRole }[] = [];
        for (const role of COLLABORATION_ROLES) {
          const retainIds = new Set(retain[role] ?? []);
          for (const m of members) {
            if (m.role !== role || m.isPrimary) continue;
            if (!["PENDING", "ACCEPTED", "ACTIVE"].includes(m.canonicalStatus)) continue;
            if (retainIds.has(m.id)) continue;
            const table = tableForRole(role);
            // Suspend (not delete) — the seat is retained but access blocked,
            // preserving history/contributions for a later upgrade restore.
            await tx
              .update(table as any)
              .set({ status: "SUSPENDED", suspendedAt: new Date(), updatedAt: new Date() } as any)
              .where(eq((table as any).id, m.id));
            // Durable readiness mirror — same tx as the status write.
            await mirrorRelationshipLifecycle(tx, {
              tenantId: lctx.tenantId,
              learnerId,
              relationshipId: m.id,
              role,
              userId: m.userId,
              kind: "suspended",
              reason: "plan_downgrade",
            });
            if (role === "parent") {
              await reconcileCoParentMembership(tx, {
                userId: m.userId,
                tenantId: lctx.tenantId,
                actorId: claims.sub,
              });
            }
            out.push({ id: m.id, userId: m.userId, role });
          }
        }
        return out;
      });

      const suspendedIds = suspended.map((s) => s.id);
      await emitFamilyAudit({
        db,
        request,
        eventType: "RELATIONSHIP_SUSPENDED_PLAN_LIMIT",
        tenantId: lctx.tenantId,
        learnerId,
        details: { suspendedCount: suspendedIds.length, suspendedIds },
        actor: { userId: claims.sub, role: "parent" },
      });
      // Fan out a suspension event per affected member.
      for (const s of suspended) {
        void publishRelationshipEvent({
          kind: "suspended",
          learnerId,
          memberId: s.id,
          userId: s.userId,
          role: s.role,
          reason: "plan_downgrade",
          tenantId: lctx.tenantId,
        });
      }
      return { status: "applied", suspendedCount: suspendedIds.length, suspendedIds };
    },
  );
}
