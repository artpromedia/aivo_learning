/**
 * Sprint 1 (invite-flows): school-admin teacher management.
 *
 * Endpoints under /api/school/* let a SCHOOL_ADMIN (or a DISTRICT_ADMIN /
 * PLATFORM_ADMIN acting on a school) invite and manage teachers within a
 * single school. Scope is enforced by `requireSchoolAdmin`, which injects
 * `req.tenantId`, `req.schoolId`, and `req.user`:
 *   - SCHOOL_ADMIN   → schoolId is pinned from their JWT.
 *   - DISTRICT_ADMIN → schoolId comes from the request and is verified here
 *                      to belong to the caller's tenant.
 *
 * Teacher invites reuse the token-hashed `district_admin_invites` table
 * (role = TEACHER) and the production `/api/auth/accept-invite` acceptance
 * flow, so an invited teacher sets their own password — no out-of-band
 * temporary passwords.
 */
import { FastifyInstance } from "fastify";
import {
  users,
  schools,
  learners,
  learnerProfiles,
  iepProfiles,
  languageProfiles,
  districtAdminInvites,
  adminSavedViews,
  adaptiveEventOutbox,
  appendAudit,
  adminAuditLog,
  runAdminOperation,
  OperationConflictError,
  sessions,
  resolvePrincipalDisplayNames,
  toOperationReceiptWire,
} from "@aivo/db";
import { requireStepUp } from "./step-up.js";
import {
  failClosedRead,
  listReadMeta,
  isDormant,
  STAFF_DORMANT_THRESHOLD_DAYS,
} from "../lib/read-state.js";
import { eq, and, gt, isNull, inArray, ilike, exists, notExists, count, sql } from "drizzle-orm";
import { isPausedProvisionableRole } from "../lib/provisionable-roles.js";
import { ALREADY_REVOKED, inviteStateAfterMiss, markInviteRevokedOrThrow, runInviteRevoke } from "../lib/invite-revoke.js";
import crypto from "crypto";
import { createLogger } from "@aivo/observability";
import { Permission } from "@aivo/security";
import { deriveInvitationState, type AdminOperationActor } from "@aivo/admin-contracts";
import { requireSchoolAdmin } from "../hooks/require-school-admin.js";
import {
  delegatedAdminRbacV2Enabled,
  requestPermissionForScope,
  type PermissionScope,
} from "../lib/permissions.js";
import { enforceInviteRateLimit } from "../lib/invite-rate-limit.js";
import {
  IDENTITY_SOURCE,
  INVITE_EMAIL_EVENT,
  inviteDeliverySnapshots,
} from "../lib/staff-invite-operations.js";
import { alignmentWithEnrolledGrade } from "../services/enrollment-alignment.js";
import { placementForCreate, placementLocation, presentLearner } from "../lib/learner-grade.js";
import { loadSchoolAssignments } from "../lib/school-assignments.js";
import {
  loadReleaseTarget,
  parseReleaseBody,
  releasedLearnerDenial,
  runLearnerRelease,
} from "../lib/learner-release.js";

const logger = createLogger("identity-svc.school");

const INVITE_TTL_HOURS = 72;

/** C3: step-up scope for school-admin access revocation (invite revoke,
 *  teacher deactivate). Registered in @aivo/security STEP_UP_SCOPES and as
 *  HIGH_RISK_OPERATIONS["staff.access.revoke"]. */
export const ACCESS_REVOKE_SCOPE = "access:revoke" as const;

// COMMS_SVC_URL moved with the email send itself: delivery now runs in the
// outbox drain worker (src/index.ts), not on the request path.

function hashInviteToken(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex");
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Scope-aware RBAC v2 gate. Flag OFF → legacy coarse role gating (the
 * requireSchoolAdmin preHandler) stands alone, exactly as before. Flag ON →
 * union of the static role matrix and ACTIVE delegated grants, resolved at
 * SCHOOL scope: a grant pinned to school X authorizes school X only. When a
 * district/platform admin operates without a pinned schoolId the natural
 * scope widens to their district (school resolution still 404s foreign
 * schools afterwards).
 */
async function ensureSchoolPermission(req: any, reply: any, permission: Permission): Promise<boolean> {
  if (!delegatedAdminRbacV2Enabled()) return true;
  const scope: PermissionScope = req.schoolId
    ? { scopeType: "school", scopeId: req.schoolId }
    : { scopeType: "district", scopeId: req.tenantId };
  const db = (req.server as any)?.db;
  if (await requestPermissionForScope(req, db, permission, scope)) {
    return true;
  }
  reply.status(403).send({ error: "Forbidden" });
  return false;
}

// The invite email no longer goes out via an in-request fire-and-forget
// fetch (whose failure was a swallowed warn the admin never saw): it rides
// the transactional outbox — enqueued in the SAME transaction as the invite
// row by runAdminOperation, delivered to comms-svc by the drain worker in
// index.ts with bounded retry, dead-letter, and manual replay. See
// ../lib/staff-invite-operations.ts for the delivery handler and the
// invite-URL secret-handling rules.

/** Both principals from the verified school-admin claims (impersonation is
 *  never collapsed into the subject). */
function inviteActors(user: {
  sub: string;
  role: string;
  email?: string;
  name?: string;
  impersonatedBy?: string;
}): { actor: AdminOperationActor; impersonator: AdminOperationActor | null } {
  return {
    actor: {
      id: user.sub,
      role: user.role,
      name: user.name ?? null,
      email: user.email ?? null,
    },
    impersonator: user.impersonatedBy
      ? { id: user.impersonatedBy, role: "PLATFORM_ADMIN" }
      : null,
  };
}

/** Bounded Idempotency-Key header, when the client sent one. */
function idempotencyKeyFrom(req: { headers: Record<string, unknown> }): string | null {
  const raw = req.headers["idempotency-key"];
  const key = Array.isArray(raw) ? raw[0] : raw;
  if (!key || typeof key !== "string") return null;
  const trimmed = key.trim();
  return trimmed.length > 0 && trimmed.length <= 255 ? trimmed : null;
}

/** Per-invite send cooldown (on top of the durable per-admin/tenant invite
 *  rate limits): true when a LIVE-or-delivered email for this invite was
 *  enqueued within the window, i.e. the resend should wait. Dead-lettered
 *  rows never count — recovering from a failed delivery is exactly what
 *  resend is for and must not sit behind its own failure's cooldown. */
async function inviteEmailRecentlyEnqueued(
  db: any,
  inviteId: string,
  windowMs = 60_000,
): Promise<boolean> {
  const [row] = await db
    .select({ id: adaptiveEventOutbox.id })
    .from(adaptiveEventOutbox)
    .where(
      and(
        eq(adaptiveEventOutbox.eventType, INVITE_EMAIL_EVENT),
        sql`${adaptiveEventOutbox.payload} ->> 'inviteId' = ${inviteId}`,
        sql`${adaptiveEventOutbox.status} <> 'dead_letter'`,
        gt(adaptiveEventOutbox.createdAt, new Date(Date.now() - windowMs)),
      ),
    )
    .limit(1);
  return !!row;
}

const inviteUrlFor = (rawToken: string) =>
  `${process.env.WEB_BASE_URL || "https://app.aivolearning.com"}/accept-invite?token=${rawToken}`;

export async function registerSchoolRoutes(app: FastifyInstance) {
  const db = (app as any).db;
  /** Display names for the acting principals (receipts; never an id). */
  const actorNames = (user: { sub: string; impersonatedBy?: string }) =>
    resolvePrincipalDisplayNames(db, [user.sub, user.impersonatedBy]);

  // Resolve + verify the target school for this request. `requireSchoolAdmin`
  // already resolved and AUTHORIZED the school (schools table / legacy alias
  // mapping, tenant ownership, durable assignment) into `req.schoolScope` —
  // this helper just surfaces it, and 400s routes that need a school when a
  // DISTRICT_ADMIN addressed none. The former PLATFORM_ADMIN any-school
  // branch is gone (P0-4: the hook never admits that role; operators arrive
  // via audited impersonation carrying a customer role, and dead permissive
  // code must not outlive its gate).
  async function resolveSchool(req: any, reply: any): Promise<{ id: string; name: string } | null> {
    const sid = req.schoolId as string | undefined;
    if (!sid) {
      reply.status(400).send({ error: "schoolId is required" });
      return null;
    }
    const scope = req.schoolScope as { schoolId: string; schoolName: string | null } | null;
    if (scope && scope.schoolId === sid) {
      return { id: scope.schoolId, name: scope.schoolName ?? "" };
    }
    // Defensive re-read (hook contract regression): tenant-scoped, no
    // role-based widening.
    const [school] = await db
      .select({ id: schools.id, name: schools.name })
      .from(schools)
      .where(and(eq(schools.id, sid), eq(schools.tenantId, req.tenantId)))
      .limit(1);
    if (!school) {
      reply.status(404).send({ error: "School not found in your scope" });
      return null;
    }
    return school;
  }

  // --- LIST teachers + pending teacher invites for the school -------
  //
  // Two response shapes from one route, mirroring the learner directory
  // (contract C-1): any of ?q= ?limit= ?cursor= ?sort= present → the PAGED
  // staff envelope (rows/total/asOf/nextCursor/prevCursor +
  // serverSearched:true) with search, sort and pagination all in SQL, so a
  // 5,000-staff district never downloads its full staff list for a
  // directory page or a command-palette search (Prompt 5 performance
  // target). No directory params → the legacy full shape, unchanged for
  // existing consumers. Pending invites (small, bounded) ride the FIRST
  // page of the paged shape and the legacy shape.
  const STAFF_PAGE_LIMIT_MAX = 100;
  const STAFF_PAGE_LIMIT_DEFAULT = 50;
  const staffDecodeCursor = (raw: string | undefined): number => {
    if (!raw) return 0;
    try {
      const parsed = JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as { o?: unknown };
      const offset = Number(parsed?.o);
      return Number.isFinite(offset) && offset >= 0 ? Math.floor(offset) : 0;
    } catch {
      return 0;
    }
  };
  const staffEncodeCursor = (offset: number): string =>
    Buffer.from(JSON.stringify({ o: offset }), "utf8").toString("base64url");

  app.get(
    "/api/school/teachers",
    { preHandler: requireSchoolAdmin },
    failClosedRead("school.teachers", async (req: any, reply: any) => {
      if (!(await ensureSchoolPermission(req, reply, Permission.StaffRead))) return;
      const school = await resolveSchool(req, reply);
      if (!school) return;
      const readAt = new Date();
      // C7: per-row MFA / activity / dormancy (the same rule as the
      // district staff list, threshold echoed in `dormancy`).
      const withStaffSignals = (r: any) => {
        const { mfaEnabled, ...rest } = r;
        const lastActiveAt = r.lastLoginAt ?? null;
        return {
          ...rest,
          mfaEnrolled: mfaEnabled === true,
          lastActiveAt,
          dormant: r.deactivatedAt ? false : isDormant(lastActiveAt, r.createdAt, readAt),
        };
      };
      const activeTeachers = async (where: any) => {
        const [{ value }] = await db
          .select({ value: count() })
          .from(users)
          .where(and(where, isNull(users.deactivatedAt)));
        return Number(value);
      };
      const dormancy = { thresholdDays: STAFF_DORMANT_THRESHOLD_DAYS, basis: "last_sign_in_or_created" };

      const qp = req.query as {
        q?: string;
        limit?: string;
        cursor?: string;
        sort?: string;
        dir?: string;
      };
      const paged =
        qp.q !== undefined || qp.limit !== undefined || qp.cursor !== undefined || qp.sort !== undefined;

      if (paged) {
        const limit = Math.min(
          Math.max(Number.parseInt(qp.limit ?? "", 10) || STAFF_PAGE_LIMIT_DEFAULT, 1),
          STAFF_PAGE_LIMIT_MAX,
        );
        const offset = staffDecodeCursor(qp.cursor);
        const conds = [eq(users.schoolId, school.id), eq(users.role, "TEACHER")] as any[];
        const needle = (qp.q ?? "").trim();
        if (needle.length > 0) {
          const escaped = needle.replace(/[%_\\]/g, (c) => `\\${c}`);
          conds.push(
            sql`(${ilike(users.name, `%${escaped}%`)} OR ${ilike(users.email, `%${escaped}%`)})`,
          );
        }
        const where = and(...conds);
        const sortKey = qp.sort === "lastLoginAt" || qp.sort === "createdAt" ? qp.sort : "name";
        const desc = qp.dir === "desc";
        const orderCol =
          sortKey === "lastLoginAt" ? users.lastLoginAt : sortKey === "createdAt" ? users.createdAt : users.name;
        const orderExpr = desc ? sql`${orderCol} DESC NULLS LAST` : sql`${orderCol} ASC NULLS LAST`;

        const [rows, [{ value: total }]] = await Promise.all([
          db
            .select({
              id: users.id,
              email: users.email,
              name: users.name,
              deactivatedAt: users.deactivatedAt,
              lastLoginAt: users.lastLoginAt,
              createdAt: users.createdAt,
              mfaEnabled: users.mfaEnabled,
            })
            .from(users)
            .where(where)
            .orderBy(orderExpr, sql`${users.id} ASC`)
            .limit(limit)
            .offset(offset),
          db.select({ value: count() }).from(users).where(where),
        ]);

        // Pending invites ride the first page only — they are their own
        // bounded panel, not part of the paged staff grid.
        let pendingInvites: unknown[] | undefined;
        if (offset === 0) {
          const pendingInviteRows = await db
            .select({
              id: districtAdminInvites.id,
              email: districtAdminInvites.email,
              name: districtAdminInvites.name,
              expiresAt: districtAdminInvites.expiresAt,
              createdAt: districtAdminInvites.createdAt,
            })
            .from(districtAdminInvites)
            .where(
              and(
                eq(districtAdminInvites.schoolId, school.id),
                eq(districtAdminInvites.role, "TEACHER"),
                isNull(districtAdminInvites.acceptedAt),
                isNull(districtAdminInvites.revokedAt),
              ),
            )
            .orderBy(districtAdminInvites.createdAt);
          const snapshots = await inviteDeliverySnapshots(
            db,
            pendingInviteRows.map((i: { id: string }) => i.id),
          );
          pendingInvites = pendingInviteRows.map(
            (i: { id: string; expiresAt: Date | null; [k: string]: unknown }) => {
              const delivery = snapshots.get(i.id) ?? null;
              return {
                ...i,
                delivery,
                state: deriveInvitationState({
                  acceptedAt: null,
                  revokedAt: null,
                  expiresAt: i.expiresAt ? new Date(i.expiresAt).toISOString() : null,
                  delivery,
                }),
              };
            },
          );
        }

        const totalNum = Number(total);
        return {
          school: { id: school.id, name: school.name },
          rows: rows.map(withStaffSignals),
          total: totalNum,
          // C7 (G4): `total` counts deactivated teachers too; activeTotal
          // excludes them (same search filter).
          activeTotal: await activeTeachers(where),
          dormancy,
          ...listReadMeta(totalNum, { filtered: needle.length > 0, readAt }),
          /** 0-based index of the first row (for "51–100 of N" ranges). */
          offset,
          asOf: new Date().toISOString(),
          nextCursor: offset + rows.length < totalNum ? staffEncodeCursor(offset + limit) : null,
          prevCursor: offset > 0 ? staffEncodeCursor(Math.max(0, offset - limit)) : null,
          serverSearched: true,
          // G2: on the first page (offset 0) `pendingInvites` is ALWAYS an
          // array — `[]` when there are none; later pages omit it.
          ...(pendingInvites !== undefined ? { pendingInvites } : {}),
        };
      }

      const teachers = await db
        .select({
          id: users.id,
          email: users.email,
          name: users.name,
          deactivatedAt: users.deactivatedAt,
          lastLoginAt: users.lastLoginAt,
          createdAt: users.createdAt,
          mfaEnabled: users.mfaEnabled,
        })
        .from(users)
        .where(and(eq(users.schoolId, school.id), eq(users.role, "TEACHER")))
        .orderBy(users.createdAt);

      const pendingInviteRows = await db
        .select({
          id: districtAdminInvites.id,
          email: districtAdminInvites.email,
          name: districtAdminInvites.name,
          expiresAt: districtAdminInvites.expiresAt,
          createdAt: districtAdminInvites.createdAt,
        })
        .from(districtAdminInvites)
        .where(
          and(
            eq(districtAdminInvites.schoolId, school.id),
            eq(districtAdminInvites.role, "TEACHER"),
            isNull(districtAdminInvites.acceptedAt),
            isNull(districtAdminInvites.revokedAt),
          ),
        )
        .orderBy(districtAdminInvites.createdAt);

      // Delivery truth per invite (admin-estate finding 7): the row proves
      // persistence only — the directory says which of the SEPARATED states
      // is true (persisted / email_queued / email_delivered / email_failed /
      // expired) instead of implying "sent".
      const snapshots = await inviteDeliverySnapshots(
        db,
        pendingInviteRows.map((i: { id: string }) => i.id),
      );
      const pendingInvites = pendingInviteRows.map(
        (i: { id: string; expiresAt: Date | null; [k: string]: unknown }) => {
          const delivery = snapshots.get(i.id) ?? null;
          return {
            ...i,
            delivery,
            state: deriveInvitationState({
              acceptedAt: null,
              revokedAt: null,
              expiresAt: i.expiresAt ? new Date(i.expiresAt).toISOString() : null,
              delivery,
            }),
          };
        },
      );

      const legacyWhere = and(eq(users.schoolId, school.id), eq(users.role, "TEACHER"));
      return {
        school: { id: school.id, name: school.name },
        teachers: teachers.map(withStaffSignals),
        pendingInvites,
        // No `total` here: its absence is how readers tell this legacy
        // shape from the paged envelope.
        activeTotal: await activeTeachers(legacyWhere),
        dormancy,
        ...listReadMeta(teachers.length, { readAt }),
      };
    }),
  );

  // --- INVITE a teacher --------------------------------------------
  app.post(
    "/api/school/teachers",
    { preHandler: requireSchoolAdmin },
    async (req: any, reply: any) => {
      if (!(await ensureSchoolPermission(req, reply, Permission.TeacherCreate))) return;
      const school = await resolveSchool(req, reply);
      if (!school) return;

      const { email, name, role: requestedRole } = (req.body || {}) as {
        email?: string;
        name?: string;
        role?: string;
      };
      const lowerEmail = (email || "").trim().toLowerCase();
      const displayName = (name || "").trim();
      if (!EMAIL_RE.test(lowerEmail)) {
        return reply.status(400).send({ error: "A valid email is required" });
      }
      if (!displayName) {
        return reply.status(400).send({ error: "name is required" });
      }

      const SCHOOL_STAFF_ROLES = [
        "TEACHER",
        "THERAPIST",
        "CAREGIVER",
        "SPED_LEAD",
        "COUNSELOR",
        "PARAPROFESSIONAL",
        "CASE_MANAGER",
      ] as const;
      const inviteRole = requestedRole ? String(requestedRole).trim().toUpperCase() : "TEACHER";
      // D15 Choice 7b: interveners and school nurses are paused from new
      // provisioning until their screens exist, on every invite path.
      if (isPausedProvisionableRole(inviteRole)) {
        return reply.status(400).send({
          error: "This role cannot be invited yet. Its workspace is not ready.",
          code: "staff_role_paused",
        });
      }
      if (!SCHOOL_STAFF_ROLES.includes(inviteRole as (typeof SCHOOL_STAFF_ROLES)[number])) {
        return reply.status(400).send({
          error: `Invalid role. Allowed: ${SCHOOL_STAFF_ROLES.join(", ")}`,
          code: "invalid_staff_role",
        });
      }

      // Durable per-admin + per-tenant invite throttle (counts the attempt).
      if (!(await enforceInviteRateLimit(db, reply, req.user.sub, req.tenantId))) return;

      const rawToken = crypto.randomBytes(32).toString("base64url");
      const tokenHash = hashInviteToken(rawToken);
      const expiresAt = new Date(Date.now() + INVITE_TTL_HOURS * 3600 * 1000);
      const inviteUrl = `${inviteUrlFor(rawToken)}&role=${encodeURIComponent(inviteRole.toLowerCase())}`;

      // Durable-operation lifecycle (admin-estate Prompt 4): the invite row,
      // its hash-chained audit row, the operation receipt AND the outbox row
      // that will carry the email commit together — an audit failure rolls
      // the invite back; a comms outage delays the EMAIL, never the record,
      // and the directory reports exactly that. The uniqueness checks run
      // INSIDE the transaction so a duplicate race resolves to one invite.
      const names = await actorNames(req.user);
      try {
        const out = await runAdminOperation<{ id: string }>(db, {
          ...inviteActors(req.user),
          tenantId: req.tenantId,
          schoolId: school.id,
          capability: "school.staff.invite",
          resourceType: "district_admin_invite",
          resourceNameOf: () => displayName,
          sourceService: IDENTITY_SOURCE,
          ipAddress: req.ip ?? null,
          userAgent: (req.headers["user-agent"] as string) ?? null,
          mutate: async (tx: any) => {
            const [existing] = await tx
              .select({ id: users.id })
              .from(users)
              .where(and(eq(users.tenantId, req.tenantId), eq(users.email, lowerEmail)))
              .limit(1);
            if (existing) {
              throw new OperationConflictError(
                "A user with this email already exists in your district.",
              );
            }
            const [openInvite] = await tx
              .select({ id: districtAdminInvites.id })
              .from(districtAdminInvites)
              .where(
                and(
                  eq(districtAdminInvites.tenantId, req.tenantId),
                  eq(districtAdminInvites.email, lowerEmail),
                  isNull(districtAdminInvites.acceptedAt),
                  isNull(districtAdminInvites.revokedAt),
                ),
              )
              .limit(1);
            if (openInvite) {
              throw new OperationConflictError("An invite is already pending for this email.");
            }
            const [invite] = await tx
              .insert(districtAdminInvites)
              .values({
                tenantId: req.tenantId,
                email: lowerEmail,
                name: displayName,
                role: inviteRole as any,
                schoolId: school.id,
                invitedBy: req.user.sub,
                tokenHash,
                expiresAt,
              })
              .returning({ id: districtAdminInvites.id });
            return invite;
          },
          resourceIdOf: (invite) => invite.id,
          audit: {
            action: "staff.invited",
            details: { email: lowerEmail, name: displayName, role: inviteRole },
          },
          deliveries: (invite) => [
            {
              eventType: INVITE_EMAIL_EVENT,
              audience: "comms-svc",
              payload: {
                inviteId: invite.id,
                to: lowerEmail,
                name: displayName,
                role: inviteRole,
                schoolName: school.name,
                inviteUrl,
              },
            },
          ],
          receipt: () => ({ actionLabel: `Invite ${inviteRole.toLowerCase().replace(/_/g, " ")}` }),
          idempotency: {
            route: "identity.school.teacher-invite",
            key: idempotencyKeyFrom(req),
            response: (invite, operation, receipt) => ({
              status: 200,
              body: {
                invite: {
                  id: invite.id,
                  email: lowerEmail,
                  name: displayName,
                  role: inviteRole,
                  schoolId: school.id,
                  expiresAt,
                },
                operation,
                receipt: toOperationReceiptWire(receipt, names),
              },
            }),
          },
        });

        if (out.replayed) {
          const body = out.body as { operation?: Record<string, unknown> } | null;
          return reply.status(out.status).send(
            body && typeof body === "object"
              ? { ...body, operation: { ...(body.operation ?? {}), replayed: true } }
              : body,
          );
        }
        return {
          invite: {
            id: out.result.id,
            email: lowerEmail,
            name: displayName,
            role: inviteRole,
            schoolId: school.id,
            expiresAt,
          },
          // Copy-link affordance: the one moment the raw URL is available.
          inviteUrl,
          operation: out.operation,
          receipt: toOperationReceiptWire(out.receipt, names),
        };
      } catch (err) {
        if (err instanceof OperationConflictError) {
          return reply.status(409).send({ error: err.message });
        }
        throw err;
      }
    },
  );

  // --- RESEND a pending teacher invite ------------------------------
  // Rotates the token (the previous link stops working) and enqueues a
  // fresh email through the same durable outbox. Guarded by the durable
  // invite rate limits plus a short per-invite cooldown.
  app.post(
    "/api/school/teachers/invites/:id/resend",
    { preHandler: requireSchoolAdmin },
    async (req: any, reply: any) => {
      if (!(await ensureSchoolPermission(req, reply, Permission.TeacherCreate))) return;
      const school = await resolveSchool(req, reply);
      if (!school) return;
      const { id } = req.params as { id: string };

      if (!(await enforceInviteRateLimit(db, reply, req.user.sub, req.tenantId))) return;
      if (await inviteEmailRecentlyEnqueued(db, id)) {
        return reply
          .status(429)
          .header("Retry-After", "60")
          .send({ error: "An email for this invite was just sent. Try again in a minute." });
      }

      const rawToken = crypto.randomBytes(32).toString("base64url");
      const expiresAt = new Date(Date.now() + INVITE_TTL_HOURS * 3600 * 1000);

      try {
        const out = await runAdminOperation<{ email: string; name: string }>(db, {
          ...inviteActors(req.user),
          tenantId: req.tenantId,
          schoolId: school.id,
          capability: "school.staff.invite.resend",
          resourceType: "district_admin_invite",
          resourceId: id,
          sourceService: IDENTITY_SOURCE,
          ipAddress: req.ip ?? null,
          userAgent: (req.headers["user-agent"] as string) ?? null,
          mutate: async (tx: any) => {
            const [invite] = await tx
              .select()
              .from(districtAdminInvites)
              .where(
                and(
                  eq(districtAdminInvites.id, id),
                  eq(districtAdminInvites.schoolId, school.id),
                  eq(districtAdminInvites.role, "TEACHER"),
                ),
              )
              .limit(1)
              .for("update");
            if (!invite || invite.acceptedAt || invite.revokedAt) {
              throw new OperationConflictError("Invite is no longer pending.");
            }
            await tx
              .update(districtAdminInvites)
              .set({ tokenHash: hashInviteToken(rawToken), expiresAt })
              .where(eq(districtAdminInvites.id, id));
            return { email: invite.email, name: invite.name ?? "" };
          },
          resourceNameOf: (i) => i.name || i.email,
          audit: (i) => ({
            action: "teacher.invite_resent",
            details: { email: i.email, tokenRotated: true },
          }),
          deliveries: (i) => [
            {
              eventType: INVITE_EMAIL_EVENT,
              audience: "comms-svc",
              payload: {
                inviteId: id,
                to: i.email,
                name: i.name,
                schoolName: school.name,
                inviteUrl: inviteUrlFor(rawToken),
              },
              idempotencySuffix: `resend-${Date.now()}`,
            },
          ],
          receipt: () => ({ actionLabel: "Resend teacher invite" }),
        });
        if (out.replayed) return reply.status(out.status).send(out.body);
        return {
          ok: true,
          invite: { id, expiresAt },
          operation: out.operation,
          receipt: toOperationReceiptWire(out.receipt, await actorNames(req.user)),
        };
      } catch (err) {
        if (err instanceof OperationConflictError) {
          return reply.status(409).send({ error: err.message });
        }
        throw err;
      }
    },
  );

  // --- COPY-LINK for a pending teacher invite -----------------------
  // The stored row holds only the token HASH, so producing a link must
  // rotate the token: the fresh URL is returned exactly once and every
  // earlier link (emailed or copied) stops working. Audited, no email.
  app.post(
    "/api/school/teachers/invites/:id/link",
    { preHandler: requireSchoolAdmin },
    async (req: any, reply: any) => {
      if (!(await ensureSchoolPermission(req, reply, Permission.TeacherCreate))) return;
      const school = await resolveSchool(req, reply);
      if (!school) return;
      const { id } = req.params as { id: string };

      if (!(await enforceInviteRateLimit(db, reply, req.user.sub, req.tenantId))) return;

      const rawToken = crypto.randomBytes(32).toString("base64url");
      const expiresAt = new Date(Date.now() + INVITE_TTL_HOURS * 3600 * 1000);

      try {
        const out = await runAdminOperation<{ email: string }>(db, {
          ...inviteActors(req.user),
          tenantId: req.tenantId,
          schoolId: school.id,
          capability: "school.staff.invite.link",
          resourceType: "district_admin_invite",
          resourceId: id,
          sourceService: IDENTITY_SOURCE,
          ipAddress: req.ip ?? null,
          userAgent: (req.headers["user-agent"] as string) ?? null,
          mutate: async (tx: any) => {
            const [invite] = await tx
              .select()
              .from(districtAdminInvites)
              .where(
                and(
                  eq(districtAdminInvites.id, id),
                  eq(districtAdminInvites.schoolId, school.id),
                  eq(districtAdminInvites.role, "TEACHER"),
                ),
              )
              .limit(1)
              .for("update");
            if (!invite || invite.acceptedAt || invite.revokedAt) {
              throw new OperationConflictError("Invite is no longer pending.");
            }
            await tx
              .update(districtAdminInvites)
              .set({ tokenHash: hashInviteToken(rawToken), expiresAt })
              .where(eq(districtAdminInvites.id, id));
            return { email: invite.email };
          },
          resourceNameOf: (i) => i.email,
          // The audit row records THAT a link was produced — never the link.
          audit: (i) => ({
            action: "teacher.invite_link_created",
            details: { email: i.email, tokenRotated: true },
          }),
          receipt: () => ({ actionLabel: "Copy invite link" }),
        });
        if (out.replayed) return reply.status(out.status).send(out.body);
        return {
          ok: true,
          inviteUrl: inviteUrlFor(rawToken),
          expiresAt,
          operation: out.operation,
          receipt: toOperationReceiptWire(out.receipt, await actorNames(req.user)),
        };
      } catch (err) {
        if (err instanceof OperationConflictError) {
          return reply.status(409).send({ error: err.message });
        }
        throw err;
      }
    },
  );

  // --- REVOKE a pending teacher invite -----------------------------
  // C3: revoking a pending staff invite is a school-admin access revocation
  // and now requires a fresh step-up grant in the `access:revoke` scope
  // (same requireStepUp machinery + ADMIN_ENTERPRISE_STEP_UP_AUTH rollout
  // flag as every identity-svc step-up route). A refused step-up answers
  // 403 { code: "STEP_UP_REQUIRED", scope: "access:revoke" } before any write.
  app.delete(
    "/api/school/teachers/invites/:id",
    { preHandler: [requireSchoolAdmin, requireStepUp(ACCESS_REVOKE_SCOPE)] },
    async (req: any, reply: any) => {
      if (!(await ensureSchoolPermission(req, reply, Permission.UserManage))) return;
      const school = await resolveSchool(req, reply);
      if (!school) return;
      const { id } = req.params as { id: string };

      const [invite] = await db
        .select()
        .from(districtAdminInvites)
        .where(
          and(
            eq(districtAdminInvites.id, id),
            eq(districtAdminInvites.schoolId, school.id),
            eq(districtAdminInvites.role, "TEACHER"),
          ),
        )
        .limit(1);
      if (!invite) return reply.status(404).send({ error: "Invite not found", code: "invite_not_found" });
      if (invite.acceptedAt) {
        return reply
          .status(400)
          .send({ error: "Cannot revoke an accepted invite", code: "invite_already_accepted" });
      }
      // A repeat revoke is a no-op: revoked_at keeps the first time and no
      // second audit row or receipt is written (lib/invite-revoke.ts).
      if (invite.revokedAt) return ALREADY_REVOKED;
      const names = await actorNames(req.user);

      // Revocation is transactional with its audit row AND it cancels any
      // not-yet-delivered invite email: a revoked invitation whose email
      // goes out afterwards is exactly the split-brain the lifecycle bans.
      // The canceled rows dead-letter with an explicit reason — truthful
      // (never sent, will not retry) rather than deleted.
      const run = await runInviteRevoke(() => runAdminOperation<{ canceledEmails: number }>(db, {
        ...inviteActors(req.user),
        tenantId: req.tenantId,
        schoolId: school.id,
        capability: "school.staff.invite.revoke",
        resourceType: "district_admin_invite",
        resourceId: id,
        sourceService: IDENTITY_SOURCE,
        ipAddress: req.ip ?? null,
        userAgent: (req.headers["user-agent"] as string) ?? null,
        mutate: async (tx: any) => {
          // Only a pending invite: a concurrent revoke rolls this one back
          // before its audit row and receipt.
          await markInviteRevokedOrThrow(tx, id);
          const canceled = await tx
            .update(adaptiveEventOutbox)
            .set({ status: "dead_letter", lastError: "invite revoked before delivery" })
            .where(
              and(
                eq(adaptiveEventOutbox.eventType, INVITE_EMAIL_EVENT),
                sql`${adaptiveEventOutbox.payload} ->> 'inviteId' = ${id}`,
                inArray(adaptiveEventOutbox.status, ["pending", "failed"]),
              ),
            )
            .returning({ id: adaptiveEventOutbox.id });
          return { canceledEmails: canceled.length };
        },
        audit: (r) => ({
          action: "teacher.invite_revoked",
          details: { email: invite.email, canceledEmails: r.canceledEmails },
        }),
        resourceNameOf: () => invite.email,
        receipt: () => ({ actionLabel: "Revoke teacher invite" }),
      }));
      if (run.missed) {
        if ((await inviteStateAfterMiss(db, id)) === "accepted")
          return reply
            .status(400)
            .send({ error: "Cannot revoke an accepted invite", code: "invite_already_accepted" });
        return ALREADY_REVOKED;
      }
      const out = run.value;

      return out.replayed
        ? { success: true }
        : { success: true, operation: out.operation, receipt: toOperationReceiptWire(out.receipt, names) };
    },
  );

  // --- DEACTIVATE a teacher (C3/C7: school-admin revokes staff access) ---
  // Campus-scoped: the teacher must be a TEACHER whose primary school is
  // the campus requireSchoolAdmin resolved for the caller (a sibling
  // campus's teacher is a typed 404 — not visible, not "forbidden"). Same
  // step-up scope as the invite revoke. The deactivation, the revocation of
  // the teacher's refresh sessions, the audit row and the operation receipt
  // commit together.
  app.post(
    "/api/school/teachers/:id/deactivate",
    { preHandler: [requireSchoolAdmin, requireStepUp(ACCESS_REVOKE_SCOPE)] },
    async (req: any, reply: any) => {
      if (!(await ensureSchoolPermission(req, reply, Permission.UserManage))) return;
      const school = await resolveSchool(req, reply);
      if (!school) return;
      const { id } = req.params as { id: string };
      const reason =
        typeof (req.body as any)?.reason === "string" ? String((req.body as any).reason).slice(0, 500) : null;

      const [teacher] = await db
        .select({
          id: users.id,
          name: users.name,
          role: users.role,
          deactivatedAt: users.deactivatedAt,
        })
        .from(users)
        .where(
          and(
            eq(users.id, id),
            eq(users.tenantId, req.tenantId),
            eq(users.schoolId, school.id),
            eq(users.role, "TEACHER"),
          ),
        )
        .limit(1);
      if (!teacher) {
        return reply.status(404).send({ error: "Teacher not found at this school", code: "staff_not_found" });
      }
      if (teacher.id === req.user.sub) {
        return reply.status(403).send({ error: "You cannot deactivate yourself", code: "self_action" });
      }
      if (teacher.deactivatedAt) {
        return reply.status(409).send({
          error: "Teacher is already deactivated",
          code: "already_deactivated",
          deactivatedAt: teacher.deactivatedAt,
        });
      }

      const names = await actorNames(req.user);
      const deactivatedAt = new Date();
      try {
        const out = await runAdminOperation<{ sessionsRevoked: number }>(db, {
          ...inviteActors(req.user),
          tenantId: req.tenantId,
          schoolId: school.id,
          capability: "school.staff.deactivate",
          resourceType: "user",
          resourceId: id,
          resourceNameOf: () => teacher.name,
          sourceService: IDENTITY_SOURCE,
          reason,
          requestedAt: deactivatedAt,
          ipAddress: req.ip ?? null,
          userAgent: (req.headers["user-agent"] as string) ?? null,
          mutate: async (tx: any) => {
            const [row] = await tx
              .update(users)
              .set({ deactivatedAt, updatedAt: deactivatedAt })
              .where(and(eq(users.id, id), isNull(users.deactivatedAt)))
              .returning({ id: users.id });
            if (!row) throw new OperationConflictError("Teacher is already deactivated");
            const revoked = await tx
              .delete(sessions)
              .where(eq(sessions.userId, id))
              .returning({ id: sessions.id });
            return { sessionsRevoked: revoked.length };
          },
          audit: (r) => ({
            action: "teacher.deactivated",
            details: { name: teacher.name, reason, sessionsRevoked: r.sessionsRevoked },
          }),
          receipt: () => ({ actionLabel: "Deactivate teacher" }),
          idempotency: {
            route: "identity.school.teacher.deactivate",
            key: idempotencyKeyFrom(req),
            response: (r, operation, receipt) => ({
              status: 200,
              body: {
                success: true,
                user: { id, deactivatedAt: deactivatedAt.toISOString() },
                sessionsRevoked: r.sessionsRevoked,
                operation,
                receipt: toOperationReceiptWire(receipt, names),
              },
            }),
          },
        });
        if (out.replayed) {
          const body = out.body as { operation?: Record<string, unknown> } | null;
          return reply.status(out.status).send(
            body && typeof body === "object"
              ? { ...body, operation: { ...(body.operation ?? {}), replayed: true } }
              : body,
          );
        }
        return {
          success: true,
          user: { id, deactivatedAt: deactivatedAt.toISOString() },
          sessionsRevoked: out.result.sessionsRevoked,
          operation: out.operation,
          receipt: toOperationReceiptWire(out.receipt, names),
        };
      } catch (err) {
        if (err instanceof OperationConflictError) {
          return reply.status(409).send({ error: err.message, code: "already_deactivated" });
        }
        throw err;
      }
    },
  );

  // --- RELEASE a learner (round 2 / R: left the district or graduated) ---
  // Campus-scoped exactly like teacher deactivate: the learner must be at the
  // campus requireSchoolAdmin resolved for the caller (a sibling campus's
  // learner is a typed 404 — not visible). Same `access:revoke` step-up
  // (operation key learner.district.release). One transaction ends every
  // school/district relationship, writes the ledger, audit and receipt, and
  // enqueues the billing (seat + coverage) and guardian-notice deliveries.
  // See ../lib/learner-release.ts.
  app.post(
    "/api/school/learners/:learnerId/release",
    { preHandler: [requireSchoolAdmin, requireStepUp(ACCESS_REVOKE_SCOPE)] },
    async (req: any, reply: any) => {
      if (!(await ensureSchoolPermission(req, reply, Permission.UserManage))) return;
      const school = await resolveSchool(req, reply);
      if (!school) return;
      const parsed = parseReleaseBody(req.body);
      if (!parsed.ok) return reply.status(422).send(parsed.body);
      const { learnerId } = req.params as { learnerId: string };
      const target = await loadReleaseTarget(db, { tenantId: req.tenantId, schoolId: school.id }, learnerId);
      if (!target) {
        return reply.status(404).send({ error: "Learner not found at this school", code: "learner_not_found" });
      }
      const out = await runLearnerRelease(
        {
          db,
          tenantId: req.tenantId,
          schoolId: school.id,
          user: req.user,
          actors: inviteActors(req.user),
          idempotencyKey: idempotencyKeyFrom(req),
          capability: "school.learner.release",
          route: "identity.school.learner.release",
          ipAddress: req.ip ?? null,
          userAgent: (req.headers["user-agent"] as string) ?? null,
        },
        target,
        parsed.value,
      );
      return reply.status(out.status).send(out.body);
    },
  );

  // ------------------------------------------------------------------
  // Learner directory (contract C-1 + the legacy roster shape).
  //
  // Two response shapes from one route, chosen by the REQUEST:
  //   - Any of ?q= ?limit= ?cursor= ?sort= ?view= present → the PAGED
  //     directory envelope (GridPage-shaped: rows/total/asOf/nextCursor/
  //     prevCursor/missingSources/hiddenColumns + serverSearched:true).
  //     Search, sort, view filters and pagination all run in SQL, so a
  //     3,000-learner secondary school never downloads its full roster
  //     for a directory page or a command-palette search.
  //   - No directory params → the legacy `{ school, learners }` roster,
  //     unchanged for existing consumers.
  //
  // What the paged rows serve is only what identity-svc can serve
  // TRUTHFULLY:
  //   - `baseline` from learner_profiles (one row per learner, written
  //     when the adaptive baseline finalises): "complete" | "notStarted".
  //   - the `services` view from finalised iep_profiles rows.
  //   - `enrollment` has no source-of-record column anywhere, so it is
  //     null and NAMED in missingSources — never fabricated.
  // ------------------------------------------------------------------
  const LEARNER_PAGE_LIMIT_MAX = 100;
  const LEARNER_PAGE_LIMIT_DEFAULT = 50;
  const LEARNER_VIEWS = new Set(["all", "needsBaseline", "services"]);

  const decodeCursor = (raw: string | undefined): number => {
    if (!raw) return 0;
    try {
      const parsed = JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as { o?: unknown };
      const offset = Number(parsed?.o);
      return Number.isFinite(offset) && offset >= 0 ? Math.floor(offset) : 0;
    } catch {
      return 0;
    }
  };
  const encodeCursor = (offset: number): string =>
    Buffer.from(JSON.stringify({ o: offset }), "utf8").toString("base64url");

  app.get(
    "/api/school/learners",
    { preHandler: requireSchoolAdmin },
    async (req: any, reply: any) => {
      if (!(await ensureSchoolPermission(req, reply, Permission.LearnerRead))) return;
      const school = await resolveSchool(req, reply);
      if (!school) return;

      const query = (req.query ?? {}) as {
        q?: string;
        limit?: string;
        cursor?: string;
        sort?: string;
        dir?: string;
        view?: string;
      };
      const paged =
        query.q !== undefined ||
        query.limit !== undefined ||
        query.cursor !== undefined ||
        query.sort !== undefined ||
        query.view !== undefined;

      if (!paged) {
        const rows = await db
          .select({
            id: learners.id,
            userId: learners.userId,
            parentId: learners.parentId,
            name: learners.name,
            gradeLevel: learners.gradeLevel,
            functioningLevel: learners.functioningLevel,
            schoolId: learners.schoolId,
            createdAt: learners.createdAt,
          })
          .from(learners)
          .where(and(eq(learners.schoolId, school.id), eq(learners.tenantId, req.tenantId), isNull(learners.districtReleasedAt)))
          .orderBy(learners.createdAt);

        return {
          school,
          learners: rows,
        };
      }

      // ---- Contract C-1: paged, server-searched directory ----
      const needle = String(query.q ?? "").trim();
      const view = LEARNER_VIEWS.has(String(query.view ?? "")) ? String(query.view) : "all";
      const limit = Math.min(
        LEARNER_PAGE_LIMIT_MAX,
        Math.max(1, Number.parseInt(query.limit ?? "", 10) || LEARNER_PAGE_LIMIT_DEFAULT),
      );
      const offset = decodeCursor(query.cursor);
      const sortKey = query.sort === "gradeLevel" ? "gradeLevel" : "name";
      const desc_ = query.dir === "desc";

      const conditions = [
        eq(learners.schoolId, school.id),
        eq(learners.tenantId, req.tenantId),
        isNull(learners.districtReleasedAt),
      ];
      if (needle) {
        conditions.push(ilike(learners.name, `%${needle.replace(/[%_\\]/g, "\\$&")}%`));
      }
      if (view === "needsBaseline") {
        // No finalised baseline profile: the adaptive baseline writes ONE
        // learner_profiles row per learner when it completes.
        conditions.push(
          notExists(
            db
              .select({ one: learnerProfiles.id })
              .from(learnerProfiles)
              .where(eq(learnerProfiles.learnerId, learners.id)),
          ),
        );
      }
      if (view === "services") {
        conditions.push(
          exists(
            db
              .select({ one: iepProfiles.id })
              .from(iepProfiles)
              .where(
                and(
                  eq(iepProfiles.learnerId, learners.id),
                  eq(iepProfiles.lifecycleState, "finalised"),
                ),
              ),
          ),
        );
      }
      const where = and(...conditions);

      // Grade levels are strings ("K", "1"…"12"): length-then-value keeps
      // 2 before 10 without pretending the column is numeric.
      const gradeOrder = sql`length(coalesce(${learners.gradeLevel}, '')), coalesce(${learners.gradeLevel}, '')`;
      const orderBy =
        sortKey === "gradeLevel"
          ? desc_
            ? sql`length(coalesce(${learners.gradeLevel}, '')) DESC, coalesce(${learners.gradeLevel}, '') DESC, ${learners.name} ASC`
            : sql`${gradeOrder}, ${learners.name} ASC`
          : desc_
            ? sql`${learners.name} DESC`
            : sql`${learners.name} ASC`;

      const [rows, [totalRow]] = await Promise.all([
        db
          .select({
            id: learners.id,
            userId: learners.userId,
            name: learners.name,
            gradeLevel: learners.gradeLevel,
            schoolId: learners.schoolId,
            baselineCompletedAt: learnerProfiles.baselineCompletedAt,
          })
          .from(learners)
          .leftJoin(learnerProfiles, eq(learnerProfiles.learnerId, learners.id))
          .where(where)
          .orderBy(orderBy)
          .limit(limit)
          .offset(offset),
        db.select({ count: count() }).from(learners).where(where),
      ]);

      const total = Number(totalRow?.count ?? 0);
      return {
        school,
        rows: (rows as Array<{
          id: string;
          userId: string | null;
          name: string;
          gradeLevel: string | null;
          schoolId: string | null;
          baselineCompletedAt: Date | string | null;
        }>).map((row) => ({
          id: row.id,
          userId: row.userId,
          name: row.name,
          gradeLevel: row.gradeLevel,
          schoolId: row.schoolId,
          // No source-of-record enrollment column exists anywhere — null,
          // and named in missingSources below. Never fabricated.
          enrollment: null,
          baseline: row.baselineCompletedAt ? "complete" : "notStarted",
        })),
        total,
        asOf: new Date().toISOString(),
        nextCursor: offset + limit < total ? encodeCursor(offset + limit) : null,
        prevCursor: offset > 0 ? encodeCursor(Math.max(0, offset - limit)) : null,
        serverSearched: true,
        missingSources: ["enrollment"],
        hiddenColumns: [],
      };
    },
  );

  app.get(
    "/api/school/learners/:learnerId",
    { preHandler: requireSchoolAdmin },
    async (req: any, reply: any) => {
      if (!(await ensureSchoolPermission(req, reply, Permission.LearnerRead))) return;
      const school = await resolveSchool(req, reply);
      if (!school) return;
      const { learnerId } = req.params as { learnerId: string };

      const [learner] = await db
        .select()
        .from(learners)
        .where(
          and(
            eq(learners.id, learnerId),
            eq(learners.schoolId, school.id),
            eq(learners.tenantId, req.tenantId),
          ),
        )
        .limit(1);
      if (!learner) {
        // Round 2 / R: a learner released FROM this campus gets the typed
        // denial (the school's access ended), not a bare "not found".
        const released = await loadReleaseTarget(db, { tenantId: req.tenantId, schoolId: school.id }, learnerId);
        const denial = releasedLearnerDenial(released);
        if (denial) return reply.status(403).send(denial);
        return reply.status(404).send({ error: "Learner not found in your school", code: "learner_not_found" });
      }

      // School staff get the age band and placement fields, never the date of birth.
      return { school, learner: presentLearner(learner, { includeDateOfBirth: false }) };
    },
  );

  app.post(
    "/api/school/learners",
    { preHandler: requireSchoolAdmin },
    async (req: any, reply: any) => {
      if (!(await ensureSchoolPermission(req, reply, Permission.LearnerCreate))) return;
      const school = await resolveSchool(req, reply);
      if (!school) return;

      const body = (req.body || {}) as {
        name?: string;
        dateOfBirth?: string;
        gradeLevel?: string;
        functioningLevel?: string;
        communicationMode?: string;
        diagnoses?: string[];
        zipCode?: string;
        country?: string;
        region?: string;
        preferredLanguage?: string;
      };
      if (
        body.region !== undefined &&
        (typeof body.region !== "string" || body.region.length > 100 || /[\u0000-\u001f\u007f]/.test(body.region))
      ) {
        return reply.status(400).send({ error: "invalid_region" });
      }
      const region = typeof body.region === "string" ? body.region.trim() || null : null;
      const displayName = String(body.name || "").trim();
      if (!displayName) {
        return reply.status(400).send({ error: "name is required" });
      }
      // Same grade-placement rules as the parent create (typed 400s, never a
      // 500 from `new Date(...)`); a school may add a learner with neither a
      // grade nor a date of birth (the guardian is asked later).
      const loc = placementLocation(body as Record<string, unknown>);
      if (!loc.ok) return reply.status(loc.refusal.status).send(loc.refusal.body);
      const placement = placementForCreate(body, loc.location, { gradeOptional: true });
      if (!placement.ok) return reply.status(placement.refusal.status).send(placement.refusal.body);
      const placed = placement.columns;

      // D-11 / D-13: the placeholder family, the learner user, the learner and
      // the district seat claim commit together. A refused or failed seat claim
      // rolls the learner back, so a school can never leave an orphan learner
      // that silently resolves to the Free plan.
      class SeatClaimRefused extends Error {
        constructor(readonly refusal: { code: string; error: string; total?: number; used?: number }) {
          super(refusal.error);
        }
      }
      let placeholderParent: any;
      let learnerUser: any;
      let learner: any;
      let seat: { assigned: boolean; reason?: string; contractId?: string; planId?: string };
      try {
        ({ placeholderParent, learnerUser, learner, seat } = await db.transaction(async (tx: any) => {
          const [parentRow] = await tx
            .insert(users)
            .values({
              tenantId: req.tenantId,
              name: `${displayName} Family`,
              role: "PARENT",
              schoolId: school.id,
            } as any)
            .returning();

          const [learnerUserRow] = await tx
            .insert(users)
            .values({
              tenantId: req.tenantId,
              name: displayName,
              role: "LEARNER",
              schoolId: school.id,
            } as any)
            .returning();

          const placeholderParent = parentRow;
          const learnerUser = learnerUserRow;
          let learnerRow: any;
          try {
            // A savepoint, so a failed extended insert does not abort the
            // outer transaction before the minimal retry.
            [learnerRow] = await tx.transaction(async (sp: any) =>
              sp
                .insert(learners)
                .values({
                  tenantId: req.tenantId,
                  userId: learnerUser.id,
                  parentId: placeholderParent.id,
                  schoolId: school.id,
                  name: displayName,
                  dateOfBirth: placed.dateOfBirth ?? undefined,
                  gradeLevel: placed.gradeLevel ?? undefined,
                  gradeSource: placed.gradeSource,
                  gradeSchoolYear: placed.gradeSchoolYear,
                  gradeRuleVersion: placed.gradeRuleVersion,
                  gradeNeedsConfirmation: placed.gradeNeedsConfirmation,
                  functioningLevel: body.functioningLevel,
                  communicationMode: body.communicationMode,
                  diagnoses: body.diagnoses || [],
                  zipCode: body.zipCode,
                  country: body.country ?? null,
                  region,
                  // Enrolled-grade keys so lesson generation has a real grade
                  // target from day one (baseline later refines delivery_level).
                  curriculumAlignment: alignmentWithEnrolledGrade(null, placed.gradeLevel),
                } as any)
                .returning(),
            );
          } catch (err) {
            // The error's message can carry the query parameters (a date of
            // birth among them): log its class and code only.
            const e = err as { name?: string; code?: string; cause?: { code?: string } };
            logger.warn("school learner extended insert failed", { err: e?.name, code: e?.code ?? e?.cause?.code });
            [learnerRow] = await tx
              .insert(learners)
              .values({
                tenantId: req.tenantId,
                userId: learnerUser.id,
                parentId: placeholderParent.id,
                schoolId: school.id,
                name: displayName,
                zipCode: body.zipCode ?? null,
                country: body.country ?? null,
                region,
              } as any)
              .returning();
          }

          // J1.2: assign the school-provisioned learner to the district's seat
          // pool and write their per-learner contract plan assignment, inside
          // this transaction.
          const { claimEnterpriseSeatForLearner } = await import("../lib/enterprise-seat-claim.js");
          const claimed = await claimEnterpriseSeatForLearner(tx, {
            tenantId: req.tenantId,
            learnerId: learnerRow.id,
            accountOwnerId: placeholderParent.id,
            schoolId: school.id,
            assignedBy: req.user?.sub ?? null,
          });
          if (!claimed.ok) throw new SeatClaimRefused(claimed);
          const seatOutcome = claimed.skipped
            ? { assigned: false, reason: "tenant_not_seat_licensed_or_no_pool" }
            : { assigned: true, contractId: claimed.contractId, planId: claimed.planId };
          return { placeholderParent, learnerUser, learner: learnerRow, seat: seatOutcome };
        }));
      } catch (err) {
        if (err instanceof SeatClaimRefused) {
          return reply.status(409).send({
            error: err.refusal.error,
            code: err.refusal.code,
            seatLimit: err.refusal.total,
            currentSeats: err.refusal.used,
          });
        }
        logger.error("school learner create rolled back: seat claim or insert failed", { err: String(err) });
        return reply.status(503).send({
          error: "The learner could not be created because their district seat could not be assigned. Nothing was saved; try again.",
          code: "seat_claim_failed",
        });
      }
      if (!seat.assigned) {
        // Visible, not silent: the learner exists but holds no contract seat,
        // so they resolve to the Free plan until one is assigned.
        logger.warn("school learner created without a contract seat", {
          learnerId: learner.id,
          tenantId: req.tenantId,
          reason: seat.reason,
        });
      }

      if (body.preferredLanguage) {
        await db
          .insert(languageProfiles)
          .values({
            learnerId: learner.id,
            primaryLanguage: body.preferredLanguage,
            preferredInstructionLanguage: body.preferredLanguage,
          } as any)
          .catch(() => {});
      }


      try {
        await appendAudit(db, "admin_audit_log", adminAuditLog, {
          tenantId: req.tenantId,
          action: "learner.created",
          actorId: req.user.sub,
          actorEmail: req.user.email,
          actorRole: req.user.role,
          onBehalfOfId: null,
          resourceType: "learner",
          resourceId: learner.id,
          details: { name: displayName, schoolId: school.id, userId: learnerUser.id },
          ipAddress: req.ip ?? null,
          userAgent: (req.headers["user-agent"] as string) ?? null,
        });
      } catch (err) {
        logger.warn("school learner audit append failed", { err: String(err) });
      }

      return reply.status(201).send({
        learner: presentLearner(learner, { includeDateOfBirth: false }),
        user: { id: learnerUser.id, name: learnerUser.name, role: learnerUser.role },
        seat,
        placeholderParent: { id: placeholderParent.id, name: placeholderParent.name },
      });
    },
  );

  // --- LIST therapists (tenant directory) ----------------------------
  // The school-scope therapist DIRECTORY (Round 3 / rebalance-caseload
  // follow-up). Therapists serve at TENANT level in this codebase (the
  // caseload drilldown verifies users.tenantId, not users.schoolId), so
  // the directory is tenant-scoped — every therapist a caseload could be
  // rebalanced to. StaffRead-gated like the teacher list; deactivated
  // rows are included WITH their deactivatedAt so consumers can filter
  // honestly instead of silently hiding history.
  app.get(
    "/api/school/therapists",
    { preHandler: requireSchoolAdmin },
    async (req: any, reply: any) => {
      if (!(await ensureSchoolPermission(req, reply, Permission.StaffRead))) return;
      const therapists = await db
        .select({
          id: users.id,
          email: users.email,
          name: users.name,
          schoolId: users.schoolId,
          deactivatedAt: users.deactivatedAt,
          lastLoginAt: users.lastLoginAt,
          createdAt: users.createdAt,
        })
        .from(users)
        .where(and(eq(users.tenantId, req.tenantId), eq(users.role, "THERAPIST")))
        .orderBy(users.name);
      return { therapists };
    },
  );

  // --- MY school assignments (campus scope switcher) -----------------
  // The caller's OWN durable school assignments with real school names —
  // the read model behind the in-tenant campus switcher (Round 3). Same
  // resolver the token minter uses (school_admin_assignments + the legacy
  // users.schoolId pin), so what the switcher offers is exactly what
  // `hasSchoolAssignment` will authorize on the school-scoped routes.
  // No extra permission gate: this is the caller's own assignment list,
  // already implied by passing the requireSchoolAdmin role gate.
  app.get(
    "/api/school/assignments",
    { preHandler: requireSchoolAdmin },
    async (req: any) => {
      const sub = req.user?.sub as string;
      const assignments = await loadSchoolAssignments(db, sub, req.tenantId);
      const ids = assignments.map((a) => a.schoolId);
      const nameById = new Map<string, string>();
      if (ids.length > 0) {
        const rows = await db
          .select({ id: schools.id, name: schools.name })
          .from(schools)
          .where(and(inArray(schools.id, ids), eq(schools.tenantId, req.tenantId)));
        for (const r of rows) nameById.set(r.id, r.name);
      }
      return {
        assignments: assignments.map((a) => ({
          schoolId: a.schoolId,
          schoolName: nameById.get(a.schoolId) ?? null,
          role: a.role,
        })),
        primarySchoolId: (req.user?.schoolId as string | undefined) ?? null,
      };
    },
  );

  // --- DURABLE SAVED DIRECTORY VIEWS (Prompt 5, item 8) ---------------
  //
  // A saved view is a NAMED QUERY over one campus directory surface —
  // persisted server-side (admin_saved_views) so it survives logout/login
  // and follows the administrator across devices. `query` stores the
  // surface's URL-PARAM representation (string → string): applying a view
  // replays those params through the surface's existing validator, so a
  // stale row can never crash a directory.
  //
  // Personal views are plain owner-pinned CRUD — they are UI state, not an
  // administrative mutation, so they do not ride the runAdminOperation
  // lifecycle. SHARED views are different: publishing a view to (or
  // withdrawing one from) every administrator of the campus is a management
  // act, so any transition that touches `shared` is UserManage-gated.
  const SAVED_VIEW_SURFACES = new Set(["school-learners", "school-staff"]);
  const SAVED_VIEWS_PER_SURFACE_MAX = 50;

  /** Bounded, string-only URL-param bag — anything else is refused. */
  function sanitizeViewQuery(raw: unknown): Record<string, string> | null {
    if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
    const entries = Object.entries(raw as Record<string, unknown>);
    if (entries.length > 24) return null;
    const out: Record<string, string> = {};
    for (const [key, value] of entries) {
      if (typeof value !== "string") return null;
      if (key.length === 0 || key.length > 64 || value.length > 200) return null;
      out[key] = value;
    }
    if (JSON.stringify(out).length > 4096) return null;
    return out;
  }

  const savedViewWire = (
    row: {
      id: string;
      surface: string;
      label: string;
      query: unknown;
      shared: boolean;
      ownerId: string;
      updatedAt: Date;
    },
    callerId: string,
    ownerName?: string | null,
  ) => ({
    id: row.id,
    surface: row.surface,
    label: row.label,
    query: row.query as Record<string, string>,
    shared: row.shared,
    own: row.ownerId === callerId,
    // Owner identity only travels on shared views — a personal view is
    // always the caller's own.
    ownerName: row.shared && row.ownerId !== callerId ? (ownerName ?? null) : null,
    updatedAt: row.updatedAt.toISOString(),
  });

  // LIST: the caller's personal views + the campus's shared views for one
  // surface. No extra permission gate — a view's query is UI state, and the
  // rows are already scoped to a school the caller passed requireSchoolAdmin
  // for (same rationale as /api/school/assignments).
  app.get(
    "/api/school/views",
    { preHandler: requireSchoolAdmin },
    async (req: any, reply: any) => {
      const school = await resolveSchool(req, reply);
      if (!school) return;
      const surface = String((req.query as { surface?: string }).surface ?? "");
      if (!SAVED_VIEW_SURFACES.has(surface)) {
        return reply.status(400).send({ error: "Unknown surface" });
      }
      const callerId = req.user.sub as string;
      const rows = await db
        .select({
          id: adminSavedViews.id,
          surface: adminSavedViews.surface,
          label: adminSavedViews.label,
          query: adminSavedViews.query,
          shared: adminSavedViews.shared,
          ownerId: adminSavedViews.ownerId,
          updatedAt: adminSavedViews.updatedAt,
          ownerName: users.name,
        })
        .from(adminSavedViews)
        .leftJoin(users, eq(users.id, adminSavedViews.ownerId))
        .where(
          and(
            eq(adminSavedViews.tenantId, req.tenantId),
            eq(adminSavedViews.schoolId, school.id),
            eq(adminSavedViews.surface, surface),
            sql`(${adminSavedViews.ownerId} = ${callerId} OR ${adminSavedViews.shared} = true)`,
          ),
        )
        .orderBy(adminSavedViews.shared, adminSavedViews.label);
      return {
        views: rows.map((row: any) => savedViewWire(row, callerId, row.ownerName)),
      };
    },
  );

  // SAVE (upsert by label): saving under one of your existing labels
  // updates that view — "save current view as Overdue baselines" always
  // means the latest query wins. Creating/keeping/withdrawing a SHARED view
  // is UserManage-gated; the personal path is owner-pinned and ungated.
  app.post(
    "/api/school/views",
    { preHandler: requireSchoolAdmin },
    async (req: any, reply: any) => {
      const school = await resolveSchool(req, reply);
      if (!school) return;
      const body = (req.body ?? {}) as {
        surface?: string;
        label?: string;
        query?: unknown;
        shared?: boolean;
      };
      const surface = String(body.surface ?? "");
      if (!SAVED_VIEW_SURFACES.has(surface)) {
        return reply.status(400).send({ error: "Unknown surface" });
      }
      const label = typeof body.label === "string" ? body.label.trim() : "";
      if (label.length === 0 || label.length > 80) {
        return reply.status(400).send({ error: "Label must be 1–80 characters" });
      }
      const query = sanitizeViewQuery(body.query);
      if (!query) {
        return reply.status(400).send({ error: "Invalid view query" });
      }
      const shared = body.shared === true;
      const callerId = req.user.sub as string;

      const [existing] = await db
        .select()
        .from(adminSavedViews)
        .where(
          and(
            eq(adminSavedViews.ownerId, callerId),
            eq(adminSavedViews.schoolId, school.id),
            eq(adminSavedViews.surface, surface),
            eq(adminSavedViews.label, label),
          ),
        )
        .limit(1);

      // Publishing, keeping published, or withdrawing — every transition
      // that involves `shared` on either side is a management act.
      if ((shared || existing?.shared) &&
        !(await ensureSchoolPermission(req, reply, Permission.UserManage))) {
        return;
      }

      if (existing) {
        const [updated] = await db
          .update(adminSavedViews)
          .set({ query, shared, updatedAt: new Date() })
          .where(eq(adminSavedViews.id, existing.id))
          .returning();
        return { view: savedViewWire(updated, callerId) };
      }

      const [{ value: ownedCount }] = await db
        .select({ value: count() })
        .from(adminSavedViews)
        .where(
          and(
            eq(adminSavedViews.ownerId, callerId),
            eq(adminSavedViews.schoolId, school.id),
            eq(adminSavedViews.surface, surface),
          ),
        );
      if (Number(ownedCount) >= SAVED_VIEWS_PER_SURFACE_MAX) {
        return reply.status(400).send({ error: "Saved view limit reached for this directory" });
      }

      try {
        const [created] = await db
          .insert(adminSavedViews)
          .values({
            tenantId: req.tenantId,
            schoolId: school.id,
            ownerId: callerId,
            surface,
            label,
            query,
            shared,
          })
          .returning();
        return reply.status(201).send({ view: savedViewWire(created, callerId) });
      } catch (err: any) {
        // Concurrent save under the same label: the unique index wins the
        // race — settle it as the update the caller meant.
        if (err?.code === "23505") {
          const [updated] = await db
            .update(adminSavedViews)
            .set({ query, shared, updatedAt: new Date() })
            .where(
              and(
                eq(adminSavedViews.ownerId, callerId),
                eq(adminSavedViews.schoolId, school.id),
                eq(adminSavedViews.surface, surface),
                eq(adminSavedViews.label, label),
              ),
            )
            .returning();
          if (updated) return { view: savedViewWire(updated, callerId) };
        }
        throw err;
      }
    },
  );

  // DELETE: owners remove their own views freely; removing a SHARED view
  // (your own or a colleague's) withdraws it from the whole campus and is
  // UserManage-gated. Another owner's PERSONAL view is invisible here —
  // 404, never 403, so this route is not an existence oracle.
  app.delete(
    "/api/school/views/:id",
    { preHandler: requireSchoolAdmin },
    async (req: any, reply: any) => {
      const school = await resolveSchool(req, reply);
      if (!school) return;
      const { id } = req.params as { id: string };
      const callerId = req.user.sub as string;
      const [view] = await db
        .select()
        .from(adminSavedViews)
        .where(
          and(
            eq(adminSavedViews.id, id),
            eq(adminSavedViews.tenantId, req.tenantId),
            eq(adminSavedViews.schoolId, school.id),
          ),
        )
        .limit(1);
      if (!view || (!view.shared && view.ownerId !== callerId)) {
        return reply.status(404).send({ error: "View not found" });
      }
      if (view.shared &&
        !(await ensureSchoolPermission(req, reply, Permission.UserManage))) {
        return;
      }
      await db.delete(adminSavedViews).where(eq(adminSavedViews.id, view.id));
      return { ok: true };
    },
  );
}
