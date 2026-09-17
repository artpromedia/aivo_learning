/**
 * Teacher syllabus link (D03/CC-05, 2026-09-17 handoff) — the one-call
 * "add a syllabus to my class" journey. Ordinary save/link establishes
 * usable instructional context; NO per-item approval step follows.
 *
 * POST /api/teacher/syllabus-link
 *   { classId, source: "published" | "upload" | "lms_course",
 *     curriculumVersionId?, documentId? }
 *   → published:  link an already-published version to the class (ends the
 *     teacher's previous same-subject class link, atomic supersede);
 *     re-alignment of synced classwork is kicked immediately (best-effort —
 *     the next scheduled sync converges regardless).
 *   → upload:     (re)queue the durable parse job for an uploaded document
 *     (reuses the canonical documents → parse → NEEDS_REVIEW draft →
 *     publish lifecycle; AI output still lands as a reviewable draft — a
 *     human publishes, per curriculum truth rules).
 *   → lms_course: confirm the class's LMS mapping is the working source;
 *     honest response says whether a syllabus is also linked.
 *
 * GET /api/teacher/sync-jobs/:jobId → durable, reload-safe parse-job stage
 *   {stage: extracting|ready|failed, pct, versionId?} — server-persisted
 *   state, never client-side memory (D03 parse status contract).
 *
 * Authority: the teacher must OWN the class (R04 — role+tenant is not
 * authority over another teacher's class). A teacher link supersedes only
 * teacher-authority assignments; an active district/platform assignment
 * for the same subject is a 409 authority_conflict, never silently ended.
 */
import { FastifyInstance } from "fastify";
import { and, desc, eq, inArray } from "drizzle-orm";
import {
  classrooms,
  curriculumAssignments,
  curriculumDocuments,
  curriculumParseJobs,
  curriculumVersions,
  endCurriculumAssignments,
  externalCourseMappings,
  schools,
} from "@aivo/db";
import { authenticateRequest, isUuid } from "../auth.js";
import { emitFamilyAudit } from "../lib/audit.js";
import { kickParseQueue } from "../lib/curriculum-parse.js";

const LOOSE = { type: "object", additionalProperties: true } as const;

export const syllabusLinkSchema = {
  tags: ["TeacherSyllabus"],
  operationId: "teacherSyllabusLink",
  summary: "Link a syllabus source to an owned class (published version, uploaded document, or LMS course)",
  body: {
    type: "object",
    required: ["classId", "source"],
    additionalProperties: false,
    properties: {
      classId: { type: "string" },
      source: { type: "string", enum: ["published", "upload", "lms_course"] },
      curriculumVersionId: { type: "string" },
      documentId: { type: "string" },
    },
  },
  response: { 200: LOOSE, 400: LOOSE, 404: LOOSE, 409: LOOSE, 422: LOOSE },
} as const;

export const syllabusSyncJobSchema = {
  tags: ["TeacherSyllabus"],
  operationId: "teacherSyllabusSyncJob",
  summary: "Durable parse-job progress for the syllabus link flow",
  params: {
    type: "object",
    required: ["jobId"],
    properties: { jobId: { type: "string" } },
  },
  response: { 200: LOOSE, 404: LOOSE },
} as const;

/** Best-effort immediate re-alignment after a link; sync convergence is the
 * durable path, so failures here are logged and swallowed. */
async function kickReResolve(classId: string, log: { warn: (o: unknown, m?: string) => void }): Promise<void> {
  const base = process.env.INTEGRATION_SVC_URL;
  const token = process.env.INTERNAL_SERVICE_TOKEN;
  if (!base || !token) return;
  try {
    await fetch(`${base.replace(/\/+$/, "")}/api/internal/classroom-sync/classes/${classId}/re-resolve`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(5000),
    });
  } catch (err) {
    log.warn({ err: String(err), classId }, "post-link re-resolve kick failed (next sync converges)");
  }
}

export async function registerSyllabusLinkRoutes(app: FastifyInstance) {
  const db = (app as any).db;

  const requireTeacher = async (request: any, reply: any) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return null;
    if (claims.role !== "TEACHER") {
      reply.code(403).send({ error: "Teacher role required" });
      return null;
    }
    return claims;
  };

  /** The class must exist, be in the teacher's tenant, and be THEIRS. */
  async function loadOwnClass(claims: { sub: string; tenantId?: string }, classId: string) {
    const [row] = await db
      .select({ classroom: classrooms, school: schools })
      .from(classrooms)
      .innerJoin(schools, eq(classrooms.schoolId, schools.id))
      .where(eq(classrooms.id, classId))
      .limit(1);
    if (!row) return null;
    if (claims.tenantId && String(row.school.tenantId) !== String(claims.tenantId)) return null;
    if (String(row.classroom.teacherId) !== String(claims.sub)) return null;
    return row;
  }

  app.post("/api/teacher/syllabus-link", { schema: syllabusLinkSchema }, async (request, reply) => {
    const claims = await requireTeacher(request, reply);
    if (!claims) return;
    const body = request.body as {
      classId: string;
      source: "published" | "upload" | "lms_course";
      curriculumVersionId?: string;
      documentId?: string;
    };
    if (!isUuid(body.classId)) return reply.code(400).send({ error: "Invalid class id" });
    const cls = await loadOwnClass(claims, body.classId);
    if (!cls) return reply.code(404).send({ error: "Class not found" });

    if (body.source === "published") {
      if (!isUuid(body.curriculumVersionId ?? "")) {
        return reply.code(400).send({ error: "curriculumVersionId is required for source=published" });
      }
      const [version] = await db
        .select()
        .from(curriculumVersions)
        .where(eq(curriculumVersions.id, body.curriculumVersionId!))
        .limit(1);
      if (
        !version ||
        (version.tenantId != null && String(version.tenantId) !== String(claims.tenantId ?? ""))
      ) {
        return reply.code(404).send({ error: "Curriculum version not found" });
      }
      if (version.status !== "PUBLISHED") {
        // Parsed ≠ published: a draft is linked via the review/publish flow.
        return reply.code(422).send({ error: "Only a published version can be linked", status: version.status });
      }

      const subject = String(version.subject);
      const existing = await db
        .select()
        .from(curriculumAssignments)
        .where(
          and(
            eq(curriculumAssignments.scopeType, "CLASSROOM"),
            eq(curriculumAssignments.scopeId, body.classId),
            eq(curriculumAssignments.subject, subject),
            inArray(curriculumAssignments.status, ["active", "scheduled"]),
          ),
        );
      const higherAuthority = existing.find(
        (a: any) => a.authorityLevel && a.authorityLevel !== "teacher" && a.authorityLevel !== "unknown",
      );
      if (higherAuthority) {
        // Never silently end a district/platform mandate from a teacher call.
        return reply.code(409).send({
          error: "authority_conflict",
          detail: `An active ${higherAuthority.authorityLevel}-level assignment exists for ${subject}.`,
        });
      }
      if (existing.some((a: any) => String(a.curriculumVersionId) === String(version.id))) {
        // Idempotent: linking the already-linked version changes nothing.
        await kickReResolve(body.classId, app.log);
        return { status: "ready", alreadyLinked: true, versionId: version.id };
      }
      for (const a of existing) {
        await endCurriculumAssignments(db, {
          actorId: claims.sub,
          actorRole: claims.role,
          tenantId: claims.tenantId ?? null,
          assignmentId: a.id,
          endedReason: "superseded_by_syllabus_link",
          sourceService: "family-svc",
        });
      }
      const today = new Date().toISOString().slice(0, 10);
      const [assignment] = await db
        .insert(curriculumAssignments)
        .values({
          curriculumVersionId: version.id,
          tenantId: claims.tenantId ?? version.tenantId ?? null,
          scopeType: "CLASSROOM",
          scopeId: body.classId,
          subject,
          gradeLevel: version.gradeLevel ?? null,
          effectiveFrom: today,
          status: "active",
          assignedBy: claims.sub,
          reason: "syllabus_link",
          authorityLevel: "teacher",
        })
        .returning();
      await emitFamilyAudit({
        db,
        request,
        eventType: "SYLLABUS_LINKED",
        tenantId: String(claims.tenantId ?? ""),
        learnerId: "",
        resourceId: String(assignment.id),
        details: { classId: body.classId, source: "published", versionId: version.id, subject },
        actor: { userId: claims.sub, role: claims.role },
      });
      await kickReResolve(body.classId, app.log);
      return { status: "ready", assignmentId: assignment.id, versionId: version.id, subject };
    }

    if (body.source === "upload") {
      if (!isUuid(body.documentId ?? "")) {
        return reply.code(400).send({ error: "documentId is required for source=upload" });
      }
      const [doc] = await db
        .select()
        .from(curriculumDocuments)
        .where(eq(curriculumDocuments.id, body.documentId!))
        .limit(1);
      if (!doc || doc.uploadedBy !== claims.sub) {
        return reply.code(404).send({ error: "Document not found" });
      }
      if (doc.malwareScanStatus === "infected") {
        return reply.code(422).send({ error: "Infected documents are never parsed." });
      }
      const [job] = await db
        .select()
        .from(curriculumParseJobs)
        .where(eq(curriculumParseJobs.documentId, body.documentId!))
        .orderBy(desc(curriculumParseJobs.createdAt))
        .limit(1);
      if (!job) return reply.code(404).send({ error: "No parse job for this document" });
      if (job.status === "succeeded") {
        return { status: "ready", jobId: job.id, versionId: job.resultVersionId };
      }
      if (job.status !== "pending" && job.status !== "running") {
        await db
          .update(curriculumParseJobs)
          .set({ status: "pending", attempts: 0, nextAttemptAt: new Date(), lastError: null, updatedAt: new Date() })
          .where(eq(curriculumParseJobs.id, job.id));
      }
      await db
        .update(curriculumDocuments)
        .set({ parseStatus: "queued", updatedAt: new Date() })
        .where(eq(curriculumDocuments.id, body.documentId!));
      await emitFamilyAudit({
        db,
        request,
        eventType: "SYLLABUS_LINKED",
        tenantId: String(claims.tenantId ?? ""),
        learnerId: "",
        resourceId: String(doc.id),
        details: { classId: body.classId, source: "upload", jobId: job.id },
        actor: { userId: claims.sub, role: claims.role },
      });
      kickParseQueue(db, app.log);
      return { status: "parsing", jobId: job.id };
    }

    // lms_course: the confirmed mapping IS the working source.
    const [mapping] = await db
      .select()
      .from(externalCourseMappings)
      .where(
        and(
          eq(externalCourseMappings.aivoClassId, body.classId),
          inArray(externalCourseMappings.mappingStatus, ["CONFIRMED", "AUTO_MATCHED"]),
        ),
      )
      .limit(1);
    if (!mapping) {
      return reply.code(404).send({ error: "No confirmed LMS course is mapped to this class" });
    }
    const today = new Date().toISOString().slice(0, 10);
    const active = await db
      .select({ id: curriculumAssignments.id })
      .from(curriculumAssignments)
      .where(
        and(
          eq(curriculumAssignments.scopeType, "CLASSROOM"),
          eq(curriculumAssignments.scopeId, body.classId),
          eq(curriculumAssignments.status, "active"),
        ),
      )
      .limit(1);
    void today;
    await emitFamilyAudit({
      db,
      request,
      eventType: "SYLLABUS_LINKED",
      tenantId: String(claims.tenantId ?? ""),
      learnerId: "",
      resourceId: String(mapping.id),
      details: { classId: body.classId, source: "lms_course" },
      actor: { userId: claims.sub, role: claims.role },
    });
    await kickReResolve(body.classId, app.log);
    // Honest: without a linked syllabus, LMS classwork aligns only when the
    // class has a published curriculum — the response says which state holds.
    return { status: "ready", mappingId: mapping.id, syllabusLinked: active.length > 0 };
  });

  app.get("/api/teacher/sync-jobs/:jobId", { schema: syllabusSyncJobSchema }, async (request, reply) => {
    const claims = await requireTeacher(request, reply);
    if (!claims) return;
    const { jobId } = request.params as { jobId: string };
    if (!isUuid(jobId)) return reply.code(404).send({ error: "Job not found" });
    const [job] = await db
      .select()
      .from(curriculumParseJobs)
      .where(eq(curriculumParseJobs.id, jobId))
      .limit(1);
    // Only the requesting teacher reads their job — no existence leak.
    if (!job || String(job.requestedBy ?? "") !== String(claims.sub)) {
      return reply.code(404).send({ error: "Job not found" });
    }
    const meta = (job.resultMeta ?? {}) as Record<string, unknown>;
    if (job.status === "succeeded") {
      return { stage: "ready", pct: 100, jobId: job.id, versionId: job.resultVersionId, warnings: meta.warnings ?? [] };
    }
    if (job.status === "failed" || job.status === "dead_letter") {
      // Reviewed copy is the client's job; internals never leak (R19 rule).
      return { stage: "failed", pct: 100, jobId: job.id, attempts: job.attempts };
    }
    return {
      stage: "extracting",
      pct: job.status === "running" ? 60 : 30,
      jobId: job.id,
      attempts: job.attempts,
      updatedAt: job.updatedAt,
    };
  });
}
