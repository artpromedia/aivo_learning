/**
 * District launch teacher readiness & discrepancy routes (family-svc):
 *   - B10/B12/B13 (T2/T3):
 *     GET   /api/family/teacher/classes/:classId/readiness
 *     PATCH /api/family/teacher/classes/:classId/setup-preferences
 *     POST  /api/family/teacher/classes/:classId/roster-discrepancies
 */
import { activeClassEnrollment } from "../lib/active-class-enrollment.js";
import crypto from "node:crypto";
import type { FastifyInstance } from "fastify";
import { and, eq, inArray, sql } from "drizzle-orm";
import {
  classrooms,
  classroomEnrollments,
  consents,
  districtClassSetupPreferences,
  districtLaunchIdempotency,
  districtLaunchPolicies,
  districtRosterDiscrepancies,
  learners,
  classroomCoTeachers,
  users,
} from "@aivo/db";
import { authenticateRequest } from "../auth.js";
import { emitFamilyAudit } from "../lib/audit.js";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DISCREPANCY_CATEGORIES = new Set(["missing_enrollment", "extra_enrollment", "assignment_mismatch"]);
const LOOSE = { type: "object", additionalProperties: true } as const;
const launchResponse = {
  200: LOOSE,
  400: LOOSE,
  401: LOOSE,
  403: LOOSE,
  404: LOOSE,
  409: LOOSE,
} as const;

function sha256(value: unknown): string {
  return crypto.createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

function noStore(reply: any) {
  reply.header("Cache-Control", "private, no-store");
  reply.header("X-Content-Type-Options", "nosniff");
}

async function resolveAssignedClassroom(
  db: any,
  actor: { sub: string; role: string; tenantId?: string },
  classId: string,
): Promise<{ ok: true; classroom: any; tenantId: string } | { ok: false; status: 400 | 403 | 404; error: string }> {
  if (!UUID_RE.test(classId)) return { ok: false, status: 400, error: "invalid_class_id" };
  if (!actor.tenantId) return { ok: false, status: 403, error: "tenant_required" };
  const role = String(actor.role ?? "").toUpperCase();
  if (role !== "TEACHER" && role !== "SCHOOL_ADMIN" && role !== "DISTRICT_ADMIN") {
    return { ok: false, status: 403, error: "teacher_access_required" };
  }

  const [cls] = await db
    .select()
    .from(classrooms)
    .where(and(eq(classrooms.id, classId), eq(classrooms.tenantId, actor.tenantId)))
    .limit(1);
  if (!cls) return { ok: false, status: 404, error: "classroom_not_found" };

  if (role === "TEACHER" && cls.teacherId !== actor.sub) {
    // A parent-invited teacher has individual learner authority only. Class
    // access follows the same active school grant used by classroom-live.
    const [coTeacher] = await db.select({ id: classroomCoTeachers.id }).from(classroomCoTeachers)
      .where(and(
        eq(classroomCoTeachers.tenantId, actor.tenantId),
        eq(classroomCoTeachers.classroomId, classId),
        eq(classroomCoTeachers.userId, actor.sub),
        eq(classroomCoTeachers.status, "active"),
      )).limit(1);
    if (!coTeacher) {
      return { ok: false, status: 403, error: "teacher_not_assigned_to_classroom" };
    }
  }

  return { ok: true, classroom: cls, tenantId: actor.tenantId };
}

async function ensureClassPref(db: any, tenantId: string, classroom: any, termId = "term-current") {
  const [existing] = await db
    .select()
    .from(districtClassSetupPreferences)
    .where(
      and(
        eq(districtClassSetupPreferences.tenantId, tenantId),
        eq(districtClassSetupPreferences.classroomId, classroom.id),
        eq(districtClassSetupPreferences.termId, termId),
      ),
    )
    .limit(1);
  if (existing) return existing;
  const [created] = await db
    .insert(districtClassSetupPreferences)
    .values({
      tenantId,
      schoolId: classroom.schoolId,
      classroomId: classroom.id,
      termId,
      displayLabel: classroom.name || "Assigned section",
    })
    .onConflictDoNothing()
    .returning();
  if (created) return created;
  const [reloaded] = await db
    .select()
    .from(districtClassSetupPreferences)
    .where(
      and(
        eq(districtClassSetupPreferences.tenantId, tenantId),
        eq(districtClassSetupPreferences.classroomId, classroom.id),
        eq(districtClassSetupPreferences.termId, termId),
      ),
    )
    .limit(1);
  return reloaded;
}

function buildScheduledWindows() {
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const y = tomorrow.getUTCFullYear();
  const m = String(tomorrow.getUTCMonth() + 1).padStart(2, "0");
  const d = String(tomorrow.getUTCDate()).padStart(2, "0");
  return {
    "Morning instruction": {
      start: `${y}-${m}-${d}T08:30:00Z`,
      end: `${y}-${m}-${d}T11:30:00Z`,
      timeZone: "UTC",
    },
    "Afternoon instruction": {
      start: `${y}-${m}-${d}T13:00:00Z`,
      end: `${y}-${m}-${d}T15:30:00Z`,
      timeZone: "UTC",
    },
  };
}

export async function registerTeacherClassLaunchRoutes(app: FastifyInstance): Promise<void> {
  const db = (app as any).db;

  // ── B10 / B12 / B13: Teacher class readiness & learner authority readback ─
  app.get(
    "/api/family/teacher/classes/:classId/readiness",
    {
      schema: {
        tags: ["DistrictLaunch"],
        summary: "Read verified classroom readiness, preferences, discrepancies, and learner authorities",
        response: launchResponse,
      },
    },
    async (req: any, reply) => {
      noStore(reply);
      const actor = await authenticateRequest(req, reply);
      if (!actor) return;
      const classId = String((req.params as { classId?: string }).classId ?? "");
      const termId = String((req.query as { termId?: string }).termId ?? "term-current");
      const scoped = await resolveAssignedClassroom(db, actor, classId);
      if (!scoped.ok) return reply.code(scoped.status).send({ error: scoped.error });

      const { classroom, tenantId } = scoped;
      const [pref, openDiscrepancies, policyRows, enrollmentRows] = await Promise.all([
        ensureClassPref(db, tenantId, classroom, termId),
        db
          .select()
          .from(districtRosterDiscrepancies)
          .where(
            and(
              eq(districtRosterDiscrepancies.tenantId, tenantId),
              eq(districtRosterDiscrepancies.classroomId, classId),
              eq(districtRosterDiscrepancies.termId, termId),
              eq(districtRosterDiscrepancies.status, "open"),
            ),
          )
          .limit(1),
        db
          .select()
          .from(districtLaunchPolicies)
          .where(eq(districtLaunchPolicies.tenantId, tenantId))
          .limit(1),
        db
          .select({
            learnerId: classroomEnrollments.learnerId,
            learnerUserId: learners.userId,
          })
          .from(classroomEnrollments)
          .innerJoin(learners, eq(learners.id, classroomEnrollments.learnerId))
          .innerJoin(classrooms, eq(classrooms.id, classroomEnrollments.classroomId))
          .where(
            and(
              eq(classroomEnrollments.classroomId, classId),
              eq(learners.tenantId, tenantId),
              activeClassEnrollment(),
            ),
          ),
      ]);

      const parentPolicyRaw = policyRows[0]?.parentRequestsPolicy;
      const parentPolicy =
        parentPolicyRaw === "allowed" || parentPolicyRaw === "review" || parentPolicyRaw === "disabled"
          ? parentPolicyRaw
          : "unknown";

      const learnerIds = enrollmentRows.map((r: any) => r.learnerId as string);
      const subjectIds = [
        ...learnerIds,
        ...enrollmentRows.map((r: any) => r.learnerUserId).filter((id: unknown): id is string => typeof id === "string"),
      ];

      const consentVerifiedSet = new Set<string>();
      const prepVerifiedSet = new Set<string>();
      const prepPendingSet = new Set<string>();
      const discoveryStartedSet = new Set<string>();

      if (learnerIds.length > 0) {
        const consentRows = await db
          .select({
            subjectId: consents.subjectId,
            granted: consents.granted,
            revokedAt: consents.revokedAt,
          })
          .from(consents)
          .where(
            and(
              inArray(consents.subjectId, subjectIds),
              eq(consents.consentType, "child_data_collection"),
            ),
          );
        const bySubject = new Map<string, boolean>();
        for (const c of consentRows) {
          if (c.granted && !c.revokedAt) bySubject.set(c.subjectId, true);
        }
        for (const r of enrollmentRows) {
          if (bySubject.get(r.learnerId) || (r.learnerUserId && bySubject.get(r.learnerUserId))) {
            consentVerifiedSet.add(r.learnerId);
          }
        }

        const rowsOf = (res: any): any[] => (Array.isArray(res) ? res : (res?.rows ?? []));
        const prepRes = await db
          .execute(sql`
            SELECT learner_id, started_at
            FROM prelearner_cycles
            WHERE tenant_id = ${tenantId}::uuid
              AND source = 'district'
              AND archived_at IS NULL
          `)
          .catch(() => []);
        for (const row of rowsOf(prepRes)) {
          if (row.started_at) prepVerifiedSet.add(row.learner_id);
          else prepPendingSet.add(row.learner_id);
        }

        const discRes = await db
          .execute(sql`
            SELECT learner_id
            FROM discovery_player_runs
            WHERE tenant_id = ${tenantId}::uuid
          `)
          .catch(() => []);
        for (const row of rowsOf(discRes)) {
          discoveryStartedSet.add(row.learner_id);
        }
      }

      const openIssue = openDiscrepancies.length > 0;
      let reviewerName: string | null = null;
      if (pref.reconciledBy) {
        const [revUser] = await db
          .select({ name: users.name })
          .from(users)
          .where(eq(users.id, pref.reconciledBy))
          .limit(1);
        reviewerName = revUser?.name ?? null;
      }

      const status = openIssue
        ? "mismatch"
        : enrollmentRows.length > 0 && pref.reconciledAt
          ? "verified"
          : "partial";

      return {
        classId,
        termId,
        revision: String(pref.rosterRevision),
        preferenceRevision: String(pref.preferenceRevision),
        label: pref.displayLabel || classroom.name || "Assigned section",
        window: pref.discoveryWindowLabel,
        scheduledWindows: buildScheduledWindows(),
        status,
        openIssue,
        reviewerName,
        learners: enrollmentRows.map((r: any) => {
          const consent = consentVerifiedSet.has(r.learnerId) ? "verified" : "pending";
          const preparation = prepVerifiedSet.has(r.learnerId)
            ? "verified"
            : prepPendingSet.has(r.learnerId)
              ? "pending"
              : "unknown";
          const discovery = discoveryStartedSet.has(r.learnerId)
            ? "started"
            : consent === "verified" && !openIssue
              ? "eligible"
              : "held";
          return {
            learnerId: r.learnerId,
            consent,
            preparation,
            discovery,
            parentPolicy,
            canRequestGuardian: parentPolicy === "allowed",
            canManageSupport: true,
            canReviewProfile: true,
          };
        }),
        nextCursor: null,
      };
    },
  );

  // ── B12: Teacher class setup preferences PATCH (optimistic + idempotent) ─
  app.patch(
    "/api/family/teacher/classes/:classId/setup-preferences",
    {
      schema: {
        tags: ["DistrictLaunch"],
        summary: "Save versioned classroom display label and discovery window preferences",
        response: launchResponse,
      },
    },
    async (req: any, reply) => {
      noStore(reply);
      const actor = await authenticateRequest(req, reply);
      if (!actor) return;
      const classId = String((req.params as { classId?: string }).classId ?? "");
      const scoped = await resolveAssignedClassroom(db, actor, classId);
      if (!scoped.ok) return reply.code(scoped.status).send({ error: scoped.error });
      const { classroom, tenantId } = scoped;

      const body = (req.body ?? {}) as {
        termId?: unknown;
        expectedRevision?: unknown;
        idempotencyKey?: unknown;
        displayLabel?: unknown;
        proposedDiscoveryWindow?: unknown;
      };
      const termId = typeof body.termId === "string" && body.termId.trim() ? body.termId.trim() : "term-current";
      const expected = Number(body.expectedRevision);
      const displayLabel = typeof body.displayLabel === "string" ? body.displayLabel.trim() : "";
      if (!Number.isSafeInteger(expected) || expected < 1 || !displayLabel || displayLabel.length > 60) {
        return reply.code(400).send({ error: "invalid_setup_preferences" });
      }
      const opKey =
        (req.headers["idempotency-key"] as string | undefined) ||
        (typeof body.idempotencyKey === "string" ? body.idempotencyKey : undefined);
      const reqHash = sha256({ classId, termId, expected, displayLabel, proposedDiscoveryWindow: body.proposedDiscoveryWindow ?? null });
      if (opKey) {
        const [replay] = await db
          .select()
          .from(districtLaunchIdempotency)
          .where(
            and(
              eq(districtLaunchIdempotency.tenantId, tenantId),
              eq(districtLaunchIdempotency.actorId, actor.sub),
              eq(districtLaunchIdempotency.routeKey, `PATCH:/api/family/teacher/classes/${classId}/setup-preferences`),
              eq(districtLaunchIdempotency.operationKey, opKey),
            ),
          )
          .limit(1);
        if (replay) {
          if (replay.requestHash !== reqHash) return reply.code(409).send({ error: "idempotency_conflict" });
          return reply.code(replay.statusCode).send(replay.responseBody);
        }
      }

      const current = await ensureClassPref(db, tenantId, classroom, termId);
      if (current.preferenceRevision !== expected) {
        return reply.code(409).send({ error: "stale_revision", currentRevision: String(current.preferenceRevision) });
      }

      let windowLabel: "School schedule" | "Morning instruction" | "Afternoon instruction" = "School schedule";
      if (body.proposedDiscoveryWindow && typeof body.proposedDiscoveryWindow === "object") {
        const start = String((body.proposedDiscoveryWindow as Record<string, unknown>).start ?? "");
        windowLabel = start.includes("T13:") ? "Afternoon instruction" : "Morning instruction";
      }

      const now = new Date();
      const [updated] = await db
        .update(districtClassSetupPreferences)
        .set({
          displayLabel,
          discoveryWindowLabel: windowLabel,
          proposedDiscoveryWindow: body.proposedDiscoveryWindow ?? null,
          preferenceRevision: current.preferenceRevision + 1,
          reconciledAt: now,
          reconciledBy: actor.sub,
          updatedBy: actor.sub,
          updatedAt: now,
        })
        .where(
          and(
            eq(districtClassSetupPreferences.id, current.id),
            eq(districtClassSetupPreferences.preferenceRevision, expected),
          ),
        )
        .returning();
      if (!updated) return reply.code(409).send({ error: "stale_revision" });

      const payload = { preferenceId: updated.id, revision: String(updated.preferenceRevision) };
      if (opKey) {
        await db
          .insert(districtLaunchIdempotency)
          .values({
            tenantId,
            actorId: actor.sub,
            routeKey: `PATCH:/api/family/teacher/classes/${classId}/setup-preferences`,
            operationKey: opKey,
            requestHash: reqHash,
            statusCode: 200,
            responseBody: payload,
          })
          .onConflictDoNothing();
      }
      await emitFamilyAudit({
        db,
        request: req,
        eventType: "TEACHER_CLASS_SETUP_UPDATED",
        tenantId,
        resourceId: updated.id,
        actor: { userId: actor.sub, role: actor.role },
        details: { classId, termId, revision: updated.preferenceRevision, windowLabel },
      });
      return payload;
    },
  );

  // ── B12: Teacher roster discrepancy POST ─────────────────────────────────
  app.post(
    "/api/family/teacher/classes/:classId/roster-discrepancies",
    {
      schema: {
        tags: ["DistrictLaunch"],
        summary: "Report a classroom roster discrepancy for school administrator review",
        response: launchResponse,
      },
    },
    async (req: any, reply) => {
      noStore(reply);
      const actor = await authenticateRequest(req, reply);
      if (!actor) return;
      const classId = String((req.params as { classId?: string }).classId ?? "");
      const scoped = await resolveAssignedClassroom(db, actor, classId);
      if (!scoped.ok) return reply.code(scoped.status).send({ error: scoped.error });
      const { classroom, tenantId } = scoped;

      const body = (req.body ?? {}) as {
        termId?: unknown;
        category?: unknown;
        observedRosterRevision?: unknown;
        idempotencyKey?: unknown;
      };
      const termId = typeof body.termId === "string" && body.termId.trim() ? body.termId.trim() : "term-current";
      const category = typeof body.category === "string" ? body.category : "";
      const observedRosterRevision = typeof body.observedRosterRevision === "string" ? body.observedRosterRevision.trim() : "";
      if (!DISCREPANCY_CATEGORIES.has(category) || !observedRosterRevision) {
        return reply.code(400).send({ error: "invalid_discrepancy_request" });
      }
      const opKey =
        (req.headers["idempotency-key"] as string | undefined) ||
        (typeof body.idempotencyKey === "string" ? body.idempotencyKey : undefined);
      const reqHash = sha256({ classId, termId, category, observedRosterRevision });
      if (opKey) {
        const [replay] = await db
          .select()
          .from(districtLaunchIdempotency)
          .where(
            and(
              eq(districtLaunchIdempotency.tenantId, tenantId),
              eq(districtLaunchIdempotency.actorId, actor.sub),
              eq(districtLaunchIdempotency.routeKey, `POST:/api/family/teacher/classes/${classId}/roster-discrepancies`),
              eq(districtLaunchIdempotency.operationKey, opKey),
            ),
          )
          .limit(1);
        if (replay) {
          if (replay.requestHash !== reqHash) return reply.code(409).send({ error: "idempotency_conflict" });
          return reply.code(replay.statusCode).send(replay.responseBody);
        }
      }

      const [existingOpen] = await db
        .select({ id: districtRosterDiscrepancies.id })
        .from(districtRosterDiscrepancies)
        .where(
          and(
            eq(districtRosterDiscrepancies.tenantId, tenantId),
            eq(districtRosterDiscrepancies.classroomId, classId),
            eq(districtRosterDiscrepancies.termId, termId),
            eq(districtRosterDiscrepancies.status, "open"),
          ),
        )
        .limit(1);
      if (existingOpen) {
        return reply.code(409).send({ error: "discrepancy_already_open", receiptId: existingOpen.id });
      }

      const [created] = await db
        .insert(districtRosterDiscrepancies)
        .values({
          tenantId,
          schoolId: classroom.schoolId,
          classroomId: classId,
          termId,
          category,
          status: "open",
          observedRosterRevision,
          reportedBy: actor.sub,
        })
        .returning();

      const payload = { receiptId: created.id, classId, status: "open" };
      if (opKey) {
        await db
          .insert(districtLaunchIdempotency)
          .values({
            tenantId,
            actorId: actor.sub,
            routeKey: `POST:/api/family/teacher/classes/${classId}/roster-discrepancies`,
            operationKey: opKey,
            requestHash: reqHash,
            statusCode: 200,
            responseBody: payload,
          })
          .onConflictDoNothing();
      }
      await emitFamilyAudit({
        db,
        request: req,
        eventType: "TEACHER_ROSTER_DISCREPANCY_REPORTED",
        tenantId,
        resourceId: created.id,
        actor: { userId: actor.sub, role: actor.role },
        details: { classId, schoolId: classroom.schoolId, category, observedRosterRevision },
      });
      return payload;
    },
  );
}
