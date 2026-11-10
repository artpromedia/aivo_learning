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
  learners,
  parentNotifications,
  publishCurriculumVersion,
  endCurriculumAssignments,
  classroomTimezone,
  todayInTimezone,
} from "@aivo/db";
import { resolveEnterpriseFlags } from "@aivo/feature-flags";
import { authenticateRequest, isUuid } from "../auth.js";
import { listTeacherLearnerIds, resolveTeacherLink } from "../lib/policy.js";
import { sendLearnerReadDenied } from "../lib/learner-read-access.js";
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
import { documentExtractionInfo } from "../lib/source-fidelity.js";
import {
  findGraphSkill,
  graphGradeBand,
  graphsForSubject,
  mapCurriculumVersionObjectives,
  mappingSteers,
  needsReview,
  proposedMappingsSteer,
  readSkillRefs,
  summarizeMappings,
  syncLinkedWeeklyPlanMappings,
  standardCodeGrades,
  teacherDecisionCarrier,
  type VersionMappingOutcome,
} from "../lib/objective-mapping.js";
import { pacingFromProvenance, recordPacing, requestUnitPacing, type PacingRecord } from "../lib/unit-pacing.js";
import { validateVersionStandards } from "../lib/standards-validation.js";
import { sendCurriculumUpdateEmail } from "../lib/curriculum-notify.js";
import {
  archiveCurriculumVersionSchema,
  downloadCurriculumDocumentSchema,
  getCurriculumVersionSchema,
  listAssignableCurriculumLearnersSchema,
  teacherWillTeachSchema,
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

export const EDITABLE_STATUSES = ["DRAFT", "PARSING", "NEEDS_REVIEW", "APPROVED"] as const;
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
export async function loadOwnVersion(db: any, versionId: string, teacherId: string) {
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

/** Identity of a unit-level code across a wholesale save: objective text + code. */
function unitLevelKey(objectiveText: string, code: string): string {
  return `${String(objectiveText ?? "").trim().replace(/\s+/g, " ").toLowerCase()}\u0000${String(code ?? "").trim().toLowerCase()}`;
}

/**
 * BX06 review: re-open catalogue verdicts that no longer hold after the
 * version's subject or grade changed — every row on a subject change, only
 * grade-less fragments (their verdict was checked at the class grade) on a
 * grade change. Re-opened rows are `pending` again (publish needs a fresh
 * validation or the unverified acknowledgement; their mapping is at most
 * proposed); the parser's unit-level marker is kept. Returns the count.
 */
async function reopenStandardVerdicts(db: any, versionId: string, which: "all" | "grade_less"): Promise<number> {
  const units = await db
    .select({ id: curriculumVersionUnits.id })
    .from(curriculumVersionUnits)
    .where(eq(curriculumVersionUnits.versionId, versionId));
  if (units.length === 0) return 0;
  const objectives = await db
    .select({ id: curriculumUnitObjectives.id })
    .from(curriculumUnitObjectives)
    .where(inArray(curriculumUnitObjectives.unitId, units.map((u: any) => u.id)));
  if (objectives.length === 0) return 0;
  const rows = await db
    .select()
    .from(curriculumObjectiveStandards)
    .where(inArray(curriculumObjectiveStandards.objectiveId, objectives.map((o: any) => o.id)));
  let n = 0;
  for (const r of rows) {
    if (r.validationStatus === "pending") continue;
    if (which === "grade_less" && standardCodeGrades(String(r.standardCode)) !== null) continue;
    const unitLevel = (r.validationEvidence as any)?.attribution === "unit";
    await db
      .update(curriculumObjectiveStandards)
      .set({ validationStatus: "pending", validationEvidence: unitLevel ? { attribution: "unit" } : {} })
      .where(eq(curriculumObjectiveStandards.id, r.id));
    n++;
  }
  return n;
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
        // BX06: the graph skill(s) this objective teaches and how that was
        // decided (see GET …/mappings for the review screen).
        skillRefs: readSkillRefs(obj.skillRefs),
        mappingSource: obj.mappingSource ?? null,
        mappingStatus: obj.mappingStatus ?? "unmapped",
        mappingConfidence: obj.mappingConfidence ?? null,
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

/**
 * Live-relationship gate for a set of assignment-target learners; returns
 * bad ids. Audit A01 (C01 fix round 3, F5/F8): the CANONICAL teacher decision
 * (`resolveTeacherLink` — a REVOKED / EXPIRED / SUSPENDED canonical grant
 * tombstones the stale legacy row) instead of "an ACCEPTED learner_teachers
 * row exists". A lookup failure marks the learner unauthorized (fail closed).
 */
async function unauthorizedLearners(
  db: any,
  teacherId: string,
  tenantId: string,
  learnerIds: string[],
): Promise<string[]> {
  const bad: string[] = [];
  for (const learnerId of learnerIds) {
    let live = false;
    try {
      live = (await resolveTeacherLink(db, { sub: teacherId, tenantId }, learnerId)).allow;
    } catch {
      live = false;
    }
    if (!live) {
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

/**
 * BX06: the publish-path authorization applied to an EXISTING version's
 * live (active/scheduled) assignments — every LEARNER target must still be
 * a live canonical relationship, every CLASSROOM target owned. Mapping
 * decisions change what those learners are taught, so they are gated
 * exactly like publishing to them.
 */
export async function unauthorizedVersionScopes(
  db: any,
  claims: { sub: string; tenantId: string },
  versionId: string,
): Promise<{ learnerIds: string[]; classroomIds: string[] }> {
  const rows = await db
    .select({ scopeType: curriculumAssignments.scopeType, scopeId: curriculumAssignments.scopeId })
    .from(curriculumAssignments)
    .where(
      and(
        eq(curriculumAssignments.curriculumVersionId, versionId),
        inArray(curriculumAssignments.status, ["active", "scheduled"]),
      ),
    );
  const learnerIds = [...new Set<string>(rows.filter((r: any) => r.scopeType === "LEARNER").map((r: any) => String(r.scopeId)))];
  const classroomIds = [...new Set<string>(rows.filter((r: any) => r.scopeType === "CLASSROOM").map((r: any) => String(r.scopeId)))];
  const badLearners = learnerIds.length ? await unauthorizedLearners(db, claims.sub, claims.tenantId, learnerIds) : [];
  const badRooms: string[] = [];
  for (const roomId of classroomIds) {
    if (!isUuid(roomId)) {
      badRooms.push(roomId);
      continue;
    }
    const [room] = await db
      .select({ teacherId: classrooms.teacherId })
      .from(classrooms)
      .where(eq(classrooms.id, roomId));
    if (!room || room.teacherId !== claims.sub) badRooms.push(roomId);
  }
  return { learnerIds: badLearners, classroomIds: badRooms };
}

/** Review-screen payload: units → objectives with mapping state (BX06/FX06). */
async function mappingReview(db: any, version: any) {
  const units = await versionDetail(db, version.id);
  const proposedSteer = await proposedMappingsSteer(db, version.tenantId);
  const flat: Array<{ id: string; mappingStatus: string; mappingSource: string | null }> = [];
  const outUnits = units.map((u: any) => ({
    id: u.id,
    termNumber: u.termNumber,
    orderIndex: u.orderIndex,
    title: u.title,
    pacingStart: u.pacingStart,
    pacingEnd: u.pacingEnd,
    objectives: u.objectives.map((o: any) => {
      flat.push({ id: o.id, mappingStatus: o.mappingStatus, mappingSource: o.mappingSource });
      return {
        id: o.id,
        orderIndex: o.orderIndex,
        text: o.text,
        standards: o.standards.map((s: any) => ({ code: s.code, validationStatus: s.validationStatus })),
        skillRefs: o.skillRefs.map((r: any) => {
          const hit = findGraphSkill(r.skillId);
          return {
            graph: r.graph || hit?.graph.id || null,
            skillId: r.skillId,
            title: hit?.skill.title ?? null,
            gradeBand: hit?.skill.gradeBand ?? null,
            standardCode: hit?.skill.frameworkRefs[0]?.code ?? null,
          };
        }),
        mappingSource: o.mappingSource,
        mappingStatus: o.mappingStatus,
        mappingConfidence: o.mappingConfidence,
        steering: mappingSteers(o.mappingStatus, proposedSteer),
        needsReview: needsReview(o),
      };
    }),
  }));
  const summary = summarizeMappings(flat);
  return {
    versionId: version.id,
    status: version.status,
    subject: version.subject,
    gradeLevel: version.gradeLevel,
    parseMode: version.parseMode ?? null,
    policy: { proposedMappingsSteer: proposedSteer },
    summary,
    reviewList: summary.reviewObjectiveIds,
    units: outUnits,
  };
}

const MAPPING_ACTIONS = ["confirm", "replace", "no_match"] as const;
type MappingAction = (typeof MAPPING_ACTIONS)[number];
/** Statuses whose mappings a teacher may still decide (not retired ones). */
const MAPPING_DECIDABLE_STATUSES = [...EDITABLE_STATUSES, "PUBLISHED", "SCHEDULED"] as const;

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
        extraction: documentExtractionInfo(doc),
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
        parseMode: v.parseMode ?? null,
        pacing: pacingFromProvenance(v.provenance),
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
    const mappingSummary = summarizeMappings(
      units.flatMap((u: any) =>
        u.objectives.map((o: any) => ({ id: o.id, mappingStatus: o.mappingStatus, mappingSource: o.mappingSource })),
      ),
    );
    return {
      version,
      units,
      assignments,
      // BX06 contract E / F: parser path + pacing state for the teacher UI.
      parseMode: version.parseMode ?? null,
      llmSkippedReason: (version.provenance as any)?.llmSkippedReason ?? null,
      pacing: pacingFromProvenance(version.provenance),
      mappingSummary,
    };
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
    // BX06 review: a catalogue verdict is bound to the subject (and, for a
    // grade-less fragment, the class grade) it was checked at. Changing
    // either re-opens those verdicts, so a fragment validated at grade 2 can
    // never publish a confirmed grade-K mapping (nor a stale `invalid` block
    // a now-correct code).
    const subjectChanged = "subject" in update && update.subject !== version.subject;
    const gradeChanged =
      "gradeLevel" in update && graphGradeBand(update.gradeLevel as string | null) !== graphGradeBand(version.gradeLevel);
    const reopened = subjectChanged || gradeChanged
      ? await reopenStandardVerdicts(db, versionId, subjectChanged ? "all" : "grade_less")
      : 0;
    await emitFamilyAudit({
      db,
      request,
      eventType: "CURRICULUM_VERSION_EDITED",
      tenantId: version.tenantId,
      learnerId: "",
      resourceId: versionId,
      details: { fields: Object.keys(update).filter((k) => k !== "updatedAt"), standardsReopened: reopened },
      actor: { userId: claims.sub, role: claims.role },
    });
    return { ok: true, standardsReopened: reopened };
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

    // BX06: the save re-creates every objective (new ids); a teacher's
    // mapping decision follows its objective (same id + same text, or a
    // unique same-text match) instead of resetting to 'unmapped' and being
    // re-mapped automatically on publish.
    const priorUnitIds = (
      await db
        .select({ id: curriculumVersionUnits.id })
        .from(curriculumVersionUnits)
        .where(eq(curriculumVersionUnits.versionId, versionId))
    ).map((u: any) => u.id);
    const priorObjectives = priorUnitIds.length
      ? await db.select().from(curriculumUnitObjectives).where(inArray(curriculumUnitObjectives.unitId, priorUnitIds))
      : [];
    const carrier = teacherDecisionCarrier(priorObjectives);
    // BX06: a unit-level code (the parser could not place it on one
    // objective) stays unit-level through a wholesale save of the same
    // objective text — the editor round-trips plain codes only.
    const priorUnitLevel = new Set<string>();
    if (priorObjectives.length > 0) {
      const textOf = new Map<string, string>(priorObjectives.map((o: any) => [String(o.id), String(o.objectiveText ?? "")]));
      const priorStandards = await db
        .select()
        .from(curriculumObjectiveStandards)
        .where(inArray(curriculumObjectiveStandards.objectiveId, [...textOf.keys()]));
      for (const ps of priorStandards) {
        if ((ps.validationEvidence as any)?.attribution !== "unit") continue;
        priorUnitLevel.add(unitLevelKey(textOf.get(String(ps.objectiveId)) ?? "", String(ps.standardCode)));
      }
    }
    let carriedDecisions = 0;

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
        const storedText = text.slice(0, 4000);
        const carried = carrier.take(obj?.id, storedText);
        if (carried) carriedDecisions++;
        const [objRow] = await db
          .insert(curriculumUnitObjectives)
          .values({
            unitId: unitRow.id,
            orderIndex: i,
            objectiveText: storedText,
            requirement: obj?.requirement === "optional" ? "optional" : "required",
            cognitiveLevel: obj?.cognitiveLevel ? String(obj.cognitiveLevel).slice(0, 32) : null,
            ...(carried ?? {}),
          })
          .returning({ id: curriculumUnitObjectives.id });
        const codes = Array.isArray(obj?.standards) ? obj.standards.slice(0, 25) : [];
        for (const c of codes) {
          const code = String(typeof c === "string" ? c : c?.code || "").trim();
          if (!code) continue;
          // A unit-level marker only ever DOWNGRADES a code (proposal-only),
          // so the client may set it; it is also carried from the prior row.
          const unitLevel =
            (typeof c === "object" && c !== null && (c.attribution === "unit" || c.validationEvidence?.attribution === "unit")) ||
            priorUnitLevel.has(unitLevelKey(storedText, code.slice(0, 64)));
          await db.insert(curriculumObjectiveStandards).values({
            objectiveId: objRow.id,
            standardCode: code.slice(0, 64),
            framework: c?.framework ? String(c.framework).slice(0, 64) : null,
            // Every edit re-opens validation — codes are never carried over
            // as "valid" without a fresh catalogue check.
            validationStatus: "pending",
            ...(unitLevel ? { validationEvidence: { attribution: "unit" } } : {}),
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
      details: { unitCount: body.units.length, mappingDecisionsCarried: carriedDecisions, mappingDecisionsDropped: carrier.dropped().length },
      actor: { userId: claims.sub, role: claims.role },
    });
    return {
      ok: true,
      units: await versionDetail(db, versionId),
      // BX06: decisions whose objective was reworded or removed — the
      // editor tells the teacher those need deciding again.
      mappingDecisions: { carried: carriedDecisions, droppedObjectiveIds: carrier.dropped() },
    };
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

      // BX06: jurisdiction-aware — the pins come from the version's own
      // assignment scope / the teacher's school / the tenant's district rows
      // (never from this request, never a guessed state). Only a RESOLVED
      // catalogue answer records a verdict; selection_required, 404, an
      // unresolved resolution or an outage leave every code pending — the
      // chips render "couldn't verify" and mappings stay at most proposed.
      const outcome = await validateVersionStandards(db, {
        versionId,
        teacherId: claims.sub,
        tenantId: version.tenantId ?? null,
        subject: version.subject,
        gradeLevel: version.gradeLevel ?? null,
        standards: allStandards.map((s: any) => ({
          id: String(s.id),
          objectiveId: String(s.objectiveId),
          code: String(s.code),
          validationStatus: s.validationStatus ?? null,
          validationEvidence: s.validationEvidence ?? null,
        })),
      }, { baseUrl: CURRICULUM_SVC_URL, token: INTERNAL_SERVICE_TOKEN });

      const body = {
        validated: outcome.validated,
        valid: outcome.valid,
        invalid: outcome.invalid,
        pending: outcome.pending,
        catalogueAvailable: outcome.catalogueAvailable,
        jurisdiction: outcome.jurisdiction,
        verdicts: outcome.verdicts,
      };
      if (!outcome.catalogueAvailable) return body;
      await emitFamilyAudit({
        db,
        request,
        eventType: "CURRICULUM_STANDARDS_VALIDATED",
        tenantId: version.tenantId,
        learnerId: "",
        resourceId: versionId,
        details: {
          validated: outcome.validated,
          valid: outcome.valid,
          invalid: outcome.invalid,
          pending: outcome.pending,
          jurisdiction: { status: outcome.jurisdiction.status, pins: outcome.jurisdiction.pins },
        },
        actor: { userId: claims.sub, role: claims.role },
      });
      return body;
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
    let roomGrade: string | null = null;
    if (classroomId) {
      const [room] = await db
        .select({ id: classrooms.id, teacherId: classrooms.teacherId, gradeLevel: classrooms.gradeLevel })
        .from(classrooms)
        .where(eq(classrooms.id, classroomId));
      if (!room || room.teacherId !== claims.sub) {
        return reply.code(403).send({ error: "Not your classroom" });
      }
      roomGrade = room.gradeLevel ?? null;
    }

    // BX06: objective → skill mapping BEFORE the immutable publication
    // commits, so the version is published with the skills it teaches.
    // Best-effort: any failure leaves objectives unmapped (on the review
    // list) and never blocks publishing.
    type PublishMapping =
      | ({ kind: "ran"; state: string } & VersionMappingOutcome)
      | { kind: "error"; state: "error"; message: string };
    let mapping: PublishMapping;
    try {
      let grade: string | null = version.gradeLevel ?? roomGrade;
      if (!grade && learnerIds.length > 0) {
        const [first] = await db
          .select({ gradeLevel: learners.gradeLevel })
          .from(learners)
          .where(eq(learners.id, learnerIds[0]!));
        grade = first?.gradeLevel ?? null;
      }
      const out = await mapCurriculumVersionObjectives(db, {
        versionId,
        tenantId: version.tenantId ?? (isUuid(claims.tenantId) ? claims.tenantId : null),
        subject: version.subject,
        grade,
      });
      mapping = { kind: "ran", ...out, state: out.model.state };
    } catch (err) {
      app.log.warn({ err: (err as Error)?.message, versionId }, "objective mapping failed");
      mapping = { kind: "error", state: "error", message: "objective_mapping_failed" };
    }

    const today = classroomId
      ? todayInTimezone(await classroomTimezone(db, version.tenantId ?? claims.tenantId, classroomId))
      : new Date().toISOString().slice(0, 10);
    const effectiveFrom =
      typeof body.effectiveFrom === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.effectiveFrom)
        ? body.effectiveFrom
        : today;
    const effectiveTo =
      typeof body.effectiveTo === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.effectiveTo)
        ? body.effectiveTo
        : null;

    // ATOMIC publication (syllabus-sync WS5): supersede + publish + assign +
    // linked-request closure + outbox events + audit chain commit together in
    // ONE transaction, serialized by per-(scope, subject) advisory locks. A
    // replayed request (Idempotency-Key header, or the deterministic default)
    // returns the assignments the first request created — never duplicates.
    const scopes = [
      ...learnerIds.map((id) => ({ scopeType: "LEARNER" as const, scopeId: id })),
      ...(classroomId ? [{ scopeType: "CLASSROOM" as const, scopeId: classroomId }] : []),
    ];
    const headerIdemKey = request.headers["idempotency-key"];
    const idempotencyKey =
      typeof headerIdemKey === "string" && headerIdemKey.trim()
        ? `teacher-publish|${claims.sub}|${headerIdemKey.trim()}`.slice(0, 120)
        : `teacher-publish|${versionId}|${effectiveFrom}`;
    const outcome = await publishCurriculumVersion(db, {
      versionId,
      actorId: claims.sub,
      actorRole: claims.role ?? "TEACHER",
      tenantId: version.tenantId ?? claims.tenantId ?? null,
      scopes,
      effectiveFrom,
      calendarToday: today,
      effectiveTo,
      gradeLevel: version.gradeLevel,
      changeSummary: body.changeSummary ?? null,
      authorityLevel: "teacher",
      reason: "teacher_publish",
      idempotencyKey,
      publishableStatuses: PUBLISHABLE_STATUSES,
      acceptUnverifiedStandards: body.acceptUnverifiedStandards === true,
      separationOfDuty: { require: false },
      closeRequestsFor: learnerIds.length > 0 ? { teacherUserId: claims.sub, learnerIds } : null,
      requestContext: {
        ip:
          (request.headers["x-forwarded-for"] as string | undefined)?.split(",")[0]?.trim() ||
          request.ip ||
          null,
        userAgent: (request.headers["user-agent"] as string | undefined) ?? null,
      },
      sourceService: "family-svc",
    });
    if (!outcome.ok) {
      switch (outcome.code) {
        case "version_not_found":
          return reply.code(404).send({ error: "Version not found" });
        case "already_published":
          return reply.code(409).send({ error: "Version is already published" });
        case "not_publishable":
          return reply.code(409).send({ error: outcome.message });
        case "no_units":
          return reply.code(422).send({ error: "A version with no units cannot teach" });
        case "invalid_standards":
          return reply.code(422).send({
            error: "Invalid standard codes block publication — fix or remove them.",
            code: "invalid_standards",
            invalidCodes: outcome.invalidCodes ?? [],
          });
        case "unverified_standards":
          return reply.code(422).send({
            error:
              "Some standard codes are not yet verified against the catalogue. Validate them, or acknowledge publishing without verified-standards claims.",
            code: "unverified_standards",
            pendingCodes: outcome.pendingCodes ?? [],
          });
        default:
          return reply.code(400).send({ error: outcome.message });
      }
    }
    const scheduled = outcome.scheduled;
    const now = new Date();
    const created = outcome.assignmentIds;
    for (const oldVersionId of outcome.supersededVersionIds) {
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

    // Notify parents of closed requests (ASYNC after the committed state
    // change — WS5 rule 17; the durable email rides the outbox rail).
    const linked = await db
      .select()
      .from(curriculumRequests)
      .where(
        and(
          eq(curriculumRequests.teacherUserId, claims.sub),
          eq(curriculumRequests.subject, version.subject),
          eq(curriculumRequests.status, "PUBLISHED"),
          eq(curriculumRequests.linkedVersionId, versionId),
          inArray(curriculumRequests.learnerId, learnerIds.length ? learnerIds : ["00000000-0000-0000-0000-000000000000"]),
        ),
      );
    for (const reqRow of linked) {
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

    // The tamper-evident CURRICULUM_VERSION_PUBLISHED audit row (with
    // assignment ids, scopes, and idempotency key) is written INSIDE the
    // publication transaction by publishCurriculumVersion — no re-emit here.

    // BX06 contract F: brain-svc paces the units over the scope's calendar
    // (break weeks skipped). Best effort AFTER the commit — a failure leaves
    // the dates null, records a degraded state, never un-publishes.
    let pacing: PacingRecord;
    try {
      pacing = await requestUnitPacing({ versionId, tenantId: version.tenantId ?? null });
    } catch (err) {
      pacing = {
        state: "degraded",
        requestedAt: new Date().toISOString(),
        datedUnits: 0,
        totalUnits: 0,
        calendarId: null,
        skippedBreakWeeks: null,
        reason: (err as Error)?.message || "pacing_request_failed",
      };
    }
    try {
      await recordPacing(db, versionId, pacing);
    } catch (err) {
      app.log.warn({ err: (err as Error)?.message, versionId }, "pacing record failed");
    }

    return reply.code(200).send({
      published: true,
      versionId,
      status: scheduled ? "SCHEDULED_ASSIGNMENTS" : "ACTIVE",
      assignmentIds: created,
      effectiveFrom,
      mapping:
        mapping.kind === "error"
          ? { state: mapping.state, message: mapping.message }
          : { state: mapping.state, summary: mapping.summary, remapped: mapping.remapped },
      pacing,
    });
  });

  /**
   * BX06 review screen (FX06): every objective with the skill it teaches,
   * how that was decided, whether it steers lessons, and the review list.
   */
  app.get(
    "/api/teacher/curriculum/versions/:versionId/mappings",
    {
      schema: {
        tags: ["Curriculum"],
        operationId: "getCurriculumVersionMappings",
        summary: "Objective → skill mappings for the teacher review screen",
        params: {
          type: "object",
          required: ["versionId"],
          properties: { versionId: { type: "string" } },
        },
        response: {
          200: { type: "object", additionalProperties: true },
          400: { type: "object", additionalProperties: true },
          403: { type: "object", additionalProperties: true },
          404: { type: "object", additionalProperties: true },
        },
      },
    },
    async (request, reply) => {
      const claims = await requireTeacher(request, reply);
      if (!claims) return;
      const { versionId } = request.params as { versionId: string };
      if (!isUuid(versionId)) return reply.code(400).send({ error: "Invalid version id" });
      const { version, owned } = await loadOwnVersion(db, versionId, claims.sub);
      if (!version || !owned) return reply.code(404).send({ error: "Version not found" });
      if (isUuid(claims.tenantId) && version.tenantId && version.tenantId !== claims.tenantId) {
        return reply.code(404).send({ error: "Version not found" });
      }
      const bad = await unauthorizedVersionScopes(db, claims, versionId);
      if (bad.learnerIds.length > 0) {
        return reply.code(403).send({ error: "Not an accepted teacher for some learners", learnerIds: bad.learnerIds });
      }
      if (bad.classroomIds.length > 0) return reply.code(403).send({ error: "Not your classroom" });
      return mappingReview(db, version);
    },
  );

  /**
   * BX06: the teacher decides objective mappings — confirm a proposal,
   * replace it with a REAL graph skill, or mark no-match. Same authority as
   * publishing to the version's targets; all decisions apply atomically.
   */
  app.patch(
    "/api/teacher/curriculum/versions/:versionId/mappings",
    {
      schema: {
        tags: ["Curriculum"],
        operationId: "updateCurriculumVersionMappings",
        summary: "Confirm / replace / no-match objective → skill mappings",
        params: {
          type: "object",
          required: ["versionId"],
          properties: { versionId: { type: "string" } },
        },
        body: {
          type: "object",
          additionalProperties: false,
          properties: {
            objectiveId: { type: "string" },
            action: { type: "string", enum: [...MAPPING_ACTIONS] },
            skillId: { type: "string", maxLength: 128 },
            decisions: {
              type: "array",
              minItems: 1,
              maxItems: 200,
              items: {
                type: "object",
                required: ["objectiveId", "action"],
                additionalProperties: false,
                properties: {
                  objectiveId: { type: "string" },
                  action: { type: "string", enum: [...MAPPING_ACTIONS] },
                  skillId: { type: "string", maxLength: 128 },
                },
              },
            },
          },
        },
        response: {
          200: { type: "object", additionalProperties: true },
          400: { type: "object", additionalProperties: true },
          403: { type: "object", additionalProperties: true },
          404: { type: "object", additionalProperties: true },
          409: { type: "object", additionalProperties: true },
          422: { type: "object", additionalProperties: true },
        },
      },
    },
    async (request, reply) => {
      const claims = await requireTeacher(request, reply);
      if (!claims) return;
      const { versionId } = request.params as { versionId: string };
      if (!isUuid(versionId)) return reply.code(400).send({ error: "Invalid version id" });
      const { version, owned } = await loadOwnVersion(db, versionId, claims.sub);
      if (!version || !owned) return reply.code(404).send({ error: "Version not found" });
      if (isUuid(claims.tenantId) && version.tenantId && version.tenantId !== claims.tenantId) {
        return reply.code(404).send({ error: "Version not found" });
      }
      if (!(MAPPING_DECIDABLE_STATUSES as readonly string[]).includes(version.status)) {
        return reply.code(409).send({ error: `A ${version.status} version's mappings are closed.` });
      }
      const bad = await unauthorizedVersionScopes(db, claims, versionId);
      if (bad.learnerIds.length > 0) {
        return reply.code(403).send({ error: "Not an accepted teacher for some learners", learnerIds: bad.learnerIds });
      }
      if (bad.classroomIds.length > 0) return reply.code(403).send({ error: "Not your classroom" });

      const body = (request.body ?? {}) as {
        objectiveId?: string;
        action?: MappingAction;
        skillId?: string;
        decisions?: Array<{ objectiveId: string; action: MappingAction; skillId?: string }>;
      };
      const decisions = Array.isArray(body.decisions)
        ? body.decisions
        : body.objectiveId && body.action
          ? [{ objectiveId: body.objectiveId, action: body.action, skillId: body.skillId }]
          : [];
      if (decisions.length === 0) {
        return reply.code(400).send({ error: "Provide decisions[] or objectiveId + action" });
      }
      if (new Set(decisions.map((d) => d.objectiveId)).size !== decisions.length) {
        return reply.code(400).send({ error: "One decision per objective" });
      }

      // The objectives must belong to THIS version.
      const units = await db
        .select({ id: curriculumVersionUnits.id })
        .from(curriculumVersionUnits)
        .where(eq(curriculumVersionUnits.versionId, versionId));
      const unitIds = units.map((u: any) => u.id);
      const ids = decisions.map((d) => d.objectiveId).filter(isUuid);
      if (ids.length !== decisions.length) return reply.code(400).send({ error: "Invalid objective id" });
      const rows = unitIds.length
        ? await db
            .select()
            .from(curriculumUnitObjectives)
            .where(and(inArray(curriculumUnitObjectives.id, ids), inArray(curriculumUnitObjectives.unitId, unitIds)))
        : [];
      const byId = new Map<string, any>(rows.map((r: any) => [r.id, r]));
      const missing = ids.filter((id) => !byId.has(id));
      if (missing.length > 0) {
        return reply.code(404).send({ error: "Objective not found in this version", objectiveIds: missing });
      }

      // Validate every decision before writing any (all-or-nothing).
      const subjectGraphIds = new Set(graphsForSubject(version.subject).map((g) => g.id));
      const now = new Date();
      const writes: Array<{ id: string; set: Record<string, unknown> }> = [];
      for (const d of decisions) {
        const row = byId.get(d.objectiveId);
        if (d.action === "confirm") {
          const refs = readSkillRefs(row.skillRefs);
          if (refs.length === 0) {
            return reply.code(409).send({
              error: "Nothing to confirm — replace with a skill or mark no-match.",
              code: "nothing_to_confirm",
              objectiveId: d.objectiveId,
            });
          }
          writes.push({
            id: d.objectiveId,
            set: {
              // Confirming keeps where the skill came from (standard/model);
              // mapped_by records that a person decided it.
              mappingStatus: "confirmed",
              mappingSource: row.mappingSource ?? "teacher",
              mappedAt: now,
              mappedBy: claims.sub,
            },
          });
        } else if (d.action === "replace") {
          const hit = d.skillId ? findGraphSkill(d.skillId) : null;
          if (!hit) {
            return reply.code(422).send({
              error: "skillId must be a real skill-graph skill",
              code: "unknown_skill",
              objectiveId: d.objectiveId,
              skillId: d.skillId ?? null,
            });
          }
          if (subjectGraphIds.size > 0 && !subjectGraphIds.has(hit.graph.id)) {
            return reply.code(422).send({
              error: `That skill is not in a ${version.subject} graph`,
              code: "skill_subject_mismatch",
              objectiveId: d.objectiveId,
              skillId: hit.skill.id,
            });
          }
          writes.push({
            id: d.objectiveId,
            set: {
              skillRefs: [{ graph: hit.graph.id, skillId: hit.skill.id }],
              mappingStatus: "confirmed",
              mappingSource: "teacher",
              mappingConfidence: null,
              mappedAt: now,
              mappedBy: claims.sub,
            },
          });
        } else {
          writes.push({
            id: d.objectiveId,
            set: {
              skillRefs: [],
              mappingStatus: "unmapped",
              mappingSource: "teacher",
              mappingConfidence: null,
              mappedAt: now,
              mappedBy: claims.sub,
            },
          });
        }
      }
      // The decisions and every live weekly plan that copied the decided
      // objectives' mapping commit together — a plan never keeps steering
      // a skill the teacher just replaced or rejected.
      const synced = await db.transaction(async (tx: any) => {
        for (const w of writes) {
          await tx.update(curriculumUnitObjectives).set(w.set).where(eq(curriculumUnitObjectives.id, w.id));
        }
        return syncLinkedWeeklyPlanMappings(tx, {
          versionId,
          objectiveIds: writes.map((w) => w.id),
          actorId: claims.sub,
          now,
        });
      });
      await emitFamilyAudit({
        db,
        request,
        eventType: "CURRICULUM_OBJECTIVE_MAPPING_DECIDED",
        tenantId: version.tenantId,
        learnerId: "",
        resourceId: versionId,
        details: {
          decisions: decisions.map((d) => ({
            objectiveId: d.objectiveId,
            action: d.action,
            skillId: d.action === "replace" ? d.skillId : undefined,
          })),
          weeklyPlansUpdated: synced.plansUpdated,
        },
        actor: { userId: claims.sub, role: claims.role },
      });
      return { ...(await mappingReview(db, { ...version })), weeklyPlansUpdated: synced.plansUpdated };
    },
  );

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
    // Atomic end + archive (shared WS5 primitive): assignment ends, the
    // ARCHIVED transition, per-assignment outbox events, and the audit
    // chain commit together.
    await endCurriculumAssignments(db, {
      actorId: claims.sub,
      actorRole: claims.role ?? "TEACHER",
      tenantId: version.tenantId ?? claims.tenantId ?? null,
      versionId,
      endedReason: "version_archived",
      archiveVersion: true,
      sourceService: "family-svc",
      requestContext: {
        ip:
          (request.headers["x-forwarded-for"] as string | undefined)?.split(",")[0]?.trim() ||
          request.ip ||
          null,
        userAgent: (request.headers["user-agent"] as string | undefined) ?? null,
      },
    });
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

  /**
   * The teacher's LIVE learner relationships, decided canonically
   * (audit A01 / C01 fix round 3, F5): `listTeacherLearnerIds` applies the
   * same revoked / expired / suspended tombstones as every per-learner
   * teacher read, so an ended relationship lists nothing here. Throws on a
   * lookup failure — the routes fail closed instead of serving an empty (or
   * partial) list as the whole answer.
   */
  const liveLearnerIds = async (claims: { sub: string; tenantId: string }): Promise<string[]> =>
    listTeacherLearnerIds(db, claims);
  const closedOnFailure = (reply: any) =>
    sendLearnerReadDenied(reply, { allow: false, reason: "authorization_unavailable" });

  /** Learners the teacher may assign to (live canonical relationships only). */
  app.get("/api/teacher/curriculum/assignable-learners", { schema: listAssignableCurriculumLearnersSchema }, async (request, reply) => {
    const claims = await requireTeacher(request, reply);
    if (!claims) return;
    let learnerIds: string[];
    try {
      learnerIds = await liveLearnerIds(claims);
    } catch {
      return closedOnFailure(reply);
    }
    const out = learnerIds.length
      ? await db
          .select({ id: learners.id, name: learners.name, gradeLevel: learners.gradeLevel })
          .from(learners)
          .where(inArray(learners.id, learnerIds))
      : [];
    const rooms = await db
      .select({ id: classrooms.id, name: classrooms.name, gradeLevel: classrooms.gradeLevel, subject: classrooms.subject })
      .from(classrooms)
      .where(eq(classrooms.teacherId, claims.sub));
    return { learners: out, classrooms: rooms };
  });

  /**
   * Teacher will-teach preview (syllabus-sync S3): what each of this
   * teacher's learners will actually be taught for a subject, resolved
   * through the SAME canonical brain-svc resolver every lesson uses — no
   * separate preview logic, so the preview can never disagree with the
   * runtime. Partial failures are reported per learner, never papered
   * over with fabricated rows.
   */
  app.get("/api/teacher/will-teach", { schema: teacherWillTeachSchema }, async (request, reply) => {
    // Surface flag (kill switch AIVO_KILL_TEACHER_WILL_TEACH_PREVIEW works
    // server-side for every client at once).
    if (!resolveEnterpriseFlags(process.env as Record<string, string | undefined>).teacherWillTeachPreview) {
      return reply.code(409).send({ error: "feature_disabled", feature: "teacherWillTeachPreview" });
    }
    const claims = await requireTeacher(request, reply);
    if (!claims) return;
    const { subject, on } = request.query as { subject: string; on?: string };

    let rels: string[];
    try {
      rels = await liveLearnerIds(claims);
    } catch {
      return closedOnFailure(reply);
    }
    const learnerIds: string[] = [...new Set<string>(rels.map((id) => String(id)))].slice(0, 40);

    const brainBase = process.env.BRAIN_SVC_URL || "http://localhost:8010";
    const serviceToken = process.env.INTERNAL_SERVICE_TOKEN || "aivo-internal-dev-token";
    const rows: Array<Record<string, unknown>> = [];
    const failures: Array<{ learnerId: string; error: string }> = [];

    // Small-batch concurrency: the roster is capped at 40, resolver reads
    // are cheap, and one slow learner must not serialize the whole preview.
    const CONCURRENCY = 5;
    const queue: string[] = [...learnerIds];
    async function worker() {
      for (;;) {
        const learnerId = queue.shift();
        if (!learnerId) return;
        const [learner] = await db
          .select({ id: learners.id, name: learners.name, gradeLevel: learners.gradeLevel })
          .from(learners)
          .where(eq(learners.id, learnerId));
        if (!learner) continue;
        try {
          const params = new URLSearchParams({ subject });
          if (on) params.set("on", on);
          const res = await fetch(
            `${brainBase}/api/brain/${encodeURIComponent(learnerId)}/curriculum-context?${params}`,
            {
              headers: { "x-service-token": serviceToken },
              signal: AbortSignal.timeout(4000),
            },
          );
          if (!res.ok) throw new Error(`resolver answered ${res.status}`);
          const ctx = (await res.json()) as Record<string, unknown>;
          const activeUnit = (ctx.activeUnit ?? null) as Record<string, unknown> | null;
          const objectives = Array.isArray(ctx.objectiveDetails) ? ctx.objectiveDetails : [];
          rows.push({
            learner,
            resolution: {
              deliveryMode: ctx.deliveryMode ?? null,
              curriculumSource: ctx.curriculumSource ?? null,
              sourceStatus: ctx.sourceStatus ?? null,
              curriculumVersionId: ctx.curriculumVersionId ?? null,
              framework: ctx.framework ?? null,
              unitTitle: activeUnit ? ((activeUnit.title as string | null) ?? null) : null,
              objectiveTexts: objectives
                .slice(0, 3)
                .map((o: Record<string, unknown>) => String(o.text ?? o.objectiveText ?? ""))
                .filter(Boolean),
              degradationReason: ctx.degradationReason ?? null,
              resolutionState: ctx.resolutionState ?? (ctx.degradationReason ? "degraded" : "resolved"),
            },
          });
        } catch (err) {
          failures.push({ learnerId, error: err instanceof Error ? err.message : String(err) });
        }
      }
    }
    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, learnerIds.length) }, worker));
    rows.sort((a, b) =>
      String((a.learner as { name: string }).name).localeCompare(String((b.learner as { name: string }).name)),
    );
    return {
      subject,
      on: on ?? new Date().toISOString().slice(0, 10),
      generatedAt: new Date().toISOString(),
      rows,
      failures,
    };
  });
}
