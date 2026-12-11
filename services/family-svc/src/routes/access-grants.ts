/**
 * Learner-scoped access grants and invitations API.
 *
 * This file is the canonical surface for:
 *  - parent-initiated caregiver invitations (`/api/access/caregiver/invite`).
 *  - parent-initiated therapist invitations (`/api/access/therapist/invite`).
 *  - district therapist caseload assignment (`/api/access/caseload`).
 *  - invitation lifecycle (list / accept / decline / resend / cancel).
 *  - grant lifecycle (list / update permissions / suspend / restore / revoke).
 *  - effective permission resolution (`/api/access/learner/:learnerId/effective`).
 *  - accessible-learners summary (`/api/access/learners`).
 *
 * Every endpoint authenticates first via `authenticateRequest`, then either
 *  (a) checks parent ownership of the learner explicitly (for invitation
 *      issuance / permission management), or
 *  (b) runs through `requireLearnerScopedPermission(...)` (for accept/decline
 *      / writes by the receiving user), or
 *  (c) routes through `resolveLearnerAccess(...)` for read endpoints.
 *
 * The token contract matches the existing collaboration invite system:
 * the raw token is sent in the email; only its SHA-256 hash is persisted.
 * Single-use is enforced by deleting the hash on accept.
 */
import { FastifyInstance } from "fastify";
import crypto from "node:crypto";
import { reassignCaseloadSchema, resolveAccessInvitationSchema } from "./schemas.js";
import { and, desc, eq, inArray, isNull, notInArray, or, sql } from "drizzle-orm";
import {
  learnerAccessGrants,
  accessGrantPermissions,
  accessInvitations,
  caseloadAssignments,
  relationshipStatusHistory,
  accessRevocations,
  learners,
  learnerCaregivers,
  learnerTeachers,
  learnerTherapists,
  ORGANIZATION_TEAM_LINK_SOURCES,
  tenants,
  users,
  withTenantContext,
  type AccessInvitation,
} from "@aivo/db";
import {
  getLearnerPermission,
  permissionsForPreset,
  defaultPermissionsForRelationship,
  type RelationshipKind,
  type PresetKey,
  emailLogHash,
} from "@aivo/security";
import {
  toCollaborationLimitError,
  normalizeRelationshipSource,
  type RelationshipSource,
} from "@aivo/billing-entitlements";
import {
  withSeatReservation,
  collaborationRoleForRelationship,
  SeatLimitError,
} from "../lib/collaboration-seats.js";
import {
  authenticateRequest,
  isUuid,
  runScoped,
  verifyParentOwnership,
} from "../auth.js";
import { emitFamilyAudit } from "../lib/audit.js";
import { mirrorRelationshipLifecycle, toLifecycleRole } from "../lib/relationship-outbox.js";
import {
  resolveEffectivePermissions,
  listAccessibleLearners,
} from "../lib/policy.js";
import { sendTeamInviteEmail, TeamInviteEmailError, type TeamInviteEmailDelivery } from "./learner-team.js";
import { familyRouteLog } from "../lib/route-log.js";
import { provisionSchoolSupportByEmail } from "../lib/school-support.js";
import {
  requiresVerifiedInvitation,
  VERIFIED_INVITATION_REQUIRED_CODE,
} from "../lib/verified-invitation-door.js";

const INVITE_TTL_HOURS = 72;
const PUBLIC_REF_BYTES = 6;

function hashToken(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex");
}
function newToken(): { raw: string; hash: string; publicRef: string } {
  const raw = crypto.randomBytes(32).toString("base64url");
  const publicRef = crypto.randomBytes(PUBLIC_REF_BYTES).toString("base64url");
  return { raw, hash: hashToken(raw), publicRef };
}
function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

interface InviteCaregiverBody {
  email: string;
  preset?: PresetKey;
  permissions?: string[];
  relationshipNote?: string;
}
interface InviteTherapistBody {
  email: string;
  source: "parent_invited" | "district";
  preset?: PresetKey;
  permissions?: string[];
  organizationId?: string;
  specialty?: string;
}
interface AcceptBody {
  /** Optional: the emailed single-use token. Absent ⇒ the session's verified
   * email must match the invitation (verified server-side). */
  token?: string;
}
interface UpdatePermissionsBody {
  permissions: string[];
  reason?: string;
}
interface StatusChangeBody {
  reason?: string;
}
interface CaseloadAssignBody {
  therapistUserId: string;
  learnerId: string;
  organizationId: string;
  schoolId?: string;
}

/**
 * Validate a permission set against the catalogue and the relationship's
 * `validFor` constraint. Returns either the cleaned list or a 400 error.
 */
function validatePermissions(
  raw: readonly string[] | undefined,
  relationship: RelationshipKind,
  fallback: () => string[],
): { ok: true; permissions: string[] } | { ok: false; error: string } {
  const list = raw && raw.length > 0 ? [...new Set(raw)] : fallback();
  for (const key of list) {
    const def = getLearnerPermission(key);
    if (!def) return { ok: false, error: `Unknown permission: ${key}` };
    if (!def.validFor.includes(relationship)) {
      return {
        ok: false,
        error: `Permission ${key} is not valid for ${relationship}`,
      };
    }
  }
  return { ok: true, permissions: list };
}

function presetExpands(preset: PresetKey | undefined): string[] {
  if (!preset) return [];
  return permissionsForPreset(preset);
}

async function findUserByEmail(
  db: ReturnType<typeof import("@aivo/db").createDb>,
  email: string,
): Promise<{ id: string } | null> {
  const rows = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
  return rows[0] ?? null;
}

/**
 * Insert an `access_grant_permissions` batch for a grant. Each row gets the
 * sensitive_category from the catalogue when the catalogue marks the
 * permission sensitive, so the resolver doesn't need to re-look-up.
 */
export async function setPermissionsOnGrant(
  tx: any,
  grantId: string,
  permissions: readonly string[],
  grantedBy: string,
): Promise<void> {
  await tx.delete(accessGrantPermissions).where(eq(accessGrantPermissions.grantId, grantId));
  if (permissions.length === 0) return;
  await tx.insert(accessGrantPermissions).values(
    permissions.map((key) => ({
      grantId,
      permissionKey: key,
      sensitiveCategory: getLearnerPermission(key)?.sensitive ?? null,
      grantedBy,
    })),
  );
}

export async function recordStatusChange(
  tx: any,
  tenantId: string,
  grantId: string,
  fromStatus: string | null,
  toStatus: string,
  actorUserId: string,
  reason: string | null,
): Promise<void> {
  await tx.insert(relationshipStatusHistory).values({
    tenantId,
    grantId,
    fromStatus: fromStatus ?? null,
    toStatus,
    actorUserId,
    reason: reason ?? null,
    // Stamped by the application, not the column's DEFAULT now():
    // `occurred_at` is a `timestamp` WITHOUT time zone, and a database
    // default stores the SESSION's local wall time, while an app-written
    // instant is stored — and read back — as UTC whatever the session's
    // TimeZone. comms-svc (C02) derives an immutable visibility cutoff from
    // the SUSPENDED transition here (the pause a revoked grant ended in),
    // so the stamp must be an instant, not a wall time.
    occurredAt: new Date(),
  });
}

/** The same truthful delivery vocabulary as every family-svc invitation
 *  (learner-team.ts `TeamInviteEmailDelivery`): sent | queued | pending |
 *  not_sent | failed. */
export type AccessInviteEmailDelivery = TeamInviteEmailDelivery;

/**
 * Dispatch an access-grant invitation email through the SAME fail-loud
 * comms-svc mechanism the learner-team invites use (durable email_outbox row,
 * `/api/comms/internal/team-invite`, accept deep link). Never throws — the
 * invitation row already committed; a delivery failure is surfaced to the
 * caller as `emailDelivery.status = "failed"` so the parent can resend.
 */
async function dispatchAccessInviteEmail(
  db: ReturnType<typeof import("@aivo/db").createDb>,
  app: FastifyInstance,
  args: {
    to: string;
    relationship: RelationshipKind;
    token: string;
    tenantId: string;
    learnerId: string;
    inviterName?: string;
  },
): Promise<AccessInviteEmailDelivery> {
  let learnerName = "their learner";
  try {
    const [lr] = await db
      .select({ name: learners.name })
      .from(learners)
      .where(eq(learners.id, args.learnerId))
      .limit(1);
    if (lr?.name) learnerName = lr.name.replace(/\s*\([^)]*\)\s*$/, "").trim() || learnerName;
  } catch {
    /* name is cosmetic — never block the email on it */
  }
  // The emailed role label must match the relationship being granted — a
  // guardian (co-parent) or teacher invitation must never read "therapist".
  const role =
    args.relationship === "caregiver"
      ? "caregiver"
      : args.relationship === "guardian"
        ? "co-parent"
        : args.relationship.includes("teacher")
          ? "teacher"
          : "therapist";
  try {
    return await sendTeamInviteEmail(db, app, {
      to: args.to,
      role,
      learnerName,
      inviterName: args.inviterName ?? "A parent",
      token: args.token,
      tenantId: args.tenantId,
      learnerId: args.learnerId,
    });
  } catch (err) {
    const reason =
      err instanceof TeamInviteEmailError
        ? err.message
        : err instanceof Error
          ? err.message
          : "email delivery failed";
    familyRouteLog.logger.error(
      { err: reason, toHash: emailLogHash(args.to), learnerId: args.learnerId },
      "access-invite email dispatch failed after invitation creation",
    );
    return { status: "failed", reason };
  }
}

/**
 * Rows one invitation listing returns. The two listings used to return every
 * invitation ever created for the recipient or the learner, in every status
 * and with no limit; the staging fixture learner's list had grown to 674 rows
 * and about 560 KB per read (Deploy — Staging #1266). Every screen that lists
 * invitations shows the open ones, so those always come first; the ended ones
 * follow, newest first, until the limit.
 *
 * A caller that needs ONE particular invitation must not search this window
 * for it: an older ended row falls outside it once the history is long. Each
 * listing therefore takes exact filters that are applied before the limit:
 * `?id=` on the recipient's listing (the invitation a link names), `?learnerId=`
 * on the recipient's listing (a legacy link's canonical twin, which shares only
 * its recipient and learner), and `?grantId=` on the learner's listing (the
 * invitation that produced a grant).
 */
export const INVITATION_LIST_LIMIT = 100;

/** Open invitations first, then the most recently created; `id` settles ties. */
const invitationListOrder = [
  sql`(${accessInvitations.status} = 'PENDING') desc`,
  desc(accessInvitations.createdAt),
  desc(accessInvitations.id),
];

/** Public wire shape for an invitation — never leaks the token hash. */
function sanitizeInvitation(row: AccessInvitation) {
  return {
    id: row.id,
    learnerId: row.learnerId,
    relationship: row.relationship,
    invitationSource: row.invitationSource,
    recipientEmail: row.recipientEmail ?? null,
    recipientPhone: row.recipientPhone ?? null,
    status: row.status,
    preset: row.preset ?? null,
    permissions: Array.isArray(row.permissions) ? (row.permissions as string[]) : [],
    expiresAt: row.expiresAt ?? null,
    publicRef: row.publicRef ?? null,
    invitedBy: row.invitedBy,
    createdAt: row.createdAt,
    // The grant an ACCEPTED invitation produced (null otherwise). Lets the
    // inviting parent — and the staging fixture controller acting as one —
    // bind an invitation to the exact grant it created, so lease hygiene can
    // revoke precisely that grant and never a neighbour's.
    grantId: row.grantId ?? null,
  };
}

/**
 * Why `acceptAccessInvitation` did NOT materialize a grant. Every variant is
 * a caller-renderable decision (409/410/404) — never a thrown 500.
 *
 *  - `not_pending`: the invitation was consumed (accepted / declined /
 *    cancelled / expired) between the caller's unlocked read and the locked
 *    claim — a replay, or a concurrent accept that lost the row lock.
 *  - `expired`: still PENDING but past `expiresAt` at claim time.
 *  - `not_found`: the row vanished.
 *  - `duplicate_grant`: `uniq_lag_active_relationship` already holds an active
 *    grant for (user, learner, relationship, source) — a second invitation for
 *    a relationship this user already has.
 */
export type AcceptAccessInvitationConflict =
  | { ok: false; reason: "not_pending"; status: string }
  | { ok: false; reason: "expired" }
  | { ok: false; reason: "not_found" }
  | { ok: false; reason: "duplicate_grant" }
  | { ok: false; reason: "parent_authorization_required" }
  /** Policy changed between issue and accept (e.g. plan downgrade): the
   *  entitlement no longer admits this relationship (RT-05/B5). */
  | {
      ok: false;
      reason: "seat_limit";
      entitlement: import("@aivo/billing-entitlements").CollaborationEntitlementResult;
    };

export type AcceptAccessInvitationResult =
  | { ok: true; grant: { id: string; status: string }; invitation: AccessInvitation }
  | AcceptAccessInvitationConflict;

/** Postgres `unique_violation`, whether postgres-js raises it directly or drizzle wraps it as `cause`. */
function isUniqueViolation(err: unknown): boolean {
  const direct = (err as { code?: unknown } | null)?.code;
  const nested = (err as { cause?: { code?: unknown } } | null)?.cause?.code;
  return String(direct) === "23505" || String(nested) === "23505";
}

/**
 * Materialize an ACCEPTED grant from a PENDING invitation for
 * `acceptingUserId`: inserts the `learner_access_grants` row + its permission
 * rows, records the status change, and consumes the invitation (single-use —
 * token hash cleared). The CALLER is responsible for verifying that
 * `acceptingUserId` is the legitimate invitee (token match or verified-email
 * match) BEFORE calling. Shared by the /api/access accept endpoint and the
 * collaboration accept-invite flow so both acceptance paths converge on the
 * same grant materialization.
 *
 * Atomicity: both callers check `status === "PENDING"` on an UNLOCKED read
 * before calling. Two concurrent accepts of one invitation (or an accept
 * racing a cancel / expiry sweep) each pass that check; without a claim
 * inside the transaction the second grant insert trips
 * `uniq_lag_active_relationship` and surfaces as an unhandled 23505 — a 500
 * for a request whose invitation was, in truth, already accepted. So the
 * invitation is re-read `FOR UPDATE` here and re-validated under the lock:
 * the loser blocks until the winner commits, then sees the consumed row and
 * returns a typed conflict its caller renders as 409/410. Exactly one
 * authorized PENDING invitation ⇒ exactly one grant.
 */
export async function acceptAccessInvitation(
  db: ReturnType<typeof import("@aivo/db").createDb>,
  invite: AccessInvitation,
  acceptingUserId: string,
): Promise<AcceptAccessInvitationResult> {
  const tenantId = invite.tenantId;
  const role = collaborationRoleForRelationship(invite.relationship) ?? "caregiver";
  const source: RelationshipSource =
    invite.invitationSource === "district" ? "district_roster" : "family_invitation";

  try {
    // RT-05: acceptance re-validates the per-learner entitlement under the
    // SAME advisory lock + tenant transaction the other team write paths use
    // (action "accept", excluding this invitation's own pending reservation —
    // accepting converts the reservation, it never needs a second seat). A
    // plan downgrade between issue and accept is therefore denied here, and
    // the grant insert + invitation consumption commit atomically with the
    // seat check.
    return await withSeatReservation(db, tenantId, invite.learnerId, role, async ({ tx }) => {
      // Claim: lock the invitation row so concurrent accepts serialize on it,
      // and decide from THIS (locked) copy, never the caller's stale snapshot.
      const [locked] = await tx
        .select()
        .from(accessInvitations)
        .where(eq(accessInvitations.id, invite.id))
        .for("update");
      if (!locked) return { ok: false as const, reason: "not_found" as const };
      if (locked.status !== "PENDING") {
        return { ok: false as const, reason: "not_pending" as const, status: locked.status };
      }
      const now = new Date();
      if (locked.expiresAt && locked.expiresAt < now) {
        return { ok: false as const, reason: "expired" as const };
      }

      const relationship = locked.relationship as RelationshipKind;
      const permissionKeys = Array.isArray(locked.permissions) ? (locked.permissions as string[]) : [];

      // J2.3: District-issued therapist / caseload invitations may be accepted by
      // an authenticated user belonging to the SAME tenant (cross-tenant invites
      // still fail closed).
      if (locked.invitationSource === "district" || locked.relationship === "district_therapist") {
        if (locked.tenantId !== tenantId) {
          return { ok: false as const, reason: "parent_authorization_required" as const };
        }
      }

      const [g] = await tx
        .insert(learnerAccessGrants)
        .values({
          tenantId,
          learnerId: locked.learnerId,
          grantedBy: locked.invitedBy,
          userId: acceptingUserId,
          relationship,
          invitationSource: locked.invitationSource,
          status: "ACCEPTED",
          preset: locked.preset ?? null,
          organizationId: null,
          schoolId: null,
          effectiveAt: now,
          expiresAt: null,
        })
        .returning();

      await setPermissionsOnGrant(tx, g.id, permissionKeys, locked.invitedBy);
      await recordStatusChange(tx, tenantId, g.id, "PENDING", "ACCEPTED", acceptingUserId, null);

      await tx
        .update(accessInvitations)
        .set({
          status: "ACCEPTED",
          acceptedAt: now,
          recipientUserId: acceptingUserId,
          // Single-use token: clear the hash so it cannot be replayed. Keep
          // the fingerprint of the token it was consumed with so the recipient
          // can still resolve THIS invitation's outcome from their link
          // (never consulted by acceptance — status is the gate).
          tokenHash: null,
          consumedTokenHash: locked.tokenHash ?? locked.consumedTokenHash ?? null,
          grantId: g.id,
          updatedAt: now,
        })
        .where(eq(accessInvitations.id, locked.id));

      // Durable readiness mirror (ADR 0014 D4): same tx as the grant + status
      // writes, so assessment-svc re-derives readiness for BOTH acceptance
      // paths (the /api/access endpoint and the collaboration accept flow).
      await mirrorRelationshipLifecycle(tx, {
        tenantId,
        learnerId: locked.learnerId,
        relationshipId: g.id,
        role: toLifecycleRole(relationship),
        userId: acceptingUserId,
        kind: "accepted",
      });

      return { ok: true as const, grant: g, invitation: locked };
    }, {
      source,
      action: "accept",
      excludeId: invite.id,
      // Accepting converts the invitee's reservation into their seat. Every
      // row that belongs to this person (the invitation's twin on a legacy
      // table, or the seat they already accepted there) IS that seat, so it
      // is not counted against them a second time.
      excludeIdentity: { userId: acceptingUserId, email: invite.recipientEmail ?? null },
      userId: acceptingUserId,
    });
  } catch (err) {
    // The transaction has rolled back (no grant, invitation untouched). An
    // active grant for this relationship already exists from another
    // invitation — a conflict for the caller to render, not a 500.
    if (isUniqueViolation(err)) return { ok: false, reason: "duplicate_grant" };
    if (err instanceof SeatLimitError) {
      return { ok: false, reason: "seat_limit", entitlement: err.entitlement };
    }
    throw err;
  }
}

export async function registerAccessGrantRoutes(app: FastifyInstance): Promise<void> {
  const db = (app as any).db as ReturnType<typeof import("@aivo/db").createDb>;

  // ──────────────────────────────────────────────────────────────────────
  // Parent issues an invitation
  // ──────────────────────────────────────────────────────────────────────
  app.post("/api/access/learner/:learnerId/invite/caregiver", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const { learnerId } = request.params as { learnerId: string };
    if (!isUuid(learnerId)) return reply.code(400).send({ error: "Invalid learnerId" });
    const isParent = await verifyParentOwnership(db, claims.tenantId, claims.sub, learnerId);
    if (!isParent) {
      return reply.code(403).send({ error: "Only the inviting parent may issue caregiver invitations", code: "parent_owner_required" });
    }
    const body = (request.body ?? {}) as InviteCaregiverBody;
    if (!body.email) return reply.code(400).send({ error: "Email is required" });
    const email = normalizeEmail(body.email);

    const seedPermissions = body.permissions?.length
      ? body.permissions
      : presetExpands(body.preset).length
        ? presetExpands(body.preset)
        : defaultPermissionsForRelationship("caregiver");
    const ok = validatePermissions(seedPermissions, "caregiver", () =>
      defaultPermissionsForRelationship("caregiver"),
    );
    if (!ok.ok) return reply.code(400).send({ error: ok.error });

    const tenantId = claims.tenantId;
    const existingUser = await findUserByEmail(db, email);
    const tok = newToken();
    const expiresAt = new Date(Date.now() + INVITE_TTL_HOURS * 3600 * 1000);

    // RT-05: a pending invitation RESERVES a caregiver seat under the same
    // advisory lock + per-learner entitlement policy as every other team
    // write path — this surface can no longer admit relationships the
    // learner's plan does not include.
    let invite: AccessInvitation;
    try {
      invite = await withSeatReservation(
        db,
        tenantId,
        learnerId,
        "caregiver",
        async ({ tx }) => {
          const [row] = await tx
            .insert(accessInvitations)
            .values({
              tenantId,
              learnerId,
              relationship: "caregiver",
              invitationSource: "parent_invited",
              invitedBy: claims.sub,
              recipientEmail: email,
              recipientUserId: existingUser?.id ?? null,
              preset: body.preset ?? null,
              permissions: ok.permissions,
              status: "PENDING",
              tokenHash: tok.hash,
              publicRef: tok.publicRef,
              expiresAt,
            })
            .returning();
          return row;
        },
        { source: "family_invitation", action: "invite", userId: claims.sub },
      );
    } catch (e) {
      if (e instanceof SeatLimitError) {
        return reply.code(409).send({
          error: "Caregiver limit reached for this learner's plan.",
          code: "policy.denied_seat_limit",
          ...toCollaborationLimitError(e.entitlement),
          entitlement: e.entitlement,
        });
      }
      throw e;
    }

    // Email the invitee the accept deep link (same fail-loud comms-svc path as
    // the learner-team invites). Without this the token only lived in the API
    // response the parent UI discarded — the invitation was un-acceptable.
    const emailDelivery = await dispatchAccessInviteEmail(db, app, {
      to: email,
      relationship: "caregiver",
      token: tok.raw,
      tenantId,
      learnerId,
      inviterName: claims.name,
    });

    await emitFamilyAudit({
      db,
      request,
      eventType: "ACCESS_INVITATION_CREATED",
      tenantId,
      learnerId,
      resourceId: invite.id,
      actor: { userId: claims.sub, role: claims.role },
      details: {
        relationship: "caregiver",
        recipientEmail: email,
        preset: body.preset ?? null,
        permissionCount: ok.permissions.length,
        existingUser: !!existingUser,
        emailDelivery,
      },
    });

    return reply.code(201).send({
      id: invite.id,
      publicRef: tok.publicRef,
      // Only present at creation — the raw token lives in the email, never in DB.
      token: tok.raw,
      status: invite.status,
      expiresAt,
      emailDelivery,
    });
  });

  app.post("/api/access/learner/:learnerId/invite/therapist", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const { learnerId } = request.params as { learnerId: string };
    if (!isUuid(learnerId)) return reply.code(400).send({ error: "Invalid learnerId" });
    const body = (request.body ?? {}) as InviteTherapistBody;
    if (!body.email) return reply.code(400).send({ error: "Email is required" });

    if (body.source === "district") {
      // This older client sends an address. The directory must resolve it to an
      // active staff identity at the student's school before access is provisioned.
      if (typeof body.email !== "string" || !body.email.trim()) {
        return reply.code(400).send({ error: "Staff email is required" });
      }
      const result = await provisionSchoolSupportByEmail(db, claims, learnerId, body.email);
      if (!result.ok) {
        return reply.code(result.status).send({
          error: "This school support assignment could not be authorized.",
          code: result.code,
        });
      }
      return reply.code(result.value.created ? 201 : 200).send({
        id: result.value.memberId,
        revision: result.value.revision,
        status: "ACCEPTED",
        source: "school_support",
      });
    }
    const source = "parent_invited" as const;
    const relationship: RelationshipKind = "parent_invited_therapist";
    if (!(await verifyParentOwnership(db, claims.tenantId, claims.sub, learnerId))) {
      return reply.code(403).send({
        error: "Parent authorization is required for this learner.",
        code: "parent_authorization_required",
      });
    }

    const email = normalizeEmail(body.email);
    const seed = body.permissions?.length
      ? body.permissions
      : presetExpands(body.preset).length
        ? presetExpands(body.preset)
        : defaultPermissionsForRelationship(relationship);
    const validated = validatePermissions(seed, relationship, () =>
      defaultPermissionsForRelationship(relationship),
    );
    if (!validated.ok) return reply.code(400).send({ error: validated.error });

    const existingUser = await findUserByEmail(db, email);
    const tok = newToken();
    const expiresAt = new Date(Date.now() + INVITE_TTL_HOURS * 3600 * 1000);

    // Preserve the seat policy on this legacy consumer invitation.
    let invite: AccessInvitation;
    try {
      invite = await withSeatReservation(
        db,
        claims.tenantId,
        learnerId,
        "therapist",
        async ({ tx }) => {
          const [row] = await tx
            .insert(accessInvitations)
            .values({
              tenantId: claims.tenantId,
              learnerId,
              relationship,
              invitationSource: source,
              invitedBy: claims.sub,
              recipientEmail: email,
              recipientUserId: existingUser?.id ?? null,
              preset: body.preset ?? null,
              permissions: validated.permissions,
              status: "PENDING",
              tokenHash: tok.hash,
              publicRef: tok.publicRef,
              expiresAt,
            })
            .returning();
          return row;
        },
        {
          source: "family_invitation",
          action: "invite",
          userId: claims.sub,
          excludeIdentity: { email, userId: existingUser?.id ?? null },
        },
      );
    } catch (e) {
      if (e instanceof SeatLimitError) {
        return reply.code(409).send({
          error: "Therapist limit reached for this learner's plan.",
          code: "policy.denied_seat_limit",
          ...toCollaborationLimitError(e.entitlement),
          entitlement: e.entitlement,
        });
      }
      throw e;
    }

    // Same fail-loud email dispatch as the caregiver invitation above.
    const emailDelivery = await dispatchAccessInviteEmail(db, app, {
      to: email,
      relationship,
      token: tok.raw,
      tenantId: claims.tenantId,
      learnerId,
      inviterName: claims.name,
    });

    await emitFamilyAudit({
      db,
      request,
      eventType: "ACCESS_INVITATION_CREATED",
      tenantId: claims.tenantId,
      learnerId,
      resourceId: invite.id,
      actor: { userId: claims.sub, role: claims.role },
      details: {
        relationship,
        invitationSource: source,
        recipientEmail: email,
        preset: body.preset ?? null,
        permissionCount: validated.permissions.length,
        existingUser: !!existingUser,
        emailDelivery,
      },
    });

    return reply.code(201).send({
      id: invite.id,
      publicRef: tok.publicRef,
      token: tok.raw,
      status: invite.status,
      expiresAt,
      emailDelivery,
    });
  });

  // ──────────────────────────────────────────────────────────────────────
  // List my invitations / list invitations for a learner I parent
  // ──────────────────────────────────────────────────────────────────────
  app.get("/api/access/invitations/me", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const query = (request.query as { status?: string; id?: string; learnerId?: string } | undefined) ?? {};
    const includeTerminal = query.status === "all";
    // `?id=` reads one invitation exactly and `?learnerId=` narrows to one
    // learner, both under the same recipient scope. A value that cannot be an
    // id matches nothing.
    if (query.id !== undefined && !isUuid(query.id)) return reply.send({ invitations: [] });
    if (query.learnerId !== undefined && !isUuid(query.learnerId)) return reply.send({ invitations: [] });
    // Match on the pre-resolved recipient user id AND on the signed-in email:
    // invitations issued before the invitee had an account carry only the
    // email, so a user-id-only match hid them from the invitee forever.
    const email = claims.email ? normalizeEmail(claims.email) : null;
    const recipientMatch = [
      ...(isUuid(claims.sub) ? [eq(accessInvitations.recipientUserId, claims.sub)] : []),
      ...(email ? [eq(accessInvitations.recipientEmail, email)] : []),
    ];
    if (recipientMatch.length === 0) return reply.send({ invitations: [] });
    const rows = await db
      .select()
      .from(accessInvitations)
      .where(
        and(
          ...(includeTerminal ? [] : [eq(accessInvitations.status, "PENDING")]),
          ...(query.id ? [eq(accessInvitations.id, query.id)] : []),
          ...(query.learnerId ? [eq(accessInvitations.learnerId, query.learnerId)] : []),
          recipientMatch.length === 1 ? recipientMatch[0] : or(...recipientMatch),
          // Fail-closed: an email-matched invitation that was pre-bound to a
          // DIFFERENT account is not this caller's to see. In the query, not
          // after it, so such rows never use up the limit.
          isUuid(claims.sub)
            ? or(isNull(accessInvitations.recipientUserId), eq(accessInvitations.recipientUserId, claims.sub))
            : isNull(accessInvitations.recipientUserId),
        ),
      )
      .orderBy(...invitationListOrder)
      .limit(INVITATION_LIST_LIMIT);
    return reply.send({ invitations: rows.map(sanitizeInvitation) });
  });

  app.get("/api/access/learner/:learnerId/invitations", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const { learnerId } = request.params as { learnerId: string };
    if (!isUuid(learnerId)) return reply.code(400).send({ error: "Invalid learnerId" });
    const isParent = await verifyParentOwnership(db, claims.tenantId, claims.sub, learnerId);
    if (!isParent) return reply.code(403).send({ error: "Forbidden", code: "parent_owner_required" });
    // `?grantId=` reads the invitation that produced one grant, exactly. A
    // value that cannot be a grant id matches nothing.
    const { grantId } = (request.query as { grantId?: string } | undefined) ?? {};
    if (grantId !== undefined && !isUuid(grantId)) return reply.send({ invitations: [] });
    const rows = await db
      .select()
      .from(accessInvitations)
      .where(
        grantId
          ? and(eq(accessInvitations.learnerId, learnerId), eq(accessInvitations.grantId, grantId))
          : eq(accessInvitations.learnerId, learnerId),
      )
      .orderBy(...invitationListOrder)
      .limit(INVITATION_LIST_LIMIT);
    return reply.send({ invitations: rows.map(sanitizeInvitation) });
  });

  // ──────────────────────────────────────────────────────────────────────
  // Resolve the EXACT invitation an emailed link names — recipient-scoped
  // ──────────────────────────────────────────────────────────────────────
  //
  // The accept-invite page needs to know WHICH invitation a token addresses
  // and what state it is in, including after consumption: a recipient whose
  // 201 was lost must see "you're on the team" without accepting again, and
  // a recipient of a revoked link must see the revoked state. The live token
  // resolves by `token_hash`; a consumed one by `consumed_token_hash`
  // (recorded when the hash was cleared — never a raw token, never an
  // acceptance path). Authorization is the invitation's recipient ONLY: a
  // pre-bound or accepting account by id, else the signed-in email must be
  // the invited address. Anyone else gets the same 404 an unknown token gets,
  // so no status leaks to strangers or other recipients. The token travels in
  // the body (like /accept), never in a URL that proxies would log.
  app.post("/api/access/invitations/resolve", { schema: resolveAccessInvitationSchema }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const body = (request.body ?? {}) as { token?: unknown };
    const rawToken = typeof body.token === "string" ? body.token.trim() : "";
    if (!rawToken || rawToken.length > 512) {
      return reply.code(400).send({ error: "token required", code: "policy.denied_invalid_token" });
    }
    const tokenHash = hashToken(rawToken);
    const [row] = await db
      .select()
      .from(accessInvitations)
      .where(or(eq(accessInvitations.tokenHash, tokenHash), eq(accessInvitations.consumedTokenHash, tokenHash)))
      .limit(1);
    const notFound = () => reply.code(404).send({ error: "Invitation not found" });
    if (!row) return notFound();

    const email = claims.email ? normalizeEmail(claims.email) : null;
    const boundToCaller = !!row.recipientUserId && row.recipientUserId === claims.sub;
    const boundToOther = !!row.recipientUserId && row.recipientUserId !== claims.sub;
    const emailMatches = !!email && !!row.recipientEmail && normalizeEmail(row.recipientEmail) === email;
    if (!boundToCaller && (boundToOther || !emailMatches)) return notFound();

    let grant: { id: string; status: string; relationship: string; learnerId: string } | null = null;
    if (row.grantId) {
      const [g] = await db
        .select({
          id: learnerAccessGrants.id,
          status: learnerAccessGrants.status,
          relationship: learnerAccessGrants.relationship,
          learnerId: learnerAccessGrants.learnerId,
        })
        .from(learnerAccessGrants)
        .where(eq(learnerAccessGrants.id, row.grantId))
        .limit(1);
      grant = g ?? null;
    }
    return reply.send({
      invitation: {
        ...sanitizeInvitation(row),
        acceptedAt: row.acceptedAt ?? null,
        // Which credential matched: the live hash (still PENDING / claimable)
        // or the consumed fingerprint (terminal). Never the hash itself.
        matchedBy: row.tokenHash === tokenHash ? "token" : "consumed_token",
      },
      grant,
    });
  });

  // ──────────────────────────────────────────────────────────────────────
  // Accept / decline an invitation
  // ──────────────────────────────────────────────────────────────────────
  app.post("/api/access/invitations/:id/accept", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const { id } = request.params as { id: string };
    if (!isUuid(id)) return reply.code(400).send({ error: "Invalid id" });
    const body = (request.body ?? {}) as AcceptBody;
    const rawToken = typeof body.token === "string" && body.token ? body.token : null;

    const [invite] = await db
      .select()
      .from(accessInvitations)
      .where(eq(accessInvitations.id, id))
      .limit(1);
    if (!invite) return reply.code(404).send({ error: "Invitation not found" });
    if (invite.status !== "PENDING") {
      // Fast path for a replay of an already-consumed invitation. This read is
      // UNLOCKED, so it is a courtesy only: the authoritative decision is the
      // locked re-validation inside acceptAccessInvitation below.
      return reply.code(409).send({
        error: `Invitation already ${invite.status.toLowerCase()}`,
        code: "policy.denied_already_consumed",
      });
    }
    if (invite.expiresAt && invite.expiresAt < new Date()) {
      // Status write + durable readiness mirror in ONE tx (ADR 0014 D4).
      await db.transaction(async (tx) => {
        await tx
          .update(accessInvitations)
          .set({ status: "EXPIRED", updatedAt: new Date() })
          .where(eq(accessInvitations.id, id));
        await mirrorRelationshipLifecycle(tx, {
          tenantId: invite.tenantId,
          learnerId: invite.learnerId,
          relationshipId: invite.id,
          role: toLifecycleRole(invite.relationship),
          userId: invite.recipientUserId,
          kind: "expired",
          reason: "invite_expired",
        });
      });
      return reply.code(410).send({ error: "Invitation expired", code: "policy.denied_status_expired" });
    }
    // Verified-invitation door. A tenant whose sign-in door is `clerk` has
    // retired password sign-in, so a grant on one of its learners needs a
    // session that came through the verified sign-in. `dual` and `legacy`
    // tenants are untouched. This sits after the dead-invitation answers
    // above so a replay or an expired link reads the same to every session.
    const [inviteTenant] = await db
      .select({ authProvider: tenants.authProvider })
      .from(tenants)
      .where(eq(tenants.id, invite.tenantId))
      .limit(1);
    if (requiresVerifiedInvitation(inviteTenant?.authProvider, claims.amr)) {
      return reply.code(403).send({
        error: "Sign in with your verified account to accept this invitation.",
        code: VERIFIED_INVITATION_REQUIRED_CODE,
      });
    }
    // If the invite was matched to a specific user id at create time, the
    // accepter must be that user regardless of how they authorize.
    if (invite.recipientUserId && invite.recipientUserId !== claims.sub) {
      return reply.code(403).send({ error: "Invitation belongs to a different account" });
    }

    if (rawToken) {
      // Token path (email deep link): the single-use secret proves the caller
      // controls the invited inbox.
      if (!invite.tokenHash || invite.tokenHash !== hashToken(rawToken)) {
        return reply.code(400).send({ error: "Invalid invitation token", code: "policy.denied_invalid_token" });
      }
      if (
        !invite.recipientUserId &&
        claims.email &&
        invite.recipientEmail &&
        normalizeEmail(claims.email) !== normalizeEmail(invite.recipientEmail)
      ) {
        return reply.code(403).send({ error: "Invitation belongs to a different email" });
      }
    } else {
      // Token-less accept (RT-04): without the emailed secret, ONLY a caller
      // whose CURRENT, server-verified email is the invited address may
      // accept. Pre-binding by user id at creation time is an identity hint,
      // never verification — an invitation matched to an account by email
      // before that address was verified must not become a grant on the
      // strength of the match alone, and an account whose email changed
      // after pre-binding no longer controls the invited inbox.
      const [accepter] = await db
        .select({ email: users.email, emailVerified: users.emailVerified })
        .from(users)
        .where(eq(users.id, claims.sub))
        .limit(1);
      const currentEmail = accepter?.email ? normalizeEmail(accepter.email) : null;
      const emailMatches =
        !!currentEmail &&
        !!invite.recipientEmail &&
        currentEmail === normalizeEmail(invite.recipientEmail);
      if (!emailMatches) {
        return reply.code(403).send({
          error: "Invitation belongs to a different email",
          code: "policy.denied_recipient_mismatch",
        });
      }
      if (!accepter?.emailVerified) {
        return reply.code(403).send({
          error: "Verify your email address before accepting invitations.",
          code: "policy.denied_email_unverified",
        });
      }
    }

    const tenantId = invite.tenantId;

    const result = await acceptAccessInvitation(db, invite, claims.sub);
    if (!result.ok) {
      // The locked claim inside the transaction disagreed with the unlocked
      // read above: a replay, a concurrent accept, or a cancel/expiry that
      // landed in between. Documented outcomes — 409 on a consumed
      // invitation, 410 on expiry — never a uniqueness 500.
      switch (result.reason) {
        case "parent_authorization_required":
          return reply.code(403).send({
            error: "A verified parent must authorize this profile invitation.",
            code: "parent_authorization_required",
          });
        case "expired":
          return reply
            .code(410)
            .send({ error: "Invitation expired", code: "policy.denied_status_expired" });
        case "not_found":
          return reply.code(404).send({ error: "Invitation not found" });
        case "duplicate_grant":
          return reply.code(409).send({
            error: "An active grant for this relationship already exists",
            code: "policy.denied_duplicate_grant",
          });
        case "seat_limit":
          // The plan changed between issue and accept: the invitation stays
          // PENDING (nothing was consumed) but acceptance is denied until
          // capacity exists again (RT-05).
          return reply.code(409).send({
            error: "This learner's plan no longer has capacity for this relationship",
            code: "policy.denied_seat_limit",
            ...toCollaborationLimitError(result.entitlement),
          });
        case "not_pending":
        default:
          return reply.code(409).send({
            error: `Invitation already ${result.status.toLowerCase()}`,
            code: "policy.denied_already_consumed",
          });
      }
    }
    // Decide from the row the transaction actually consumed, not the snapshot.
    const { grant, invitation: consumed } = result;
    const relationship = consumed.relationship as RelationshipKind;
    const permissionKeys = Array.isArray(consumed.permissions) ? (consumed.permissions as string[]) : [];

    // The grant is COMMITTED from here on. Audit emission is best-effort by
    // contract (emitFamilyAudit never throws), but nothing after the commit
    // may turn a durable acceptance into an error response: the client would
    // retry and read 409, and the parent UI would show a grant the accepter
    // was told failed. Log with the grant id so a missed audit is recoverable.
    try {
      await emitFamilyAudit({
        db,
        request,
        eventType: "ACCESS_INVITATION_ACCEPTED",
        tenantId,
        learnerId: consumed.learnerId,
        resourceId: consumed.id,
        actor: { userId: claims.sub, role: claims.role },
        details: { grantId: grant.id, relationship },
      });
      await emitFamilyAudit({
        db,
        request,
        eventType: "ACCESS_GRANT_CREATED",
        tenantId,
        learnerId: consumed.learnerId,
        resourceId: grant.id,
        actor: { userId: claims.sub, role: claims.role },
        details: { relationship, invitationSource: consumed.invitationSource, permissionCount: permissionKeys.length },
      });
    } catch (err) {
      familyRouteLog.logger.error(
        { err, grantId: grant.id, invitationId: consumed.id },
        "access invitation accepted and committed, but post-commit audit emission failed",
      );
    }

    return reply.code(201).send({ grantId: grant.id, status: grant.status, invitationId: consumed.id });
  });

  app.post("/api/access/invitations/:id/decline", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const { id } = request.params as { id: string };
    if (!isUuid(id)) return reply.code(400).send({ error: "Invalid id" });
    const [invite] = await db
      .select()
      .from(accessInvitations)
      .where(eq(accessInvitations.id, id))
      .limit(1);
    if (!invite) return reply.code(404).send({ error: "Invitation not found" });
    if (invite.status !== "PENDING") {
      return reply.code(409).send({ error: `Invitation already ${invite.status.toLowerCase()}` });
    }
    // Fail-closed: only the invitee (matched account or matching email) may
    // decline — previously an invitation with no pre-resolved user id could be
    // declined by ANY authenticated caller.
    const isInvitee =
      invite.recipientUserId === claims.sub ||
      (!!claims.email &&
        !!invite.recipientEmail &&
        normalizeEmail(claims.email) === normalizeEmail(invite.recipientEmail));
    if (!isInvitee) {
      return reply.code(403).send({ error: "Invitation belongs to a different account" });
    }
    // Status write + durable readiness mirror in ONE tx (ADR 0014 D4).
    await db.transaction(async (tx) => {
      await tx
        .update(accessInvitations)
        .set({
          status: "DECLINED",
          declinedAt: new Date(),
          tokenHash: null,
          consumedTokenHash: invite.tokenHash ?? invite.consumedTokenHash ?? null,
          updatedAt: new Date(),
        })
        .where(eq(accessInvitations.id, id));
      await mirrorRelationshipLifecycle(tx, {
        tenantId: invite.tenantId,
        learnerId: invite.learnerId,
        relationshipId: invite.id,
        role: toLifecycleRole(invite.relationship),
        userId: claims.sub,
        kind: "declined",
        reason: "invite_declined",
      });
    });
    await emitFamilyAudit({
      db,
      request,
      eventType: "ACCESS_INVITATION_DECLINED",
      tenantId: invite.tenantId,
      learnerId: invite.learnerId,
      resourceId: invite.id,
      actor: { userId: claims.sub, role: claims.role },
      details: { relationship: invite.relationship },
    });
    return reply.send({ ok: true });
  });

  app.post("/api/access/invitations/:id/resend", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const { id } = request.params as { id: string };
    if (!isUuid(id)) return reply.code(400).send({ error: "Invalid id" });
    const [invite] = await db
      .select()
      .from(accessInvitations)
      .where(eq(accessInvitations.id, id))
      .limit(1);
    if (!invite) return reply.code(404).send({ error: "Invitation not found" });
    if (invite.status !== "PENDING") {
      return reply.code(409).send({ error: `Cannot resend a ${invite.status.toLowerCase()} invitation` });
    }
    if (invite.invitedBy !== claims.sub) {
      return reply.code(403).send({ error: "Only the original inviter may resend" });
    }
    const tok = newToken();
    const expiresAt = new Date(Date.now() + INVITE_TTL_HOURS * 3600 * 1000);
    // PENDING can survive its expiry timestamp. Reclaim capacity under
    // the same lock as a new invite before rotating or sending the link.
    const role = collaborationRoleForRelationship(invite.relationship);
    if (!role) return reply.code(409).send({ error: "Unsupported invitation relationship" });
    try {
      const [rotated] = await withSeatReservation(
        db, invite.tenantId, invite.learnerId, role,
        ({ tx }) => tx
          .update(accessInvitations)
          .set({ tokenHash: tok.hash, publicRef: tok.publicRef, expiresAt, updatedAt: new Date() })
          .where(and(eq(accessInvitations.id, id), eq(accessInvitations.status, "PENDING")))
          .returning({ id: accessInvitations.id }),
        {
          source: normalizeRelationshipSource(invite.invitationSource),
          action: "invite",
          userId: claims.sub,
          excludeId: id,
          excludeIdentity: { userId: invite.recipientUserId, email: invite.recipientEmail },
        },
      );
      if (!rotated) return reply.code(409).send({ error: "Invitation is no longer pending" });
    } catch (e) {
      if (!(e instanceof SeatLimitError)) throw e;
      return reply.code(409).send({
        error: "Invitation limit reached for this learner's plan.",
        ...toCollaborationLimitError(e.entitlement),
        entitlement: e.entitlement,
      });
    }

    // Re-dispatch the invite email with the rotated token — a resend whose
    // email silently never goes out is exactly the gap being fixed.
    let emailDelivery: AccessInviteEmailDelivery = { status: "pending" };
    if (invite.recipientEmail) {
      emailDelivery = await dispatchAccessInviteEmail(db, app, {
        to: invite.recipientEmail,
        relationship: invite.relationship as RelationshipKind,
        token: tok.raw,
        tenantId: invite.tenantId,
        learnerId: invite.learnerId,
        inviterName: claims.name,
      });
    }

    await emitFamilyAudit({
      db,
      request,
      eventType: "ACCESS_INVITATION_RESENT",
      tenantId: invite.tenantId,
      learnerId: invite.learnerId,
      resourceId: invite.id,
      actor: { userId: claims.sub, role: claims.role },
      details: { relationship: invite.relationship, emailDelivery },
    });
    return reply.send({ id, token: tok.raw, publicRef: tok.publicRef, expiresAt, emailDelivery });
  });

  app.delete("/api/access/invitations/:id", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const { id } = request.params as { id: string };
    if (!isUuid(id)) return reply.code(400).send({ error: "Invalid id" });
    const [invite] = await db
      .select()
      .from(accessInvitations)
      .where(eq(accessInvitations.id, id))
      .limit(1);
    if (!invite) return reply.code(404).send({ error: "Invitation not found" });
    if (invite.invitedBy !== claims.sub) {
      return reply.code(403).send({ error: "Only the original inviter may cancel" });
    }
    if (invite.status !== "PENDING") {
      return reply.code(409).send({ error: `Cannot cancel a ${invite.status.toLowerCase()} invitation` });
    }
    await db
      .update(accessInvitations)
      .set({
        status: "CANCELLED",
        cancelledAt: new Date(),
        tokenHash: null,
        // The revoked link stays recognisable to its recipient (revoked
        // state, no acceptance) — see consumedTokenHash on the schema.
        consumedTokenHash: invite.tokenHash ?? invite.consumedTokenHash ?? null,
        updatedAt: new Date(),
      })
      .where(eq(accessInvitations.id, id));
    await emitFamilyAudit({
      db,
      request,
      eventType: "ACCESS_INVITATION_CANCELLED",
      tenantId: invite.tenantId,
      learnerId: invite.learnerId,
      resourceId: invite.id,
      actor: { userId: claims.sub, role: claims.role },
      details: { relationship: invite.relationship },
    });
    return reply.send({ ok: true });
  });

  // ──────────────────────────────────────────────────────────────────────
  // Grant lifecycle (managed by the granting parent or district admin)
  // ──────────────────────────────────────────────────────────────────────
  app.get("/api/access/learner/:learnerId/grants", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const { learnerId } = request.params as { learnerId: string };
    if (!isUuid(learnerId)) return reply.code(400).send({ error: "Invalid learnerId" });
    const isParent = await verifyParentOwnership(db, claims.tenantId, claims.sub, learnerId);
    if (!isParent) return reply.code(403).send({ error: "Forbidden", code: "parent_owner_required" });

    return runScoped(db, claims, async (tx) => {
      const rows = await tx
        .select()
        .from(learnerAccessGrants)
        .where(eq(learnerAccessGrants.learnerId, learnerId));
      const ids = rows.map((r) => r.id);
      const perms = ids.length
        ? await tx
            .select()
            .from(accessGrantPermissions)
            .where(inArray(accessGrantPermissions.grantId, ids))
        : [];
      const byGrant = new Map<string, string[]>();
      for (const id of ids) byGrant.set(id, []);
      for (const p of perms) byGrant.get(p.grantId)!.push(p.permissionKey);
      return reply.send({
        grants: rows.map((r) => ({ ...r, permissions: byGrant.get(r.id) ?? [] })),
      });
    });
  });

  app.patch("/api/access/grants/:id/permissions", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const { id } = request.params as { id: string };
    if (!isUuid(id)) return reply.code(400).send({ error: "Invalid id" });
    const [grant] = await db
      .select()
      .from(learnerAccessGrants)
      .where(eq(learnerAccessGrants.id, id))
      .limit(1);
    if (!grant) return reply.code(404).send({ error: "Grant not found" });
    // Past issuance is not evidence of current parent authority for this child.
    if (grant.tenantId !== claims.tenantId ||
        !(await verifyParentOwnership(db, claims.tenantId, claims.sub, grant.learnerId))) {
      return reply.code(403).send({ error: "Parent authorization is required to change permissions" });
    }
    const body = (request.body ?? {}) as UpdatePermissionsBody;
    const validated = validatePermissions(body.permissions, grant.relationship as RelationshipKind, () => []);
    if (!validated.ok) return reply.code(400).send({ error: validated.error });

    await withTenantContext(db, grant.tenantId, async (tx) => {
      await setPermissionsOnGrant(tx, id, validated.permissions, claims.sub);
      await tx
        .update(learnerAccessGrants)
        .set({ updatedAt: new Date() })
        .where(eq(learnerAccessGrants.id, id));
      await recordStatusChange(
        tx,
        grant.tenantId,
        id,
        grant.status,
        grant.status,
        claims.sub,
        body.reason ?? "permissions updated",
      );
    });

    await emitFamilyAudit({
      db,
      request,
      eventType: "ACCESS_GRANT_PERMISSIONS_UPDATED",
      tenantId: grant.tenantId,
      learnerId: grant.learnerId,
      resourceId: id,
      actor: { userId: claims.sub, role: claims.role },
      details: { added: validated.permissions, reason: body.reason ?? null },
    });
    return reply.send({ ok: true, grantId: id, permissions: validated.permissions });
  });

  /**
   * Propagate a canonical grant transition onto the matching legacy
   * collaboration rows (learner_caregivers / learner_therapists /
   * learner_teachers) in the SAME transaction, so readers that still query
   * the legacy tables directly converge with the canonical decision (B11).
   * The policy resolver additionally tombstones ended canonical
   * relationships, so this is defense-in-depth, not the only guard.
   *
   * Source matters: a parent-invited grant only touches parent-invited
   * legacy rows and a district grant only district/school rows — a separate
   * legitimate district teaching/therapy authority is never revoked by a
   * parent transition (and vice versa).
   */
  async function reconcileLegacyLinks(
    tx: any,
    grant: { userId: string; learnerId: string; relationship: string },
    kind: "suspend" | "restore" | "revoke",
  ) {
    const districtSources = [...ORGANIZATION_TEAM_LINK_SOURCES];
    const targets: Array<{ table: any; userCol: any; sourceCol: any; wantDistrict: boolean | null }> = [];
    if (grant.relationship === "caregiver") {
      // Policy maps every learner_caregivers row to the `caregiver`
      // relationship regardless of source.
      targets.push({
        table: learnerCaregivers,
        userCol: learnerCaregivers.caregiverUserId,
        sourceCol: learnerCaregivers.source,
        wantDistrict: null,
      });
    } else if (
      grant.relationship === "parent_invited_therapist" ||
      grant.relationship === "district_therapist"
    ) {
      targets.push({
        table: learnerTherapists,
        userCol: learnerTherapists.therapistUserId,
        sourceCol: learnerTherapists.source,
        wantDistrict: grant.relationship === "district_therapist",
      });
    } else if (
      grant.relationship === "parent_invited_teacher" ||
      grant.relationship === "district_teacher"
    ) {
      targets.push({
        table: learnerTeachers,
        userCol: learnerTeachers.teacherUserId,
        sourceCol: learnerTeachers.source,
        wantDistrict: grant.relationship === "district_teacher",
      });
    }
    const now = new Date();
    for (const t of targets) {
      const sourceCond =
        t.wantDistrict === null
          ? []
          : t.wantDistrict
            ? [inArray(t.sourceCol, districtSources)]
            : [notInArray(t.sourceCol, districtSources)];
      const priorStatuses =
        kind === "restore" ? ["SUSPENDED"] : kind === "suspend"
          ? ["ACCEPTED", "ACTIVE"]
          : ["PENDING", "ACCEPTED", "ACTIVE", "SUSPENDED"];
      const set =
        kind === "revoke"
          ? { status: "REVOKED", revokedAt: now, updatedAt: now }
          : kind === "suspend"
            ? { status: "SUSPENDED", suspendedAt: now, updatedAt: now }
            : { status: "ACCEPTED", suspendedAt: null, updatedAt: now };
      await tx
        .update(t.table)
        .set(set)
        .where(
          and(
            eq(t.table.learnerId, grant.learnerId),
            eq(t.userCol, grant.userId),
            inArray(t.table.status, priorStatuses),
            ...sourceCond,
          ),
        );
    }
  }

  async function transitionGrant(
    request: any,
    reply: any,
    id: string,
    newStatus: "SUSPENDED" | "ACCEPTED" | "REVOKED",
    revocationKind: "suspend" | "restore" | "revoke",
    auditEvent:
      | "ACCESS_GRANT_SUSPENDED"
      | "ACCESS_GRANT_RESTORED"
      | "ACCESS_GRANT_REVOKED",
    expectedPrior: string[],
  ) {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const [grant] = await db
      .select()
      .from(learnerAccessGrants)
      .where(eq(learnerAccessGrants.id, id))
      .limit(1);
    if (!grant) {
      reply.code(404).send({ error: "Grant not found" });
      return;
    }
    if (grant.tenantId !== claims.tenantId ||
        !(await verifyParentOwnership(db, claims.tenantId, claims.sub, grant.learnerId))) {
      reply.code(403).send({ error: "Parent authorization is required to change status" });
      return;
    }
    if (!expectedPrior.includes(grant.status)) {
      reply.code(409).send({ error: `Cannot ${revocationKind} a grant in state ${grant.status}` });
      return;
    }
    const body = (request.body ?? {}) as StatusChangeBody;
    await withTenantContext(db, grant.tenantId, async (tx) => {
      await tx
        .update(learnerAccessGrants)
        .set({
          status: newStatus,
          statusReason: body.reason ?? null,
          suspendedAt: newStatus === "SUSPENDED" ? new Date() : null,
          revokedAt: newStatus === "REVOKED" ? new Date() : null,
          revokedBy: newStatus === "REVOKED" ? claims.sub : null,
          updatedAt: new Date(),
        })
        .where(eq(learnerAccessGrants.id, id));
      await recordStatusChange(
        tx,
        grant.tenantId,
        id,
        grant.status,
        newStatus,
        claims.sub,
        body.reason ?? null,
      );
      await tx.insert(accessRevocations).values({
        tenantId: grant.tenantId,
        grantId: id,
        kind: revocationKind,
        actorUserId: claims.sub,
        reason: body.reason ?? null,
      });
      // B11: converge the legacy collaboration rows with the canonical
      // decision inside the same transaction.
      await reconcileLegacyLinks(
        tx,
        { userId: grant.userId, learnerId: grant.learnerId, relationship: grant.relationship },
        revocationKind,
      );
      // Durable readiness mirror (ADR 0014 D4) — same tx as the status write.
      await mirrorRelationshipLifecycle(tx, {
        tenantId: grant.tenantId,
        learnerId: grant.learnerId,
        relationshipId: id,
        role: toLifecycleRole(grant.relationship),
        userId: grant.userId,
        kind:
          revocationKind === "suspend"
            ? "suspended"
            : revocationKind === "restore"
              ? "reactivated"
              : "revoked",
        reason: body.reason ?? `grant_${revocationKind}`,
      });
    });
    await emitFamilyAudit({
      db,
      request,
      eventType: auditEvent,
      tenantId: grant.tenantId,
      learnerId: grant.learnerId,
      resourceId: id,
      actor: { userId: claims.sub, role: claims.role },
      details: { reason: body.reason ?? null },
    });
    reply.send({ ok: true });
  }

  app.post("/api/access/grants/:id/suspend", async (request, reply) => {
    const { id } = request.params as { id: string };
    if (!isUuid(id)) return reply.code(400).send({ error: "Invalid id" });
    await transitionGrant(
      request,
      reply,
      id,
      "SUSPENDED",
      "suspend",
      "ACCESS_GRANT_SUSPENDED",
      ["ACCEPTED"],
    );
  });
  app.post("/api/access/grants/:id/restore", async (request, reply) => {
    const { id } = request.params as { id: string };
    if (!isUuid(id)) return reply.code(400).send({ error: "Invalid id" });
    await transitionGrant(
      request,
      reply,
      id,
      "ACCEPTED",
      "restore",
      "ACCESS_GRANT_RESTORED",
      ["SUSPENDED"],
    );
  });
  app.post("/api/access/grants/:id/revoke", async (request, reply) => {
    const { id } = request.params as { id: string };
    if (!isUuid(id)) return reply.code(400).send({ error: "Invalid id" });
    await transitionGrant(
      request,
      reply,
      id,
      "REVOKED",
      "revoke",
      "ACCESS_GRANT_REVOKED",
      ["ACCEPTED", "SUSPENDED", "PENDING"],
    );
  });

  // ──────────────────────────────────────────────────────────────────────
  // Effective permissions, accessible-learners, status history
  // ──────────────────────────────────────────────────────────────────────
  app.get("/api/access/learner/:learnerId/effective", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const { learnerId } = request.params as { learnerId: string };
    if (!isUuid(learnerId)) return reply.code(400).send({ error: "Invalid learnerId" });
    const result = await resolveEffectivePermissions(db, claims, learnerId);
    return reply.send(result);
  });

  app.get("/api/access/learners", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const list = await listAccessibleLearners(db, claims);
    // D04: grants that ENDED for this caller in the last 30 days ride beside
    // the list so a revoked caregiver sees AccessEndedGate, never the generic
    // "no learners yet" empty state. Caller-scoped only (userId = claims.sub,
    // tenant-scoped); ids + timestamps/reason only, no learner data.
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const endedRows = await db
      .select({
        learnerId: learnerAccessGrants.learnerId,
        status: learnerAccessGrants.status,
        revokedAt: learnerAccessGrants.revokedAt,
        expiresAt: learnerAccessGrants.expiresAt,
        updatedAt: learnerAccessGrants.updatedAt,
      })
      .from(learnerAccessGrants)
      .where(
        and(
          eq(learnerAccessGrants.tenantId, claims.tenantId),
          eq(learnerAccessGrants.userId, claims.sub),
          inArray(learnerAccessGrants.status, ["REVOKED", "EXPIRED"]),
        ),
      );
    const endedGrants = endedRows
      .map((r: { learnerId: string; status: string; revokedAt: Date | null; expiresAt: Date | null; updatedAt: Date }) => {
        const endedAt = r.status === "REVOKED" ? (r.revokedAt ?? r.updatedAt) : (r.expiresAt ?? r.updatedAt);
        return { learnerId: r.learnerId, endedAt, reason: r.status === "REVOKED" ? "revoked" : "expired" };
      })
      .filter((r: { endedAt: Date | null }) => r.endedAt != null && r.endedAt >= thirtyDaysAgo)
      .map((r: { learnerId: string; endedAt: Date | null; reason: string }) => ({
        learnerId: r.learnerId,
        endedAt: r.endedAt!.toISOString(),
        reason: r.reason,
      }));
    return reply.send({ learners: list, endedGrants });
  });

  app.get("/api/access/grants/:id/history", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const { id } = request.params as { id: string };
    if (!isUuid(id)) return reply.code(400).send({ error: "Invalid id" });
    const [grant] = await db
      .select()
      .from(learnerAccessGrants)
      .where(eq(learnerAccessGrants.id, id))
      .limit(1);
    if (!grant) return reply.code(404).send({ error: "Grant not found" });
    // Either the granter (parent) or the receiving user can view the history.
    if (grant.grantedBy !== claims.sub && grant.userId !== claims.sub) {
      return reply.code(403).send({ error: "Forbidden" });
    }
    const rows = await db
      .select()
      .from(relationshipStatusHistory)
      .where(eq(relationshipStatusHistory.grantId, id))
      .orderBy(relationshipStatusHistory.occurredAt);
    return reply.send({ history: rows });
  });

  // ──────────────────────────────────────────────────────────────────────
  // District caseload assignment
  // ──────────────────────────────────────────────────────────────────────
  app.post("/api/access/caseload", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    if (
      claims.role !== "district_admin" &&
      claims.role !== "school_admin" &&
      claims.role !== "sped_lead" &&
      claims.role !== "platform_admin"
    ) {
      return reply.code(403).send({ error: "Only district admins, school admins, or SPED leads may assign caseloads" });
    }
    const body = (request.body ?? {}) as CaseloadAssignBody;
    if (!isUuid(body.therapistUserId) || !isUuid(body.learnerId) || !isUuid(body.organizationId)) {
      return reply.code(400).send({ error: "therapistUserId, learnerId, organizationId required" });
    }
    // RT-06: organizational authority is validated server-side — the learner
    // must belong to the admin's own tenant, the claimed organization must BE
    // that tenant, and a school admin or SPED lead must hold an active assignment
    // to the learner's school. A role claim plus arbitrary ids never crosses a
    // district boundary.
    const [targetLearner] = await db
      .select({ id: learners.id, tenantId: learners.tenantId, schoolId: learners.schoolId })
      .from(learners)
      .where(eq(learners.id, body.learnerId))
      .limit(1);
    if (!targetLearner) return reply.code(404).send({ error: "Learner not found" });
    if (claims.role !== "platform_admin") {
      if (targetLearner.tenantId !== claims.tenantId) {
        return reply.code(404).send({ error: "Learner not found" });
      }
      if (body.organizationId !== claims.tenantId) {
        return reply.code(403).send({
          error: "organizationId must be your own organization",
          code: "scope.organization_mismatch",
        });
      }
      if (claims.role === "school_admin" || claims.role === "sped_lead") {
        const { hasSchoolAssignment } = await import("@aivo/db");
        const assigned =
          !!targetLearner.schoolId &&
          (await hasSchoolAssignment(db, claims.sub, claims.tenantId, targetLearner.schoolId, [
            "SCHOOL_ADMIN",
            "SPED_LEAD",
            "school_admin",
            "sped_lead",
          ]));
        if (!assigned) {
          return reply.code(403).send({
            error: "This learner is outside your assigned school scope",
            code: "scope.school_not_assigned",
          });
        }
      }
    }
    const [row] = await db
      .insert(caseloadAssignments)
      .values({
        tenantId: claims.tenantId,
        therapistUserId: body.therapistUserId,
        learnerId: body.learnerId,
        organizationId: body.organizationId,
        schoolId: body.schoolId ?? null,
        status: "active",
        assignedBy: claims.sub,
      })
      .returning();
    await emitFamilyAudit({
      db,
      request,
      eventType: "CASELOAD_ASSIGNED",
      tenantId: claims.tenantId,
      learnerId: body.learnerId,
      resourceId: row.id,
      actor: { userId: claims.sub, role: claims.role },
      details: { therapistUserId: body.therapistUserId, organizationId: body.organizationId },
    });
    return reply.code(201).send(row);
  });

  app.delete("/api/access/caseload/:id", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    if (claims.role !== "district_admin" && claims.role !== "school_admin" && claims.role !== "platform_admin") {
      return reply.code(403).send({ error: "Only district admins may remove caseloads" });
    }
    const { id } = request.params as { id: string };
    if (!isUuid(id)) return reply.code(400).send({ error: "Invalid id" });
    const [existing] = await db
      .select()
      .from(caseloadAssignments)
      .where(eq(caseloadAssignments.id, id))
      .limit(1);
    if (!existing) return reply.code(404).send({ error: "Caseload not found" });
    await db
      .update(caseloadAssignments)
      .set({ status: "ended", endedAt: new Date(), updatedAt: new Date() })
      .where(eq(caseloadAssignments.id, id));
    await emitFamilyAudit({
      db,
      request,
      eventType: "CASELOAD_REMOVED",
      tenantId: existing.tenantId,
      learnerId: existing.learnerId,
      resourceId: id,
      actor: { userId: claims.sub, role: claims.role },
      details: { therapistUserId: existing.therapistUserId },
    });
    return reply.send({ ok: true });
  });

  // Rebalance: atomically move ONE learner from one therapist's active
  // caseload to another's (Round 2 of the customer-admin redesign). The
  // partial-unique index `uniq_caseload_active` (one ACTIVE row per
  // therapist × learner × org) makes end-then-insert the only legal shape;
  // doing both in one transaction means a crash can never leave the learner
  // assigned to nobody or to two therapists. A reason is REQUIRED — it is
  // the audit trail's answer to "why did this caseload change".
  app.post("/api/access/caseload/:id/reassign", { schema: reassignCaseloadSchema }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    if (claims.role !== "district_admin" && claims.role !== "school_admin" && claims.role !== "platform_admin") {
      return reply.code(403).send({ error: "Only district admins may reassign caseloads" });
    }
    const { id } = request.params as { id: string };
    const body = (request.body ?? {}) as { toTherapistUserId?: string; reason?: string };
    const reason = typeof body.reason === "string" ? body.reason.trim().slice(0, 500) : "";
    if (!isUuid(id) || !isUuid(body.toTherapistUserId ?? "")) {
      return reply.code(400).send({ error: "id and toTherapistUserId required" });
    }
    if (reason.length < 3) {
      return reply.code(400).send({ error: "reason required" });
    }
    const [existing] = await db
      .select()
      .from(caseloadAssignments)
      .where(eq(caseloadAssignments.id, id))
      .limit(1);
    if (!existing || existing.tenantId !== claims.tenantId) {
      // Cross-tenant rows are indistinguishable from missing ones.
      return reply.code(404).send({ error: "Caseload not found" });
    }
    if (existing.status !== "active") {
      return reply.code(409).send({ error: "assignment_not_active", status: existing.status });
    }
    if (existing.therapistUserId === body.toTherapistUserId) {
      return reply.code(409).send({ error: "same_therapist" });
    }
    // The target must be a REAL, active therapist of the SAME tenant —
    // an arbitrary uuid (or a teacher, or a deactivated account) must not
    // become a caseload holder (Round 3 hardening; the directory endpoint
    // the picker reads offers exactly this set).
    const [target] = await db
      .select({ id: users.id, role: users.role, tenantId: users.tenantId, deactivatedAt: users.deactivatedAt })
      .from(users)
      .where(eq(users.id, body.toTherapistUserId!))
      .limit(1);
    if (
      !target ||
      target.tenantId !== claims.tenantId ||
      target.role !== "THERAPIST" ||
      target.deactivatedAt !== null
    ) {
      return reply.code(422).send({ error: "target_not_an_active_therapist" });
    }
    let created: typeof caseloadAssignments.$inferSelect | undefined;
    try {
      await db.transaction(async (tx) => {
        await tx
          .update(caseloadAssignments)
          .set({ status: "ended", endedAt: new Date(), updatedAt: new Date() })
          .where(eq(caseloadAssignments.id, id));
        const [row] = await tx
          .insert(caseloadAssignments)
          .values({
            tenantId: existing.tenantId,
            therapistUserId: body.toTherapistUserId!,
            learnerId: existing.learnerId,
            organizationId: existing.organizationId,
            schoolId: existing.schoolId,
            status: "active",
            assignedBy: claims.sub,
          })
          .returning();
        created = row;
      });
    } catch (err: any) {
      // uniq_caseload_active: the target therapist already carries this
      // learner — the transaction rolled back, nothing changed. Drizzle
      // wraps the pg error, so the SQLSTATE may sit on `cause`.
      if (String(err?.code) === "23505" || String(err?.cause?.code) === "23505") {
        return reply.code(409).send({ error: "already_assigned_to_target" });
      }
      throw err;
    }
    await emitFamilyAudit({
      db,
      request,
      eventType: "CASELOAD_REASSIGNED",
      tenantId: existing.tenantId,
      learnerId: existing.learnerId,
      resourceId: created!.id,
      actor: { userId: claims.sub, role: claims.role },
      details: {
        fromTherapistUserId: existing.therapistUserId,
        toTherapistUserId: body.toTherapistUserId,
        endedAssignmentId: id,
        reason,
      },
    });
    return reply.code(201).send({ ended: id, assignment: created });
  });

  app.get("/api/access/caseload/me", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const rows = await db
      .select()
      .from(caseloadAssignments)
      .where(
        and(
          eq(caseloadAssignments.therapistUserId, claims.sub),
          eq(caseloadAssignments.status, "active"),
        ),
      );
    return reply.send({ caseload: rows });
  });

  // ──────────────────────────────────────────────────────────────────────
  // Catalogue and presets — used by the parent UI to render the chooser
  // ──────────────────────────────────────────────────────────────────────
  app.get("/api/access/catalogue", async (_request, reply) => {
    const { LEARNER_PERMISSIONS, PRESETS } = await import("@aivo/security");
    return reply.send({ permissions: LEARNER_PERMISSIONS, presets: PRESETS });
  });
}
