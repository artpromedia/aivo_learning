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
import { reassignCaseloadSchema } from "./schemas.js";
import { and, eq, inArray, notInArray, or } from "drizzle-orm";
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
} from "@aivo/security";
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
import { sendTeamInviteEmail, TeamInviteEmailError } from "./learner-team.js";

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
async function setPermissionsOnGrant(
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

async function recordStatusChange(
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

export interface AccessInviteEmailDelivery {
  status: "sent" | "pending" | "failed";
  reason?: string;
}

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
    app.log.error(
      { err: reason, to: args.to, learnerId: args.learnerId },
      "access-invite email dispatch failed after invitation creation",
    );
    return { status: "failed", reason };
  }
}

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
  };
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
 */
export async function acceptAccessInvitation(
  db: ReturnType<typeof import("@aivo/db").createDb>,
  invite: AccessInvitation,
  acceptingUserId: string,
): Promise<{ id: string; status: string }> {
  const relationship = invite.relationship as RelationshipKind;
  const permissionKeys = Array.isArray(invite.permissions) ? (invite.permissions as string[]) : [];
  const tenantId = invite.tenantId;

  return withTenantContext(db, tenantId, async (tx) => {
    const [g] = await tx
      .insert(learnerAccessGrants)
      .values({
        tenantId,
        learnerId: invite.learnerId,
        grantedBy: invite.invitedBy,
        userId: acceptingUserId,
        relationship,
        invitationSource: invite.invitationSource,
        status: "ACCEPTED",
        preset: invite.preset ?? null,
        organizationId: null,
        schoolId: null,
        effectiveAt: new Date(),
        expiresAt: null,
      })
      .returning();

    await setPermissionsOnGrant(tx, g.id, permissionKeys, invite.invitedBy);
    await recordStatusChange(tx, tenantId, g.id, "PENDING", "ACCEPTED", acceptingUserId, null);

    await tx
      .update(accessInvitations)
      .set({
        status: "ACCEPTED",
        acceptedAt: new Date(),
        recipientUserId: acceptingUserId,
        // Single-use token: clear the hash so it cannot be replayed.
        tokenHash: null,
        grantId: g.id,
        updatedAt: new Date(),
      })
      .where(eq(accessInvitations.id, invite.id));

    // Durable readiness mirror (ADR 0014 D4): same tx as the grant + status
    // writes, so assessment-svc re-derives readiness for BOTH acceptance
    // paths (the /api/access endpoint and the collaboration accept flow).
    await mirrorRelationshipLifecycle(tx, {
      tenantId,
      learnerId: invite.learnerId,
      relationshipId: g.id,
      role: toLifecycleRole(relationship),
      userId: acceptingUserId,
      kind: "accepted",
    });

    return g;
  });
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
      return reply.code(403).send({ error: "Only the inviting parent may issue caregiver invitations" });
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

    const [invite] = await db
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

    const source = body.source === "district" ? "district" : "parent_invited";
    const relationship: RelationshipKind =
      source === "district" ? "district_therapist" : "parent_invited_therapist";

    if (source === "parent_invited") {
      const isParent = await verifyParentOwnership(db, claims.tenantId, claims.sub, learnerId);
      if (!isParent) {
        return reply.code(403).send({
          error: "Only the inviting parent may issue parent-invited therapist invitations",
        });
      }
    } else {
      // District-issued therapist invitations require a district-admin role.
      const role = claims.role;
      if (role !== "district_admin" && role !== "school_admin" && role !== "platform_admin") {
        return reply.code(403).send({ error: "Only district admins may issue district therapist invitations" });
      }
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

    const [invite] = await db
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
    const requestedStatus = (request.query as { status?: string } | undefined)?.status;
    const includeTerminal = requestedStatus === "all";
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
          recipientMatch.length === 1 ? recipientMatch[0] : or(...recipientMatch),
        ),
      );
    // Fail-closed: an email-matched invitation that was pre-bound to a
    // DIFFERENT account is not this caller's to see.
    const mine = rows.filter(
      (r) => !r.recipientUserId || r.recipientUserId === claims.sub,
    );
    return reply.send({ invitations: mine.map(sanitizeInvitation) });
  });

  app.get("/api/access/learner/:learnerId/invitations", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const { learnerId } = request.params as { learnerId: string };
    if (!isUuid(learnerId)) return reply.code(400).send({ error: "Invalid learnerId" });
    const isParent = await verifyParentOwnership(db, claims.tenantId, claims.sub, learnerId);
    if (!isParent) return reply.code(403).send({ error: "Forbidden" });
    const rows = await db
      .select()
      .from(accessInvitations)
      .where(eq(accessInvitations.learnerId, learnerId));
    return reply.send({ invitations: rows.map(sanitizeInvitation) });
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
      return reply.code(409).send({ error: `Invitation already ${invite.status.toLowerCase()}` });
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
    } else if (invite.recipientUserId === claims.sub) {
      // Pre-bound invitee accepting from their signed-in session — the account
      // was matched to the invited email at creation time.
    } else {
      // Token-less accept: only the signed-in user whose VERIFIED email is the
      // invited address may accept (mirrors the collaboration accept path —
      // the JWT email claim alone is not proof of inbox control).
      const emailMatches =
        !!claims.email &&
        !!invite.recipientEmail &&
        normalizeEmail(claims.email) === normalizeEmail(invite.recipientEmail);
      if (!emailMatches) {
        return reply.code(403).send({ error: "Invitation belongs to a different email" });
      }
      const [accepter] = await db
        .select({ emailVerified: users.emailVerified })
        .from(users)
        .where(eq(users.id, claims.sub))
        .limit(1);
      if (!accepter?.emailVerified) {
        return reply
          .code(403)
          .send({ error: "Verify your email address before accepting invitations." });
      }
    }

    const relationship = invite.relationship as RelationshipKind;
    const permissionKeys = Array.isArray(invite.permissions)
      ? (invite.permissions as string[])
      : [];

    const tenantId = invite.tenantId;

    const grant = await acceptAccessInvitation(db, invite, claims.sub);

    await emitFamilyAudit({
      db,
      request,
      eventType: "ACCESS_INVITATION_ACCEPTED",
      tenantId,
      learnerId: invite.learnerId,
      resourceId: invite.id,
      actor: { userId: claims.sub, role: claims.role },
      details: { grantId: grant.id, relationship },
    });
    await emitFamilyAudit({
      db,
      request,
      eventType: "ACCESS_GRANT_CREATED",
      tenantId,
      learnerId: invite.learnerId,
      resourceId: grant.id,
      actor: { userId: claims.sub, role: claims.role },
      details: { relationship, invitationSource: invite.invitationSource, permissionCount: permissionKeys.length },
    });

    return reply.code(201).send({ grantId: grant.id, status: grant.status });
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
        .set({ status: "DECLINED", declinedAt: new Date(), tokenHash: null, updatedAt: new Date() })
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
    await db
      .update(accessInvitations)
      .set({
        tokenHash: tok.hash,
        publicRef: tok.publicRef,
        expiresAt,
        updatedAt: new Date(),
      })
      .where(eq(accessInvitations.id, id));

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
    if (!isParent) return reply.code(403).send({ error: "Forbidden" });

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
    // Only the original granter (the parent) can change permissions.
    if (grant.grantedBy !== claims.sub) {
      return reply.code(403).send({ error: "Only the issuing parent may change permissions" });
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
    const districtSources = ["district", "school"];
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
    if (grant.grantedBy !== claims.sub) {
      reply.code(403).send({ error: "Only the issuing parent may change status" });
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
    return reply.send({ learners: list });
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
    if (claims.role !== "district_admin" && claims.role !== "school_admin" && claims.role !== "platform_admin") {
      return reply.code(403).send({ error: "Only district admins may assign caseloads" });
    }
    const body = (request.body ?? {}) as CaseloadAssignBody;
    if (!isUuid(body.therapistUserId) || !isUuid(body.learnerId) || !isUuid(body.organizationId)) {
      return reply.code(400).send({ error: "therapistUserId, learnerId, organizationId required" });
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
