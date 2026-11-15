/**
 * Teacher syllabus link (D03/CC-05, 2026-09-17 handoff) — the one-call
 * "add a syllabus to my class" journey. Ordinary save/link establishes
 * usable instructional context; NO per-item approval step follows.
 *
 * POST /api/teacher/syllabus-link
 *   { classId, source: "published" | "upload" | "lms_course",
 *     curriculumVersionId?, documentId? }
 *   → published:  link an already-published version to the class through
 *     the canonical publication helper (`publishCurriculumVersion`,
 *     `linkExisting`): ending the teacher's previous same-subject class link,
 *     the new assignment, its outbox events and the audit row are ONE
 *     transaction (SG06). The immediate re-alignment kick stays a
 *     best-effort latency optimisation; the outbox is the durable path.
 *   → upload:     (re)queue the durable parse job for an uploaded document
 *     (reuses the canonical documents → parse → NEEDS_REVIEW draft →
 *     publish lifecycle; AI output still lands as a reviewable draft — a
 *     human publishes, per curriculum truth rules). The target class is kept
 *     as a durable link INTENT (curriculum_link_intents, migration 0404) so
 *     the journey survives a reload; the intent never publishes or links.
 *   → lms_course: confirm the class's LMS mapping is the working source;
 *     honest response says whether a syllabus is also linked.
 *
 * GET /api/teacher/sync-jobs/:jobId[?classId=] → durable, reload-safe
 *   parse-job stage {stage: extracting|ready|failed, pct, versionId?} —
 *   server-persisted state, never client-side memory (D03 parse status
 *   contract). `stage` is the PARSE stage only; `linkState` (below) says
 *   what the parse result is for the class.
 *
 * GET /api/teacher/syllabus-link/intents?classId= → the open upload intents
 *   of an owned class with their derived link state (resume after reload).
 *
 * `linkState` — one derived vocabulary on every response of this file, so
 * "parsed" is never read as "linked" (unknown values render neutral):
 *   parsing | parse_failed | needs_review | published_not_linked |
 *   scheduled | linked | unknown
 * `linked` is true only for scheduled/linked and `effective` only for
 * linked (a live class assignment whose window contains today).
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
  curriculumLinkIntents,
  curriculumParseJobs,
  curriculumVersions,
  externalCourseMappings,
  publishCurriculumVersion,
  schools,
  todayIsoUtc,
} from "@aivo/db";
import { authenticateRequest, isUuid } from "../auth.js";
import { emitFamilyAudit } from "../lib/audit.js";
import { kickParseQueue } from "../lib/curriculum-parse.js";
import { familyRouteLog } from "../lib/route-log.js";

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

export const syllabusLinkIntentsSchema = {
  tags: ["TeacherSyllabus"],
  operationId: "teacherSyllabusLinkIntents",
  summary: "Open upload link intents of an owned class with their derived link state",
  querystring: {
    type: "object",
    required: ["classId"],
    properties: { classId: { type: "string" } },
  },
  response: { 200: LOOSE, 400: LOOSE, 404: LOOSE },
} as const;

/**
 * What an upload/parse result IS for a class. Derived, never stored:
 * `parsing`/`parse_failed` from the parse job, `needs_review` while the
 * version is an unpublished draft, `published_not_linked` once a human
 * published it but the class carries no live assignment of it, `scheduled`
 * / `linked` from the class's live assignment window. Anything this code
 * does not recognise is `unknown` (clients render it neutral).
 */
export type SyllabusLinkState =
  | "parsing"
  | "parse_failed"
  | "needs_review"
  | "published_not_linked"
  | "scheduled"
  | "linked"
  | "unknown";

export interface SyllabusLinkStatus {
  linkState: SyllabusLinkState;
  /** A live class assignment of this version exists (scheduled or effective). */
  linked: boolean;
  /** That assignment's window contains today — the class is teaching from it. */
  effective: boolean;
  versionStatus: string | null;
  effectiveFrom: string | null;
}

type SyllabusLinkAssignmentRow = { status: string; effectiveFrom: string; effectiveTo: string | null };

const REVIEWABLE_VERSION_STATUSES = new Set(["DRAFT", "NEEDS_REVIEW", "APPROVED"]);

/** Pure: the link state of a parse result, from canonical rows only. */
export function deriveSyllabusLinkStatus(input: {
  jobStatus: string | null;
  versionStatus: string | null;
  assignment: { status: string; effectiveFrom: string; effectiveTo: string | null } | null;
  today: string;
}): SyllabusLinkStatus {
  const base = { linked: false, effective: false, versionStatus: input.versionStatus, effectiveFrom: null };
  if (input.assignment) {
    const a = input.assignment;
    const inWindow = a.effectiveFrom <= input.today && (a.effectiveTo === null || a.effectiveTo >= input.today);
    if (a.status === "active" && inWindow) {
      return { ...base, linkState: "linked", linked: true, effective: true, effectiveFrom: a.effectiveFrom };
    }
    if (a.effectiveFrom > input.today && (a.status === "scheduled" || a.status === "active")) {
      return { ...base, linkState: "scheduled", linked: true, effectiveFrom: a.effectiveFrom };
    }
  }
  if (input.jobStatus === "pending" || input.jobStatus === "running") return { ...base, linkState: "parsing" };
  if (input.jobStatus === "failed" || input.jobStatus === "dead_letter") {
    return { ...base, linkState: "parse_failed" };
  }
  if (input.jobStatus !== null && input.jobStatus !== "succeeded") return { ...base, linkState: "unknown" };
  if (input.versionStatus && REVIEWABLE_VERSION_STATUSES.has(input.versionStatus)) {
    return { ...base, linkState: "needs_review" };
  }
  if (input.versionStatus === "PUBLISHED" || input.versionStatus === "SCHEDULED") {
    return { ...base, linkState: "published_not_linked" };
  }
  return { ...base, linkState: "unknown" };
}

export const syllabusSyncJobSchema = {
  tags: ["TeacherSyllabus"],
  operationId: "teacherSyllabusSyncJob",
  summary: "Durable parse-job progress for the syllabus link flow",
  params: {
    type: "object",
    required: ["jobId"],
    properties: { jobId: { type: "string" } },
  },
  querystring: {
    type: "object",
    properties: { classId: { type: "string" } },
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

  /** Link status of `versionId` for one class, from the class's live rows. */
  async function classLinkState(
    classId: string,
    versionId: string | null,
    jobStatus: string | null = null,
  ): Promise<SyllabusLinkStatus> {
    const today = todayIsoUtc();
    if (!versionId) {
      return deriveSyllabusLinkStatus({ jobStatus, versionStatus: null, assignment: null, today });
    }
    const [version] = await db
      .select({ status: curriculumVersions.status })
      .from(curriculumVersions)
      .where(eq(curriculumVersions.id, versionId))
      .limit(1);
    const rows = await db
      .select({
        status: curriculumAssignments.status,
        effectiveFrom: curriculumAssignments.effectiveFrom,
        effectiveTo: curriculumAssignments.effectiveTo,
      })
      .from(curriculumAssignments)
      .where(
        and(
          eq(curriculumAssignments.scopeType, "CLASSROOM"),
          eq(curriculumAssignments.scopeId, classId),
          eq(curriculumAssignments.curriculumVersionId, versionId),
          inArray(curriculumAssignments.status, ["active", "scheduled"]),
        ),
      );
    // An effective row wins over a scheduled one for the same version.
    const statuses = rows.map((assignment: SyllabusLinkAssignmentRow) =>
      deriveSyllabusLinkStatus({ jobStatus, versionStatus: version?.status ?? null, assignment, today }),
    );
    return (
      statuses.find((s: SyllabusLinkStatus) => s.effective) ??
      statuses.find((s: SyllabusLinkStatus) => s.linked) ??
      deriveSyllabusLinkStatus({ jobStatus, versionStatus: version?.status ?? null, assignment: null, today })
    );
  }

  async function versionStatusOf(versionId: string): Promise<string | null> {
    const [v] = await db
      .select({ status: curriculumVersions.status })
      .from(curriculumVersions)
      .where(eq(curriculumVersions.id, versionId))
      .limit(1);
    return v?.status ?? null;
  }

  /** Latest parse job of a document (one durable job per document content). */
  async function latestJob(documentId: string) {
    const [job] = await db
      .select()
      .from(curriculumParseJobs)
      .where(eq(curriculumParseJobs.documentId, documentId))
      .orderBy(desc(curriculumParseJobs.createdAt))
      .limit(1);
    return job ?? null;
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
      // ONE transaction through the canonical publication helper (SG06):
      // the scope lock, the authority check, ending the previous
      // teacher-level link, the new assignment, the assignment outbox events
      // and the audit row commit together or not at all. A failure can no
      // longer leave the class with its old syllabus ended and no new one,
      // and two concurrent links serialize on the scope lock instead of both
      // inserting a live row.
      const outcome = await publishCurriculumVersion(db, {
        versionId: version.id,
        actorId: claims.sub,
        actorRole: claims.role,
        tenantId: claims.tenantId ?? null,
        scopes: [{ scopeType: "CLASSROOM", scopeId: body.classId }],
        effectiveFrom: todayIsoUtc(),
        authorityLevel: "teacher",
        reason: "syllabus_link",
        publishableStatuses: ["PUBLISHED"],
        linkExisting: { rejectOtherAuthority: true, endedReason: "superseded_by_syllabus_link" },
        requestContext: {
          ip: request.ip ?? null,
          userAgent: (request.headers["user-agent"] as string | undefined) ?? null,
        },
        sourceService: "family-svc",
        auditEventType: "SYLLABUS_LINKED",
      });
      if (!outcome.ok) {
        if (outcome.code === "authority_conflict") {
          // Never silently end a district/platform mandate from a teacher call.
          return reply.code(409).send({
            error: "authority_conflict",
            detail: `An active ${outcome.conflictAuthorityLevel ?? "higher"}-level assignment exists for ${subject}.`,
          });
        }
        if (outcome.code === "version_not_found") {
          return reply.code(404).send({ error: "Curriculum version not found" });
        }
        // not_publishable (the version left PUBLISHED since the read above):
        // nothing was written — the class keeps its current source.
        return reply.code(422).send({ error: outcome.message, code: outcome.code });
      }
      const reused = outcome.alreadyAssigned.find((a) => a.scopeId === body.classId);
      const assignmentId = outcome.assignmentIds[0] ?? reused?.assignmentId ?? null;
      // Latency optimisation only: the outbox event committed above is what
      // durably propagates the assignment; this kick may fail harmlessly.
      await kickReResolve(body.classId, familyRouteLog.logger);
      const linkState = await classLinkState(body.classId, version.id);
      if (outcome.assignmentIds.length === 0) {
        // Idempotent: linking the already-linked version changes nothing.
        return { status: "ready", alreadyLinked: true, versionId: version.id, assignmentId, subject, ...linkState };
      }
      return { status: "ready", assignmentId, versionId: version.id, subject, ...linkState };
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
      const job = await latestJob(body.documentId!);
      if (!job) return reply.code(404).send({ error: "No parse job for this document" });
      // Durable intent (SG06): WHICH class this upload is for. Upserted on
      // every call so a re-link after a re-parse points at the current job.
      // It records intent only — nothing here publishes or assigns.
      const now = new Date();
      const [intent] = await db
        .insert(curriculumLinkIntents)
        .values({
          tenantId: claims.tenantId ?? null,
          classroomId: body.classId,
          documentId: doc.id,
          parseJobId: job.id,
          requestedBy: claims.sub,
        })
        .onConflictDoUpdate({
          target: [curriculumLinkIntents.classroomId, curriculumLinkIntents.documentId],
          set: { parseJobId: job.id, requestedBy: claims.sub, updatedAt: now },
        })
        .returning({ id: curriculumLinkIntents.id });
      if (job.status === "succeeded") {
        // Parsed is NOT linked: the result is a draft a human still reviews
        // and publishes. `status` keeps its legacy value for old clients;
        // `linkState` is the truth (needs_review until published AND linked).
        const link = await classLinkState(body.classId, job.resultVersionId ?? null, job.status);
        return { status: "ready", jobId: job.id, versionId: job.resultVersionId, intentId: intent.id, ...link };
      }
      if (job.status !== "pending" && job.status !== "running") {
        await db
          .update(curriculumParseJobs)
          .set({ status: "pending", attempts: 0, nextAttemptAt: now, lastError: null, updatedAt: now })
          .where(eq(curriculumParseJobs.id, job.id));
      }
      await db
        .update(curriculumDocuments)
        .set({ parseStatus: "queued", updatedAt: now })
        .where(eq(curriculumDocuments.id, body.documentId!));
      await emitFamilyAudit({
        db,
        request,
        eventType: "SYLLABUS_LINKED",
        tenantId: String(claims.tenantId ?? ""),
        learnerId: "",
        resourceId: String(doc.id),
        details: { classId: body.classId, source: "upload", jobId: job.id, intentId: intent.id },
        actor: { userId: claims.sub, role: claims.role },
      });
      kickParseQueue(db, familyRouteLog.logger);
      return {
        status: "parsing",
        jobId: job.id,
        intentId: intent.id,
        ...deriveSyllabusLinkStatus({ jobStatus: "pending", versionStatus: null, assignment: null, today: todayIsoUtc() }),
      };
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
    await kickReResolve(body.classId, familyRouteLog.logger);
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
    // The class this job's result is meant for: the caller's intent for the
    // requested class, else their most recent intent on this job. Ownership
    // is re-checked NOW — a class reassigned since the upload yields no link
    // context (the parse stage itself stays readable by its requester).
    const { classId: wantedClassId } = (request.query ?? {}) as { classId?: string };
    const intents = await db
      .select()
      .from(curriculumLinkIntents)
      .where(and(eq(curriculumLinkIntents.parseJobId, job.id), eq(curriculumLinkIntents.requestedBy, claims.sub)))
      .orderBy(desc(curriculumLinkIntents.updatedAt));
    let link: (SyllabusLinkStatus & { intentId: string; classId: string; classroomName: string | null }) | null = null;
    for (const intent of intents) {
      if (wantedClassId && String(intent.classroomId) !== String(wantedClassId)) continue;
      const cls = await loadOwnClass(claims, String(intent.classroomId));
      if (!cls) continue;
      link = {
        intentId: intent.id,
        classId: String(intent.classroomId),
        classroomName: cls.classroom.name ?? null,
        ...(await classLinkState(String(intent.classroomId), job.resultVersionId ?? null, job.status)),
      };
      break;
    }
    // Without a class the job alone can never be "linked".
    const jobOnly = link ?? {
      ...deriveSyllabusLinkStatus({
        jobStatus: job.status,
        versionStatus: job.resultVersionId ? await versionStatusOf(job.resultVersionId) : null,
        assignment: null,
        today: todayIsoUtc(),
      }),
    };
    const linkFields = {
      linkState: jobOnly.linkState,
      linked: jobOnly.linked,
      effective: jobOnly.effective,
      versionStatus: jobOnly.versionStatus,
      link,
    };
    if (job.status === "succeeded") {
      // `stage: "ready"` = the PARSE finished. Whether the class teaches
      // from it is `linkState` (needs_review until a human publishes + links).
      return {
        stage: "ready",
        pct: 100,
        jobId: job.id,
        versionId: job.resultVersionId,
        warnings: meta.warnings ?? [],
        ...linkFields,
      };
    }
    if (job.status === "failed" || job.status === "dead_letter") {
      // Reviewed copy is the client's job; internals never leak (R19 rule).
      return { stage: "failed", pct: 100, jobId: job.id, attempts: job.attempts, ...linkFields };
    }
    return {
      stage: "extracting",
      pct: job.status === "running" ? 60 : 30,
      jobId: job.id,
      attempts: job.attempts,
      updatedAt: job.updatedAt,
      ...linkFields,
    };
  });

  app.get("/api/teacher/syllabus-link/intents", { schema: syllabusLinkIntentsSchema }, async (request, reply) => {
    const claims = await requireTeacher(request, reply);
    if (!claims) return;
    const { classId } = request.query as { classId: string };
    if (!isUuid(classId)) return reply.code(400).send({ error: "Invalid class id" });
    // Ownership is checked at read time, not trusted from the intent row.
    const cls = await loadOwnClass(claims, classId);
    if (!cls) return reply.code(404).send({ error: "Class not found" });
    const rows = await db
      .select()
      .from(curriculumLinkIntents)
      .where(eq(curriculumLinkIntents.classroomId, classId))
      .orderBy(desc(curriculumLinkIntents.updatedAt))
      .limit(50);
    const intents = [];
    for (const intent of rows) {
      const job = intent.parseJobId
        ? ((await db.select().from(curriculumParseJobs).where(eq(curriculumParseJobs.id, intent.parseJobId)).limit(1))[0] ?? null)
        : await latestJob(String(intent.documentId));
      const versionId = job?.resultVersionId ?? null;
      const status = job
        ? await classLinkState(classId, versionId, job.status)
        : // The job row is gone: say so neutrally rather than guess a state.
          { linkState: "unknown" as const, linked: false, effective: false, versionStatus: null, effectiveFrom: null };
      let subject: string | null = null;
      let title: string | null = null;
      if (versionId) {
        const [v] = await db
          .select({ subject: curriculumVersions.subject, title: curriculumVersions.title })
          .from(curriculumVersions)
          .where(eq(curriculumVersions.id, versionId))
          .limit(1);
        subject = v?.subject ?? null;
        title = v?.title ?? null;
      }
      intents.push({
        intentId: intent.id,
        classId,
        documentId: intent.documentId,
        jobId: job?.id ?? null,
        versionId,
        subject,
        title,
        requestedAt: intent.createdAt,
        updatedAt: intent.updatedAt,
        ...status,
      });
    }
    return { classId, classroomName: cls.classroom.name ?? null, intents };
  });
}
