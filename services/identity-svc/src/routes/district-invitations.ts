import { staffInviteUrl } from "../lib/staff-invite-url.js";
/**
 * Unified district invitation console (DoD §16, /admin/district/invitations).
 *
 * Every invite the district issues — DISTRICT_ADMIN, SCHOOL_ADMIN, TEACHER /
 * THERAPIST / CAREGIVER (staff), and PARENT / guardian — lives in the single
 * `district_admin_invites` table, discriminated by the `role` column. Before
 * this route there was no place a district admin could SEE the full invite
 * pipeline across those types, nor resend/revoke a pending invite from one
 * screen. Per-type management stayed on the school-admins / staff / families
 * pages; this aggregates them.
 *
 * Endpoints (all under /api/district/*, so the global onRequest hook in
 * hooks/require-district-admin.ts already enforces DISTRICT_ADMIN|PLATFORM_ADMIN
 * + injects req.tenantId — every query below is tenant-scoped):
 *
 *   GET    /api/district/invitations                 unified, filterable list + counts
 *   POST   /api/district/invitations/:id/resend      rotate token + re-email (role-aware)
 *   POST   /api/district/invitations/:id/revoke      revoke a pending invite
 *
 * RBAC: reads require DistrictRead, mutations require UserManage — the same
 * permission the existing staff-invite revoke (district.ts) uses. Managing a
 * *pending* invite (no account exists yet) is district-scoped, permission-gated
 * and fully audited; step-up stays reserved for active-admin lifecycle actions
 * (deactivate / reset-password in district-admins.ts). Every mutation is
 * dual-logged to district_activity_log + admin_audit_log.
 */
import { FastifyInstance } from "fastify";
import {
  users,
  schools,
  districtAdminInvites,
  tenants,
  appendAudit,
  adminAuditLog,
  districtActivityLog,
  runAdminOperation,
  resolvePrincipalDisplayNames,
  toOperationReceiptWire,
} from "@aivo/db";
import { failClosedRead, listReadMeta } from "../lib/read-state.js";
import { districtOperationActors } from "../lib/district-operations.js";
import { IDENTITY_SOURCE } from "../lib/staff-invite-operations.js";
import { Permission, internalServiceToken } from "@aivo/security";
import { eq, and, or, ilike, isNull, isNotNull, desc, count, inArray, gte, lt } from "drizzle-orm";
import { ALREADY_REVOKED, inviteStateAfterMiss, markInviteRevokedOrThrow, runInviteRevoke } from "../lib/invite-revoke.js";
import crypto from "crypto";
import { createLogger } from "@aivo/observability";
import {
  delegatedAdminRbacV2Enabled,
  requestHasPermission,
  requestPermissionForScope,
} from "../lib/permissions.js";
import { enforceInviteRateLimit } from "../lib/invite-rate-limit.js";
import {
  getDistrictInvitationsSchema,
  districtInvitationsResendSchema,
  districtInvitationsRevokeSchema,
} from "./schemas.js";
import { identityRouteLog } from "../lib/route-log.js";

const logger = createLogger("identity-svc.district-invitations");

const INVITE_TTL_HOURS = 72;

const ADMIN_FAMILY_ROLES = ["DISTRICT_ADMIN", "SCHOOL_ADMIN"] as const;
const STAFF_FAMILY_ROLES = ["TEACHER", "THERAPIST", "CAREGIVER"] as const;
const PARENT_FAMILY_ROLES = ["PARENT", "GUARDIAN"] as const;

const IS_PROD = process.env.NODE_ENV === "production";
function requireUrl(name: string, devDefault: string): string {
  const v = process.env[name];
  if (v) return v;
  if (IS_PROD) throw new Error(`identity-svc: ${name} must be set in production`);
  return devDefault;
}
const COMMS_SVC_URL = requireUrl("COMMS_SVC_URL", "http://localhost:3003");

export function hashInviteToken(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex");
}

/**
 * Mint a fresh district_admin_invites token: 32 random bytes, base64url on the
 * wire, sha256-hex at rest. This is the SINGLE generator shared by the resend
 * flow below and the staging fixture route in test-helpers.ts — the raw token
 * goes only to the recipient (or the fixture caller) and is NEVER persisted
 * or logged; only tokenHash is stored.
 */
export function mintInviteToken(): { rawToken: string; tokenHash: string } {
  const rawToken = crypto.randomBytes(32).toString("base64url");
  return { rawToken, tokenHash: hashInviteToken(rawToken) };
}

/** Derived lifecycle status for an invite row (never stored — always computed). */
type InviteStatus = "pending" | "accepted" | "revoked" | "expired";
function inviteStatus(row: {
  acceptedAt: Date | null;
  revokedAt: Date | null;
  expiresAt: Date | null;
}): InviteStatus {
  if (row.acceptedAt) return "accepted";
  if (row.revokedAt) return "revoked";
  if (row.expiresAt && row.expiresAt.getTime() < Date.now()) return "expired";
  return "pending";
}

/** Group a role into the family that picks its email template + label. */
function roleFamily(role: string): "admin" | "staff" | "parent" {
  const r = (role || "").toUpperCase();
  if ((ADMIN_FAMILY_ROLES as readonly string[]).includes(r)) return "admin";
  if ((PARENT_FAMILY_ROLES as readonly string[]).includes(r)) return "parent";
  return "staff";
}

/**
 * Re-email a rotated invite through the role-appropriate comms template.
 * The x-internal-key is the shared internal secret (@aivo/security
 * internalServiceToken — INTERNAL_SERVICE_TOKEN or INTERNAL_SERVICE_KEY,
 * both accepted by comms-svc). With no secret configured nothing is sent
 * with an empty header: the miss is logged and reported as not sent, so the
 * resend can be retried once the secret is set. Exported for tests.
 */
export async function emailInviteByRole(opts: {
  role: string;
  to: string;
  name: string;
  districtName?: string;
  schoolName?: string;
  inviteUrl: string;
}): Promise<boolean> {
  const family = roleFamily(opts.role);
  const path =
    family === "admin"
      ? opts.role.toUpperCase() === "SCHOOL_ADMIN"
        ? "/api/comms/internal/school-admin-invite"
        : "/api/comms/internal/district-admin-invite"
      : family === "parent"
        ? "/api/comms/internal/parent-invite"
        : "/api/comms/internal/teacher-invite";
  const internalKey = internalServiceToken();
  if (!internalKey) {
    logger.error("invite email not sent: INTERNAL_SERVICE_TOKEN / INTERNAL_SERVICE_KEY unset", {
      role: opts.role,
      path,
    });
    return false;
  }
  try {
    const r = await fetch(`${COMMS_SVC_URL}${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-internal-key": internalKey },
      body: JSON.stringify({
        to: opts.to,
        name: opts.name,
        districtName: opts.districtName,
        schoolName: opts.schoolName,
        inviteUrl: opts.inviteUrl,
      }),
    });
    return !!r && r.ok;
  } catch (err) {
    // Fail-soft: the invite row is already rotated/persisted; the admin can
    // resend again. Report the delivery miss so the UI can flag it.
    logger.warn("invite email enqueue failed", { err: String(err), role: opts.role });
    return false;
  }
}

/**
 * Scope-aware RBAC v2 gate (natural scope: this district / req.tenantId).
 * Flag OFF → legacy coarse role gating, unchanged. Flag ON → static role
 * matrix ∪ ACTIVE delegated grants covering district scope.
 */
async function ensureDistrictPermission(
  req: any,
  reply: any,
  permission: Permission,
): Promise<boolean> {
  if (
    !delegatedAdminRbacV2Enabled() ||
    (await requestPermissionForScope(req, (req.server as any)?.db, permission, {
      scopeType: "district",
      scopeId: req.tenantId,
    }))
  ) {
    return true;
  }
  reply.status(403).send({ error: "Forbidden", code: "permission_denied" });
  return false;
}

export async function registerDistrictInvitationRoutes(app: FastifyInstance) {
  const db = (app as any).db;

  // --- UNIFIED LIST ------------------------------------------------
  app.get(
    "/api/district/invitations",
    { schema: getDistrictInvitationsSchema },
    failClosedRead("district.invitations", async (req: any, reply: any) => {
      if (!(await ensureDistrictPermission(req, reply, Permission.DistrictRead))) return;
      const tid = req.tenantId;
      const readAt = new Date();
      const {
        status: statusFilter,
        role: roleFilter,
        search,
        page: pageStr,
        pageSize: pageSizeStr,
      } = (req.query || {}) as {
        status?: string;
        role?: string;
        search?: string;
        page?: string;
        pageSize?: string;
      };
      const page = Math.max(1, Number.parseInt(pageStr ?? "1", 10) || 1);
      const pageSize = Math.min(100, Math.max(1, Number.parseInt(pageSizeStr ?? "25", 10) || 25));

      const conditions: any[] = [eq(districtAdminInvites.tenantId, tid)];
      if (search) {
        conditions.push(
          or(
            ilike(districtAdminInvites.email, `%${search}%`),
            ilike(districtAdminInvites.name, `%${search}%`),
          ),
        );
      }
      if (roleFilter) {
        conditions.push(eq(districtAdminInvites.role, roleFilter.toUpperCase()));
      }
      // Status is derived, so translate it into the right null/time predicates.
      const now = new Date();
      if (statusFilter === "accepted") {
        conditions.push(isNotNull(districtAdminInvites.acceptedAt));
      } else if (statusFilter === "revoked") {
        conditions.push(isNull(districtAdminInvites.acceptedAt));
        conditions.push(isNotNull(districtAdminInvites.revokedAt));
      } else if (statusFilter === "expired") {
        conditions.push(isNull(districtAdminInvites.acceptedAt));
        conditions.push(isNull(districtAdminInvites.revokedAt));
        conditions.push(lt(districtAdminInvites.expiresAt, now));
      } else if (statusFilter === "pending") {
        conditions.push(isNull(districtAdminInvites.acceptedAt));
        conditions.push(isNull(districtAdminInvites.revokedAt));
        conditions.push(gte(districtAdminInvites.expiresAt, now));
      }
      const where = and(...conditions);

      const [totalRow] = await db
        .select({ c: count() })
        .from(districtAdminInvites)
        .where(where);
      const total = Number(totalRow?.c ?? 0);

      const rows = await db
        .select({
          id: districtAdminInvites.id,
          email: districtAdminInvites.email,
          name: districtAdminInvites.name,
          role: districtAdminInvites.role,
          schoolId: districtAdminInvites.schoolId,
          invitedBy: districtAdminInvites.invitedBy,
          acceptedAt: districtAdminInvites.acceptedAt,
          revokedAt: districtAdminInvites.revokedAt,
          expiresAt: districtAdminInvites.expiresAt,
          createdAt: districtAdminInvites.createdAt,
        })
        .from(districtAdminInvites)
        .where(where)
        .orderBy(desc(districtAdminInvites.createdAt))
        .limit(pageSize)
        .offset((page - 1) * pageSize);

      // Resolve school + inviter names in bulk (no N+1).
      const schoolIds = new Set<string>();
      const inviterIds = new Set<string>();
      for (const r of rows) {
        if (r.schoolId) schoolIds.add(r.schoolId);
        if (r.invitedBy) inviterIds.add(r.invitedBy);
      }
      const schoolNameById = new Map<string, string>();
      if (schoolIds.size > 0) {
        const sr = await db
          .select({ id: schools.id, name: schools.name })
          .from(schools)
          .where(and(eq(schools.tenantId, tid), inArray(schools.id, Array.from(schoolIds))));
        for (const s of sr) schoolNameById.set(s.id, s.name);
      }
      const inviterNameById = new Map<string, string>();
      if (inviterIds.size > 0) {
        const ir = await db
          .select({ id: users.id, name: users.name, email: users.email })
          .from(users)
          .where(inArray(users.id, Array.from(inviterIds)));
        for (const u of ir) inviterNameById.set(u.id, u.name || u.email);
      }

      // Status breakdown across the WHOLE tenant (not just the current page/
      // filter) so the summary cards are stable while the table is filtered.
      const breakdownRows = await db
        .select({
          acceptedAt: districtAdminInvites.acceptedAt,
          revokedAt: districtAdminInvites.revokedAt,
          expiresAt: districtAdminInvites.expiresAt,
        })
        .from(districtAdminInvites)
        .where(eq(districtAdminInvites.tenantId, tid));
      const counts = { pending: 0, accepted: 0, revoked: 0, expired: 0, total: breakdownRows.length };
      for (const b of breakdownRows) counts[inviteStatus(b)] += 1;

      // Sensitive-read audit (Inc 39a) — the list exposes recipient email +
      // name across every invite type. Counts only, no per-row copy.
      try {
        await appendAudit(db, "admin_audit_log", adminAuditLog, {
          tenantId: tid,
          action: "district_invitations_view",
          actorId: req.user.sub,
          actorEmail: req.user.email,
          actorRole: req.user.role,
          onBehalfOfId: null,
          resourceType: "district",
          resourceId: tid,
          details: { returned: rows.length, total, statusFilter: statusFilter ?? null, roleFilter: roleFilter ?? null },
          ipAddress: req.ip ?? null,
          userAgent: (req.headers["user-agent"] as string) ?? null,
        });
      } catch (err) {
        identityRouteLog.logger.warn({ err: String(err) }, "district invitations view audit append failed");
      }

      return {
        invitations: rows.map((r: any) => ({
          id: r.id,
          email: r.email,
          name: r.name,
          role: r.role,
          roleFamily: roleFamily(r.role),
          schoolId: r.schoolId ?? null,
          schoolName: r.schoolId ? (schoolNameById.get(r.schoolId) ?? null) : null,
          invitedByName: r.invitedBy ? (inviterNameById.get(r.invitedBy) ?? null) : null,
          status: inviteStatus(r),
          createdAt: r.createdAt,
          expiresAt: r.expiresAt,
          acceptedAt: r.acceptedAt,
          revokedAt: r.revokedAt,
        })),
        total,
        page,
        pageSize,
        // C1: `counts` is always computed from the tenant's rows (never a
        // defaulted 0); `countsScope` says it ignores the page/filters.
        counts,
        countsScope: "tenant",
        ...listReadMeta(total, {
          filtered: Boolean(statusFilter || roleFilter || search),
          readAt,
        }),
        sourceAsOf: readAt.toISOString(),
      };
    }),
  );

  // --- RESEND ------------------------------------------------------
  // C2: the token rotation, its hash-chained audit row and the operation
  // receipt commit together. The email is still sent in-request after the
  // commit and reported in `emailed` (not an outbox delivery, so the
  // receipt's deliveryStatus is "none").
  app.post(
    "/api/district/invitations/:id/resend",
    { schema: districtInvitationsResendSchema },
    async (req: any, reply: any) => {
      if (!(await ensureDistrictPermission(req, reply, Permission.UserManage))) return;
      const tid = req.tenantId;
      const { id } = req.params as { id: string };

      const [invite] = await db
        .select()
        .from(districtAdminInvites)
        .where(and(eq(districtAdminInvites.id, id), eq(districtAdminInvites.tenantId, tid)))
        .limit(1);
      if (!invite) return reply.status(404).send({ error: "Invite not found", code: "invite_not_found" });
      if (invite.acceptedAt)
        return reply
          .status(400)
          .send({ error: "This invitation was already accepted.", code: "invite_already_accepted" });
      if (invite.revokedAt)
        return reply.status(400).send({
          error: "This invitation was revoked. Issue a new one instead.",
          code: "invite_revoked",
        });

      // Durable per-inviter throttle (create + resend share the buckets) —
      // checked BEFORE any side effect so a limited request neither rotates
      // the token nor sends an email. See ../lib/invite-rate-limit.ts.
      if (!(await enforceInviteRateLimit(db, reply, req.user.sub, tid))) return;

      // Rotate the token so the previous email link is dead, and extend the TTL.
      const { rawToken, tokenHash } = mintInviteToken();
      const expiresAt = new Date(Date.now() + INVITE_TTL_HOURS * 3600 * 1000);
      const names = await resolvePrincipalDisplayNames(db, [req.user.sub, req.user.impersonatedBy]);
      const op = await runAdminOperation<null>(db, {
        ...districtOperationActors(req.user),
        tenantId: tid,
        schoolId: invite.schoolId ?? null,
        capability: "district.invitation.resend",
        resourceType: "district_admin_invite",
        resourceId: id,
        resourceNameOf: () => invite.email,
        sourceService: IDENTITY_SOURCE,
        ipAddress: req.ip ?? null,
        userAgent: (req.headers["user-agent"] as string) ?? null,
        mutate: async (tx: any) => {
          await tx
            .update(districtAdminInvites)
            .set({ tokenHash, expiresAt })
            .where(eq(districtAdminInvites.id, id));
          return null;
        },
        audit: {
          action: "district.invitation_resent",
          details: { email: invite.email, role: invite.role },
        },
        receipt: () => ({ actionLabel: "Resend invitation" }),
      });
      if (op.replayed) return reply.status(op.status).send(op.body);

      const [tenant] = await db
        .select({ name: tenants.name })
        .from(tenants)
        .where(eq(tenants.id, tid))
        .limit(1);
      let schoolName: string | undefined;
      if (invite.schoolId) {
        const [school] = await db
          .select({ name: schools.name })
          .from(schools)
          .where(and(eq(schools.id, invite.schoolId), eq(schools.tenantId, tid)))
          .limit(1);
        schoolName = school?.name;
      }

      const inviteUrl = staffInviteUrl(invite.role, rawToken);
      const emailed = await emailInviteByRole({
        role: invite.role,
        to: invite.email,
        name: invite.name,
        districtName: tenant?.name,
        schoolName,
        inviteUrl,
      });

      await logActivityRow(db, {
        tenantId: tid,
        action: "district.invitation_resent",
        actor: req.user,
        resourceId: id,
        details: { email: invite.email, role: invite.role, emailed, operationId: op.operation.operationId },
      });

      return {
        success: true,
        expiresAt,
        emailed,
        operation: op.operation,
        receipt: toOperationReceiptWire(op.receipt, names),
      };
    },
  );

  // --- REVOKE ------------------------------------------------------
  app.post(
    "/api/district/invitations/:id/revoke",
    { schema: districtInvitationsRevokeSchema },
    async (req: any, reply: any) => {
      if (!(await ensureDistrictPermission(req, reply, Permission.UserManage))) return;
      const tid = req.tenantId;
      const { id } = req.params as { id: string };

      const [invite] = await db
        .select()
        .from(districtAdminInvites)
        .where(and(eq(districtAdminInvites.id, id), eq(districtAdminInvites.tenantId, tid)))
        .limit(1);
      if (!invite) return reply.status(404).send({ error: "Invite not found", code: "invite_not_found" });
      if (invite.acceptedAt)
        return reply
          .status(400)
          .send({ error: "Cannot revoke an accepted invitation.", code: "invite_already_accepted" });
      // Already revoked: idempotent success, no second receipt.
      if (invite.revokedAt) return ALREADY_REVOKED;

      const names = await resolvePrincipalDisplayNames(db, [req.user.sub, req.user.impersonatedBy]);
      const run = await runInviteRevoke(() => runAdminOperation<null>(db, {
        ...districtOperationActors(req.user),
        tenantId: tid,
        schoolId: invite.schoolId ?? null,
        capability: "district.invitation.revoke",
        resourceType: "district_admin_invite",
        resourceId: id,
        resourceNameOf: () => invite.email,
        sourceService: IDENTITY_SOURCE,
        ipAddress: req.ip ?? null,
        userAgent: (req.headers["user-agent"] as string) ?? null,
        mutate: async (tx: any) => {
          // Only a pending invite: a concurrent revoke rolls this one back
          // before its audit row and receipt (lib/invite-revoke.ts).
          await markInviteRevokedOrThrow(tx, id);
          return null;
        },
        audit: {
          action: "district.invitation_revoked",
          details: { email: invite.email, role: invite.role, schoolId: invite.schoolId ?? null },
        },
        receipt: () => ({ actionLabel: "Revoke invitation" }),
      }));
      if (run.missed) {
        if ((await inviteStateAfterMiss(db, id)) === "accepted")
          return reply
            .status(400)
            .send({ error: "Cannot revoke an accepted invitation.", code: "invite_already_accepted" });
        return ALREADY_REVOKED;
      }
      const op = run.value;
      if (op.replayed) return reply.status(op.status).send(op.body);

      await logActivityRow(db, {
        tenantId: tid,
        action: "district.invitation_revoked",
        actor: req.user,
        resourceId: id,
        details: { email: invite.email, role: invite.role, schoolId: invite.schoolId ?? null },
      });

      return { success: true, operation: op.operation, receipt: toOperationReceiptWire(op.receipt, names) };
    },
  );
}

/** The cosmetic district_activity_log row (the compliance audit row is
 *  written transactionally by runAdminOperation). */
async function logActivityRow(
  db: any,
  opts: { tenantId: string; action: string; actor: any; resourceId: string; details?: any },
) {
  await appendAudit(db, "district_activity_log", districtActivityLog, {
    tenantId: opts.tenantId,
    action: opts.action,
    actorId: opts.actor.sub,
    actorName: opts.actor.name || opts.actor.email,
    onBehalfOfId: null,
    resourceType: "district_admin_invite",
    resourceId: opts.resourceId,
    details: opts.details ?? null,
  });
}