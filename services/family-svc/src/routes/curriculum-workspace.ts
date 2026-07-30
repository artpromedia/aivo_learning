/**
 * Teacher curriculum workspace (GEN-ED Curriculum Alignment, ADR 0013;
 * design boards 1e/1f/2b): source documents → async parse → reviewable
 * draft (units/objectives/standards editor) → catalogue validation →
 * publish (immutable version) → learner/classroom assignment.
 *
 * Truth rules enforced here:
 *   * only a TEACHER with an ACCEPTED relationship touches a learner's
 *     curriculum; classroom scope requires owning the classroom;
 *   * AI parsing lands in NEEDS_REVIEW — a human publishes;
 *   * PUBLISHED versions are immutable (edits 409); corrections publish a
 *     new version with supersedes lineage, old assignments end-dated,
 *     historical run provenance untouched;
 *   * standard codes surface as validated ONLY after the curriculum-svc
 *     catalogue confirmed them — invalid codes block publish, unvalidated
 *     ones require an explicit acknowledgement and stay unclaimed.
 */
import { FastifyInstance } from "fastify";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import {
  classrooms,
  classroomEnrollments,
  curriculumAssignments,
  curriculumDocuments,
  curriculumParseJobs,
  curriculumRequests,
  curriculumSources,
  curriculumUnitObjectives,
  curriculumObjectiveStandards,
  curriculumVersionUnits,
  curriculumVersions,
  learnerTeachers,
  learners,
  parentNotifications,
} from "@aivo/db";
import { authenticateRequest, isUuid } from "../auth.js";
import { emitFamilyAudit } from "../lib/audit.js";
import {
  CURRICULUM_MAX_BYTES,
  scanForMalware,
  sha256Of,
  storeCurriculumDocument,
  readCurriculumDocument,
  validateCurriculumFile,
} from "../lib/curriculum-storage.js";
import { enqueueParseJob, kickParseQueue } from "../lib/curriculum-parse.js";
import { sendCurriculumUpdateEmail } from "../lib/curriculum-notify.js";
import {
  archiveCurriculumVersionSchema,
  downloadCurriculumDocumentSchema,
  getCurriculumVersionSchema,
  listAssignableCurriculumLearnersSchema,
  listCurriculumDocumentsSchema,
  listCurriculumVersionsSchema,
  parseCurriculumDocumentSchema,
  publishCurriculumVersionSchema,
  saveCurriculumVersionUnitsSchema,
  updateCurriculumVersionMetaSchema,
  uploadCurriculumDocumentSchema,
  validateCurriculumStandardsSchema,
} from "./schemas.js";

const CURRICULUM_SVC_URL = process.env.CURRICULUM_SVC_URL || "http://localhost:3013";
const INTERNAL_SERVICE_TOKEN = process.env.INTERNAL_SERVICE_TOKEN || "aivo-internal-dev-token";

const EDITABLE_STATUSES = ["DRAFT", "PARSING", "NEEDS_REVIEW", "APPROVED"] as const;
const PUBLISHABLE_STATUSES = ["NEEDS_REVIEW", "APPROVED"] as const;

async function findOrCreateTeacherSource(
  db: any,
  claims: { sub: string; tenantId: string; name?: string; email?: string },
): Promise<string> {
  const tenantId = isUuid(claims.tenantId) ? claims.tenantId : null;
  const rows = await db
    .select({ id: curriculumSources.id, tenantId: curriculumSources.tenantId })
    .from(curriculumSources)
    .where(
      and(
        eq(curriculumSources.authorityType, "classroom_teacher"),
        eq(curriculumSources.authorityRef, claims.sub),
      ),
    );
  const match = rows.find((r: any) => (r.tenantId ?? null) === tenantId);
  if (match) return match.id;
  const [row] = await db
    .insert(curriculumSources)
    .values({
      tenantId,
      authorityType: "classroom_teacher",
      authorityName: claims.name || claims.email || "Teacher",
      authorityRef: claims.sub,
      sourceType: "teacher_upload",
      verificationStatus: "unverified",
      createdBy: claims.sub,
    })
    .returning({ id: curriculumSources.id });
  return row.id;
}

/** The teacher must own the version (its source authority is them). */
async function loadOwnVersion(db: any, versionId: string, teacherId: string) {
  const [version] = await db
    .select()
    .from(curriculumVersions)
    .where(eq(curriculumVersions.id, versionId));
  if (!version) return { version: null, owned: false };
  const [source] = await db
    .select({ authorityRef: curriculumSources.authorityRef, authorityType: curriculumSources.authorityType })
    .from(curriculumSources)
    .where(eq(curriculumSources.id, version.sourceId));
  const owned =
    source?.authorityType === "classroom_teacher" && source?.authorityRef === teacherId;
  return { version, owned };
}

async function versionDetail(db: any, versionId: string) {
  const units = await db
    .select()
    .from(curriculumVersionUnits)
    .where(eq(curriculumVersionUnits.versionId, versionId))
    .orderBy(asc(curriculumVersionUnits.termNumber), asc(curriculumVersionUnits.orderIndex));
  const out = [];
  for (const unit of units) {
    const objectives = await db
      .select()
      .from(curriculumUnitObjectives)
      .where(eq(curriculumUnitObjectives.unitId, unit.id))
      .orderBy(asc(curriculumUnitObjectives.orderIndex));
    const objOut = [];
    for (const obj of objectives) {
      const standards = await db
        .select()
        .from(curriculumObjectiveStandards)
        .where(eq(curriculumObjectiveStandards.objectiveId, obj.id));
      objOut.push({
        id: obj.id,
        orderIndex: obj.orderIndex,
        text: obj.objectiveText,
        requirement: obj.requirement,
        cognitiveLevel: obj.cognitiveLevel,
        confidence: obj.confidence,
        standards: standards.map((s: any) => ({
          id: s.id,
          code: s.standardCode,
          framework: s.framework,
          validationStatus: s.validationStatus,
          validationEvidence: s.validationEvidence,
        })),
      });
    }
    out.push({
      id: unit.id,
      termNumber: unit.termNumber,
      orderIndex: unit.orderIndex,
      title: unit.title,
      durationWeeks: unit.durationWeeks,
      topics: unit.topics,
      vocabulary: unit.vocabulary,
      pacingStart: unit.pacingStart,
      pacingEnd: unit.pacingEnd,
      confidence: unit.confidence,
      objectives: objOut,
    });
  }
  return out;
}

/** ACCEPTED-relationship gate for a set of learners; returns bad ids. */
async function unauthorizedLearners(
  db: any,
  teacherId: string,
  tenantId: string,
  learnerIds: string[],
): Promise<string[]> {
  const bad: string[] = [];
  for (const learnerId of learnerIds) {
    const [rel] = await db
      .select({ id: learnerTeachers.id })
      .from(learnerTeachers)
      .where(
        and(
          eq(learnerTeachers.learnerId, learnerId),
          eq(learnerTeachers.teacherUserId, teacherId),
          eq(learnerTeachers.status, "ACCEPTED"),
        ),
      );
    if (!rel) {
      bad.push(learnerId);
      continue;
    }
    const [learner] = await db
      .select({ tenantId: learners.tenantId })
      .from(learners)
      .where(eq(learners.id, learnerId));
    // Cross-tenant assignment is forbidden even with a relationship row.
    if (!learner || (isUuid(tenantId) && learner.tenantId !== tenantId)) bad.push(learnerId);
  }
  return bad;
}

export async function registerCurriculumWorkspaceRoutes(app: FastifyInstance) {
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

  /** Upload (file or pasted text) → document + queued parse job. */
  app.post(
    "/api/teacher/curriculum/documents",
    { bodyLimit: 30 * 1024 * 1024, schema: uploadCurriculumDocumentSchema },
    async (request, reply) => {
      const claims = await requireTeacher(request, reply);
      if (!claims) return;
      const body = (request.body ?? {}) as Record<string, any>;
      const filename = String(body.filename || "curriculum.txt").slice(0, 255);
      const contentType = String(body.contentType || "text/plain").slice(0, 128);
      const b64 = typeof body.contentBase64 === "string" ? body.contentBase64 : "";
      if (!b64) return reply.code(400).send({ error: "contentBase64 is required" });
      let buffer: Buffer;
      try {
        buffer = Buffer.from(b64, "base64");
      } catch {
        return reply.code(400).send({ error: "contentBase64 is not valid base64" });
      }
      if (buffer.length > CURRICULUM_MAX_BYTES) {
        return reply.code(413).send({ error: "File exceeds the 20 MB limit", code: "too_large" });
      }
      const validation = validateCurriculumFile(filename, contentType, buffer);
      if (!validation.ok) {
        return reply.code(422).send({ error: `File rejected: ${validation.code}`, code: validation.code });
      }

      // Optional link to a curriculum request — must be the teacher's own.
      let linkedRequest: any = null;
      if (body.curriculumRequestId) {
        if (!isUuid(body.curriculumRequestId)) {
          return reply.code(400).send({ error: "Invalid curriculumRequestId" });
        }
        const [reqRow] = await db
          .select()
          .from(curriculumRequests)
          .where(eq(curriculumRequests.id, body.curriculumRequestId));
        if (!reqRow || reqRow.teacherUserId !== claims.sub) {
          return reply.code(403).send({ error: "Not your curriculum request" });
        }
        linkedRequest = reqRow;
      }

      const sha256 = sha256Of(buffer);
      const scanVerdict = await scanForMalware(buffer);
      if (scanVerdict === "infected") {
        return reply
          .code(422)
          .send({ error: "The file failed the malware scan and was rejected.", code: "av_infected" });
      }

      const sourceId = await findOrCreateTeacherSource(db, claims);
      const stored = await storeCurriculumDocument(
        isUuid(claims.tenantId) ? claims.tenantId : "consumer",
        claims.sub,
        filename,
        buffer,
        contentType,
      );
      const [doc] = await db
        .insert(curriculumDocuments)
        .values({
          sourceId,
          tenantId: isUuid(claims.tenantId) ? claims.tenantId : null,
          storageKey: stored.key,
          originalFileName: filename,
          mimeType: contentType,
          byteSize: buffer.length,
          sha256,
          uploadedBy: claims.sub,
          malwareScanStatus: scanVerdict,
        })
        .returning();

      const { jobId, deduped } = await enqueueParseJob(db, {
        documentId: doc.id,
        tenantId: doc.tenantId,
        sha256,
        requestedBy: claims.sub,
      });
      // Stash the parse hints on the job row so the runner can shape the
      // draft version without re-asking the teacher.
      if (jobId && !deduped) {
        await db
          .update(curriculumParseJobs)
          .set({
            resultMeta: {
              subject: body.subject ? String(body.subject).slice(0, 64).toLowerCase() : null,
              title: body.title ? String(body.title).slice(0, 255) : null,
              gradeLevel: body.gradeLevel ? String(body.gradeLevel).slice(0, 20) : null,
              academicYear: body.academicYear ? String(body.academicYear).slice(0, 20) : null,
              term: body.term ? String(body.term).slice(0, 32) : null,
              termCount: Math.min(4, Math.max(1, Number(body.termCount) || 1)),
              curriculumRequestId: linkedRequest?.id ?? null,
            },
          })
          .where(eq(curriculumParseJobs.id, jobId));
      }

      if (linkedRequest && ["ACCEPTED", "SENT", "DELIVERED"].includes(linkedRequest.status)) {
        await db
          .update(curriculumRequests)
          .set({ status: "IN_PROGRESS", linkedDocumentId: doc.id, updatedAt: new Date() })
          .where(eq(curriculumRequests.id, linkedRequest.id));
      }

      await emitFamilyAudit({
        db,
        request,
        eventType: "CURRICULUM_DOCUMENT_UPLOADED",
        tenantId: doc.tenantId,
        learnerId: linkedRequest?.learnerId ?? "",
        resourceId: doc.id,
        details: { filename, bytes: buffer.length, sha256, scanVerdict, jobId },
        actor: { userId: claims.sub, role: claims.role },
      });

      // Kick the queue promptly; the durable job row is the real contract
      // (the boot-time sweep drains anything this kick misses).
      kickParseQueue(db, app.log);

      return reply.code(201).send({
        document: {
          id: doc.id,
          fileName: doc.originalFileName,
          byteSize: doc.byteSize,
          sha256: doc.sha256,
          malwareScanStatus: doc.malwareScanStatus,
          parseStatus: "queued",
        },
        parseJobId: jobId,
      });
    },
  );

  /** Teacher's own documents with pipeline state. */
  app.get("/api/teacher/curriculum/documents", { schema: listCurriculumDocumentsSchema }, async (request, reply) => {
    const claims = await requireTeacher(request, reply);
    if (!claims) return;
    const docs = await db
      .select()
      .from(curriculumDocuments)
      .where(eq(curriculumDocuments.uploadedBy, claims.sub))
      .orderBy(desc(curriculumDocuments.createdAt))
      .limit(100);
    const out = [];
    for (const doc of docs) {
      const [job] = await db
        .select()
        .from(curriculumParseJobs)
        .where(eq(curriculumParseJobs.documentId, doc.id))
        .orderBy(desc(curriculumParseJobs.createdAt))
        .limit(1);
      out.push({
        id: doc.id,
        fileName: doc.originalFileName,
        mimeType: doc.mimeType,
        byteSize: doc.byteSize,
        malwareScanStatus: doc.malwareScanStatus,
        extractionStatus: doc.extractionStatus,
        parseStatus: doc.parseStatus,
        errorMeta: doc.errorMeta,
        uploadedAt: doc.createdAt,
        parseJob: job
          ? { id: job.id, status: job.status, attempts: job.attempts, lastError: job.lastError, resultVersionId: job.resultVersionId }
          : null,
      });
    }
    return { documents: out };
  });

  /** Authenticated download (uploader only) — no public URLs, ever. */
  app.get("/api/teacher/curriculum/documents/:documentId/download", { schema: downloadCurriculumDocumentSchema }, async (request, reply) => {
    const claims = await requireTeacher(request, reply);
    if (!claims) return;
    const { documentId } = request.params as { documentId: string };
    if (!isUuid(documentId)) return reply.code(400).send({ error: "Invalid document id" });
    const [doc] = await db
      .select()
      .from(curriculumDocuments)
      .where(eq(curriculumDocuments.id, documentId));
    if (!doc || doc.uploadedBy !== claims.sub) {
      return reply.code(404).send({ error: "Document not found" });
    }
    if (doc.malwareScanStatus === "infected") {
      return reply.code(410).send({ error: "This file failed the malware scan." });
    }
    const body = await readCurriculumDocument(doc.storageKey);
    if (!body) return reply.code(404).send({ error: "Document body unavailable" });
    reply.header("content-type", doc.mimeType || "application/octet-stream");
    reply.header(
      "content-disposition",
      `attachment; filename="${(doc.originalFileName || "document").replace(/"/g, "")}"`,
    );
    return reply.send(body);
  });

  /** Retry a failed/dead-letter parse (replay = flip back to pending). */
  app.post("/api/teacher/curriculum/documents/:documentId/parse", { schema: parseCurriculumDocumentSchema }, async (request, reply) => {
    const claims = await requireTeacher(request, reply);
    if (!claims) return;
    const { documentId } = request.params as { documentId: string };
    if (!isUuid(documentId)) return reply.code(400).send({ error: "Invalid document id" });
    const [doc] = await db
      .select()
      .from(curriculumDocuments)
      .where(eq(curriculumDocuments.id, documentId));
    if (!doc || doc.uploadedBy !== claims.sub) {
      return reply.code(404).send({ error: "Document not found" });
    }
    if (doc.malwareScanStatus === "infected") {
      return reply.code(422).send({ error: "Infected documents are never parsed." });
    }
    const [job] = await db
      .select()
      .from(curriculumParseJobs)
      .where(eq(curriculumParseJobs.documentId, documentId))
      .orderBy(desc(curriculumParseJobs.createdAt))
      .limit(1);
    if (!job) return reply.code(404).send({ error: "No parse job for this document" });
    if (job.status === "succeeded") {
      return reply.code(409).send({ error: "Document already parsed", versionId: job.resultVersionId });
    }
    await db
      .update(curriculumParseJobs)
      .set({ status: "pending", attempts: 0, nextAttemptAt: new Date(), lastError: null, updatedAt: new Date() })
      .where(eq(curriculumParseJobs.id, job.id));
    await db
      .update(curriculumDocuments)
      .set({ parseStatus: "queued", updatedAt: new Date() })
      .where(eq(curriculumDocuments.id, documentId));
    await emitFamilyAudit({
      db,
      request,
      eventType: "CURRICULUM_DOCUMENT_PARSE_REQUESTED",
      tenantId: doc.tenantId,
      learnerId: "",
      resourceId: doc.id,
      details: { jobId: job.id, previousStatus: job.status },
      actor: { userId: claims.sub, role: claims.role },
    });
    kickParseQueue(db, app.log);
    return { queued: true, jobId: job.id };
  });

  /** Teacher's versions (drafts + published), newest first. */
  app.get("/api/teacher/curriculum/versions", { schema: listCurriculumVersionsSchema }, async (request, reply) => {
    const claims = await requireTeacher(request, reply);
    if (!claims) return;
    const { status } = request.query as { status?: string };
    const sources = await db
      .select({ id: curriculumSources.id })
      .from(curriculumSources)
      .where(
        and(
          eq(curriculumSources.authorityType, "classroom_teacher"),
          eq(curriculumSources.authorityRef, claims.sub),
        ),
      );
    if (sources.length === 0) return { versions: [] };
    const filters = [inArray(curriculumVersions.sourceId, sources.map((s: any) => s.id))];
    if (status) filters.push(eq(curriculumVersions.status, status.toUpperCase()));
    const rows = await db
      .select()
      .from(curriculumVersions)
      .where(and(...filters))
      .orderBy(desc(curriculumVersions.createdAt))
      .limit(100);
    return {
      versions: rows.map((v: any) => ({
        id: v.id,
        title: v.title,
        subject: v.subject,
        gradeLevel: v.gradeLevel,
        academicYear: v.academicYear,
        term: v.term,
        status: v.status,
        versionNumber: v.versionNumber,
        effectiveFrom: v.effectiveFrom,
        effectiveTo: v.effectiveTo,
        supersedesVersionId: v.supersedesVersionId,
        changeSummary: v.changeSummary,
        publishedAt: v.publishedAt,
        createdAt: v.createdAt,
      })),
    };
  });

  /** Full draft/version detail for the review editor. */
  app.get("/api/teacher/curriculum/versions/:versionId", { schema: getCurriculumVersionSchema }, async (request, reply) => {
    const claims = await requireTeacher(request, reply);
    if (!claims) return;
    const { versionId } = request.params as { versionId: string };
    if (!isUuid(versionId)) return reply.code(400).send({ error: "Invalid version id" });
    const { version, owned } = await loadOwnVersion(db, versionId, claims.sub);
    if (!version || !owned) return reply.code(404).send({ error: "Version not found" });
    const units = await versionDetail(db, versionId);
    const assignments = await db
      .select()
      .from(curriculumAssignments)
      .where(eq(curriculumAssignments.curriculumVersionId, versionId));
    return { version, units, assignments };
  });

  /** Edit metadata pre-publish (published versions are immutable). */
  app.patch("/api/teacher/curriculum/versions/:versionId", { schema: updateCurriculumVersionMetaSchema }, async (request, reply) => {
    const claims = await requireTeacher(request, reply);
    if (!claims) return;
    const { versionId } = request.params as { versionId: string };
    if (!isUuid(versionId)) return reply.code(400).send({ error: "Invalid version id" });
    const { version, owned } = await loadOwnVersion(db, versionId, claims.sub);
    if (!version || !owned) return reply.code(404).send({ error: "Version not found" });
    if (!(EDITABLE_STATUSES as readonly string[]).includes(version.status)) {
      return reply
        .code(409)
        .send({ error: `A ${version.status} version is immutable — publish a new version instead.` });
    }
    const body = (request.body ?? {}) as Record<string, any>;
    const update: Record<string, unknown> = { updatedAt: new Date() };
    if (body.title) update.title = String(body.title).slice(0, 255);
    if (body.subject) update.subject = String(body.subject).slice(0, 64).toLowerCase();
    if (body.gradeLevel !== undefined) update.gradeLevel = body.gradeLevel ? String(body.gradeLevel).slice(0, 20) : null;
    if (body.academicYear !== undefined) update.academicYear = body.academicYear ? String(body.academicYear).slice(0, 20) : null;
    if (body.term !== undefined) update.term = body.term ? String(body.term).slice(0, 32) : null;
    if (body.courseName !== undefined) update.courseName = body.courseName ? String(body.courseName).slice(0, 255) : null;
    await db.update(curriculumVersions).set(update).where(eq(curriculumVersions.id, versionId));
    await emitFamilyAudit({
      db,
      request,
      eventType: "CURRICULUM_VERSION_EDITED",
      tenantId: version.tenantId,
      learnerId: "",
      resourceId: versionId,
      details: { fields: Object.keys(update).filter((k) => k !== "updatedAt") },
      actor: { userId: claims.sub, role: claims.role },
    });
    return { ok: true };
  });

  /**
   * Replace the full unit/objective/standard structure (the review editor
   * saves wholesale — simple, order-correct, and only possible pre-publish).
   */
  app.put("/api/teacher/curriculum/versions/:versionId/units", { schema: saveCurriculumVersionUnitsSchema }, async (request, reply) => {
    const claims = await requireTeacher(request, reply);
    if (!claims) return;
    const { versionId } = request.params as { versionId: string };
    if (!isUuid(versionId)) return reply.code(400).send({ error: "Invalid version id" });
    const { version, owned } = await loadOwnVersion(db, versionId, claims.sub);
    if (!version || !owned) return reply.code(404).send({ error: "Version not found" });
    if (!(EDITABLE_STATUSES as readonly string[]).includes(version.status)) {
      return reply
        .code(409)
        .send({ error: `A ${version.status} version is immutable — publish a new version instead.` });
    }
    const body = (request.body ?? {}) as { units?: any[] };
    if (!Array.isArray(body.units) || body.units.length === 0) {
      return reply.code(400).send({ error: "units must be a non-empty array" });
    }
    if (body.units.length > 100) return reply.code(400).send({ error: "Too many units" });

    await db.delete(curriculumVersionUnits).where(eq(curriculumVersionUnits.versionId, versionId));
    let order = 0;
    for (const unit of body.units) {
      const [unitRow] = await db
        .insert(curriculumVersionUnits)
        .values({
          versionId,
          termNumber: Math.max(1, Number(unit.termNumber) || 1),
          orderIndex: order++,
          title: String(unit.title || `Unit ${order}`).slice(0, 255),
          durationWeeks: Math.max(1, Number(unit.durationWeeks) || 1),
          topics: Array.isArray(unit.topics) ? unit.topics.slice(0, 50) : [],
          vocabulary: Array.isArray(unit.vocabulary) ? unit.vocabulary.slice(0, 100) : [],
          pacingStart: unit.pacingStart || null,
          pacingEnd: unit.pacingEnd || null,
          confidence: typeof unit.confidence === "number" ? unit.confidence : null,
        })
        .returning({ id: curriculumVersionUnits.id });
      const objectives = Array.isArray(unit.objectives) ? unit.objectives.slice(0, 50) : [];
      for (let i = 0; i < objectives.length; i++) {
        const obj = objectives[i];
        const text = String(obj?.text || "").trim();
        if (!text) continue;
        const [objRow] = await db
          .insert(curriculumUnitObjectives)
          .values({
            unitId: unitRow.id,
            orderIndex: i,
            objectiveText: text.slice(0, 4000),
            requirement: obj?.requirement === "optional" ? "optional" : "required",
            cognitiveLevel: obj?.cognitiveLevel ? String(obj.cognitiveLevel).slice(0, 32) : null,
          })
          .returning({ id: curriculumUnitObjectives.id });
        const codes = Array.isArray(obj?.standards) ? obj.standards.slice(0, 25) : [];
        for (const c of codes) {
          const code = String(typeof c === "string" ? c : c?.code || "").trim();
          if (!code) continue;
          await db.insert(curriculumObjectiveStandards).values({
            objectiveId: objRow.id,
            standardCode: code.slice(0, 64),
            framework: c?.framework ? String(c.framework).slice(0, 64) : null,
            // Every edit re-opens validation — codes are never carried over
            // as "valid" without a fresh catalogue check.
            validationStatus: "pending",
          });
        }
      }
    }
    await db
      .update(curriculumVersions)
      .set({ status: "NEEDS_REVIEW", updatedAt: new Date() })
      .where(eq(curriculumVersions.id, versionId));
    await emitFamilyAudit({
      db,
      request,
      eventType: "CURRICULUM_VERSION_EDITED",
      tenantId: version.tenantId,
      learnerId: "",
      resourceId: versionId,
      details: { unitCount: body.units.length },
      actor: { userId: claims.sub, role: claims.role },
    });
    return { ok: true, units: await versionDetail(db, versionId) };
  });

  /** Validate every standard code against the curriculum-svc catalogue. */
  app.post(
    "/api/teacher/curriculum/versions/:versionId/validate-standards",
    { schema: validateCurriculumStandardsSchema },
    async (request, reply) => {
      const claims = await requireTeacher(request, reply);
      if (!claims) return;
      const { versionId } = request.params as { versionId: string };
      if (!isUuid(versionId)) return reply.code(400).send({ error: "Invalid version id" });
      const { version, owned } = await loadOwnVersion(db, versionId, claims.sub);
      if (!version || !owned) return reply.code(404).send({ error: "Version not found" });

      const units = await versionDetail(db, versionId);
      const allStandards = units.flatMap((u: any) =>
        u.objectives.flatMap((o: any) => o.standards.map((s: any) => ({ ...s, objectiveId: o.id }))),
      );
      if (allStandards.length === 0) {
        return { validated: 0, valid: 0, invalid: 0, catalogueAvailable: true };
      }

      let wire: any = null;
      let catalogueAvailable = true;
      try {
        const res = await fetch(`${CURRICULUM_SVC_URL}/api/curriculum/validate`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-service-token": INTERNAL_SERVICE_TOKEN,
          },
          body: JSON.stringify({
            country: "US",
            subject: version.subject,
            gradeBand: version.gradeLevel || "3",
            standards: [...new Set(allStandards.map((s: any) => s.code))],
            topics: [],
          }),
          signal: AbortSignal.timeout(8000),
        });
        if (res.ok) wire = await res.json();
        else catalogueAvailable = false;
      } catch {
        catalogueAvailable = false;
      }

      if (!catalogueAvailable || !wire) {
        // Honest degraded state: nothing gets marked valid, nothing gets
        // marked invalid — the chips render "couldn't verify".
        return {
          validated: 0,
          valid: 0,
          invalid: 0,
          catalogueAvailable: false,
        };
      }

      const matched = new Set(
        (wire.matched ?? []).filter((m: any) => m.kind === "standard").map((m: any) => String(m.input)),
      );
      const unmatchedReason = new Map(
        (wire.unmatched ?? [])
          .filter((m: any) => m.kind === "standard")
          .map((m: any) => [String(m.input), String(m.reason || "off_curriculum")]),
      );
      let valid = 0;
      let invalid = 0;
      for (const s of allStandards) {
        if (matched.has(s.code)) {
          valid++;
          await db
            .update(curriculumObjectiveStandards)
            .set({
              validationStatus: "valid",
              validationEvidence: { checkedAt: new Date().toISOString(), source: "curriculum_svc" },
            })
            .where(eq(curriculumObjectiveStandards.id, s.id));
        } else {
          invalid++;
          await db
            .update(curriculumObjectiveStandards)
            .set({
              validationStatus: "invalid",
              validationEvidence: {
                checkedAt: new Date().toISOString(),
                source: "curriculum_svc",
                reason: unmatchedReason.get(s.code) ?? "off_curriculum",
                suggestions:
                  (wire.suggestions ?? []).find((sg: any) => sg.input === s.code)?.candidates ?? [],
              },
            })
            .where(eq(curriculumObjectiveStandards.id, s.id));
        }
      }
      await emitFamilyAudit({
        db,
        request,
        eventType: "CURRICULUM_STANDARDS_VALIDATED",
        tenantId: version.tenantId,
        learnerId: "",
        resourceId: versionId,
        details: { validated: allStandards.length, valid, invalid },
        actor: { userId: claims.sub, role: claims.role },
      });
      return { validated: allStandards.length, valid, invalid, catalogueAvailable: true };
    },
  );

  /**
   * Publish an immutable version and assign it. The review-confirming human
   * act: requires an editable (reviewed) version with units, no invalid
   * standards, no unacknowledged unvalidated standards, and an ACCEPTED
   * relationship to every target learner (or ownership of the classroom).
   */
  app.post("/api/teacher/curriculum/versions/:versionId/publish", { schema: publishCurriculumVersionSchema }, async (request, reply) => {
    const claims = await requireTeacher(request, reply);
    if (!claims) return;
    const { versionId } = request.params as { versionId: string };
    if (!isUuid(versionId)) return reply.code(400).send({ error: "Invalid version id" });
    const { version, owned } = await loadOwnVersion(db, versionId, claims.sub);
    if (!version || !owned) return reply.code(404).send({ error: "Version not found" });
    if (version.status === "PUBLISHED") {
      return reply.code(409).send({ error: "Version is already published" });
    }
    if (!(PUBLISHABLE_STATUSES as readonly string[]).includes(version.status)) {
      return reply
        .code(409)
        .send({ error: `A ${version.status} version cannot be published — review it first.` });
    }

    const body = (request.body ?? {}) as {
      learnerIds?: string[];
      classroomId?: string;
      effectiveFrom?: string;
      effectiveTo?: string;
      changeSummary?: string;
      acceptUnverifiedStandards?: boolean;
    };
    const learnerIds = (Array.isArray(body.learnerIds) ? body.learnerIds : []).filter(isUuid);
    const classroomId = isUuid(body.classroomId) ? String(body.classroomId) : null;
    if (learnerIds.length === 0 && !classroomId) {
      return reply.code(400).send({ error: "Select at least one learner or a classroom" });
    }

    const units = await versionDetail(db, versionId);
    if (units.length === 0) {
      return reply.code(422).send({ error: "A version with no units cannot teach" });
    }
    const standards = units.flatMap((u: any) => u.objectives.flatMap((o: any) => o.standards));
    const invalid = standards.filter((s: any) => s.validationStatus === "invalid");
    if (invalid.length > 0) {
      return reply.code(422).send({
        error: "Invalid standard codes block publication — fix or remove them.",
        code: "invalid_standards",
        invalidCodes: invalid.map((s: any) => s.code),
      });
    }
    const pending = standards.filter((s: any) => s.validationStatus === "pending");
    if (pending.length > 0 && body.acceptUnverifiedStandards !== true) {
      return reply.code(422).send({
        error:
          "Some standard codes are not yet verified against the catalogue. Validate them, or acknowledge publishing without verified-standards claims.",
        code: "unverified_standards",
        pendingCodes: pending.map((s: any) => s.code),
      });
    }

    // Scope authorization.
    if (learnerIds.length > 0) {
      const bad = await unauthorizedLearners(db, claims.sub, claims.tenantId, learnerIds);
      if (bad.length > 0) {
        return reply.code(403).send({ error: "Not an accepted teacher for some learners", learnerIds: bad });
      }
    }
    if (classroomId) {
      const [room] = await db
        .select({ id: classrooms.id, teacherId: classrooms.teacherId })
        .from(classrooms)
        .where(eq(classrooms.id, classroomId));
      if (!room || room.teacherId !== claims.sub) {
        return reply.code(403).send({ error: "Not your classroom" });
      }
    }

    const today = new Date().toISOString().slice(0, 10);
    const effectiveFrom =
      typeof body.effectiveFrom === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.effectiveFrom)
        ? body.effectiveFrom
        : today;
    const effectiveTo =
      typeof body.effectiveTo === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.effectiveTo)
        ? body.effectiveTo
        : null;
    const scheduled = effectiveFrom > today;
    const now = new Date();

    // Supersede: end this teacher's previous active assignments for the same
    // (scope, subject) and mark orphaned published versions SUPERSEDED.
    // Historical run provenance keeps pointing at the old version forever.
    const scopeIds = [...learnerIds, ...(classroomId ? [classroomId] : [])];
    const priorAssignments = await db
      .select()
      .from(curriculumAssignments)
      .where(
        and(
          inArray(curriculumAssignments.scopeId, scopeIds),
          eq(curriculumAssignments.subject, version.subject),
          inArray(curriculumAssignments.status, ["active", "scheduled"]),
        ),
      );
    const supersededVersionIds = new Set<string>();
    for (const prior of priorAssignments) {
      if (prior.curriculumVersionId === versionId) continue;
      if (prior.assignedBy !== claims.sub) continue; // never end another authority's assignment
      await db
        .update(curriculumAssignments)
        .set({
          status: "ended",
          effectiveTo: effectiveFrom,
          endedBy: claims.sub,
          endedReason: "superseded_by_new_version",
          updatedAt: now,
        })
        .where(eq(curriculumAssignments.id, prior.id));
      supersededVersionIds.add(prior.curriculumVersionId);
    }

    await db
      .update(curriculumVersions)
      .set({
        status: "PUBLISHED",
        publishedAt: now,
        publishedBy: claims.sub,
        approvedAt: version.approvedAt ?? now,
        approvedBy: version.approvedBy ?? claims.sub,
        effectiveFrom,
        effectiveTo,
        changeSummary: body.changeSummary ? String(body.changeSummary).slice(0, 2000) : version.changeSummary,
        supersedesVersionId:
          version.supersedesVersionId ?? (supersededVersionIds.size === 1 ? [...supersededVersionIds][0] : null),
        updatedAt: now,
      })
      .where(eq(curriculumVersions.id, versionId));

    const created: string[] = [];
    for (const learnerId of learnerIds) {
      const [asg] = await db
        .insert(curriculumAssignments)
        .values({
          curriculumVersionId: versionId,
          tenantId: version.tenantId,
          scopeType: "LEARNER",
          scopeId: learnerId,
          subject: version.subject,
          gradeLevel: version.gradeLevel,
          effectiveFrom,
          effectiveTo,
          status: scheduled ? "scheduled" : "active",
          assignedBy: claims.sub,
          reason: "teacher_publish",
        })
        .returning({ id: curriculumAssignments.id });
      created.push(asg.id);
    }
    if (classroomId) {
      const [asg] = await db
        .insert(curriculumAssignments)
        .values({
          curriculumVersionId: versionId,
          tenantId: version.tenantId,
          scopeType: "CLASSROOM",
          scopeId: classroomId,
          subject: version.subject,
          gradeLevel: version.gradeLevel,
          effectiveFrom,
          effectiveTo,
          status: scheduled ? "scheduled" : "active",
          assignedBy: claims.sub,
          reason: "teacher_publish",
        })
        .returning({ id: curriculumAssignments.id });
      created.push(asg.id);
    }

    // Mark fully-replaced published versions SUPERSEDED (only those with no
    // remaining active/scheduled assignments).
    for (const oldVersionId of supersededVersionIds) {
      const remaining = await db
        .select({ id: curriculumAssignments.id })
        .from(curriculumAssignments)
        .where(
          and(
            eq(curriculumAssignments.curriculumVersionId, oldVersionId),
            inArray(curriculumAssignments.status, ["active", "scheduled"]),
          ),
        );
      if (remaining.length === 0) {
        await db
          .update(curriculumVersions)
          .set({ status: "SUPERSEDED", updatedAt: now })
          .where(and(eq(curriculumVersions.id, oldVersionId), eq(curriculumVersions.status, "PUBLISHED")));
        await emitFamilyAudit({
          db,
          request,
          eventType: "CURRICULUM_VERSION_SUPERSEDED",
          tenantId: version.tenantId,
          learnerId: "",
          resourceId: oldVersionId,
          details: { supersededBy: versionId },
          actor: { userId: claims.sub, role: claims.role },
        });
      }
    }

    // Close the loop on linked requests + notify parents (in-app; the
    // durable email rides the parent-notification digest rail).
    const linked = await db
      .select()
      .from(curriculumRequests)
      .where(
        and(
          eq(curriculumRequests.teacherUserId, claims.sub),
          eq(curriculumRequests.subject, version.subject),
          inArray(curriculumRequests.status, ["ACCEPTED", "IN_PROGRESS", "NEEDS_REVIEW"]),
          inArray(curriculumRequests.learnerId, learnerIds.length ? learnerIds : ["00000000-0000-0000-0000-000000000000"]),
        ),
      );
    for (const reqRow of linked) {
      const events = Array.isArray(reqRow.statusEvents) ? reqRow.statusEvents : [];
      await db
        .update(curriculumRequests)
        .set({
          status: "PUBLISHED",
          linkedVersionId: versionId,
          statusEvents: [
            ...events,
            { at: now.toISOString(), from: reqRow.status, to: "PUBLISHED", actorId: claims.sub },
          ],
          updatedAt: now,
        })
        .where(eq(curriculumRequests.id, reqRow.id));
      try {
        await db.insert(parentNotifications).values({
          parentId: reqRow.parentId,
          learnerId: reqRow.learnerId,
          type: "curriculum_published",
          title: `${version.subject} now follows the teacher's published plan`,
          actionUrl: `/parent/learners/${reqRow.learnerId}/curriculum`,
          urgency: "normal",
        } as any);
      } catch (err: any) {
        app.log.warn({ err: err?.message }, "publish notification failed");
      }
      // Durable email (F-20 outbox rail; minimal PII).
      try {
        const { users: usersTable, learners: learnersTable } = await import("@aivo/db");
        const { eq: eqOp } = await import("drizzle-orm");
        const [parentRow] = await db
          .select({ email: usersTable.email })
          .from(usersTable)
          .where(eqOp(usersTable.id, reqRow.parentId));
        const [learnerRow] = await db
          .select({ name: learnersTable.name })
          .from(learnersTable)
          .where(eqOp(learnersTable.id, reqRow.learnerId));
        if (parentRow?.email) {
          await sendCurriculumUpdateEmail(db, app.log, {
            to: parentRow.email,
            learnerId: reqRow.learnerId,
            learnerFirstName: String(learnerRow?.name || "Your learner").split(/\s+/)[0]!,
            subject: version.subject,
            kind: "published",
            tenantId: version.tenantId,
          });
        }
      } catch (err: any) {
        app.log.warn({ err: err?.message }, "publish email failed");
      }
    }

    await emitFamilyAudit({
      db,
      request,
      eventType: "CURRICULUM_VERSION_PUBLISHED",
      tenantId: version.tenantId,
      learnerId: learnerIds[0] ?? "",
      resourceId: versionId,
      details: {
        learnerCount: learnerIds.length,
        classroomId,
        effectiveFrom,
        scheduled,
        assignmentIds: created,
        unverifiedStandardsAccepted: pending.length > 0,
      },
      actor: { userId: claims.sub, role: claims.role },
    });
    for (const asgId of created) {
      await emitFamilyAudit({
        db,
        request,
        eventType: "CURRICULUM_ASSIGNMENT_CREATED",
        tenantId: version.tenantId,
        learnerId: "",
        resourceId: asgId,
        details: { versionId, effectiveFrom, scheduled },
        actor: { userId: claims.sub, role: claims.role },
      });
    }

    return reply.code(200).send({
      published: true,
      versionId,
      status: scheduled ? "SCHEDULED_ASSIGNMENTS" : "ACTIVE",
      assignmentIds: created,
      effectiveFrom,
    });
  });

  /** Archive a published version (ends its assignments; history intact). */
  app.post("/api/teacher/curriculum/versions/:versionId/archive", { schema: archiveCurriculumVersionSchema }, async (request, reply) => {
    const claims = await requireTeacher(request, reply);
    if (!claims) return;
    const { versionId } = request.params as { versionId: string };
    if (!isUuid(versionId)) return reply.code(400).send({ error: "Invalid version id" });
    const { version, owned } = await loadOwnVersion(db, versionId, claims.sub);
    if (!version || !owned) return reply.code(404).send({ error: "Version not found" });
    if (!["PUBLISHED", "NEEDS_REVIEW", "APPROVED", "DRAFT"].includes(version.status)) {
      return reply.code(409).send({ error: `Cannot archive a ${version.status} version` });
    }
    const now = new Date();
    await db
      .update(curriculumAssignments)
      .set({
        status: "ended",
        effectiveTo: now.toISOString().slice(0, 10),
        endedBy: claims.sub,
        endedReason: "version_archived",
        updatedAt: now,
      })
      .where(
        and(
          eq(curriculumAssignments.curriculumVersionId, versionId),
          inArray(curriculumAssignments.status, ["active", "scheduled"]),
        ),
      );
    await db
      .update(curriculumVersions)
      .set({ status: "ARCHIVED", updatedAt: now })
      .where(eq(curriculumVersions.id, versionId));
    await emitFamilyAudit({
      db,
      request,
      eventType: "CURRICULUM_VERSION_ARCHIVED",
      tenantId: version.tenantId,
      learnerId: "",
      resourceId: versionId,
      details: { previousStatus: version.status },
      actor: { userId: claims.sub, role: claims.role },
    });
    return { archived: true };
  });

  /** Learners the teacher may assign to (ACCEPTED relationships only). */
  app.get("/api/teacher/curriculum/assignable-learners", { schema: listAssignableCurriculumLearnersSchema }, async (request, reply) => {
    const claims = await requireTeacher(request, reply);
    if (!claims) return;
    const rels = await db
      .select({ learnerId: learnerTeachers.learnerId })
      .from(learnerTeachers)
      .where(
        and(eq(learnerTeachers.teacherUserId, claims.sub), eq(learnerTeachers.status, "ACCEPTED")),
      );
    const out = [];
    for (const rel of rels) {
      const [learner] = await db
        .select({ id: learners.id, name: learners.name, gradeLevel: learners.gradeLevel })
        .from(learners)
        .where(eq(learners.id, rel.learnerId));
      if (learner) out.push(learner);
    }
    const rooms = await db
      .select({ id: classrooms.id, name: classrooms.name, gradeLevel: classrooms.gradeLevel, subject: classrooms.subject })
      .from(classrooms)
      .where(eq(classrooms.teacherId, claims.sub));
    return { learners: out, classrooms: rooms };
  });
}
