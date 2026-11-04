/**
 * Teacher class-sync overview (D03, 2026-09-17 handoff) — the read that
 * REPLACES the split-pane approval inbox as the primary teacher journey.
 *
 * GET /api/classroom-sync/teacher/class-sync/:classId/overview →
 *   {
 *     classroom: { id, name, subject },
 *     syllabus:  { versionId, title, subject } | null,   // active CLASSROOM assignment
 *     provider:  { provider, connectionId, courseName, lastSyncAt, freshness } | "none",
 *     focus:     { unitTitle, objectiveText, week, basis: "planned" } | null,
 *     upcoming:  [{ itemId, alignmentId, title, dueAt, match }],
 *     exceptions:[{ alignmentId, itemId, title, rationale }],
 *     counts:    { aligned, needsLook },
 *   }
 *
 * Truth rules: `focus` is the PLANNED pacing position (basis: "planned") —
 * never presented as evidence that the topic was taught. `match` mirrors the
 * machine alignment state (matched = teacher-corrected, auto = machine
 * ALIGNED, needs_look = UNRESOLVED/RESOLVING); excluded/withdrawn items
 * never appear. A class without an LMS mapping reads provider "none" — the
 * direct-upload journey is fully equivalent, not an error.
 *
 * POST /api/internal/classroom-sync/classes/:classId/re-resolve
 *   (INTERNAL_SERVICE_TOKEN) — re-runs machine alignment + learner queue
 *   rebuild for every course mapped to the class. family-svc calls this
 *   after a syllabus link so new context takes effect promptly instead of
 *   waiting for the next scheduled sync.
 */
import type { FastifyInstance } from "fastify";
import { audited } from "@aivo/audit-client";
import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import {
  classrooms,
  curriculumAssignments,
  curriculumUnitObjectives,
  curriculumVersionUnits,
  curriculumVersions,
  externalClassworkItems,
  externalContentAlignments,
  externalCourseMappings,
  externalCourses,
  integrationConnections,
  integrationSyncLogs,
  schools,
} from "@aivo/db";
import { matchesLegacyInternalSecret, verifyJWT } from "@aivo/security";
import { createTenantFeatureGate } from "../lib/tenant-feature-gate.js";
import { upsertAlignmentSuggestions } from "../instructional/alignment.js";
import { rebuildQueuesForCourse } from "../instructional/focus.js";
import { BEARER_AUDIENCE } from "../lib/bearer-audience.js";

const ADMIN_ROLES = ["PLATFORM_ADMIN", "DISTRICT_ADMIN", "SCHOOL_ADMIN"];
/** lastSyncAt older than this reads "stale" (◐ chip, last-known data). */
const FRESHNESS_HOURS = 26;

const LOOSE = { type: "object", additionalProperties: true } as const;

async function requireRole(req: any, reply: any, roles: string[]): Promise<any | null> {
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) {
    reply.status(401).send({ error: "Missing authorization header" });
    return null;
  }
  try {
    const payload = await verifyJWT(auth.slice(7), { audience: BEARER_AUDIENCE });
    if (!roles.includes(String(payload.role))) {
      reply.status(403).send({ error: "Insufficient role" });
      return null;
    }
    return payload;
  } catch {
    reply.status(401).send({ error: "Invalid token" });
    return null;
  }
}

async function requireServiceToken(req: any, reply: any) {
  const expected = process.env.INTERNAL_SERVICE_TOKEN;
  if (!expected) {
    return reply.status(503).send({ error: "INTERNAL_SERVICE_TOKEN is not configured" });
  }
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ") || !matchesLegacyInternalSecret(auth.slice(7), expected)) {
    return reply.status(401).send({ error: "Service token required" });
  }
}

/** MATCH vocabulary shown to teachers — mirrors machine alignment states. */
function matchOf(alignment: { machineState?: string | null; alignmentSource?: string | null } | null):
  | "matched"
  | "auto"
  | "needs_look"
  | null {
  const state = alignment?.machineState ?? null;
  if (state === "ALIGNED") return alignment?.alignmentSource === "TEACHER" ? "matched" : "auto";
  if (state === "UNRESOLVED" || state === "RESOLVING" || state === null) return "needs_look";
  return null; // EXCLUDED / UNAVAILABLE / SUPERSEDED never surface here.
}

export function registerTeacherClassSyncRoutes(app: FastifyInstance, db: any): void {
  const gate = createTenantFeatureGate(db).require("classroomSync");

  app.get(
    "/api/classroom-sync/teacher/class-sync/:classId/overview",
    { schema: { response: { 200: LOOSE } }, preHandler: gate },
    async (req: any, reply: any) => {
      const user = await requireRole(req, reply, ["TEACHER", ...ADMIN_ROLES]);
      if (!user) return;
      if (!db) return reply.code(503).send({ error: "database unavailable" });
      const classId = String((req.params as any).classId ?? "");

      // Authorization is the class RELATIONSHIP, not role+tenant alone
      // (R04): a teacher sees only a class they teach; a school admin only
      // their school; district/platform their tenant. Out of scope reads
      // as not-found — no existence leak.
      const [cls] = await db
        .select({ classroom: classrooms, school: schools })
        .from(classrooms)
        .innerJoin(schools, eq(classrooms.schoolId, schools.id))
        .where(eq(classrooms.id, classId))
        .limit(1);
      if (!cls) return reply.code(404).send({ error: "Class not found" });
      const isPlatform = user.role === "PLATFORM_ADMIN";
      if (!isPlatform && String(cls.school.tenantId) !== String(user.tenantId ?? "")) {
        return reply.code(404).send({ error: "Class not found" });
      }
      if (user.role === "TEACHER" && String(cls.classroom.teacherId) !== String(user.sub ?? "")) {
        return reply.code(404).send({ error: "Class not found" });
      }
      if (user.role === "SCHOOL_ADMIN" && user.schoolId && String(cls.classroom.schoolId) !== String(user.schoolId)) {
        return reply.code(404).send({ error: "Class not found" });
      }

      const today = new Date().toISOString().slice(0, 10);
      const classSubject = cls.classroom.subject ? String(cls.classroom.subject).toLowerCase() : null;

      // Active syllabus = the class's active published curriculum assignment.
      const assignments = await db
        .select({ assignment: curriculumAssignments, version: curriculumVersions })
        .from(curriculumAssignments)
        .innerJoin(curriculumVersions, eq(curriculumAssignments.curriculumVersionId, curriculumVersions.id))
        .where(
          and(
            eq(curriculumAssignments.scopeType, "CLASSROOM"),
            eq(curriculumAssignments.scopeId, classId),
            eq(curriculumAssignments.status, "active"),
            eq(curriculumVersions.status, "PUBLISHED"),
            sql`${curriculumAssignments.effectiveFrom} <= ${today}`,
            sql`(${curriculumAssignments.effectiveTo} IS NULL OR ${curriculumAssignments.effectiveTo} >= ${today})`,
          ),
        )
        .orderBy(desc(curriculumAssignments.effectiveFrom));
      const active =
        assignments.find((a: any) => !classSubject || String(a.assignment.subject).toLowerCase() === classSubject) ??
        assignments[0] ??
        null;

      // Planned focus: the unit whose pacing window contains today. Honest
      // basis flag — pacing says what is SCHEDULED, never what was taught.
      let focus: Record<string, unknown> | null = null;
      if (active) {
        const units = await db
          .select()
          .from(curriculumVersionUnits)
          .where(eq(curriculumVersionUnits.versionId, active.version.id))
          .orderBy(asc(curriculumVersionUnits.termNumber), asc(curriculumVersionUnits.orderIndex));
        const inWindow = units.find(
          (u: any) => u.pacingStart && u.pacingEnd && String(u.pacingStart) <= today && today <= String(u.pacingEnd),
        );
        const unit = inWindow ?? null;
        if (unit) {
          const [objective] = await db
            .select()
            .from(curriculumUnitObjectives)
            .where(eq(curriculumUnitObjectives.unitId, unit.id))
            .orderBy(asc(curriculumUnitObjectives.orderIndex))
            .limit(1);
          focus = {
            unitId: unit.id,
            unitTitle: unit.title,
            objectiveText: objective?.objectiveText ?? null,
            week: units.indexOf(unit) + 1,
            basis: "planned",
          };
        }
      }

      // Provider chrome: the class's confirmed LMS course mapping (or none).
      const [mapped] = await db
        .select({ mapping: externalCourseMappings, course: externalCourses, connection: integrationConnections })
        .from(externalCourseMappings)
        .innerJoin(externalCourses, eq(externalCourseMappings.externalCourseId, externalCourses.id))
        .innerJoin(integrationConnections, eq(externalCourses.connectionId, integrationConnections.id))
        .where(
          and(
            eq(externalCourseMappings.aivoClassId, classId),
            inArray(externalCourseMappings.mappingStatus, ["CONFIRMED", "AUTO_MATCHED"]),
            isNull(externalCourses.deletedAt),
          ),
        )
        .limit(1);

      let provider: Record<string, unknown> | "none" = "none";
      let upcoming: Array<Record<string, unknown>> = [];
      let exceptions: Array<Record<string, unknown>> = [];
      let counts = { aligned: 0, needsLook: 0 };
      if (mapped) {
        const [lastSync] = await db
          .select()
          .from(integrationSyncLogs)
          .where(
            and(
              eq(integrationSyncLogs.connectionId, mapped.connection.id),
              inArray(integrationSyncLogs.status, ["completed", "partial"]),
            ),
          )
          .orderBy(desc(integrationSyncLogs.startedAt))
          .limit(1);
        const lastSyncAt = lastSync?.completedAt ?? lastSync?.startedAt ?? null;
        const freshness =
          lastSyncAt == null
            ? "never"
            : Date.now() - new Date(lastSyncAt).getTime() <= FRESHNESS_HOURS * 3600_000
              ? "fresh"
              : "stale";
        provider = {
          provider: mapped.course.provider,
          connectionId: mapped.connection.id,
          courseName: mapped.course.name,
          lastSyncAt,
          freshness,
        };

        const rows = await db
          .select({ item: externalClassworkItems, alignment: externalContentAlignments })
          .from(externalClassworkItems)
          .leftJoin(
            externalContentAlignments,
            eq(externalContentAlignments.classworkItemId, externalClassworkItems.id),
          )
          .where(
            and(
              eq(externalClassworkItems.externalCourseId, mapped.course.id),
              isNull(externalClassworkItems.deletedAt),
              eq(externalClassworkItems.sourceState, "PUBLISHED"),
            ),
          )
          .orderBy(sql`${externalClassworkItems.dueAt} ASC NULLS LAST`, desc(externalClassworkItems.sourceUpdatedAt));

        for (const row of rows) {
          const match = matchOf(row.alignment);
          if (match === null) continue;
          if (match === "needs_look") counts.needsLook++;
          else counts.aligned++;
          if (upcoming.length < 10) {
            upcoming.push({
              itemId: row.item.id,
              alignmentId: row.alignment?.id ?? null,
              title: row.item.title,
              itemKind: row.item.itemKind,
              dueAt: row.item.dueAt,
              match,
            });
          }
          if (match === "needs_look" && row.alignment && exceptions.length < 20) {
            exceptions.push({
              alignmentId: row.alignment.id,
              itemId: row.item.id,
              title: row.item.title,
              rationale: row.alignment.rationale ?? null,
              machineState: row.alignment.machineState ?? null,
            });
          }
        }
      }

      return {
        classroom: { id: cls.classroom.id, name: cls.classroom.name, subject: cls.classroom.subject ?? null },
        syllabus: active
          ? { versionId: active.version.id, title: active.version.title, subject: active.assignment.subject }
          : null,
        provider,
        focus,
        upcoming,
        exceptions,
        counts,
      };
    },
  );

  app.post(
    "/api/internal/classroom-sync/classes/:classId/re-resolve",
    {
      schema: { response: { 200: LOOSE } },
      preHandler: requireServiceToken,
      ...audited("integration.classroom_sync.re_resolved", {
        entityType: "classroom",
        entityId: (r) => String((r.params as { classId?: string })?.classId ?? ""),
      }),
    },
    async (req: any, reply: any) => {
      if (!db) return reply.code(503).send({ error: "database unavailable" });
      const classId = String((req.params as any).classId ?? "");
      const mappings = await db
        .select({ mapping: externalCourseMappings, course: externalCourses, connection: integrationConnections })
        .from(externalCourseMappings)
        .innerJoin(externalCourses, eq(externalCourseMappings.externalCourseId, externalCourses.id))
        .innerJoin(integrationConnections, eq(externalCourses.connectionId, integrationConnections.id))
        .where(
          and(
            eq(externalCourseMappings.aivoClassId, classId),
            inArray(externalCourseMappings.mappingStatus, ["CONFIRMED", "AUTO_MATCHED"]),
            isNull(externalCourses.deletedAt),
          ),
        );

      const totals = { courses: 0, suggested: 0, aligned: 0, unresolved: 0, learners: 0 };
      for (const { course, connection } of mappings) {
        const items = await db
          .select({ id: externalClassworkItems.id })
          .from(externalClassworkItems)
          .where(and(eq(externalClassworkItems.externalCourseId, course.id), isNull(externalClassworkItems.deletedAt)));
        const result = await upsertAlignmentSuggestions(
          db,
          connection,
          items.map((r: any) => String(r.id)),
        );
        const rebuilt = await rebuildQueuesForCourse(db, String(course.tenantId), String(course.id));
        totals.courses++;
        totals.suggested += result.suggested;
        totals.aligned += result.aligned;
        totals.unresolved += result.unresolved;
        totals.learners += rebuilt.learners;
      }
      return totals;
    },
  );
}
