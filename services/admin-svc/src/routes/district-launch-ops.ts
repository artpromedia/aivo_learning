/**
 * District launch backend work orders (admin-svc):
 *   - B01/B04 (OPS3): GET  /api/admin-svc/deployments/:districtId/readiness
 *   - B10/B12 (SA3):  GET  /admin/schools/:schoolId/roster-discrepancies
 *                     PATCH /admin/schools/:schoolId/roster-discrepancies/:issueId
 */
import crypto from "node:crypto";
import type { FastifyInstance } from "fastify";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import {
  adminAuditLog,
  appendAudit,
  classrooms,
  districtAdminInvites,
  districtCampusSetupReceipts,
  districtClassSetupPreferences,
  districtLaunchIdempotency,
  districtLaunchPolicies,
  districtRosterDiscrepancies,
  schoolAdminAssignments,
  schools,
  staffAssignments,
  tenants,
  users,
} from "@aivo/db";
import { requirePlatformPermissionPolicy, requireSchoolAdminPolicy } from "../lib/owner-route-policy.js";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function sha256(value: unknown): string {
  return crypto.createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

function noStore(reply: any) {
  reply.header("Cache-Control", "private, no-store");
  reply.header("X-Content-Type-Options", "nosniff");
}

async function verifySchoolScope(
  db: any,
  caller: { sub: string; role: string; tenantId?: string },
  schoolId: string,
): Promise<{ ok: true; tenantId: string } | { ok: false; status: number; error: string }> {
  if (!UUID_RE.test(schoolId)) return { ok: false, status: 400, error: "invalid_school_id" };
  if (!caller.tenantId) return { ok: false, status: 403, error: "tenant_required" };
  const [school] = await db
    .select({ id: schools.id, tenantId: schools.tenantId })
    .from(schools)
    .where(and(eq(schools.id, schoolId), eq(schools.tenantId, caller.tenantId)))
    .limit(1);
  if (!school) return { ok: false, status: 403, error: "school_not_in_tenant" };

  if (caller.role === "DISTRICT_ADMIN") {
    return { ok: true, tenantId: caller.tenantId };
  }
  if (caller.role === "SCHOOL_ADMIN") {
    const [schoolAdminRow] = await db
      .select({ id: schoolAdminAssignments.id })
      .from(schoolAdminAssignments)
      .where(
        and(
          eq(schoolAdminAssignments.userId, caller.sub),
          eq(schoolAdminAssignments.schoolId, schoolId),
          isNull(schoolAdminAssignments.removedAt),
        ),
      )
      .limit(1);
    if (schoolAdminRow) return { ok: true, tenantId: caller.tenantId };
    const [assignment] = await db
      .select({ id: staffAssignments.id })
      .from(staffAssignments)
      .where(
        and(
          eq(staffAssignments.userId, caller.sub),
          eq(staffAssignments.schoolId, schoolId),
          isNull(staffAssignments.removedAt),
        ),
      )
      .limit(1);
    if (!assignment) {
      const [userRow] = await db
        .select({ schoolId: users.schoolId })
        .from(users)
        .where(and(eq(users.id, caller.sub), eq(users.tenantId, caller.tenantId)))
        .limit(1);
      if (userRow?.schoolId !== schoolId) {
        return { ok: false, status: 403, error: "school_assignment_required" };
      }
    }
    return { ok: true, tenantId: caller.tenantId };
  }
  return { ok: false, status: 403, error: "forbidden" };
}

const PLATFORM_READINESS_ROLES = new Set([
  "PLATFORM_ADMIN",
  "SUPER_ADMIN",
  "OPS_ADMIN",
  "SUPPORT_AGENT",
  "SALES_ADMIN",
]);

export function registerDistrictLaunchPlatformRoutes(app: FastifyInstance, db: any): void {
  // B01/B04: Evidence-bearing deployment readiness projection for OPS3.
  app.get("/api/admin-svc/deployments/:districtId/readiness", { preHandler: requirePlatformPermissionPolicy }, async (req: any, reply) => {
    noStore(reply);
    const actor = req.user ?? req.auth;
    if (!actor?.sub) return reply.code(401).send({ error: "unauthorized" });
    if (!PLATFORM_READINESS_ROLES.has(String(actor.role ?? "").toUpperCase())) {
      return reply.code(403).send({ error: "platform_role_required" });
    }
    const districtId = String((req.params as { districtId?: string }).districtId ?? "").trim();
    if (!UUID_RE.test(districtId)) {
      return reply.code(400).send({ error: "invalid_district_id" });
    }

    const [tenant] = await db
      .select({ id: tenants.id, createdAt: tenants.createdAt })
      .from(tenants)
      .where(eq(tenants.id, districtId))
      .limit(1);
    if (!tenant) return reply.code(404).send({ error: "district_not_found" });

    const [
      schoolRows,
      inviteRows,
      activeUsers,
      policyRows,
      campusReceipts,
      classroomRows,
      enrollmentRes,
      prefRows,
      discoveryRes,
    ] = await Promise.all([
      db.select({ id: schools.id, createdAt: schools.createdAt }).from(schools).where(eq(schools.tenantId, districtId)),
      db.select().from(districtAdminInvites).where(eq(districtAdminInvites.tenantId, districtId)),
      db
        .select({ id: users.id, role: users.role, createdAt: users.createdAt })
        .from(users)
        .where(and(eq(users.tenantId, districtId), isNull(users.deactivatedAt))),
      db.select().from(districtLaunchPolicies).where(eq(districtLaunchPolicies.tenantId, districtId)).limit(1),
      db.select().from(districtCampusSetupReceipts).where(eq(districtCampusSetupReceipts.tenantId, districtId)),
      db.select({ id: classrooms.id, createdAt: classrooms.createdAt }).from(classrooms).where(eq(classrooms.tenantId, districtId)),
      db.execute(sql`
        SELECT count(*)::int AS total, max(ce.enrolled_at) AS latest
        FROM classroom_enrollments ce
        JOIN classrooms c ON c.id = ce.classroom_id
        WHERE c.tenant_id = ${districtId}::uuid AND ce.removed_at IS NULL
      `),
      db.select().from(districtClassSetupPreferences).where(eq(districtClassSetupPreferences.tenantId, districtId)),
      db.execute(sql`
        SELECT count(*)::int AS total, max(created_at) AS latest
        FROM discovery_player_runs
        WHERE tenant_id = ${districtId}::uuid
      `).catch(() => ({ rows: [{ total: 0, latest: null }] })),
    ]);

    const nowIso = new Date().toISOString();
    const policy = policyRows[0] ?? null;
    const daInvites = inviteRows.filter((i: any) => i.role === "DISTRICT_ADMIN" && !i.revokedAt);
    const saInvites = inviteRows.filter((i: any) => i.role === "SCHOOL_ADMIN" && !i.revokedAt && !i.declinedAt);
    const teacherInvites = inviteRows.filter((i: any) => i.role === "TEACHER" && !i.revokedAt && !i.declinedAt);
    const activeDa = activeUsers.filter((u: any) => u.role === "DISTRICT_ADMIN");
    const activeTeachers = activeUsers.filter((u: any) => u.role === "TEACHER");
    const confirmedCampuses = campusReceipts.filter((r: any) => r.confirmed);
    const rowsOf = (res: any): any[] => (Array.isArray(res) ? res : (res?.rows ?? []));
    const enrolledRow = rowsOf(enrollmentRes)[0];
    const enrolledTotal = Number(enrolledRow?.total ?? 0);
    const enrolledLatest = enrolledRow?.latest ? new Date(enrolledRow.latest).toISOString() : undefined;
    const reconciledPrefs = prefRows.filter((p: any) => p.reconciledAt !== null);
    const discoveryRow = rowsOf(discoveryRes)[0];
    const discoveryTotal = Number(discoveryRow?.total ?? 0);
    const discoveryLatest = discoveryRow?.latest ? new Date(discoveryRow.latest).toISOString() : undefined;

    const milestones = [
      {
        id: "contract",
        status: "confirmed",
        asOf: new Date(tenant.createdAt).toISOString(),
        sourceRef: `tenant:${tenant.id}`,
        ownerRole: "Finance",
      },
      {
        id: "provision",
        status: "confirmed",
        asOf: new Date(tenant.createdAt).toISOString(),
        sourceRef: `tenant:${tenant.id}`,
        ownerRole: "Implementation",
      },
      daInvites.length > 0
        ? {
            id: "daInvite",
            status: "confirmed",
            asOf: new Date(daInvites[0].createdAt).toISOString(),
            sourceRef: `invite:${daInvites[0].id}`,
            ownerRole: "Implementation",
          }
        : { id: "daInvite", status: "pending", ownerRole: "Implementation" },
      activeDa.length > 0
        ? {
            id: "daAccept",
            status: "confirmed",
            asOf: new Date(activeDa[0].createdAt).toISOString(),
            sourceRef: `user:${activeDa[0].id}`,
            ownerRole: "District administrator",
          }
        : { id: "daAccept", status: "pending", ownerRole: "District administrator" },
      policy && policy.revision > 1
        ? {
            id: "config",
            status: "confirmed",
            asOf: new Date(policy.updatedAt).toISOString(),
            sourceRef: `policy:${policy.id}:v${policy.revision}`,
            ownerRole: "District administrator",
          }
        : { id: "config", status: "pending", ownerRole: "District administrator" },
      schoolRows.length > 0 && saInvites.length > 0
        ? {
            id: "school",
            status: "confirmed",
            asOf: new Date(saInvites[0].createdAt).toISOString(),
            sourceRef: `school:${schoolRows[0].id}`,
            ownerRole: "District administrator",
          }
        : { id: "school", status: "pending", ownerRole: "District administrator" },
      confirmedCampuses.length > 0
        ? {
            id: "saAccept",
            status: "confirmed",
            asOf: new Date(confirmedCampuses[0].confirmedAt ?? confirmedCampuses[0].updatedAt).toISOString(),
            sourceRef: `campus-receipt:${confirmedCampuses[0].id}`,
            ownerRole: "School administrator",
          }
        : { id: "saAccept", status: "pending", ownerRole: "School administrator" },
      teacherInvites.length > 0
        ? {
            id: "teacherInv",
            status: "confirmed",
            asOf: new Date(teacherInvites[0].createdAt).toISOString(),
            sourceRef: `invite:${teacherInvites[0].id}`,
            ownerRole: "School administrator",
          }
        : { id: "teacherInv", status: "pending", ownerRole: "School administrator" },
      classroomRows.length > 0 && enrolledTotal > 0
        ? {
            id: "roster",
            status: "confirmed",
            asOf: enrolledLatest ?? nowIso,
            sourceRef: `classroom:${classroomRows[0].id}`,
            ownerRole: "School administrator",
          }
        : { id: "roster", status: "pending", ownerRole: "School administrator" },
      activeTeachers.length > 0
        ? {
            id: "tAccept",
            status: "confirmed",
            asOf: new Date(activeTeachers[0].createdAt).toISOString(),
            sourceRef: `user:${activeTeachers[0].id}`,
            ownerRole: "Teacher",
          }
        : { id: "tAccept", status: "pending", ownerRole: "Teacher" },
      reconciledPrefs.length > 0
        ? {
            id: "classConfirm",
            status: "confirmed",
            asOf: new Date(reconciledPrefs[0].reconciledAt ?? reconciledPrefs[0].updatedAt).toISOString(),
            sourceRef: `class-pref:${reconciledPrefs[0].id}`,
            ownerRole: "Teacher",
          }
        : { id: "classConfirm", status: "pending", ownerRole: "Teacher" },
      reconciledPrefs.length > 0 && enrolledTotal > 0
        ? {
            id: "ready",
            status: "confirmed",
            asOf: new Date(reconciledPrefs[0].updatedAt).toISOString(),
            sourceRef: `class-pref:${reconciledPrefs[0].id}`,
            ownerRole: "Teacher",
          }
        : { id: "ready", status: "pending", ownerRole: "Teacher" },
      discoveryTotal > 0
        ? {
            id: "started",
            status: "confirmed",
            asOf: discoveryLatest ?? nowIso,
            sourceRef: `discovery-runs:${districtId}:${discoveryTotal}`,
            ownerRole: "Assessment service",
          }
        : { id: "started", status: "pending", ownerRole: "Assessment service" },
    ];

    const revisionHash = sha256({
      districtId,
      policyRev: policy?.revision ?? 0,
      schoolCount: schoolRows.length,
      confirmedCampuses: confirmedCampuses.length,
      enrolledTotal,
      discoveryTotal,
    }).slice(0, 16);

    return {
      districtId,
      currentRevision: `rev-${revisionHash}`,
      milestones,
    };
  });
}

export function registerDistrictLaunchEnterpriseRoutes(app: FastifyInstance, db: any): void {
  // B10/B12: School-scoped roster discrepancy queue read + resolution (SA3).
  app.get("/admin/schools/:schoolId/roster-discrepancies", { preHandler: requireSchoolAdminPolicy }, async (req: any, reply) => {
    noStore(reply);
    const caller = req.user ?? req.auth;
    if (!caller?.sub) return reply.code(401).send({ error: "unauthorized" });
    const schoolId = String((req.params as { schoolId?: string }).schoolId ?? "");
    const scoped = await verifySchoolScope(db, caller, schoolId);
    if (!scoped.ok) return reply.code(scoped.status).send({ error: scoped.error });

    const statusParam = String((req.query as { status?: string }).status ?? "open");
    const statusFilter = statusParam === "resolved" ? "resolved" : "open";
    const rows = await db
      .select()
      .from(districtRosterDiscrepancies)
      .where(
        and(
          eq(districtRosterDiscrepancies.tenantId, scoped.tenantId),
          eq(districtRosterDiscrepancies.schoolId, schoolId),
          eq(districtRosterDiscrepancies.status, statusFilter),
        ),
      )
      .orderBy(desc(districtRosterDiscrepancies.reportedAt));

    return {
      items: rows.map((r: any) => ({
        id: r.id,
        classId: r.classroomId,
        category: r.category,
        status: r.status,
        revision: String(r.revision),
        readbackRef: r.readbackRef ?? `readback:${r.classroomId}:v${r.revision}`,
      })),
    };
  });

  app.patch("/admin/schools/:schoolId/roster-discrepancies/:issueId", { preHandler: requireSchoolAdminPolicy }, async (req: any, reply) => {
    noStore(reply);
    const caller = req.user ?? req.auth;
    if (!caller?.sub) return reply.code(401).send({ error: "unauthorized" });
    const { schoolId, issueId } = req.params as { schoolId: string; issueId: string };
    const scoped = await verifySchoolScope(db, caller, schoolId);
    if (!scoped.ok) return reply.code(scoped.status).send({ error: scoped.error });
    if (!UUID_RE.test(issueId)) return reply.code(400).send({ error: "invalid_issue_id" });

    const body = (req.body ?? {}) as {
      state?: unknown;
      expectedRevision?: unknown;
      reasonCode?: unknown;
      readbackRef?: unknown;
    };
    const expected = Number(body.expectedRevision);
    const readbackRef = typeof body.readbackRef === "string" ? body.readbackRef.trim() : "";
    const reasonCode = typeof body.reasonCode === "string" ? body.reasonCode.trim() : "";
    if (body.state !== "resolved" || !Number.isSafeInteger(expected) || expected < 1 || !readbackRef || !reasonCode) {
      return reply.code(400).send({ error: "invalid_discrepancy_resolution" });
    }

    const opKey = req.headers["idempotency-key"] as string | undefined;
    const reqHash = sha256({ schoolId, issueId, expected, readbackRef, reasonCode });
    if (opKey) {
      const [replay] = await db
        .select()
        .from(districtLaunchIdempotency)
        .where(
          and(
            eq(districtLaunchIdempotency.tenantId, scoped.tenantId),
            eq(districtLaunchIdempotency.actorId, caller.sub),
            eq(districtLaunchIdempotency.routeKey, `PATCH:/admin/schools/${schoolId}/roster-discrepancies/${issueId}`),
            eq(districtLaunchIdempotency.operationKey, opKey),
          ),
        )
        .limit(1);
      if (replay) {
        if (replay.requestHash !== reqHash) return reply.code(409).send({ error: "idempotency_conflict" });
        return reply.code(replay.statusCode).send(replay.responseBody);
      }
    }

    const [issue] = await db
      .select()
      .from(districtRosterDiscrepancies)
      .where(
        and(
          eq(districtRosterDiscrepancies.id, issueId),
          eq(districtRosterDiscrepancies.tenantId, scoped.tenantId),
          eq(districtRosterDiscrepancies.schoolId, schoolId),
        ),
      )
      .limit(1);
    if (!issue) return reply.code(404).send({ error: "discrepancy_not_found" });
    if (issue.status !== "open") return reply.code(409).send({ error: "discrepancy_already_resolved" });
    if (issue.revision !== expected) return reply.code(409).send({ error: "stale_revision" });

    const now = new Date();
    const [updated] = await db.transaction(async (tx: any) => {
      const rows = await tx
        .update(districtRosterDiscrepancies)
        .set({
          status: "resolved",
          revision: issue.revision + 1,
          readbackRef,
          reasonCode,
          resolvedBy: caller.sub,
          resolvedAt: now,
        })
        .where(
          and(
            eq(districtRosterDiscrepancies.id, issue.id),
            eq(districtRosterDiscrepancies.revision, expected),
          ),
        )
        .returning();
      if (rows.length > 0) {
        // Bump roster_revision on the class setup preference so teacher readback reflects resolution.
        await tx
          .insert(districtClassSetupPreferences)
          .values({
            tenantId: scoped.tenantId,
            schoolId,
            classroomId: issue.classroomId,
            termId: issue.termId,
            rosterRevision: 2,
            reconciledAt: now,
            reconciledBy: caller.sub,
            updatedBy: caller.sub,
          })
          .onConflictDoUpdate({
            target: [
              districtClassSetupPreferences.tenantId,
              districtClassSetupPreferences.classroomId,
              districtClassSetupPreferences.termId,
            ],
            set: {
              rosterRevision: sql`${districtClassSetupPreferences.rosterRevision} + 1`,
              reconciledAt: now,
              reconciledBy: caller.sub,
              updatedBy: caller.sub,
              updatedAt: now,
            },
          });
      }
      return rows;
    });
    if (!updated) return reply.code(409).send({ error: "stale_revision" });

    const payload = {
      id: updated.id,
      state: "resolved",
      status: "resolved",
      revision: String(updated.revision),
      readbackRef: updated.readbackRef,
    };
    if (opKey) {
      await db
        .insert(districtLaunchIdempotency)
        .values({
          tenantId: scoped.tenantId,
          actorId: caller.sub,
          routeKey: `PATCH:/admin/schools/${schoolId}/roster-discrepancies/${issueId}`,
          operationKey: opKey,
          requestHash: reqHash,
          statusCode: 200,
          responseBody: payload,
        })
        .onConflictDoNothing();
    }
    await appendAudit(db, "admin_audit_log", adminAuditLog, {
      action: "school.roster_discrepancy.resolved",
      actorId: caller.sub,
      actorEmail: caller.email ?? "",
      actorRole: caller.role,
      resourceType: "district_roster_discrepancy",
      resourceId: updated.id,
      tenantId: scoped.tenantId,
      details: { schoolId, classId: updated.classroomId, reasonCode, readbackRef, revision: updated.revision },
    });
    return payload;
  });
}
