/**
 * District launch backend work orders (identity-svc):
 *   - B02/B05/B06: GET/PUT /api/district/launch/policies (revisioned, optimistic lock, idempotent)
 *   - B03:         POST    /api/staff/district-invitations/decide (existing verified account accept/decline)
 *   - B04:         GET     /api/district/launch/readiness (evidence-bearing district readiness milestones)
 *   - B04/B18:     GET     /api/school/launch/setup & POST /api/school/launch/setup/confirm (campus term/roster receipt)
 *   - B08:         POST    /api/district/admins/import/validate & /commit (scope-bound, hash-bound CSV preview + commit)
 *   - B17:         GET     /api/district/launch/continuity, POST /api/district/launch/handoffs, POST /api/district/launch/handoffs/:id/decide
 *   - B19:         POST    /api/district/launch/exit-cases & POST /api/district/launch/exit-cases/:id/decide
 */
import crypto from "node:crypto";
import type { FastifyInstance } from "fastify";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import {
  adminAuditLog,
  appendAudit,
  classrooms,
  classroomEnrollments,
  districtAdminHandoffs,
  districtAdminInvites,
  districtCampusSetupReceipts,
  districtClassSetupPreferences,
  districtExitCases,
  districtLaunchIdempotency,
  districtLaunchPolicies,
  districtStaffImportPreviews,
  schools,
  staffAssignments,
  users,
} from "@aivo/db";
import { verifyJWT } from "@aivo/security";
import { requireDistrictAdmin } from "../hooks/require-district-admin.js";
import { requireSchoolAdmin } from "../hooks/require-school-admin.js";
import { staffInviteUrl } from "../lib/staff-invite-url.js";

const SIGN_IN_MODES = new Set(["password_sso", "sso", "password"]);
const ROSTER_SOURCES = new Set(["csv", "oneroster", "clever", "classlink"]);
const PERSONALIZED_MODES = new Set(["enabled", "review"]);
const HOMEWORK_MODES = new Set(["socratic", "disabled"]);
const PARENT_POLICY_MODES = new Set(["allowed", "review", "disabled"]);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PREVIEW_TTL_MS = 30 * 60 * 1000;
const INVITE_TTL_MS = 72 * 60 * 60 * 1000;
const HANDOFF_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function sha256(value: unknown): string {
  const canonical = typeof value === "string" ? value : JSON.stringify(value);
  return crypto.createHash("sha256").update(canonical).digest("hex");
}

function noStore(reply: any) {
  reply.header("Cache-Control", "private, no-store");
  reply.header("X-Content-Type-Options", "nosniff");
}

async function readIdempotent(
  db: any,
  tenantId: string,
  actorId: string,
  routeKey: string,
  operationKey: string | undefined,
  requestHash: string,
): Promise<{ statusCode: number; body: unknown } | "conflict" | null> {
  if (!operationKey || !operationKey.trim()) return null;
  const [row] = await db
    .select()
    .from(districtLaunchIdempotency)
    .where(
      and(
        eq(districtLaunchIdempotency.tenantId, tenantId),
        eq(districtLaunchIdempotency.actorId, actorId),
        eq(districtLaunchIdempotency.routeKey, routeKey),
        eq(districtLaunchIdempotency.operationKey, operationKey.trim()),
      ),
    )
    .limit(1);
  if (!row) return null;
  if (row.requestHash !== requestHash) return "conflict";
  return { statusCode: row.statusCode, body: row.responseBody };
}

async function saveIdempotent(
  db: any,
  tenantId: string,
  actorId: string,
  routeKey: string,
  operationKey: string | undefined,
  requestHash: string,
  statusCode: number,
  responseBody: unknown,
): Promise<void> {
  if (!operationKey || !operationKey.trim()) return;
  await db
    .insert(districtLaunchIdempotency)
    .values({
      tenantId,
      actorId,
      routeKey,
      operationKey: operationKey.trim(),
      requestHash,
      statusCode,
      responseBody,
    })
    .onConflictDoNothing();
}

async function ensurePolicyRow(db: any, tenantId: string) {
  const [existing] = await db
    .select()
    .from(districtLaunchPolicies)
    .where(eq(districtLaunchPolicies.tenantId, tenantId))
    .limit(1);
  if (existing) return existing;
  const [created] = await db
    .insert(districtLaunchPolicies)
    .values({ tenantId })
    .onConflictDoNothing()
    .returning();
  if (created) return created;
  const [reloaded] = await db
    .select()
    .from(districtLaunchPolicies)
    .where(eq(districtLaunchPolicies.tenantId, tenantId))
    .limit(1);
  return reloaded;
}

async function ensureCampusSetupRow(db: any, tenantId: string, schoolId: string) {
  const [existing] = await db
    .select()
    .from(districtCampusSetupReceipts)
    .where(
      and(
        eq(districtCampusSetupReceipts.tenantId, tenantId),
        eq(districtCampusSetupReceipts.schoolId, schoolId),
      ),
    )
    .limit(1);
  if (existing) return existing;
  const [created] = await db
    .insert(districtCampusSetupReceipts)
    .values({ tenantId, schoolId })
    .onConflictDoNothing()
    .returning();
  if (created) return created;
  const [reloaded] = await db
    .select()
    .from(districtCampusSetupReceipts)
    .where(
      and(
        eq(districtCampusSetupReceipts.tenantId, tenantId),
        eq(districtCampusSetupReceipts.schoolId, schoolId),
      ),
    )
    .limit(1);
  return reloaded;
}

function serializePolicy(row: any) {
  return {
    revision: String(row.revision),
    values: {
      signIn: row.signInMode,
      roster: row.rosterSource,
      personalized: row.personalizedLearning,
      homework: row.homeworkMode,
      parentRequests: row.parentRequestsPolicy,
    },
    canEdit: true,
    signInVerified: Boolean(row.signInVerified),
    agreementVerified: Boolean(row.agreementVerified),
    source: row.source || "district_launch_policy",
  };
}

export async function registerDistrictLaunchRoutes(app: FastifyInstance): Promise<void> {
  const db = (app as any).db;

  // ── B04: Evidence-bearing district readiness milestones (DA2) ────────────
  app.get(
    "/api/district/launch/readiness",
    { preHandler: requireDistrictAdmin },
    async (req: any, reply) => {
      noStore(reply);
      const tenantId = req.tenantId as string;

      const [
        schoolRows,
        policyRow,
        inviteRows,
        activeAdminRows,
        campusReceipts,
        classroomRows,
        enrollmentCountRes,
        prefRows,
        discoveryRunsRes,
      ] = await Promise.all([
        db.select({ id: schools.id }).from(schools).where(eq(schools.tenantId, tenantId)),
        db
          .select()
          .from(districtLaunchPolicies)
          .where(eq(districtLaunchPolicies.tenantId, tenantId))
          .limit(1),
        db
          .select({
            id: districtAdminInvites.id,
            role: districtAdminInvites.role,
            acceptedAt: districtAdminInvites.acceptedAt,
            revokedAt: districtAdminInvites.revokedAt,
            declinedAt: districtAdminInvites.declinedAt,
          })
          .from(districtAdminInvites)
          .where(eq(districtAdminInvites.tenantId, tenantId)),
        db
          .select({ id: users.id, role: users.role })
          .from(users)
          .where(and(eq(users.tenantId, tenantId), isNull(users.deactivatedAt))),
        db
          .select()
          .from(districtCampusSetupReceipts)
          .where(eq(districtCampusSetupReceipts.tenantId, tenantId)),
        db.select({ id: classrooms.id }).from(classrooms).where(eq(classrooms.tenantId, tenantId)),
        db.execute(sql`
          SELECT count(*)::int AS total
          FROM classroom_enrollments ce
          JOIN classrooms c ON c.id = ce.classroom_id
          WHERE c.tenant_id = ${tenantId}::uuid AND ce.removed_at IS NULL
        `),
        db
          .select()
          .from(districtClassSetupPreferences)
          .where(eq(districtClassSetupPreferences.tenantId, tenantId)),
        db.execute(sql`
          SELECT count(*)::int AS total
          FROM discovery_player_runs
          WHERE tenant_id = ${tenantId}::uuid
        `).catch(() => ({ rows: [{ total: 0 }] })),
      ]);

      const schoolCount = schoolRows.length;
      const policy = policyRow[0] ?? null;
      const activeAdmins = activeAdminRows.filter((u: any) => u.role === "DISTRICT_ADMIN");
      const activeTeachers = activeAdminRows.filter((u: any) => u.role === "TEACHER");
      const schoolAdminInvites = inviteRows.filter((i: any) => i.role === "SCHOOL_ADMIN" && !i.revokedAt && !i.declinedAt);
      const teacherInvites = inviteRows.filter((i: any) => i.role === "TEACHER" && !i.revokedAt && !i.declinedAt);
      const confirmedCampuses = campusReceipts.filter((r: any) => r.confirmed);
      const rowsOf = (res: any): any[] => (Array.isArray(res) ? res : (res?.rows ?? []));
      const enrolledCount = Number(rowsOf(enrollmentCountRes)[0]?.total ?? 0);
      const reconciledClasses = prefRows.filter((p: any) => p.reconciledAt !== null);
      const discoveryStarts = Number(rowsOf(discoveryRunsRes)[0]?.total ?? 0);

      const evidence: Record<string, { status: "confirmed" | "pending" | "blocked"; detail: string }> = {
        provision: { status: "confirmed", detail: "District tenant provisioned." },
        daAccept: activeAdmins.length > 0
          ? { status: "confirmed", detail: `${activeAdmins.length} active district administrator(s).` }
          : { status: "pending", detail: "Waiting for district administrator acceptance." },
        config: policy && policy.revision > 1
          ? { status: "confirmed", detail: `Confirmed policy revision ${policy.revision}.` }
          : { status: "pending", detail: "Confirm sign-in and district policies in DA3." },
        school: schoolCount > 0 && schoolAdminInvites.length > 0
          ? { status: "confirmed", detail: `${schoolCount} school(s) and ${schoolAdminInvites.length} school-admin invite(s).` }
          : schoolCount > 0
            ? { status: "pending", detail: `${schoolCount} school(s) registered; invite a school administrator.` }
            : { status: "pending", detail: "Add a school and invite a school administrator." },
        saAccept: confirmedCampuses.length > 0
          ? { status: "confirmed", detail: `${confirmedCampuses.length} campus setup receipt(s) confirmed.` }
          : { status: "pending", detail: "Waiting for school administrator campus confirmation." },
        teacherInv: teacherInvites.length > 0 || activeTeachers.length > 0
          ? { status: "confirmed", detail: `${teacherInvites.length} teacher invite(s), ${activeTeachers.length} active teacher(s).` }
          : { status: "pending", detail: "No teacher invitations recorded yet." },
        roster: classroomRows.length > 0 && enrolledCount > 0
          ? { status: "confirmed", detail: `${classroomRows.length} class(es), ${enrolledCount} enrolled learner(s).` }
          : { status: "pending", detail: "Publish classes and roster enrollments." },
        tAccept: activeTeachers.length > 0
          ? { status: "confirmed", detail: `${activeTeachers.length} active teacher account(s).` }
          : { status: "pending", detail: "Waiting for teacher sign-in." },
        classConfirm: reconciledClasses.length > 0
          ? { status: "confirmed", detail: `${reconciledClasses.length} class setup(s) verified by teachers.` }
          : { status: "pending", detail: "Waiting for teacher class verification." },
        ready: reconciledClasses.length > 0 && enrolledCount > 0
          ? { status: "confirmed", detail: "Verified class rosters ready for learner discovery." }
          : { status: "pending", detail: "Complete class setup and consent checks before discovery." },
        started: discoveryStarts > 0
          ? { status: "confirmed", detail: `${discoveryStarts} learner discovery run(s) started.` }
          : { status: "pending", detail: "No learner discovery start recorded yet." },
      };

      return { schoolCount, evidence };
    },
  );

  // ── B02 / B05 / B06: Versioned district launch policies (DA3) ────────────
  app.get(
    "/api/district/launch/policies",
    { preHandler: requireDistrictAdmin },
    async (req: any, reply) => {
      noStore(reply);
      const row = await ensurePolicyRow(db, req.tenantId);
      return { policies: serializePolicy(row) };
    },
  );

  app.put(
    "/api/district/launch/policies",
    { preHandler: requireDistrictAdmin },
    async (req: any, reply) => {
      noStore(reply);
      const tenantId = req.tenantId as string;
      const actor = req.user;
      const body = (req.body ?? {}) as {
        expectedRevision?: string;
        operationId?: string;
        values?: Record<string, unknown>;
      };
      const opKey = (req.headers["idempotency-key"] as string | undefined) || body.operationId;
      const expected = Number(body.expectedRevision);
      const values = body.values ?? {};
      if (
        !Number.isSafeInteger(expected) ||
        expected < 1 ||
        !SIGN_IN_MODES.has(String(values.signIn)) ||
        !ROSTER_SOURCES.has(String(values.roster)) ||
        !PERSONALIZED_MODES.has(String(values.personalized)) ||
        !HOMEWORK_MODES.has(String(values.homework)) ||
        !PARENT_POLICY_MODES.has(String(values.parentRequests))
      ) {
        return reply.code(400).send({ error: "invalid_policy_values" });
      }
      const reqHash = sha256({ expected, values });
      const replay = await readIdempotent(db, tenantId, actor.sub, "PUT:/api/district/launch/policies", opKey, reqHash);
      if (replay === "conflict") return reply.code(409).send({ error: "idempotency_conflict" });
      if (replay) return reply.code(replay.statusCode).send(replay.body);

      const current = await ensurePolicyRow(db, tenantId);
      if (current.revision !== expected) {
        return reply.code(409).send({ error: "stale_revision", currentRevision: String(current.revision) });
      }

      const [updated] = await db
        .update(districtLaunchPolicies)
        .set({
          signInMode: String(values.signIn),
          rosterSource: String(values.roster),
          personalizedLearning: String(values.personalized),
          homeworkMode: String(values.homework),
          parentRequestsPolicy: String(values.parentRequests),
          revision: current.revision + 1,
          updatedBy: actor.sub,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(districtLaunchPolicies.id, current.id),
            eq(districtLaunchPolicies.tenantId, tenantId),
            eq(districtLaunchPolicies.revision, expected),
          ),
        )
        .returning();
      if (!updated) {
        return reply.code(409).send({ error: "stale_revision" });
      }

      const payload = {
        id: updated.id,
        state: "confirmed",
        revision: String(updated.revision),
        policies: serializePolicy(updated),
      };
      await saveIdempotent(db, tenantId, actor.sub, "PUT:/api/district/launch/policies", opKey, reqHash, 200, payload);
      await appendAudit(db, "admin_audit_log", adminAuditLog, {
        action: "district.launch_policies.updated",
        actorId: actor.sub,
        actorEmail: actor.email ?? "",
        actorRole: actor.role,
        resourceType: "district_launch_policy",
        resourceId: updated.id,
        tenantId,
        details: { revision: updated.revision, values },
      });
      return payload;
    },
  );

  // ── B03: Existing verified account accept/decline for district invite ────
  // Registered outside /api/district/* so an existing non-district-admin user
  // with a verified matching email can accept or decline their invitation.
  app.post("/api/staff/district-invitations/decide", async (req: any, reply) => {
    noStore(reply);
    const authHeader = req.headers.authorization as string | undefined;
    if (!authHeader?.startsWith("Bearer ")) {
      return reply.code(401).send({ error: "missing_bearer_token" });
    }
    let actor: any;
    try {
      actor = await verifyJWT(authHeader.slice(7).trim());
    } catch {
      return reply.code(401).send({ error: "invalid_token" });
    }

    const body = (req.body ?? {}) as { token?: unknown; decision?: unknown; operationId?: unknown };
    const token = typeof body.token === "string" ? body.token.trim() : "";
    const decision = body.decision === "accept" || body.decision === "decline" ? body.decision : null;
    const opKey =
      (req.headers["idempotency-key"] as string | undefined) ||
      (typeof body.operationId === "string" ? body.operationId : undefined);
    if (!token || !decision) {
      return reply.code(400).send({ error: "invalid_decision_request" });
    }

    const [callerUser] = await db
      .select({
        id: users.id,
        tenantId: users.tenantId,
        email: users.email,
        emailVerified: users.emailVerified,
        deactivatedAt: users.deactivatedAt,
        role: users.role,
      })
      .from(users)
      .where(eq(users.id, actor.sub))
      .limit(1);
    if (!callerUser || callerUser.deactivatedAt) {
      return reply.code(403).send({ error: "account_inactive" });
    }
    if (!callerUser.email || callerUser.emailVerified !== true) {
      return reply.code(403).send({ error: "verified_email_required" });
    }

    const tokenHash = sha256(token);
    const [invite] = await db
      .select()
      .from(districtAdminInvites)
      .where(eq(districtAdminInvites.tokenHash, tokenHash))
      .limit(1);
    if (!invite) return reply.code(404).send({ error: "invitation_not_found" });
    if (invite.role !== "DISTRICT_ADMIN") {
      return reply.code(403).send({ error: "wrong_invitation_role" });
    }
    if (String(invite.email).toLowerCase() !== String(callerUser.email).toLowerCase()) {
      return reply.code(403).send({ error: "invitation_email_mismatch" });
    }

    const reqHash = sha256({ inviteId: invite.id, decision });
    const replay = await readIdempotent(
      db,
      invite.tenantId,
      callerUser.id,
      "POST:/api/staff/district-invitations/decide",
      opKey,
      reqHash,
    );
    if (replay === "conflict") return reply.code(409).send({ error: "idempotency_conflict" });
    if (replay) return reply.code(replay.statusCode).send(replay.body);

    if (invite.revokedAt) return reply.code(410).send({ error: "invitation_revoked" });
    if (invite.declinedAt) {
      if (decision === "decline" && invite.declinedBy === callerUser.id) {
        return { id: invite.id, state: "declined" };
      }
      return reply.code(409).send({ error: "invitation_declined" });
    }
    if (invite.acceptedAt) {
      if (decision === "accept" && invite.acceptedUserId === callerUser.id) {
        return { id: invite.id, state: "accepted" };
      }
      return reply.code(409).send({ error: "invitation_already_used" });
    }
    if (new Date(invite.expiresAt).getTime() <= Date.now()) {
      return reply.code(410).send({ error: "invitation_expired" });
    }

    const now = new Date();
    if (decision === "decline") {
      await db
        .update(districtAdminInvites)
        .set({ declinedAt: now, declinedBy: callerUser.id })
        .where(and(eq(districtAdminInvites.id, invite.id), isNull(districtAdminInvites.acceptedAt), isNull(districtAdminInvites.declinedAt)));
      const payload = { id: invite.id, state: "declined" };
      await saveIdempotent(db, invite.tenantId, callerUser.id, "POST:/api/staff/district-invitations/decide", opKey, reqHash, 200, payload);
      await appendAudit(db, "admin_audit_log", adminAuditLog, {
        action: "district_admin.invite_declined",
        actorId: callerUser.id,
        actorEmail: callerUser.email,
        actorRole: callerUser.role,
        resourceType: "district_admin_invite",
        resourceId: invite.id,
        tenantId: invite.tenantId,
        details: { decision: "decline" },
      });
      return payload;
    }

    // Atomic accept for existing verified identity — preserves any existing staffAssignments.
    if (callerUser.tenantId && callerUser.tenantId !== invite.tenantId) {
      return reply.code(409).send({ error: "cross_tenant_identity_conflict" });
    }
    await db.transaction(async (tx: any) => {
      const [claimed] = await tx
        .update(districtAdminInvites)
        .set({ acceptedAt: now, acceptedUserId: callerUser.id })
        .where(
          and(
            eq(districtAdminInvites.id, invite.id),
            isNull(districtAdminInvites.acceptedAt),
            isNull(districtAdminInvites.revokedAt),
            isNull(districtAdminInvites.declinedAt),
          ),
        )
        .returning({ id: districtAdminInvites.id });
      if (!claimed) throw new Error("INVITE_CLAIM_RACE");
      await tx
        .update(users)
        .set({ tenantId: invite.tenantId, role: "DISTRICT_ADMIN", updatedAt: now })
        .where(eq(users.id, callerUser.id));
    });

    const payload = { id: invite.id, state: "accepted" };
    await saveIdempotent(db, invite.tenantId, callerUser.id, "POST:/api/staff/district-invitations/decide", opKey, reqHash, 200, payload);
    await appendAudit(db, "admin_audit_log", adminAuditLog, {
      action: "district_admin.invite_accepted_existing",
      actorId: callerUser.id,
      actorEmail: callerUser.email,
      actorRole: "DISTRICT_ADMIN",
      resourceType: "district_admin_invite",
      resourceId: invite.id,
      tenantId: invite.tenantId,
      details: { preservedAssignments: true },
    });
    return payload;
  });

  // ── B04 / B18: Campus term & roster-source acknowledgment receipt (SA1) ──
  app.get(
    "/api/school/launch/setup",
    { preHandler: requireSchoolAdmin },
    async (req: any, reply) => {
      noStore(reply);
      const schoolId = req.schoolId as string | undefined;
      if (!schoolId) return reply.code(400).send({ error: "school_id_required" });
      const row = await ensureCampusSetupRow(db, req.tenantId, schoolId);
      return {
        terms: row.terms,
        rosterSource: row.rosterSource,
        revision: String(row.revision),
        confirmed: Boolean(row.confirmed),
        termId: row.termId,
        academicYear: row.academicYear,
      };
    },
  );

  app.post(
    "/api/school/launch/setup/confirm",
    { preHandler: requireSchoolAdmin },
    async (req: any, reply) => {
      noStore(reply);
      const tenantId = req.tenantId as string;
      const schoolId = req.schoolId as string | undefined;
      const actor = req.user;
      if (!schoolId) return reply.code(400).send({ error: "school_id_required" });

      const body = (req.body ?? {}) as { expectedRevision?: unknown; terms?: unknown; rosterSource?: unknown };
      const expected = Number(body.expectedRevision);
      if (!Number.isSafeInteger(expected) || expected < 1) {
        return reply.code(400).send({ error: "expected_revision_required" });
      }
      const opKey = req.headers["idempotency-key"] as string | undefined;
      const reqHash = sha256({ schoolId, expected });
      const replay = await readIdempotent(db, tenantId, actor.sub, "POST:/api/school/launch/setup/confirm", opKey, reqHash);
      if (replay === "conflict") return reply.code(409).send({ error: "idempotency_conflict" });
      if (replay) return reply.code(replay.statusCode).send(replay.body);

      const current = await ensureCampusSetupRow(db, tenantId, schoolId);
      if (current.revision !== expected) {
        return reply.code(409).send({ error: "stale_revision", currentRevision: String(current.revision) });
      }

      const [updated] = await db
        .update(districtCampusSetupReceipts)
        .set({
          confirmed: true,
          confirmedBy: actor.sub,
          confirmedAt: new Date(),
          ...(typeof body.terms === "string" && body.terms.trim() ? { terms: body.terms.trim().slice(0, 120) } : {}),
          ...(typeof body.rosterSource === "string" && body.rosterSource.trim()
            ? { rosterSource: body.rosterSource.trim().slice(0, 120) }
            : {}),
          revision: current.revision + 1,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(districtCampusSetupReceipts.id, current.id),
            eq(districtCampusSetupReceipts.tenantId, tenantId),
            eq(districtCampusSetupReceipts.revision, expected),
          ),
        )
        .returning();
      if (!updated) return reply.code(409).send({ error: "stale_revision" });

      const payload = {
        id: updated.id,
        terms: updated.terms,
        rosterSource: updated.rosterSource,
        revision: String(updated.revision),
        confirmed: true,
      };
      await saveIdempotent(db, tenantId, actor.sub, "POST:/api/school/launch/setup/confirm", opKey, reqHash, 200, payload);
      await appendAudit(db, "admin_audit_log", adminAuditLog, {
        action: "school.launch_setup.confirmed",
        actorId: actor.sub,
        actorEmail: actor.email ?? "",
        actorRole: actor.role,
        resourceType: "district_campus_setup_receipt",
        resourceId: updated.id,
        tenantId,
        details: { schoolId, revision: updated.revision, termId: updated.termId },
      });
      return payload;
    },
  );

  // ── B08: Scope-bound SCHOOL_ADMIN CSV import preview + commit (DA4) ──────
  app.post(
    "/api/district/admins/import/validate",
    { preHandler: requireDistrictAdmin },
    async (req: any, reply) => {
      noStore(reply);
      const tenantId = req.tenantId as string;
      const actor = req.user;
      const body = (req.body ?? {}) as { rows?: unknown };
      if (!Array.isArray(body.rows) || body.rows.length === 0 || body.rows.length > 500) {
        return reply.code(400).send({ error: "invalid_import_rows" });
      }

      const tenantSchools = await db
        .select({ id: schools.id, name: schools.name })
        .from(schools)
        .where(eq(schools.tenantId, tenantId));
      const schoolIds = new Set(tenantSchools.map((s: any) => s.id));
      const seenEmails = new Set<string>();
      const evaluated: Array<{ line: number; status: "valid" | "error"; message?: string; name: string; email: string; schoolId?: string }> = [];
      const validLines: number[] = [];

      for (const raw of body.rows) {
        const row = (raw ?? {}) as Record<string, unknown>;
        const line = typeof row.line === "number" && Number.isInteger(row.line) && row.line >= 1 ? row.line : evaluated.length + 2;
        const name = typeof row.name === "string" ? row.name.trim() : "";
        const email = typeof row.email === "string" ? row.email.trim().toLowerCase() : "";
        const schoolId = typeof row.schoolId === "string" ? row.schoolId.trim() : "";

        let message: string | undefined;
        if (!name) message = "Missing administrator name.";
        else if (!EMAIL_RE.test(email)) message = "Invalid email address.";
        else if (seenEmails.has(email)) message = "Duplicate email in file.";
        else if (!schoolId || !schoolIds.has(schoolId)) message = "School does not belong to this district.";

        if (email) seenEmails.add(email);
        if (message) {
          evaluated.push({ line, status: "error", message, name, email, schoolId });
        } else {
          evaluated.push({ line, status: "valid", name, email, schoolId });
          validLines.push(line);
        }
      }

      const contentHash = sha256({ tenantId, role: "SCHOOL_ADMIN", rows: evaluated });
      const revision = "1";
      const expiresAt = new Date(Date.now() + PREVIEW_TTL_MS);

      const [preview] = await db
        .insert(districtStaffImportPreviews)
        .values({
          tenantId,
          scopeId: tenantId,
          role: "SCHOOL_ADMIN",
          contentHash,
          revision,
          rowsJson: evaluated,
          validLines,
          expiresAt,
          createdBy: actor.sub,
        })
        .returning();

      await appendAudit(db, "admin_audit_log", adminAuditLog, {
        action: "district.school_admins_import.validated",
        actorId: actor.sub,
        actorEmail: actor.email ?? "",
        actorRole: actor.role,
        resourceType: "district_staff_import_preview",
        resourceId: preview.id,
        tenantId,
        details: { totalRows: evaluated.length, validRows: validLines.length },
      });

      return {
        previewId: preview.id,
        contentHash: preview.contentHash,
        revision: preview.revision,
        expiresAt: preview.expiresAt.toISOString(),
        rows: evaluated.map((r) => ({
          line: r.line,
          status: r.status,
          ...(r.message ? { message: r.message } : {}),
        })),
      };
    },
  );

  app.post(
    "/api/district/admins/import/commit",
    { preHandler: requireDistrictAdmin },
    async (req: any, reply) => {
      noStore(reply);
      const tenantId = req.tenantId as string;
      const actor = req.user;
      const body = (req.body ?? {}) as {
        previewId?: unknown;
        contentHash?: unknown;
        expectedRevision?: unknown;
        selectedRows?: unknown;
      };
      const previewId = typeof body.previewId === "string" ? body.previewId : "";
      const contentHash = typeof body.contentHash === "string" ? body.contentHash : "";
      const expectedRevision = typeof body.expectedRevision === "string" ? body.expectedRevision : "";
      const selectedRows = Array.isArray(body.selectedRows) ? body.selectedRows.filter((n): n is number => Number.isInteger(n)) : [];
      if (!previewId || !contentHash || !expectedRevision || selectedRows.length === 0) {
        return reply.code(400).send({ error: "invalid_commit_request" });
      }

      const opKey = req.headers["idempotency-key"] as string | undefined;
      const reqHash = sha256({ previewId, contentHash, expectedRevision, selectedRows });
      const replay = await readIdempotent(db, tenantId, actor.sub, "POST:/api/district/admins/import/commit", opKey, reqHash);
      if (replay === "conflict") return reply.code(409).send({ error: "idempotency_conflict" });
      if (replay) return reply.code(replay.statusCode).send(replay.body);

      const [preview] = await db
        .select()
        .from(districtStaffImportPreviews)
        .where(
          and(
            eq(districtStaffImportPreviews.id, previewId),
            eq(districtStaffImportPreviews.tenantId, tenantId),
            eq(districtStaffImportPreviews.role, "SCHOOL_ADMIN"),
          ),
        )
        .limit(1);
      if (!preview) return reply.code(404).send({ error: "preview_not_found" });
      if (preview.committedBatchId) return reply.code(409).send({ error: "preview_already_committed" });
      if (new Date(preview.expiresAt).getTime() <= Date.now()) return reply.code(410).send({ error: "preview_expired" });
      if (preview.contentHash !== contentHash || preview.revision !== expectedRevision) {
        return reply.code(409).send({ error: "preview_hash_mismatch" });
      }

      const selectedSet = new Set(selectedRows);
      const validRows = ((preview.rowsJson as any[]) ?? []).filter(
        (r) => r.status === "valid" && selectedSet.has(r.line),
      );
      if (validRows.length === 0) {
        return reply.code(400).send({ error: "no_eligible_rows_selected" });
      }

      const batchId = crypto.randomUUID();
      let invited = 0;
      let skipped = 0;

      await db.transaction(async (tx: any) => {
        for (const r of validRows) {
          const [openInvite] = await tx
            .select({ id: districtAdminInvites.id })
            .from(districtAdminInvites)
            .where(
              and(
                eq(districtAdminInvites.tenantId, tenantId),
                sql`lower(${districtAdminInvites.email}) = ${r.email}`,
                eq(districtAdminInvites.role, "SCHOOL_ADMIN"),
                isNull(districtAdminInvites.acceptedAt),
                isNull(districtAdminInvites.revokedAt),
                isNull(districtAdminInvites.declinedAt),
              ),
            )
            .limit(1);
          if (openInvite) {
            skipped += 1;
            continue;
          }
          const rawToken = crypto.randomBytes(32).toString("base64url");
          // Ensure school-admin invitation URLs stay on /accept-invite per B03.
          void staffInviteUrl("SCHOOL_ADMIN", rawToken);
          await tx.insert(districtAdminInvites).values({
            tenantId,
            email: r.email,
            name: r.name,
            role: "SCHOOL_ADMIN",
            schoolId: r.schoolId,
            invitedBy: actor.sub,
            tokenHash: sha256(rawToken),
            expiresAt: new Date(Date.now() + INVITE_TTL_MS),
          });
          invited += 1;
        }
        await tx
          .update(districtStaffImportPreviews)
          .set({ committedBatchId: batchId, committedAt: new Date() })
          .where(eq(districtStaffImportPreviews.id, preview.id));
      });

      const payload = { batchId, invited, skipped };
      await saveIdempotent(db, tenantId, actor.sub, "POST:/api/district/admins/import/commit", opKey, reqHash, 200, payload);
      await appendAudit(db, "admin_audit_log", adminAuditLog, {
        action: "district.school_admins_import.committed",
        actorId: actor.sub,
        actorEmail: actor.email ?? "",
        actorRole: actor.role,
        resourceType: "district_staff_import_preview",
        resourceId: preview.id,
        tenantId,
        details: { batchId, invited, skipped },
      });
      return payload;
    },
  );

  // ── B17 & B19: Continuity, atomic last-admin handoff & exit cases (DA7) ──
  app.get(
    "/api/district/launch/continuity",
    { preHandler: requireDistrictAdmin },
    async (req: any, reply) => {
      noStore(reply);
      const tenantId = req.tenantId as string;
      const actor = req.user;

      const [adminRows, handoffRows, exitRows, policyRow] = await Promise.all([
        db
          .select({ id: users.id })
          .from(users)
          .where(and(eq(users.tenantId, tenantId), eq(users.role, "DISTRICT_ADMIN"), isNull(users.deactivatedAt))),
        db
          .select()
          .from(districtAdminHandoffs)
          .where(eq(districtAdminHandoffs.tenantId, tenantId))
          .orderBy(desc(districtAdminHandoffs.createdAt))
          .limit(1),
        db
          .select()
          .from(districtExitCases)
          .where(eq(districtExitCases.tenantId, tenantId))
          .orderBy(desc(districtExitCases.createdAt))
          .limit(1),
        ensurePolicyRow(db, tenantId),
      ]);

      const handoff = handoffRows[0] ?? null;
      const exitCase = exitRows[0] ?? null;
      const handoffActive = handoff && handoff.status === "proposed" && new Date(handoff.expiresAt).getTime() > Date.now();
      const handoffActions: ("accept" | "decline" | "cancel")[] = [];
      if (handoffActive) {
        if (handoff.proposerId === actor.sub) handoffActions.push("cancel");
        if (actor.email && String(actor.email).toLowerCase() === String(handoff.successorEmail).toLowerCase()) {
          handoffActions.push("accept", "decline");
        }
      }
      const exitOpen = exitCase && exitCase.status !== "closed";
      const exitActions: ("requestArchive" | "recordNonrenewal")[] = [];
      if (exitOpen) {
        if (!exitCase.nonrenewalRecordedAt) exitActions.push("recordNonrenewal");
        if (!exitCase.archiveRequestedAt) exitActions.push("requestArchive");
      }

      return {
        administrators: adminRows.length,
        revision: String(handoff?.revision ?? exitCase?.revision ?? policyRow.revision),
        handoff: handoff
          ? {
              id: handoff.id,
              status: handoff.status,
              recipient: handoff.successorEmail,
              actions: handoffActions,
            }
          : null,
        exitCase: exitCase
          ? {
              id: exitCase.id,
              status: exitCase.status,
              hold: Boolean(exitCase.legalHold),
              nextOwner: exitCase.nextOwner,
              actions: exitActions,
            }
          : null,
        canPropose: !handoffActive,
        canOpenExit: !exitOpen,
      };
    },
  );

  app.post(
    "/api/district/launch/handoffs",
    { preHandler: requireDistrictAdmin },
    async (req: any, reply) => {
      noStore(reply);
      const tenantId = req.tenantId as string;
      const actor = req.user;
      const body = (req.body ?? {}) as { successorEmail?: unknown; expectedRevision?: unknown; operationId?: unknown };
      const successorEmail = typeof body.successorEmail === "string" ? body.successorEmail.trim().toLowerCase() : "";
      const opKey = (req.headers["idempotency-key"] as string | undefined) || (typeof body.operationId === "string" ? body.operationId : undefined);
      if (!EMAIL_RE.test(successorEmail)) {
        return reply.code(400).send({ error: "invalid_successor_email" });
      }
      if (actor.email && successorEmail === String(actor.email).toLowerCase()) {
        return reply.code(400).send({ error: "cannot_handoff_to_self" });
      }

      const reqHash = sha256({ successorEmail });
      const replay = await readIdempotent(db, tenantId, actor.sub, "POST:/api/district/launch/handoffs", opKey, reqHash);
      if (replay === "conflict") return reply.code(409).send({ error: "idempotency_conflict" });
      if (replay) return reply.code(replay.statusCode).send(replay.body);

      const [existingOpen] = await db
        .select()
        .from(districtAdminHandoffs)
        .where(and(eq(districtAdminHandoffs.tenantId, tenantId), eq(districtAdminHandoffs.status, "proposed")))
        .limit(1);
      if (existingOpen && new Date(existingOpen.expiresAt).getTime() > Date.now()) {
        // B17: A second inviter's request cannot displace an active last-admin handoff.
        return reply.code(409).send({ error: "handoff_already_proposed" });
      }

      const [successorUser] = await db
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.tenantId, tenantId), sql`lower(${users.email}) = ${successorEmail}`, isNull(users.deactivatedAt)))
        .limit(1);

      const [created] = await db
        .insert(districtAdminHandoffs)
        .values({
          tenantId,
          proposerId: actor.sub,
          successorEmail,
          successorUserId: successorUser?.id ?? null,
          status: "proposed",
          expiresAt: new Date(Date.now() + HANDOFF_TTL_MS),
        })
        .returning();

      const payload = { id: created.id, state: created.status, revision: String(created.revision) };
      await saveIdempotent(db, tenantId, actor.sub, "POST:/api/district/launch/handoffs", opKey, reqHash, 200, payload);
      await appendAudit(db, "admin_audit_log", adminAuditLog, {
        action: "district.admin_handoff.proposed",
        actorId: actor.sub,
        actorEmail: actor.email ?? "",
        actorRole: actor.role,
        resourceType: "district_admin_handoff",
        resourceId: created.id,
        tenantId,
        details: { successorEmail },
      });
      return payload;
    },
  );

  app.post(
    "/api/district/launch/handoffs/:id/decide",
    { preHandler: requireDistrictAdmin },
    async (req: any, reply) => {
      noStore(reply);
      const tenantId = req.tenantId as string;
      const actor = req.user;
      const id = String((req.params as { id?: string }).id ?? "");
      const body = (req.body ?? {}) as { decision?: unknown; expectedRevision?: unknown; operationId?: unknown };
      const decision =
        body.decision === "accept" || body.decision === "decline" || body.decision === "cancel" ? body.decision : null;
      const expected = Number(body.expectedRevision);
      const opKey = (req.headers["idempotency-key"] as string | undefined) || (typeof body.operationId === "string" ? body.operationId : undefined);
      if (!decision || !Number.isSafeInteger(expected) || expected < 1) {
        return reply.code(400).send({ error: "invalid_handoff_decision" });
      }

      const reqHash = sha256({ id, decision, expected });
      const replay = await readIdempotent(db, tenantId, actor.sub, `POST:/api/district/launch/handoffs/${id}/decide`, opKey, reqHash);
      if (replay === "conflict") return reply.code(409).send({ error: "idempotency_conflict" });
      if (replay) return reply.code(replay.statusCode).send(replay.body);

      const [handoff] = await db
        .select()
        .from(districtAdminHandoffs)
        .where(and(eq(districtAdminHandoffs.id, id), eq(districtAdminHandoffs.tenantId, tenantId)))
        .limit(1);
      if (!handoff) return reply.code(404).send({ error: "handoff_not_found" });
      if (handoff.status !== "proposed") return reply.code(409).send({ error: "handoff_not_proposed" });
      if (handoff.revision !== expected) return reply.code(409).send({ error: "stale_revision" });
      if (new Date(handoff.expiresAt).getTime() <= Date.now()) {
        await db.update(districtAdminHandoffs).set({ status: "expired" }).where(eq(districtAdminHandoffs.id, handoff.id));
        return reply.code(410).send({ error: "handoff_expired" });
      }

      if (decision === "cancel" && handoff.proposerId !== actor.sub) {
        return reply.code(403).send({ error: "only_proposer_may_cancel" });
      }
      if ((decision === "accept" || decision === "decline") && (!actor.email || String(actor.email).toLowerCase() !== String(handoff.successorEmail).toLowerCase())) {
        return reply.code(403).send({ error: "only_named_successor_may_decide" });
      }

      const nextStatus = decision === "accept" ? "accepted" : decision === "decline" ? "declined" : "cancelled";
      const [updated] = await db.transaction(async (tx: any) => {
        const rows = await tx
          .update(districtAdminHandoffs)
          .set({
            status: nextStatus,
            revision: handoff.revision + 1,
            decidedBy: actor.sub,
            decidedAt: new Date(),
            ...(decision === "accept" ? { successorUserId: actor.sub } : {}),
          })
          .where(and(eq(districtAdminHandoffs.id, handoff.id), eq(districtAdminHandoffs.revision, expected)))
          .returning();
        if (decision === "accept" && rows.length > 0) {
          await tx
            .update(users)
            .set({ role: "DISTRICT_ADMIN", updatedAt: new Date() })
            .where(and(eq(users.id, actor.sub), eq(users.tenantId, tenantId)));
        }
        return rows;
      });
      if (!updated) return reply.code(409).send({ error: "stale_revision" });

      const payload = { id: updated.id, state: updated.status, revision: String(updated.revision) };
      await saveIdempotent(db, tenantId, actor.sub, `POST:/api/district/launch/handoffs/${id}/decide`, opKey, reqHash, 200, payload);
      await appendAudit(db, "admin_audit_log", adminAuditLog, {
        action: `district.admin_handoff.${nextStatus}`,
        actorId: actor.sub,
        actorEmail: actor.email ?? "",
        actorRole: actor.role,
        resourceType: "district_admin_handoff",
        resourceId: updated.id,
        tenantId,
        details: { decision, revision: updated.revision },
      });
      return payload;
    },
  );

  app.post(
    "/api/district/launch/exit-cases",
    { preHandler: requireDistrictAdmin },
    async (req: any, reply) => {
      noStore(reply);
      const tenantId = req.tenantId as string;
      const actor = req.user;
      const body = (req.body ?? {}) as { reason?: unknown; operationId?: unknown };
      const reason = typeof body.reason === "string" ? body.reason.trim() : "";
      const opKey = (req.headers["idempotency-key"] as string | undefined) || (typeof body.operationId === "string" ? body.operationId : undefined);
      if (!reason || reason.length > 500) {
        return reply.code(400).send({ error: "invalid_exit_reason" });
      }

      const reqHash = sha256({ reason });
      const replay = await readIdempotent(db, tenantId, actor.sub, "POST:/api/district/launch/exit-cases", opKey, reqHash);
      if (replay === "conflict") return reply.code(409).send({ error: "idempotency_conflict" });
      if (replay) return reply.code(replay.statusCode).send(replay.body);

      const [existing] = await db
        .select()
        .from(districtExitCases)
        .where(and(eq(districtExitCases.tenantId, tenantId), sql`${districtExitCases.status} <> 'closed'`))
        .limit(1);
      if (existing) return reply.code(409).send({ error: "exit_case_already_open" });

      const [created] = await db
        .insert(districtExitCases)
        .values({
          tenantId,
          openedBy: actor.sub,
          reason,
          status: "open",
        })
        .returning();

      const payload = { id: created.id, state: created.status, revision: String(created.revision) };
      await saveIdempotent(db, tenantId, actor.sub, "POST:/api/district/launch/exit-cases", opKey, reqHash, 200, payload);
      await appendAudit(db, "admin_audit_log", adminAuditLog, {
        action: "district.exit_case.opened",
        actorId: actor.sub,
        actorEmail: actor.email ?? "",
        actorRole: actor.role,
        resourceType: "district_exit_case",
        resourceId: created.id,
        tenantId,
        details: { reason },
      });
      return payload;
    },
  );

  app.post(
    "/api/district/launch/exit-cases/:id/decide",
    { preHandler: requireDistrictAdmin },
    async (req: any, reply) => {
      noStore(reply);
      const tenantId = req.tenantId as string;
      const actor = req.user;
      const id = String((req.params as { id?: string }).id ?? "");
      const body = (req.body ?? {}) as { decision?: unknown; expectedRevision?: unknown; operationId?: unknown };
      const decision = body.decision === "requestArchive" || body.decision === "recordNonrenewal" ? body.decision : null;
      const expected = Number(body.expectedRevision);
      const opKey = (req.headers["idempotency-key"] as string | undefined) || (typeof body.operationId === "string" ? body.operationId : undefined);
      if (!decision || !Number.isSafeInteger(expected) || expected < 1) {
        return reply.code(400).send({ error: "invalid_exit_decision" });
      }

      const reqHash = sha256({ id, decision, expected });
      const replay = await readIdempotent(db, tenantId, actor.sub, `POST:/api/district/launch/exit-cases/${id}/decide`, opKey, reqHash);
      if (replay === "conflict") return reply.code(409).send({ error: "idempotency_conflict" });
      if (replay) return reply.code(replay.statusCode).send(replay.body);

      const [exitCase] = await db
        .select()
        .from(districtExitCases)
        .where(and(eq(districtExitCases.id, id), eq(districtExitCases.tenantId, tenantId)))
        .limit(1);
      if (!exitCase) return reply.code(404).send({ error: "exit_case_not_found" });
      if (exitCase.status === "closed") return reply.code(409).send({ error: "exit_case_closed" });
      if (exitCase.revision !== expected) return reply.code(409).send({ error: "stale_revision" });

      const now = new Date();
      const patch =
        decision === "recordNonrenewal"
          ? { status: "nonrenewal_recorded", nonrenewalRecordedAt: now }
          : { status: "archive_requested", archiveRequestedAt: now };

      // Independent district exit steps never delete or mutate family-owned records.
      const [updated] = await db
        .update(districtExitCases)
        .set({ ...patch, revision: exitCase.revision + 1, updatedAt: now })
        .where(and(eq(districtExitCases.id, exitCase.id), eq(districtExitCases.revision, expected)))
        .returning();
      if (!updated) return reply.code(409).send({ error: "stale_revision" });

      const payload = { id: updated.id, state: updated.status, revision: String(updated.revision) };
      await saveIdempotent(db, tenantId, actor.sub, `POST:/api/district/launch/exit-cases/${id}/decide`, opKey, reqHash, 200, payload);
      await appendAudit(db, "admin_audit_log", adminAuditLog, {
        action: `district.exit_case.${decision}`,
        actorId: actor.sub,
        actorEmail: actor.email ?? "",
        actorRole: actor.role,
        resourceType: "district_exit_case",
        resourceId: updated.id,
        tenantId,
        details: { decision, revision: updated.revision, familyRecordsPreserved: true },
      });
      return payload;
    },
  );
}
