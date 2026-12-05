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
import { internalSenderSecret } from "@aivo/security/internal-service-token";
import { FastifyInstance } from "fastify";
import { and, asc, desc, eq, inArray, isNull, ne, or, sql } from "drizzle-orm";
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
  curriculumSourceDiffs,
  curriculumSourceSyncRuns,
  externalContentAlignments,
  weeklyPlans,
  holidayLearningPlanItems,
  learnerPacingPlans,
  pacingApplicationReceipts,
  planningAssistantSessions,
  learners,
  learnerAccessGrants,
  learnerTeachers,
  parentNotifications,
  runPrincipalScoped,
  publishCurriculumVersion,
  endCurriculumAssignments,
  classroomTimezone,
  todayInTimezone,
  loadCurriculumTree,
  settleCurriculumRevision,
  type CurriculumDraftRevision,
  type PublicationAuthorityLevel,
  type RawCurriculumUnit,
  type SettledCurriculumRevision,
} from "@aivo/db";
import { resolveEnterpriseFlags } from "@aivo/feature-flags";
import { isFamilyTenantFlagEnabled, isParentHomeschoolCurriculumEnabled } from "../lib/tenant-flags.js";
import { authenticateRequest, isUuid, verifyLearnerAccess } from "../auth.js";
import { listTeacherLearnerIds, resolveTeacherLink } from "../lib/policy.js";
import { CURRICULUM_HUB_READ, sendLearnerReadDenied } from "../lib/learner-read-access.js";
import { emitFamilyAudit } from "../lib/audit.js";
import {
  CURRICULUM_MAX_BYTES,
  CURRICULUM_ACCEPTED_FORMATS_MESSAGE,
  scanForMalware,
  sha256Of,
  storeCurriculumDocument,
  readCurriculumDocument,
  deleteCurriculumDocument,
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
import {
  initialPacingRecord,
  pacingFromProvenance,
  recordPacing,
  requestUnitPacing,
  type PacingRecord,
} from "../lib/unit-pacing.js";
import { validateVersionStandards } from "../lib/standards-validation.js";
import {
  diffContent,
  loadSourceDocument,
  normalizeMetaBody,
  normalizeUnitsBody,
  optionalContentColumns,
  parseExpectedRevision,
  projectDetailUnits,
  readSourceAnchor,
  resolveSourceExcerpt,
  sourceInfoFromDocument,
  type DetailUnit,
  type NormalizedUnit,
  type VersionMetaField,
} from "../lib/curriculum-authoring.js";
import { sendCurriculumUpdateEmail } from "../lib/curriculum-notify.js";
import {
  archiveCurriculumVersionSchema,
  deleteCurriculumDocumentSchema,
  downloadCurriculumDocumentSchema,
  getCurriculumObjectiveSourceSchema,
  getCurriculumVersionSchema,
  listAssignableCurriculumLearnersSchema,
  teacherWillTeachSchema,
  listCurriculumDocumentsSchema,
  listCurriculumVersionsSchema,
  parseCurriculumDocumentSchema,
  publishCurriculumVersionSchema,
  saveCurriculumVersionContentSchema,
  saveCurriculumVersionUnitsSchema,
  updateCurriculumVersionMetaSchema,
  uploadCurriculumDocumentSchema,
  validateCurriculumStandardsSchema,
} from "./schemas.js";
import { familyRouteLog } from "../lib/route-log.js";

const CURRICULUM_SVC_URL = process.env.CURRICULUM_SVC_URL || "http://localhost:3013";
const INTERNAL_SERVICE_TOKEN = internalSenderSecret("INTERNAL_SERVICE_TOKEN");

export const EDITABLE_STATUSES = ["DRAFT", "PARSING", "NEEDS_REVIEW", "APPROVED"] as const;
const PUBLISHABLE_STATUSES = ["NEEDS_REVIEW", "APPROVED"] as const;
const PARENT_HOMESCHOOL_PRECEDENCE = -1;
// Request adding "parent" to the shared PublicationAuthorityLevel union.
const PARENT_HOMESCHOOL_AUTHORITY_LEVEL = "parent" as PublicationAuthorityLevel;

export interface CurriculumWorkspaceAuthor {
  kind: "teacher" | "parent_homeschool";
  userId: string;
  tenantId: string | null;
  role: string;
  name?: string;
  email?: string;
}
/**
 * D13: version statuses a never-published draft can be in. A document whose
 * versions are all in these statuses, with no publishedAt, may be deleted.
 */
const DELETABLE_DRAFT_STATUSES: readonly string[] = [...EDITABLE_STATUSES, "REJECTED", "ARCHIVED"];

/**
 * D13: what still points at a document or its draft versions, named by
 * table. A non-empty answer refuses the delete: these rows belong to other
 * workflows (or are evidence) and are never removed or rewritten here.
 */
async function draftReferences(tx: any, documentId: string, versionIds: string[]): Promise<string[]> {
  const found: string[] = [];
  const any = async (label: string, q: Promise<unknown[]>) => {
    if ((await q).length > 0) found.push(label);
  };
  await any(
    "weekly_plans",
    tx
      .select({ id: weeklyPlans.id })
      .from(weeklyPlans)
      .where(
        versionIds.length > 0
          ? or(eq(weeklyPlans.documentId, documentId), inArray(weeklyPlans.curriculumVersionId, versionIds))
          : eq(weeklyPlans.documentId, documentId),
      )
      .limit(1),
  );
  await any(
    "curriculum_requests",
    tx
      .select({ id: curriculumRequests.id })
      .from(curriculumRequests)
      .where(
        versionIds.length > 0
          ? or(eq(curriculumRequests.linkedDocumentId, documentId), inArray(curriculumRequests.linkedVersionId, versionIds))
          : eq(curriculumRequests.linkedDocumentId, documentId),
      )
      .limit(1),
  );
  if (versionIds.length > 0) {
    await any(
      "curriculum_assignments",
      tx.select({ id: curriculumAssignments.id }).from(curriculumAssignments).where(inArray(curriculumAssignments.curriculumVersionId, versionIds)).limit(1),
    );
    await any(
      "external_content_alignments",
      tx
        .select({ id: externalContentAlignments.id })
        .from(externalContentAlignments)
        .where(
          or(
            inArray(externalContentAlignments.curriculumVersionId, versionIds),
            inArray(
              externalContentAlignments.unitId,
              tx.select({ id: curriculumVersionUnits.id }).from(curriculumVersionUnits).where(inArray(curriculumVersionUnits.versionId, versionIds)),
            ),
          ),
        )
        .limit(1),
    );
    await any(
      "curriculum_source_sync_runs",
      tx.select({ id: curriculumSourceSyncRuns.id }).from(curriculumSourceSyncRuns).where(inArray(curriculumSourceSyncRuns.draftVersionId, versionIds)).limit(1),
    );
    await any(
      "curriculum_source_diffs",
      tx
        .select({ id: curriculumSourceDiffs.id })
        .from(curriculumSourceDiffs)
        .where(or(inArray(curriculumSourceDiffs.previousVersionId, versionIds), inArray(curriculumSourceDiffs.candidateVersionId, versionIds)))
        .limit(1),
    );
    // Soft references (no foreign key): a deleted draft would leave these
    // rows naming a version that no longer exists, so they refuse too.
    await any(
      "learner_pacing_plans",
      tx.select({ id: learnerPacingPlans.id }).from(learnerPacingPlans).where(inArray(learnerPacingPlans.curriculumVersionId, versionIds)).limit(1),
    );
    await any(
      "pacing_application_receipts",
      tx
        .select({ id: pacingApplicationReceipts.id })
        .from(pacingApplicationReceipts)
        .where(inArray(pacingApplicationReceipts.curriculumVersionId, versionIds))
        .limit(1),
    );
    await any(
      "holiday_learning_plan_items",
      tx
        .select({ id: holidayLearningPlanItems.id })
        .from(holidayLearningPlanItems)
        .where(inArray(holidayLearningPlanItems.curriculumVersionId, versionIds))
        .limit(1),
    );
    // A version of another document that names one of these drafts as the
    // version it supersedes.
    await any(
      "curriculum_versions",
      tx
        .select({ id: curriculumVersions.id })
        .from(curriculumVersions)
        .where(
          and(
            inArray(curriculumVersions.supersedesVersionId, versionIds),
            sql`${curriculumVersions.documentId} IS DISTINCT FROM ${documentId}`,
          ),
        )
        .limit(1),
    );
  }
  // A teacher-syllabus planning-assistant session records the document and
  // the draft it is working on (no foreign key on either column).
  await any(
    "planning_assistant_sessions",
    tx
      .select({ id: planningAssistantSessions.id })
      .from(planningAssistantSessions)
      .where(
        versionIds.length > 0
          ? or(eq(planningAssistantSessions.curriculumDocumentId, documentId), inArray(planningAssistantSessions.curriculumVersionId, versionIds))
          : eq(planningAssistantSessions.curriculumDocumentId, documentId),
      )
      .limit(1),
  );
  // Not checked: learning, tutoring and homework sessions and assessments
  // record curriculum_version_id too, but only the version the resolver
  // served, and the resolver serves PUBLISHED versions only; a document with
  // one is refused above (document_has_published_version).
  return found;
}

/** D13: the strict audit write inside the delete transaction failed. */
class DocumentDeleteAuditError extends Error {
  constructor(cause: unknown) {
    super(`curriculum document delete audit failed: ${(cause as Error)?.message ?? String(cause)}`);
    this.name = "DocumentDeleteAuditError";
  }
}

async function findOrCreateCurriculumSource(db: any, author: CurriculumWorkspaceAuthor): Promise<string> {
  const tenantId = isUuid(author.tenantId) ? author.tenantId : null;
  const authorityType = author.kind === "teacher" ? "classroom_teacher" : "parent_homeschool";
  const sourceType = author.kind === "teacher" ? "teacher_upload" : "authored";
  const authorityName = author.name || author.email || (author.kind === "teacher" ? "Teacher" : "Parent");
  const rows = await db
    .select({ id: curriculumSources.id, tenantId: curriculumSources.tenantId })
    .from(curriculumSources)
    .where(
      and(
        eq(curriculumSources.authorityType, authorityType),
        eq(curriculumSources.authorityRef, author.userId),
      ),
    );
  const match = rows.find((r: any) => (r.tenantId ?? null) === tenantId);
  if (match) return match.id;
  const [row] = await db
    .insert(curriculumSources)
    .values({
      tenantId,
      authorityType,
      authorityName,
      authorityRef: author.userId,
      sourceType,
      verificationStatus: "unverified",
      createdBy: author.userId,
    })
    .returning({ id: curriculumSources.id });
  return row.id;
}

/** The source authority must match the authenticated curriculum author. */
export async function loadOwnVersion(
  db: any,
  versionId: string,
  author: string | CurriculumWorkspaceAuthor,
) {
  const [version] = await db
    .select()
    .from(curriculumVersions)
    .where(eq(curriculumVersions.id, versionId));
  if (!version) return { version: null, owned: false };
  const [source] = await db
    .select({
      authorityRef: curriculumSources.authorityRef,
      authorityType: curriculumSources.authorityType,
      tenantId: curriculumSources.tenantId,
    })
    .from(curriculumSources)
    .where(eq(curriculumSources.id, version.sourceId));
  const authorTenantId = typeof author === "string" ? null : isUuid(author.tenantId) ? author.tenantId : null;
  const owned =
    typeof author === "string"
      ? source?.authorityType === "classroom_teacher" && source?.authorityRef === author
      : source?.authorityType ===
        (author.kind === "teacher" ? "classroom_teacher" : "parent_homeschool") &&
        source?.authorityRef === author.userId &&
        (version.tenantId ?? null) === authorTenantId &&
        (source?.tenantId ?? null) === authorTenantId;
  return { version, owned };
}

type ParentCurriculumContext = {
  claims: { sub: string; tenantId: string; role: string; name?: string; email?: string };
  author: CurriculumWorkspaceAuthor;
  learner: { id: string; tenantId: string; schoolingMode: string | null; schoolId: string | null };
};

async function authorizeParentCurriculumLearner(
  db: any,
  request: any,
  reply: any,
  learnerId: string,
): Promise<ParentCurriculumContext | null> {
  const claims = await authenticateRequest(request, reply);
  if (!claims) return null;
  if (!(await isParentHomeschoolCurriculumEnabled(db, claims.tenantId))) {
    reply.code(404).send({ error: { code: "learner_not_found" } });
    return null;
  }
  if (claims.role !== "PARENT") {
    reply.code(403).send({ error: "Parent role required" });
    return null;
  }
  if (!isUuid(learnerId)) {
    reply.code(400).send({ error: "Invalid learner id" });
    return null;
  }

  const access = await verifyLearnerAccess(db, claims, learnerId, CURRICULUM_HUB_READ);
  if (!access.allow || access.via !== "owner") {
    reply.code(403).send({ error: "Access denied" });
    return null;
  }

  const [learner] = (await runPrincipalScoped(db, claims, (tx: any) =>
    tx
      .select({
        id: learners.id,
        tenantId: learners.tenantId,
        schoolingMode: learners.schoolingMode,
        schoolId: learners.schoolId,
      })
      .from(learners)
      .where(and(eq(learners.id, learnerId), eq(learners.tenantId, claims.tenantId)))
      .limit(1),
  )) as any[];
  if (!learner) {
    reply.code(404).send({ error: "Learner not found" });
    return null;
  }

  const [enrollment] = (await runPrincipalScoped(db, claims, (tx: any) =>
    tx
      .select({ id: classroomEnrollments.id })
      .from(classroomEnrollments)
      .innerJoin(classrooms, eq(classrooms.id, classroomEnrollments.classroomId))
      .where(
        and(
          eq(classroomEnrollments.learnerId, learnerId),
          isNull(classroomEnrollments.removedAt),
          eq(classrooms.tenantId, learner.tenantId),
        ),
      )
      .limit(1),
  )) as any[];
  if (
    learner.schoolId ||
    learner.schoolingMode === "in_school" ||
    learner.schoolingMode === "hybrid" ||
    enrollment
  ) {
    reply.code(409).send({ error: "school_enrolled" });
    return null;
  }

  const teacherIds = await runPrincipalScoped(db, claims, async (tx: any) => {
    const legacy = await tx
      .select({ userId: learnerTeachers.teacherUserId })
      .from(learnerTeachers)
      .where(eq(learnerTeachers.learnerId, learnerId));
    const grants = await tx
      .select({ userId: learnerAccessGrants.userId })
      .from(learnerAccessGrants)
      .where(eq(learnerAccessGrants.learnerId, learnerId));
    return [...new Set([...legacy, ...grants].map((row: any) => String(row.userId)).filter(Boolean))];
  });
  try {
    for (const teacherId of teacherIds) {
      const teacher = await resolveTeacherLink(
        db,
        { sub: teacherId, tenantId: String(learner.tenantId) },
        learnerId,
      );
      if (teacher.allow) {
        reply.code(409).send({ error: "school_enrolled" });
        return null;
      }
    }
  } catch {
    reply.code(503).send({ error: "Learner eligibility could not be verified" });
    return null;
  }

  return {
    claims,
    author: {
      kind: "parent_homeschool",
      userId: claims.sub,
      tenantId: String(learner.tenantId),
      role: claims.role,
      name: claims.name,
      email: claims.email,
    },
    learner: {
      id: String(learner.id),
      tenantId: String(learner.tenantId),
      schoolingMode: learner.schoolingMode ?? null,
      schoolId: learner.schoolId ?? null,
    },
  };
}

async function loadOwnDocument(
  db: any,
  documentId: string,
  author: CurriculumWorkspaceAuthor,
): Promise<{ document: any | null; owned: boolean }> {
  const [document] = await db
    .select()
    .from(curriculumDocuments)
    .where(eq(curriculumDocuments.id, documentId));
  if (!document) return { document: null, owned: false };
  const [source] = await db
    .select({
      authorityRef: curriculumSources.authorityRef,
      authorityType: curriculumSources.authorityType,
      tenantId: curriculumSources.tenantId,
    })
    .from(curriculumSources)
    .where(eq(curriculumSources.id, document.sourceId));
  const expectedAuthority = author.kind === "teacher" ? "classroom_teacher" : "parent_homeschool";
  const tenantId = isUuid(author.tenantId) ? author.tenantId : null;
  return {
    document,
    owned:
      document.uploadedBy === author.userId &&
      (document.tenantId ?? null) === tenantId &&
      source?.authorityType === expectedAuthority &&
      source?.authorityRef === author.userId &&
      (source?.tenantId ?? null) === tenantId,
  };
}

async function uploadCurriculumDocumentForAuthor(
  db: any,
  request: any,
  reply: any,
  author: CurriculumWorkspaceAuthor,
  learnerId: string | null,
  body: Record<string, any>,
) {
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
    return reply.code(422).send({
      error:
        validation.code === "unsupported_type"
          ? CURRICULUM_ACCEPTED_FORMATS_MESSAGE
          : `File rejected: ${validation.code}`,
      code: validation.code,
    });
  }

  let linkedRequest: any = null;
  if (body.curriculumRequestId) {
    if (author.kind !== "teacher") {
      return reply.code(400).send({ error: "curriculumRequestId is not supported for parent uploads" });
    }
    if (!isUuid(body.curriculumRequestId)) {
      return reply.code(400).send({ error: "Invalid curriculumRequestId" });
    }
    const [reqRow] = await db
      .select()
      .from(curriculumRequests)
      .where(eq(curriculumRequests.id, body.curriculumRequestId));
    if (!reqRow || reqRow.teacherUserId !== author.userId) {
      return reply.code(403).send({ error: "Not your curriculum request" });
    }
    linkedRequest = reqRow;
  }

  const tenantId = isUuid(author.tenantId) ? author.tenantId : null;
  const sha256 = sha256Of(buffer);
  const scanVerdict = await scanForMalware(buffer);
  if (scanVerdict === "infected") {
    return reply
      .code(422)
      .send({ error: "The file failed the malware scan and was rejected.", code: "av_infected" });
  }
  const sourceId = await findOrCreateCurriculumSource(db, author);
  const stored = await storeCurriculumDocument(
    tenantId ?? "consumer",
    author.userId,
    filename,
    buffer,
    contentType,
  );
  const [doc] = await db
    .insert(curriculumDocuments)
    .values({
      sourceId,
      tenantId,
      storageKey: stored.key,
      originalFileName: filename,
      mimeType: contentType,
      byteSize: buffer.length,
      sha256,
      uploadedBy: author.userId,
      malwareScanStatus: scanVerdict,
    })
    .returning();
  const { jobId, deduped } = await enqueueParseJob(db, {
    documentId: doc.id,
    tenantId: doc.tenantId,
    sha256,
    requestedBy: author.userId,
  });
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
    learnerId: linkedRequest?.learnerId ?? learnerId ?? "",
    resourceId: doc.id,
    details: { filename, bytes: buffer.length, sha256, scanVerdict, jobId },
    actor: { userId: author.userId, role: author.role },
  });
  kickParseQueue(db, familyRouteLog.logger);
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
}

async function requeueCurriculumParseForAuthor(
  db: any,
  request: any,
  reply: any,
  author: CurriculumWorkspaceAuthor,
  learnerId: string | null,
  documentId: string,
) {
  if (!isUuid(documentId)) return reply.code(400).send({ error: "Invalid document id" });
  const { document: doc, owned } = await loadOwnDocument(db, documentId, author);
  if (!doc || !owned) return reply.code(404).send({ error: "Document not found" });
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
    learnerId: learnerId ?? "",
    resourceId: doc.id,
    details: { jobId: job.id, previousStatus: job.status },
    actor: { userId: author.userId, role: author.role },
  });
  kickParseQueue(db, familyRouteLog.logger);
  return { queued: true, jobId: job.id };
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

async function versionDetail(db: any, versionId: string): Promise<DetailUnit[]> {
  return projectDetailUnits(await loadCurriculumTree(db, versionId));
}

function isEditable(status: unknown): boolean {
  return (EDITABLE_STATUSES as readonly string[]).includes(String(status));
}

/**
 * SG05: the revision the stored content is at, with that content.
 *
 * A draft is settled under its row lock: a missing hash is recorded and
 * content an untracked writer changed advances the revision, so the number
 * returned always describes exactly the tree returned with it. A frozen
 * (published and later) version is only read — its recorded hash is the
 * publication receipt and is never rewritten.
 */
async function readRevision(
  db: any,
  version: any,
): Promise<{ version: any; settled: SettledCurriculumRevision }> {
  if (!isEditable(version.status)) {
    return { version, settled: await settleCurriculumRevision(db, version, { bump: false, frozen: true }) };
  }
  return db.transaction(async (tx: any) => {
    const [locked] = await tx
      .select()
      .from(curriculumVersions)
      .where(eq(curriculumVersions.id, version.id))
      .for("update");
    if (!locked) {
      return { version, settled: await settleCurriculumRevision(tx, version, { bump: false, frozen: true }) };
    }
    const settled = await settleCurriculumRevision(tx, locked, { bump: false, frozen: !isEditable(locked.status) });
    const [fresh] = await tx.select().from(curriculumVersions).where(eq(curriculumVersions.id, version.id));
    return { version: fresh ?? locked, settled };
  });
}

type ContentRequest = { meta?: Partial<Record<VersionMetaField, string | null>>; units?: NormalizedUnit[] };

/** Contract §1 `RevisionConflict` (HTTP 409): the stored content and how the request differs from it. */
function revisionConflictBody(version: any, settled: SettledCurriculumRevision, mine: ContentRequest, error?: string) {
  const units = projectDetailUnits(settled.tree);
  return {
    error: error ?? "This draft changed since you loaded it. Review the current content before saving again.",
    code: "revision_conflict" as const,
    currentRevision: settled.revision,
    validatedRevision: settled.validatedRevision,
    diff: diffContent(mine, version, units),
    version,
    units,
  };
}

type DraftWrite<T> =
  | { kind: "not_found" }
  | { kind: "immutable"; status: string }
  | { kind: "conflict"; body: ReturnType<typeof revisionConflictBody> }
  | { kind: "saved"; value: T; version: any; revision: CurriculumDraftRevision; units: DetailUnit[] };

/**
 * One revision-aware draft save: lock the version row, compare-and-set on
 * `expected` (null = legacy caller, last write wins but the revision still
 * advances), apply the change, then record the new revision — all in one
 * transaction, so a failed save changes nothing and two saves never
 * interleave.
 */
async function writeDraft<T>(
  db: any,
  versionId: string,
  expected: number | null,
  mine: ContentRequest,
  apply: (tx: any, locked: any, storedTree: RawCurriculumUnit[]) => Promise<T>,
): Promise<DraftWrite<T>> {
  return db.transaction(async (tx: any): Promise<DraftWrite<T>> => {
    const [locked] = await tx
      .select()
      .from(curriculumVersions)
      .where(eq(curriculumVersions.id, versionId))
      .for("update");
    if (!locked) return { kind: "not_found" };
    if (!isEditable(locked.status)) return { kind: "immutable", status: locked.status };
    const settled = await settleCurriculumRevision(tx, locked, { bump: false });
    if (expected !== null && expected !== settled.revision.number) {
      const [current] = await tx.select().from(curriculumVersions).where(eq(curriculumVersions.id, versionId));
      return { kind: "conflict", body: revisionConflictBody(current ?? locked, settled, mine) };
    }
    const value = await apply(tx, locked, settled.tree);
    const [after] = await tx.select().from(curriculumVersions).where(eq(curriculumVersions.id, versionId));
    const saved = await settleCurriculumRevision(tx, after, { bump: true });
    const [fresh] = await tx.select().from(curriculumVersions).where(eq(curriculumVersions.id, versionId));
    return { kind: "saved", value, version: fresh, revision: saved.revision, units: projectDetailUnits(saved.tree) };
  });
}

function sameLines(a: unknown, b: string[]): boolean {
  const stored = Array.isArray(a) ? a.map((x) => (typeof x === "string" ? x : String((x as any)?.text ?? ""))) : [];
  return stored.length === b.length && stored.every((line, i) => line.trim() === b[i]);
}

/**
 * Save the unit / objective / standard tree (inside the caller's
 * transaction). Units and objectives the request names by a stored id are
 * UPDATED in place — their ids stay stable across saves, and columns this
 * route does not author (the objective's source anchor, parser metadata)
 * survive. Rows without a stored id are inserted; stored rows the request
 * no longer contains are deleted.
 *
 * Unchanged rules: a teacher's mapping decision follows its objective only
 * while the text is the same (BX06), every other objective goes back to
 * 'unmapped' for the publish-time mapping run, and every standard code is
 * re-created `pending` — no verdict is carried over a save.
 */
async function saveUnitTree(
  tx: any,
  versionId: string,
  units: NormalizedUnit[],
  storedTree: RawCurriculumUnit[],
): Promise<{ carried: number; droppedObjectiveIds: string[]; standardsReopened: number }> {
  const storedUnits = new Map(storedTree.map((u) => [String(u.id), u] as const));
  const storedObjectives = new Map(storedTree.flatMap((u) => u.objectives.map((o) => [String(o.id), o] as const)));
  const priorObjectives = storedObjectives.size
    ? await tx
        .select()
        .from(curriculumUnitObjectives)
        .where(inArray(curriculumUnitObjectives.id, [...storedObjectives.keys()]))
    : [];
  const carrier = teacherDecisionCarrier(priorObjectives);
  // BX06: a unit-level code (the parser could not place it on one
  // objective) stays unit-level through a save of the same objective text —
  // the editor round-trips plain codes only.
  const priorUnitLevel = new Set<string>();
  let standardsReopened = 0;
  for (const o of storedObjectives.values()) {
    for (const ps of o.standards) {
      if (ps.validation_status !== "pending") standardsReopened++;
      if ((ps.validation_evidence as any)?.attribution !== "unit") continue;
      priorUnitLevel.add(unitLevelKey(String(o.objective_text ?? ""), String(ps.standard_code)));
    }
  }
  const optional = await optionalContentColumns(tx);
  if (storedObjectives.size > 0) {
    await tx
      .delete(curriculumObjectiveStandards)
      .where(inArray(curriculumObjectiveStandards.objectiveId, [...storedObjectives.keys()]));
  }

  const keptUnits = new Set<string>();
  const keptObjectives = new Set<string>();
  let carried = 0;
  for (let order = 0; order < units.length; order++) {
    const unit = units[order]!;
    const values = {
      termNumber: unit.termNumber,
      orderIndex: order,
      title: unit.title,
      durationWeeks: unit.durationWeeks,
      topics: unit.topics,
      vocabulary: unit.vocabulary,
      pacingStart: unit.pacingStart,
      pacingEnd: unit.pacingEnd,
      confidence: unit.confidence,
    };
    let unitId: string;
    const storedUnit = unit.id && !keptUnits.has(unit.id) ? storedUnits.get(unit.id) : undefined;
    if (storedUnit) {
      unitId = String(storedUnit.id);
      await tx.update(curriculumVersionUnits).set(values).where(eq(curriculumVersionUnits.id, unitId));
    } else {
      const [row] = await tx
        .insert(curriculumVersionUnits)
        .values({ versionId, ...values })
        .returning({ id: curriculumVersionUnits.id });
      unitId = row.id;
    }
    keptUnits.add(unitId);
    // The source's own term label / stated dates / constraint lines are
    // written only when the request carries them, the column exists
    // (migration 0403) and the value actually changes.
    if ("termLabel" in unit && optional.has("curriculum_version_units.term_label") && (storedUnit?.term_label ?? null) !== unit.termLabel) {
      await tx.execute(sql`UPDATE curriculum_version_units SET term_label = ${unit.termLabel ?? null} WHERE id = ${unitId}`);
    }
    if ("startDate" in unit && optional.has("curriculum_version_units.source_start_date") && (storedUnit?.source_start_date ?? null) !== unit.startDate) {
      await tx.execute(sql`UPDATE curriculum_version_units SET source_start_date = ${unit.startDate ?? null}::date WHERE id = ${unitId}`);
    }
    if ("endDate" in unit && optional.has("curriculum_version_units.source_end_date") && (storedUnit?.source_end_date ?? null) !== unit.endDate) {
      await tx.execute(sql`UPDATE curriculum_version_units SET source_end_date = ${unit.endDate ?? null}::date WHERE id = ${unitId}`);
    }
    if (
      unit.teacherConstraints &&
      optional.has("curriculum_version_units.teacher_constraints") &&
      !sameLines(storedUnit?.teacher_constraints, unit.teacherConstraints)
    ) {
      await tx.execute(
        sql`UPDATE curriculum_version_units SET teacher_constraints = ${JSON.stringify(unit.teacherConstraints)}::jsonb WHERE id = ${unitId}`,
      );
    }

    for (const obj of unit.objectives) {
      const decision = carrier.take(obj.id, obj.text);
      if (decision) carried++;
      const objectiveValues = {
        unitId,
        orderIndex: obj.orderIndex,
        objectiveText: obj.text,
        requirement: obj.requirement,
        cognitiveLevel: obj.cognitiveLevel,
        ...(decision ?? {
          skillRefs: [],
          mappingSource: null,
          mappingStatus: "unmapped",
          mappingConfidence: null,
          mappedAt: null,
          mappedBy: null,
        }),
      };
      let objectiveId: string;
      const storedObjective = obj.id && !keptObjectives.has(obj.id) ? storedObjectives.get(obj.id) : undefined;
      if (storedObjective) {
        objectiveId = String(storedObjective.id);
        await tx
          .update(curriculumUnitObjectives)
          .set({ ...objectiveValues, confidence: null })
          .where(eq(curriculumUnitObjectives.id, objectiveId));
      } else {
        const [row] = await tx
          .insert(curriculumUnitObjectives)
          .values(objectiveValues)
          .returning({ id: curriculumUnitObjectives.id });
        objectiveId = row.id;
      }
      keptObjectives.add(objectiveId);
      if (
        obj.teacherConstraints &&
        optional.has("curriculum_unit_objectives.teacher_constraints") &&
        !sameLines(storedObjective?.teacher_constraints, obj.teacherConstraints)
      ) {
        await tx.execute(
          sql`UPDATE curriculum_unit_objectives SET teacher_constraints = ${JSON.stringify(obj.teacherConstraints)}::jsonb WHERE id = ${objectiveId}`,
        );
      }
      for (const c of obj.standards) {
        // A unit-level marker only ever DOWNGRADES a code (proposal-only),
        // so the client may set it; it is also carried from the prior row.
        const unitLevel = c.unitLevel || priorUnitLevel.has(unitLevelKey(obj.text, c.code));
        await tx.insert(curriculumObjectiveStandards).values({
          objectiveId,
          standardCode: c.code,
          framework: c.framework,
          // Every edit re-opens validation — codes are never carried over
          // as "valid" without a fresh catalogue check.
          validationStatus: "pending",
          ...(unitLevel ? { validationEvidence: { attribution: "unit" } } : {}),
        });
      }
    }
  }
  const goneObjectives = [...storedObjectives.keys()].filter((id) => !keptObjectives.has(id));
  if (goneObjectives.length > 0) {
    await tx.delete(curriculumUnitObjectives).where(inArray(curriculumUnitObjectives.id, goneObjectives));
  }
  const goneUnits = [...storedUnits.keys()].filter((id) => !keptUnits.has(id));
  if (goneUnits.length > 0) {
    await tx.delete(curriculumVersionUnits).where(inArray(curriculumVersionUnits.id, goneUnits));
  }
  return { carried, droppedObjectiveIds: carrier.dropped(), standardsReopened };
}

/**
 * Pure cross-tenant rule for a teacher-learner publish target after
 * `resolveTeacherLink` has already confirmed a live canonical grant.
 *
 * A parent inviting an independent or school-tenant teacher is cross-tenant BY
 * DESIGN (`collaboration.ts`, `teacher-quizzes.ts`, `assignable-learners`).
 * District/school teachers remain strictly same-tenant even if a relationship
 * row exists.
 */
export function isTeacherLearnerScopeTenantAllowed(
  relationship: string | undefined,
  callerTenantId: string,
  learnerTenantId: string | null | undefined,
): boolean {
  if (relationship === "parent_invited_teacher") return true;
  if (!isUuid(callerTenantId)) return true;
  return learnerTenantId === callerTenantId;
}

/**
 * Live-relationship gate for a set of assignment-target learners; returns
 * bad ids. Audit A01 (C01 fix round 3, F5/F8): the CANONICAL teacher decision
 * (`resolveTeacherLink` — a REVOKED / EXPIRED / SUSPENDED canonical grant
 * tombstones the stale legacy row) instead of "an ACCEPTED learner_teachers
 * row exists". A lookup failure marks the learner unauthorized (fail closed).
 */
export async function unauthorizedLearners(
  db: any,
  teacherId: string,
  tenantId: string,
  learnerIds: string[],
): Promise<string[]> {
  const bad: string[] = [];
  for (const learnerId of learnerIds) {
    let decision: Awaited<ReturnType<typeof resolveTeacherLink>>;
    try {
      decision = await resolveTeacherLink(db, { sub: teacherId, tenantId }, learnerId);
    } catch {
      bad.push(learnerId);
      continue;
    }
    if (!decision.allow) {
      bad.push(learnerId);
      continue;
    }
    const [learner] = await runPrincipalScoped(db, { sub: teacherId, tenantId, role: "TEACHER" }, (tx) =>
      tx.select({ tenantId: learners.tenantId }).from(learners).where(eq(learners.id, learnerId)),
    );
    if (!learner || !isTeacherLearnerScopeTenantAllowed(decision.relationship, tenantId, learner.tenantId)) {
      bad.push(learnerId);
    }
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
    ...mappingAttentionFrom(outUnits),
    units: outUnits,
  };
}

function mappingAttentionFrom(units: Array<{ objectives?: Array<Record<string, any>> }>) {
  const objectiveIds: string[] = [];
  const unverified = new Set<string>();
  for (const unit of units) {
    for (const objective of unit.objectives ?? []) {
      if (objective.mappingStatus === "proposed" && readSkillRefs(objective.skillRefs).length > 0) {
        objectiveIds.push(String(objective.id));
      }
      for (const standard of objective.standards ?? []) {
        if (standard.validationStatus !== "valid" && typeof standard.code === "string" && standard.code.trim()) {
          unverified.add(standard.code.trim());
        }
      }
    }
  }
  return {
    mappingAttention: { needsConfirmation: objectiveIds.length, objectiveIds },
    unverifiedStandards: [...unverified].sort((a, b) => a.localeCompare(b)),
  };
}

const MAPPING_ACTIONS = ["confirm", "replace", "no_match"] as const;
type MappingAction = (typeof MAPPING_ACTIONS)[number];
/** Statuses whose mappings a teacher may still decide (not retired ones). */
const MAPPING_DECIDABLE_STATUSES = [...EDITABLE_STATUSES, "PUBLISHED", "SCHEDULED"] as const;

export async function registerCurriculumWorkspaceRoutes(app: FastifyInstance) {
  const db = (app as any).db;
  registerParentCurriculumWorkspaceRoutes(app, db);

  const requireTeacher = async (request: any, reply: any) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return null;
    if (claims.role !== "TEACHER") {
      reply.code(403).send({ error: "Teacher role required" });
      return null;
    }
    return claims;
  };

  /**
   * The version's own source document row (every column it has), or null.
   * Only a document under the SAME source authority as the version counts —
   * a mislinked document id never exposes another owner's text.
   */
  const ownSourceDocument = async (version: any): Promise<Record<string, unknown> | null> => {
    const doc = await loadSourceDocument(db, version.documentId);
    return doc && String(doc.source_id) === String(version.sourceId) ? doc : null;
  };
  const versionSourceInfo = async (version: any) => sourceInfoFromDocument(await ownSourceDocument(version));

  /**
   * Contract §3 lineage of a version that can no longer be edited: what it
   * replaced, what replaced it, and where it is (or was) assigned. Only
   * versions under the teacher's own source are named, and a scope is named
   * only while the teacher may still see it (their own classroom, a learner
   * with a live relationship) — otherwise `scopeName` is null.
   */
  const versionLineage = async (version: any, assignments: any[], claims: { sub: string; tenantId: string }) => {
    let supersedesVersionId: string | null = null;
    if (version.supersedesVersionId) {
      const [prev] = await db
        .select({ id: curriculumVersions.id })
        .from(curriculumVersions)
        .where(and(eq(curriculumVersions.id, version.supersedesVersionId), eq(curriculumVersions.sourceId, version.sourceId)));
      supersedesVersionId = prev?.id ?? null;
    }
    const successors = await db
      .select({ id: curriculumVersions.id, status: curriculumVersions.status, publishedAt: curriculumVersions.publishedAt })
      .from(curriculumVersions)
      .where(and(eq(curriculumVersions.supersedesVersionId, version.id), eq(curriculumVersions.sourceId, version.sourceId)))
      .orderBy(asc(curriculumVersions.publishedAt));
    // Only a successor that was actually published replaced this version.
    const supersededBy = successors.find((v: any) => v.publishedAt != null && !isEditable(v.status));

    const classroomIds = assignments.filter((a) => a.scopeType === "CLASSROOM" && isUuid(a.scopeId)).map((a) => String(a.scopeId));
    const learnerScopeIds = assignments.filter((a) => a.scopeType === "LEARNER" && isUuid(a.scopeId)).map((a) => String(a.scopeId));
    const names = new Map<string, string>();
    if (classroomIds.length > 0) {
      const rooms = await db
        .select({ id: classrooms.id, name: classrooms.name })
        .from(classrooms)
        .where(and(inArray(classrooms.id, classroomIds), eq(classrooms.teacherId, claims.sub)));
      for (const r of rooms) if (r.name) names.set(`CLASSROOM|${r.id}`, String(r.name));
    }
    if (learnerScopeIds.length > 0) {
      let live: string[] = [];
      try {
        live = await liveLearnerIds(claims);
      } catch {
        live = []; // fail closed: no names without a positive authorization answer
      }
      const visible = learnerScopeIds.filter((id) => live.includes(id));
      if (visible.length > 0) {
        const rows = await db.select({ id: learners.id, name: learners.name }).from(learners).where(inArray(learners.id, visible));
        for (const r of rows) if (r.name) names.set(`LEARNER|${r.id}`, String(r.name));
      }
    }
    const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : typeof v === "string" && v ? v : null);
    return {
      supersedesVersionId,
      supersededByVersionId: supersededBy?.id ?? null,
      publishedAt: iso(version.publishedAt),
      effectiveFrom: version.effectiveFrom ?? null,
      effectiveTo: version.effectiveTo ?? null,
      assignments: assignments.map((a) => ({
        id: a.id,
        scopeType: a.scopeType,
        scopeId: a.scopeId,
        scopeName: names.get(`${a.scopeType}|${a.scopeId}`) ?? null,
        status: a.status,
        effectiveFrom: a.effectiveFrom ?? null,
        effectiveTo: a.effectiveTo ?? null,
      })),
    };
  };

  /** Upload (file or pasted text) → document + queued parse job. */
  app.post(
    "/api/teacher/curriculum/documents",
    { bodyLimit: 30 * 1024 * 1024, schema: uploadCurriculumDocumentSchema },
    async (request, reply) => {
      const claims = await requireTeacher(request, reply);
      if (!claims) return;
      return uploadCurriculumDocumentForAuthor(
        db,
        request,
        reply,
        {
        kind: "teacher",
        userId: claims.sub,
        tenantId: claims.tenantId,
        role: claims.role,
        name: claims.name,
        email: claims.email,
        },
        null,
        (request.body ?? {}) as Record<string, any>,
      );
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

  /**
   * D13: the uploading teacher removes their own document while nothing was
   * ever published from it. A published version is evidence (assignments,
   * run provenance, parent-facing history), so a document with one stays;
   * so does one whose draft is referenced by someone else's workflow (an
   * assignment, a weekly plan, a curriculum request, a classroom alignment,
   * a source sync, or a soft reference: a pacing plan or receipt, a holiday
   * plan item, a superseding version, a planning-assistant session), and one
   * whose parse is running. Otherwise the document, its parse jobs and link
   * intents (FK cascade), its draft versions with their units, objectives
   * and standards (FK cascade) and the audit row commit together; the stored
   * object is removed after the commit. A failed audit write rolls back with
   * 503 audit_unavailable (retry); any other failure rolls back with 500
   * document_delete_failed, so a caller does not retry a permanent error.
   */
  app.delete(
    "/api/teacher/curriculum/documents/:documentId",
    { schema: deleteCurriculumDocumentSchema },
    async (request, reply) => {
      const claims = await requireTeacher(request, reply);
      if (!claims) return;
      const { documentId } = request.params as { documentId: string };
      if (!isUuid(documentId)) {
        return reply.code(400).send({ error: "Invalid document id", code: "invalid_document_id" });
      }
      const callerTenantId = isUuid(claims.tenantId) ? claims.tenantId : null;

      type Outcome =
        | { kind: "deleted"; storageKey: string; versionIds: string[]; tenantId: string | null }
        | { kind: "refused"; status: 404 | 409; body: Record<string, unknown> };
      let outcome: Outcome;
      try {
        outcome = await db.transaction(async (tx: any): Promise<Outcome> => {
          const [doc] = await tx
            .select()
            .from(curriculumDocuments)
            .where(eq(curriculumDocuments.id, documentId))
            .for("update");
          // Ownership AND tenant: the uploader, in the tenant they uploaded under.
          if (!doc || doc.uploadedBy !== claims.sub || (doc.tenantId ?? null) !== callerTenantId) {
            return { kind: "refused", status: 404, body: { error: "Document not found", code: "document_not_found" } };
          }
          const versions = await tx
            .select({ id: curriculumVersions.id, status: curriculumVersions.status, publishedAt: curriculumVersions.publishedAt })
            .from(curriculumVersions)
            .where(eq(curriculumVersions.documentId, documentId))
            .for("update");
          const published = versions.filter(
            (v: any) => v.publishedAt != null || !DELETABLE_DRAFT_STATUSES.includes(v.status),
          );
          if (published.length > 0) {
            return {
              kind: "refused",
              status: 409,
              body: {
                error: "A version was published from this document; its evidence stays.",
                code: "document_has_published_version",
                versionIds: published.map((v: any) => String(v.id)),
              },
            };
          }
          const versionIds: string[] = versions.map((v: any) => String(v.id));
          const jobs = await tx
            .select({ id: curriculumParseJobs.id, status: curriculumParseJobs.status, leaseExpiresAt: curriculumParseJobs.leaseExpiresAt })
            .from(curriculumParseJobs)
            .where(eq(curriculumParseJobs.documentId, documentId))
            .for("update");
          const now = Date.now();
          if (
            jobs.some(
              (j: any) => j.status === "running" && j.leaseExpiresAt != null && new Date(j.leaseExpiresAt).getTime() > now,
            )
          ) {
            return {
              kind: "refused",
              status: 409,
              body: { error: "This document is being parsed; try again when the parse finishes.", code: "document_parse_in_progress" },
            };
          }
          const references = await draftReferences(tx, documentId, versionIds);
          if (references.length > 0) {
            return {
              kind: "refused",
              status: 409,
              body: {
                error: "A draft from this document is still referenced; remove those references first.",
                code: "document_in_use",
                references,
              },
            };
          }
          if (versionIds.length > 0) {
            await tx.delete(curriculumVersions).where(inArray(curriculumVersions.id, versionIds));
          }
          await tx.delete(curriculumDocuments).where(eq(curriculumDocuments.id, documentId));
          // Strict: the delete commits only with its audit row. Only this
          // failure is a 503 (retryable); anything else is a 500.
          try {
            await emitFamilyAudit({
              db: tx,
              request,
              eventType: "CURRICULUM_DOCUMENT_DELETED",
              tenantId: doc.tenantId ?? null,
              learnerId: "",
              resourceId: documentId,
              details: {
                fileName: doc.originalFileName,
                sha256: doc.sha256,
                byteSize: doc.byteSize,
                deletedVersionIds: versionIds,
                deletedParseJobIds: jobs.map((j: any) => String(j.id)),
              },
              actor: { userId: claims.sub, role: claims.role },
              strict: true,
            });
          } catch (auditErr) {
            throw new DocumentDeleteAuditError(auditErr);
          }
          return { kind: "deleted", storageKey: String(doc.storageKey), versionIds, tenantId: doc.tenantId ?? null };
        });
      } catch (err) {
        const auditFailed = err instanceof DocumentDeleteAuditError;
        familyRouteLog.logger.error(
          { err: (err as Error).message, documentId, auditFailed },
          "curriculum document delete rolled back",
        );
        if (auditFailed) {
          return reply
            .code(503)
            .send({ error: "The document was not deleted; try again.", code: "audit_unavailable" });
        }
        // A permanent failure: a retry would fail the same way.
        return reply
          .code(500)
          .send({ error: "The document was not deleted.", code: "document_delete_failed" });
      }
      if (outcome.kind === "refused") return reply.code(outcome.status).send(outcome.body);

      // After the commit: the rows are the authority. A store failure leaves
      // an unreferenced object, logged for cleanup, never a dangling row.
      const storedObjectRemoved = await deleteCurriculumDocument(outcome.storageKey);
      if (!storedObjectRemoved) {
        familyRouteLog.logger.warn(
          { documentId, tenantId: outcome.tenantId },
          "curriculum document rows deleted but the stored object was not removed",
        );
      }
      return { deleted: true, documentId, deletedVersionIds: outcome.versionIds, storedObjectRemoved };
    },
  );

  /** Retry a failed/dead-letter parse (replay = flip back to pending). */
  app.post("/api/teacher/curriculum/documents/:documentId/parse", { schema: parseCurriculumDocumentSchema }, async (request, reply) => {
    const claims = await requireTeacher(request, reply);
    if (!claims) return;
    const { documentId } = request.params as { documentId: string };
    const author: CurriculumWorkspaceAuthor = {
      kind: "teacher",
      userId: claims.sub,
      tenantId: claims.tenantId,
      role: claims.role,
      name: claims.name,
      email: claims.email,
    };
    return requeueCurriculumParseForAuthor(db, request, reply, author, null, documentId);
  });

  /**
   * Teacher's versions (drafts + published), newest first.
   *
   * D13 (owner accepted the recommended default on 2026-11-15): without a
   * `status` filter the list leaves out ARCHIVED versions, so archived
   * fixture and superseded versions stop filling the 100-row list. An
   * explicit `status=ARCHIVED` still lists them.
   */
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
    else filters.push(ne(curriculumVersions.status, "ARCHIVED"));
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

  /**
   * Full draft/version detail for the review editor. SG05: `revision` names
   * exactly the content returned. Contract §2/§3: `source` (what was read of
   * the upload), per-objective anchor / catalogue / skill-match status, and
   * for a version that can no longer be edited `readOnly` + `lineage`.
   */
  app.get("/api/teacher/curriculum/versions/:versionId", { schema: getCurriculumVersionSchema }, async (request, reply) => {
    const claims = await requireTeacher(request, reply);
    if (!claims) return;
    const { versionId } = request.params as { versionId: string };
    if (!isUuid(versionId)) return reply.code(400).send({ error: "Invalid version id" });
    const { version: found, owned } = await loadOwnVersion(db, versionId, claims.sub);
    if (!found || !owned) return reply.code(404).send({ error: "Version not found" });
    const { version, settled } = await readRevision(db, found);
    const units = projectDetailUnits(settled.tree);
    const assignments = await db
      .select()
      .from(curriculumAssignments)
      .where(eq(curriculumAssignments.curriculumVersionId, versionId));
    const mappingSummary = summarizeMappings(
      units.flatMap((u: any) =>
        u.objectives.map((o: any) => ({ id: o.id, mappingStatus: o.mappingStatus, mappingSource: o.mappingSource })),
      ),
    );
    const readOnly = !isEditable(version.status);
    return {
      version,
      units,
      assignments,
      // BX06 contract E / F: parser path + pacing state for the teacher UI.
      parseMode: version.parseMode ?? null,
      llmSkippedReason: (version.provenance as any)?.llmSkippedReason ?? null,
      pacing: pacingFromProvenance(version.provenance),
      mappingSummary,
      ...mappingAttentionFrom(units),
      revision: settled.revision,
      validatedRevision: settled.validatedRevision,
      source: await versionSourceInfo(version),
      readOnly,
      ...(readOnly ? { lineage: await versionLineage(version, assignments, claims) } : {}),
    };
  });

  /**
   * Contract §3: the passage of the uploaded source an objective came from.
   * Plain text only (≤ 2000 chars) — untrusted document content that every
   * client renders inert, never as markup and never as instructions. An
   * objective with no stored anchor has no excerpt: 404 `no_source_anchor`
   * (the text is never located by guessing).
   */
  app.get(
    "/api/teacher/curriculum/versions/:versionId/objectives/:objectiveId/source",
    { schema: getCurriculumObjectiveSourceSchema },
    async (request, reply) => {
      const claims = await requireTeacher(request, reply);
      if (!claims) return;
      const { versionId, objectiveId } = request.params as { versionId: string; objectiveId: string };
      if (!isUuid(versionId)) return reply.code(400).send({ error: "Invalid version id" });
      if (!isUuid(objectiveId)) return reply.code(400).send({ error: "Invalid objective id" });
      const { version, owned } = await loadOwnVersion(db, versionId, claims.sub);
      if (!version || !owned) return reply.code(404).send({ error: "Version not found" });
      // The objective must belong to THIS version (never another owner's).
      const res = await db.execute(sql`
        SELECT to_jsonb(o) AS row
        FROM curriculum_unit_objectives o
        JOIN curriculum_version_units u ON u.id = o.unit_id
        WHERE o.id = ${objectiveId} AND u.version_id = ${versionId}`);
      const first = ((Array.isArray(res) ? res : (res?.rows ?? []))[0] as { row?: unknown } | undefined)?.row;
      const objective = (typeof first === "string" ? JSON.parse(first) : first) as Record<string, unknown> | undefined;
      if (!objective) return reply.code(404).send({ error: "Objective not found" });
      const anchor = readSourceAnchor(objective.source_anchor);
      if (!anchor) {
        return reply
          .code(404)
          .send({ error: "This objective is not linked to a place in the source document.", code: "no_source_anchor" });
      }
      const document = await ownSourceDocument(version);
      const source = sourceInfoFromDocument(document);
      const excerpt = resolveSourceExcerpt(
        objective.source_anchor,
        String(objective.objective_text ?? ""),
        document?.extracted_text,
        (version.provenance as Record<string, unknown> | null)?.inputHash,
      );
      if (!excerpt) {
        return reply.code(404).send({
          error: "The source text for this objective could not be read.",
          code: "source_text_unavailable",
          anchor,
          source,
        });
      }
      return { anchor, excerpt, source };
    },
  );

  const immutableReply = (reply: any, status: string) =>
    reply.code(409).send({ error: `A ${status} version is immutable — publish a new version instead.` });

  /** Edit metadata pre-publish (published versions are immutable). */
  app.patch("/api/teacher/curriculum/versions/:versionId", { schema: updateCurriculumVersionMetaSchema }, async (request, reply) => {
    const claims = await requireTeacher(request, reply);
    if (!claims) return;
    const { versionId } = request.params as { versionId: string };
    if (!isUuid(versionId)) return reply.code(400).send({ error: "Invalid version id" });
    const { version, owned } = await loadOwnVersion(db, versionId, claims.sub);
    if (!version || !owned) return reply.code(404).send({ error: "Version not found" });
    if (!isEditable(version.status)) return immutableReply(reply, version.status);
    const body = (request.body ?? {}) as Record<string, any>;
    const expected = parseExpectedRevision(body.expectedRevision);
    if (!expected.ok) return reply.code(400).send({ error: "expectedRevision must be a positive integer" });
    const meta = normalizeMetaBody(body);
    const result = await writeDraft(db, versionId, expected.value, { meta }, async (tx, locked) => {
      await tx
        .update(curriculumVersions)
        .set({ ...meta, updatedAt: new Date() })
        .where(eq(curriculumVersions.id, versionId));
      // BX06 review: a catalogue verdict is bound to the subject (and, for a
      // grade-less fragment, the class grade) it was checked at. Changing
      // either re-opens those verdicts, so a fragment validated at grade 2 can
      // never publish a confirmed grade-K mapping (nor a stale `invalid` block
      // a now-correct code).
      const subjectChanged = "subject" in meta && meta.subject !== locked.subject;
      const gradeChanged =
        "gradeLevel" in meta && graphGradeBand(meta.gradeLevel as string | null) !== graphGradeBand(locked.gradeLevel);
      return subjectChanged || gradeChanged
        ? await reopenStandardVerdicts(tx, versionId, subjectChanged ? "all" : "grade_less")
        : 0;
    });
    if (result.kind === "not_found") return reply.code(404).send({ error: "Version not found" });
    if (result.kind === "immutable") return immutableReply(reply, result.status);
    if (result.kind === "conflict") return reply.code(409).send(result.body);
    const reopened = result.value;
    await emitFamilyAudit({
      db,
      request,
      eventType: "CURRICULUM_VERSION_EDITED",
      tenantId: version.tenantId,
      learnerId: "",
      resourceId: versionId,
      details: {
        fields: Object.keys(meta),
        standardsReopened: reopened,
        revision: result.revision.number,
        contentHash: result.revision.hash,
        revisionBound: expected.value !== null,
      },
      actor: { userId: claims.sub, role: claims.role },
    });
    return { ok: true, standardsReopened: reopened, revision: result.revision, validatedRevision: null };
  });

  /**
   * Replace the full unit/objective/standard structure (the review editor
   * saves wholesale — order-correct, and only possible pre-publish). One
   * transaction; rows the request names by id keep their id.
   */
  app.put("/api/teacher/curriculum/versions/:versionId/units", { schema: saveCurriculumVersionUnitsSchema }, async (request, reply) => {
    const claims = await requireTeacher(request, reply);
    if (!claims) return;
    const { versionId } = request.params as { versionId: string };
    if (!isUuid(versionId)) return reply.code(400).send({ error: "Invalid version id" });
    const { version, owned } = await loadOwnVersion(db, versionId, claims.sub);
    if (!version || !owned) return reply.code(404).send({ error: "Version not found" });
    if (!isEditable(version.status)) return immutableReply(reply, version.status);
    const body = (request.body ?? {}) as { units?: any[]; expectedRevision?: unknown };
    const expected = parseExpectedRevision(body.expectedRevision);
    if (!expected.ok) return reply.code(400).send({ error: "expectedRevision must be a positive integer" });
    const normalized = normalizeUnitsBody(body.units);
    if (!normalized.ok) return reply.code(400).send({ error: normalized.error });

    const result = await writeDraft(db, versionId, expected.value, { units: normalized.units }, async (tx, _locked, storedTree) => {
      const saved = await saveUnitTree(tx, versionId, normalized.units, storedTree);
      await tx
        .update(curriculumVersions)
        .set({ status: "NEEDS_REVIEW", updatedAt: new Date() })
        .where(eq(curriculumVersions.id, versionId));
      return saved;
    });
    if (result.kind === "not_found") return reply.code(404).send({ error: "Version not found" });
    if (result.kind === "immutable") return immutableReply(reply, result.status);
    if (result.kind === "conflict") return reply.code(409).send(result.body);
    await emitFamilyAudit({
      db,
      request,
      eventType: "CURRICULUM_VERSION_EDITED",
      tenantId: version.tenantId,
      learnerId: "",
      resourceId: versionId,
      details: {
        unitCount: normalized.units.length,
        mappingDecisionsCarried: result.value.carried,
        mappingDecisionsDropped: result.value.droppedObjectiveIds.length,
        revision: result.revision.number,
        contentHash: result.revision.hash,
        revisionBound: expected.value !== null,
      },
      actor: { userId: claims.sub, role: claims.role },
    });
    return {
      ok: true,
      units: result.units,
      // BX06: decisions whose objective was reworded or removed — the
      // editor tells the teacher those need deciding again.
      mappingDecisions: { carried: result.value.carried, droppedObjectiveIds: result.value.droppedObjectiveIds },
      revision: result.revision,
      validatedRevision: null,
    };
  });

  /**
   * SG05 atomic save (contract §1): title, metadata, units and objectives in
   * ONE transaction with compare-and-set on the draft revision. The caller
   * names the revision it edited; if the stored draft has moved on nothing
   * is written and the 409 carries the current revision, the stored content
   * and a field diff against the request. The response is the saved content
   * (the editor replaces its snapshot from it — no refetch).
   */
  app.put(
    "/api/teacher/curriculum/versions/:versionId/content",
    { schema: saveCurriculumVersionContentSchema },
    async (request, reply) => {
      const claims = await requireTeacher(request, reply);
      if (!claims) return;
      const { versionId } = request.params as { versionId: string };
      if (!isUuid(versionId)) return reply.code(400).send({ error: "Invalid version id" });
      const { version, owned } = await loadOwnVersion(db, versionId, claims.sub);
      if (!version || !owned) return reply.code(404).send({ error: "Version not found" });
      if (!isEditable(version.status)) return immutableReply(reply, version.status);
      const body = (request.body ?? {}) as Record<string, any>;
      const expected = parseExpectedRevision(body.expectedRevision);
      if (!expected.ok) return reply.code(400).send({ error: "expectedRevision must be a positive integer" });
      if (expected.value === null) {
        return reply
          .code(428)
          .send({ error: "expectedRevision is required to save this draft.", code: "revision_required" });
      }
      const normalized = normalizeUnitsBody(body.units);
      if (!normalized.ok) return reply.code(400).send({ error: normalized.error });
      const meta = normalizeMetaBody(body);

      const result = await writeDraft(db, versionId, expected.value, { meta, units: normalized.units }, async (tx, _locked, storedTree) => {
        const saved = await saveUnitTree(tx, versionId, normalized.units, storedTree);
        await tx
          .update(curriculumVersions)
          .set({ ...meta, status: "NEEDS_REVIEW", updatedAt: new Date() })
          .where(eq(curriculumVersions.id, versionId));
        return saved;
      });
      if (result.kind === "not_found") return reply.code(404).send({ error: "Version not found" });
      if (result.kind === "immutable") return immutableReply(reply, result.status);
      if (result.kind === "conflict") return reply.code(409).send(result.body);
      await emitFamilyAudit({
        db,
        request,
        eventType: "CURRICULUM_VERSION_EDITED",
        tenantId: version.tenantId,
        learnerId: "",
        resourceId: versionId,
        details: {
          fields: Object.keys(meta),
          unitCount: normalized.units.length,
          mappingDecisionsCarried: result.value.carried,
          mappingDecisionsDropped: result.value.droppedObjectiveIds.length,
          standardsReopened: result.value.standardsReopened,
          revision: result.revision.number,
          previousRevision: expected.value,
          contentHash: result.revision.hash,
          revisionBound: true,
        },
        actor: { userId: claims.sub, role: claims.role },
      });
      return {
        ok: true,
        revision: result.revision,
        validatedRevision: null,
        version: result.version,
        units: result.units,
        mappingDecisions: { carried: result.value.carried, droppedObjectiveIds: result.value.droppedObjectiveIds },
        // Every stored verdict this save put back to `pending`.
        standardsReopened: result.value.standardsReopened,
      };
    },
  );

  /**
   * Validate every standard code against the curriculum-svc catalogue.
   * SG05: the check is bound to a revision — a caller naming a stale one is
   * refused, and the verdicts are recorded as covering the revision only if
   * the draft is still at it when the catalogue has answered.
   */
  app.post(
    "/api/teacher/curriculum/versions/:versionId/validate-standards",
    { schema: validateCurriculumStandardsSchema },
    async (request, reply) => {
      const claims = await requireTeacher(request, reply);
      if (!claims) return;
      const { versionId } = request.params as { versionId: string };
      if (!isUuid(versionId)) return reply.code(400).send({ error: "Invalid version id" });
      const { version: found, owned } = await loadOwnVersion(db, versionId, claims.sub);
      if (!found || !owned) return reply.code(404).send({ error: "Version not found" });
      const expected = parseExpectedRevision(((request.body ?? {}) as Record<string, unknown>).expectedRevision);
      if (!expected.ok) return reply.code(400).send({ error: "expectedRevision must be a positive integer" });
      const { version, settled } = await readRevision(db, found);
      if (expected.value !== null && expected.value !== settled.revision.number) {
        return reply
          .code(409)
          .send(
            revisionConflictBody(
              version,
              settled,
              {},
              "This draft changed since you loaded it. Review the current content before checking its standards.",
            ),
          );
      }
      const checkedRevision = settled.revision.number;
      /**
       * Record that the verdicts cover `checkedRevision` — only while the
       * draft is still at it (a save that landed during the catalogue call
       * re-created every code as `pending`, so the receipt must not claim
       * the new content). Returns the revision the receipt now names.
       */
      const bindValidation = async (): Promise<number | null> => {
        if (!isEditable(version.status)) return settled.validatedRevision;
        const res = await db.execute(sql`
          UPDATE curriculum_versions SET validated_revision = ${checkedRevision}
          WHERE id = ${versionId} AND revision = ${checkedRevision}
          RETURNING validated_revision AS row`);
        return (Array.isArray(res) ? res : (res?.rows ?? [])).length > 0 ? checkedRevision : null;
      };

      const units = projectDetailUnits(settled.tree);
      const allStandards = units.flatMap((u: any) =>
        u.objectives.flatMap((o: any) => o.standards.map((s: any) => ({ ...s, objectiveId: o.id }))),
      );
      if (allStandards.length === 0) {
        const validatedRevision = await bindValidation();
        return { validated: 0, valid: 0, invalid: 0, catalogueAvailable: true, revision: settled.revision, validatedRevision };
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
      }, {
        baseUrl: CURRICULUM_SVC_URL,
        token: INTERNAL_SERVICE_TOKEN,
        // Verdicts are written under the version row lock, and only while the
        // draft is still the revision they were asked for: a metadata save
        // keeps the code rows, so a late write would otherwise leave a
        // 'valid' that was checked for another subject or grade.
        persist: async (write) => {
          await db.transaction(async (tx: any) => {
            const res = await tx.execute(
              sql`SELECT revision, status FROM curriculum_versions WHERE id = ${versionId} FOR UPDATE`,
            );
            const row = (Array.isArray(res) ? res : (res?.rows ?? []))[0] as { revision?: unknown; status?: unknown } | undefined;
            // A version that is no longer editable keeps the behaviour it had
            // (its content cannot have changed).
            const frozen = !isEditable(version.status);
            if (!row || (!frozen && (Number(row.revision) !== checkedRevision || !isEditable(String(row.status))))) return;
            await write(tx);
          });
        },
      });

      const body = {
        validated: outcome.validated,
        valid: outcome.valid,
        invalid: outcome.invalid,
        pending: outcome.pending,
        catalogueAvailable: outcome.catalogueAvailable,
        jurisdiction: outcome.jurisdiction,
        verdicts: outcome.verdicts,
        revision: settled.revision,
        // No catalogue answer = nothing was validated at this revision.
        validatedRevision: settled.validatedRevision,
      };
      if (!outcome.catalogueAvailable) return body;
      const validatedRevision = await bindValidation();
      if (validatedRevision === null && isEditable(version.status)) {
        // The draft was saved while the catalogue was answering: these
        // verdicts describe content that is no longer the draft (and, when
        // the save landed before they could be written, none were written).
        const { version: current, settled: now } = await readRevision(db, version);
        if (expected.value !== null) {
          return reply
            .code(409)
            .send(
              revisionConflictBody(
                current,
                now,
                {},
                "This draft was saved while its standards were being checked. Review the current content and check again.",
              ),
            );
        }
        return { ...body, revision: now.revision, validatedRevision: now.validatedRevision, staleValidation: true };
      }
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
          revision: checkedRevision,
          contentHash: settled.revision.hash,
          revisionBound: expected.value !== null,
        },
        actor: { userId: claims.sub, role: claims.role },
      });
      return { ...body, validatedRevision };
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
      expectedRevision?: unknown;
    };
    // SG05: the publish names the exact revision the teacher reviewed.
    // Legacy callers that omit it are accepted (and audited as unbound)
    // unless CURRICULUM_REQUIRE_REVISION=1.
    const expected = parseExpectedRevision(body.expectedRevision);
    if (!expected.ok) return reply.code(400).send({ error: "expectedRevision must be a positive integer" });
    if (expected.value === null && process.env.CURRICULUM_REQUIRE_REVISION === "1") {
      return reply
        .code(428)
        .send({ error: "expectedRevision is required to publish this draft.", code: "revision_required" });
    }
    const publishConflict = async () => {
      const { version: found } = await loadOwnVersion(db, versionId, claims.sub);
      const { version: current, settled } = await readRevision(db, found ?? version);
      return reply
        .code(409)
        .send(
          revisionConflictBody(
            current,
            settled,
            {},
            "This draft changed after you reviewed it. Review the current content before publishing.",
          ),
        );
    };
    if (expected.value !== null) {
      // Early refusal (before the mapping run). NOT the authority: the
      // compare-and-set that counts happens inside the publication
      // transaction, under the version row lock.
      const { settled } = await readRevision(db, version);
      if (settled.revision.number !== expected.value) return publishConflict();
    }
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
      familyRouteLog.logger.warn({ err: (err as Error)?.message, versionId }, "objective mapping failed");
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
    const learnerTenantRows = learnerIds.length
      ? await db
          .select({ id: learners.id, tenantId: learners.tenantId })
          .from(learners)
          .where(inArray(learners.id, learnerIds))
      : [];
    const learnerTenants = new Map<string, string | null>(
      learnerTenantRows.map((row: any) => [String(row.id), row.tenantId ? String(row.tenantId) : null]),
    );
    const scopes = [
      ...learnerIds.map((id) => ({
        scopeType: "LEARNER" as const,
        scopeId: id,
        tenantId: learnerTenants.get(id) ?? version.tenantId ?? claims.tenantId ?? null,
      })),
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
      expectedRevision: expected.value,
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
        case "revision_conflict":
          return publishConflict();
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
        familyRouteLog.logger.warn({ err: err?.message }, "publish notification failed");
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
          await sendCurriculumUpdateEmail(db, familyRouteLog.logger, {
            to: parentRow.email,
            learnerId: reqRow.learnerId,
            learnerFirstName: String(learnerRow?.name || "Your learner").split(/\s+/)[0]!,
            subject: version.subject,
            kind: "published",
            tenantId: version.tenantId,
          });
        }
      } catch (err: any) {
        familyRouteLog.logger.warn({ err: err?.message }, "publish email failed");
      }
    }

    // The tamper-evident CURRICULUM_VERSION_PUBLISHED audit row (with
    // assignment ids, scopes, and idempotency key) is written INSIDE the
    // publication transaction by publishCurriculumVersion — no re-emit here.

    // BX06 contract F: brain-svc paces the units over the scope's calendar
    // (break weeks skipped). The immediate attempt runs AFTER commit; failures
    // stay pending for bounded retries and never un-publish the version.
    let pacing: PacingRecord;
    const pacingAttemptAt = new Date();
    try {
      pacing = initialPacingRecord(
        await requestUnitPacing({ versionId, tenantId: version.tenantId ?? null }, { now: pacingAttemptAt, attempt: 0 }),
        pacingAttemptAt,
      );
    } catch (err) {
      pacing = initialPacingRecord({
        state: "degraded",
        requestedAt: pacingAttemptAt.toISOString(),
        datedUnits: 0,
        totalUnits: 0,
        calendarId: null,
        skippedBreakWeeks: null,
        reason: (err as Error)?.message || "pacing_request_failed",
      }, pacingAttemptAt);
    }
    try {
      await recordPacing(db, versionId, pacing);
    } catch (err) {
      familyRouteLog.logger.warn({ err: (err as Error)?.message, versionId }, "pacing record failed");
    }
    if (pacing.state === "failed") {
      try {
        const { sendCurriculumPacingFailureNotice } = await import("../lib/curriculum-notify.js");
        await sendCurriculumPacingFailureNotice(db, familyRouteLog.logger, {
          versionId,
          reason: pacing.reason ?? "pacing_failed",
          datedUnits: pacing.datedUnits,
          totalUnits: pacing.totalUnits,
        });
      } catch (err) {
        familyRouteLog.logger.warn({ err: (err as Error)?.message, versionId }, "pacing notice failed");
      }
    }

    const reviewSignals = mappingAttentionFrom(await versionDetail(db, versionId));
    return reply.code(200).send({
      published: true,
      versionId,
      status: scheduled ? "SCHEDULED_ASSIGNMENTS" : "ACTIVE",
      assignmentIds: created,
      effectiveFrom,
      // SG05: the exact revision that was published (absent only on an
      // idempotent replay, which published nothing new).
      ...(outcome.revision ? { revision: outcome.revision } : {}),
      mapping:
        mapping.kind === "error"
          ? { state: mapping.state, message: mapping.message }
          : { state: mapping.state, summary: mapping.summary, remapped: mapping.remapped },
      ...reviewSignals,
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

  app.post(
    "/api/teacher/curriculum/versions/:versionId/mappings/confirm-batch",
    {
      schema: {
        tags: ["Curriculum"],
        operationId: "confirmCurriculumMappingsBatch",
        summary: "Confirm the proposed objective mappings in a curriculum version",
        params: {
          type: "object",
          required: ["versionId"],
          properties: { versionId: { type: "string", format: "uuid" } },
        },
        body: {
          type: "object",
          additionalProperties: false,
          properties: {
            objectiveIds: {
              type: "array",
              minItems: 1,
              maxItems: 200,
              items: { type: "string", format: "uuid" },
            },
            all: { type: "boolean" },
          },
        },
        response: {
          200: { type: "object", additionalProperties: true },
          400: { type: "object", additionalProperties: true },
          403: { type: "object", additionalProperties: true },
          404: { type: "object", additionalProperties: true },
          409: { type: "object", additionalProperties: true },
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

      const body = (request.body ?? {}) as { objectiveIds?: string[]; all?: boolean };
      if (body.all === true ? body.objectiveIds !== undefined : !Array.isArray(body.objectiveIds) || body.objectiveIds.length === 0) {
        return reply.code(400).send({ error: "Provide objectiveIds[] or all=true" });
      }
      if (body.objectiveIds && (new Set(body.objectiveIds).size !== body.objectiveIds.length || body.objectiveIds.some((id) => !isUuid(id)))) {
        return reply.code(400).send({ error: "Objective ids must be unique UUIDs" });
      }

      const units = await db
        .select({ id: curriculumVersionUnits.id })
        .from(curriculumVersionUnits)
        .where(eq(curriculumVersionUnits.versionId, versionId));
      const unitIds = units.map((unit: any) => unit.id as string);
      const objectives = unitIds.length
        ? await db
            .select()
            .from(curriculumUnitObjectives)
            .where(inArray(curriculumUnitObjectives.unitId, unitIds))
        : [];
      let selected: any[];
      if (body.all === true) {
        selected = objectives.filter(
          (objective: any) => objective.mappingStatus === "proposed" && readSkillRefs(objective.skillRefs).length > 0,
        );
      } else {
        const ids = body.objectiveIds!;
        const byId = new Map<string, any>(objectives.map((objective: any) => [objective.id, objective]));
        const missing = ids.filter((id) => !byId.has(id));
        if (missing.length > 0) {
          return reply.code(404).send({ error: "Objective not found in this version", objectiveIds: missing });
        }
        selected = ids.map((id) => byId.get(id));
        if (selected.some((objective) => objective.mappingStatus !== "proposed" || readSkillRefs(objective.skillRefs).length === 0)) {
          return reply.code(409).send({ error: "Every selected objective must have a proposed mapping to confirm." });
        }
      }

      const now = new Date();
      const outcome = await db.transaction(async (tx: any) => {
        const locked = selected.length
          ? await tx
              .select()
              .from(curriculumUnitObjectives)
              .where(inArray(curriculumUnitObjectives.id, selected.map((objective) => objective.id)))
              .for("update")
          : [];
        const lockedById = new Map<string, any>(locked.map((objective: any) => [objective.id, objective]));
        const changed = selected
          .map((objective) => lockedById.get(objective.id))
          .filter(
            (objective): objective is any =>
              !!objective &&
              objective.mappingStatus === "proposed" &&
              readSkillRefs(objective.skillRefs).length > 0,
          );
        if (body.all !== true && changed.length !== selected.length) return { conflict: true, changed: [], plansUpdated: 0 };
        for (const objective of changed) {
          await tx
            .update(curriculumUnitObjectives)
            .set({
              mappingStatus: "confirmed",
              mappingSource: objective.mappingSource ?? "teacher",
              mappedAt: now,
              mappedBy: claims.sub,
            })
            .where(eq(curriculumUnitObjectives.id, objective.id));
        }
        const synced = changed.length
          ? await syncLinkedWeeklyPlanMappings(tx, {
              versionId,
              objectiveIds: changed.map((objective) => objective.id),
              actorId: claims.sub,
              now,
            })
          : { plansUpdated: 0 };
        return { conflict: false, changed, plansUpdated: synced.plansUpdated };
      });
      if (outcome.conflict) {
        return reply.code(409).send({ error: "A selected proposal changed before it could be confirmed." });
      }
      if (outcome.changed.length > 0) {
        await emitFamilyAudit({
          db,
          request,
          eventType: "CURRICULUM_OBJECTIVE_MAPPING_DECIDED",
          tenantId: version.tenantId,
          learnerId: "",
          resourceId: versionId,
          details: {
            decisions: outcome.changed.map((objective: any) => ({ objectiveId: objective.id, action: "confirm" })),
            weeklyPlansUpdated: outcome.plansUpdated,
          },
          actor: { userId: claims.sub, role: claims.role },
        });
      }
      return {
        ...(await mappingReview(db, version)),
        confirmedObjectiveIds: outcome.changed.map((objective: any) => objective.id),
        weeklyPlansUpdated: outcome.plansUpdated,
      };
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
    const endInput = {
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
    };
    // D13: archiving ends the version's live assignments, and an assignment
    // (live or ended) is evidence. A caller that must not touch evidence (the
    // staging fixture controller pruning its superseded versions) sends
    // `onlyIfUnassigned: true` and is refused, with nothing changed, when the
    // version has ever been assigned. Without the flag the route is unchanged.
    //
    // The check and the archive are one decision: both run in one transaction
    // that holds the version row lock (FOR UPDATE), the same lock publishing
    // takes before it inserts an assignment (@aivo/db publishCurriculumVersion),
    // so an assignment created while the archive is in flight is either seen
    // here (409) or created after the version is ARCHIVED — never ended by it.
    if ((request.body as { onlyIfUnassigned?: unknown } | null)?.onlyIfUnassigned === true) {
      const outcome = await db.transaction(async (tx: any) => {
        const [locked] = await tx
          .select({ status: curriculumVersions.status })
          .from(curriculumVersions)
          .where(eq(curriculumVersions.id, versionId))
          .for("update");
        if (!locked || !["PUBLISHED", "NEEDS_REVIEW", "APPROVED", "DRAFT"].includes(locked.status)) {
          return { kind: "status" as const, status: String(locked?.status ?? "missing") };
        }
        const assigned = await tx
          .select({ id: curriculumAssignments.id })
          .from(curriculumAssignments)
          .where(eq(curriculumAssignments.curriculumVersionId, versionId))
          .limit(1);
        if (assigned.length > 0) return { kind: "assigned" as const };
        await endCurriculumAssignments(tx, endInput);
        return { kind: "archived" as const };
      });
      if (outcome.kind === "assigned") {
        return reply.code(409).send({ error: "version_has_assignments", code: "version_has_assignments" });
      }
      if (outcome.kind === "status") {
        return reply.code(409).send({ error: `Cannot archive a ${outcome.status} version` });
      }
    } else {
      await endCurriculumAssignments(db, endInput);
    }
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
    const claims = await requireTeacher(request, reply);
    if (!claims) return;
    // Surface flag (kill switch AIVO_KILL_TEACHER_WILL_TEACH_PREVIEW + tenant
    // district_settings.feature_overrides resolved against authenticated claims).
    if (!(await isFamilyTenantFlagEnabled(db, claims.tenantId, "teacherWillTeachPreview"))) {
      return reply.code(409).send({ error: "feature_disabled", feature: "teacherWillTeachPreview" });
    }
    const { subject, on } = request.query as { subject: string; on?: string };

    let rels: string[];
    try {
      rels = await liveLearnerIds(claims);
    } catch {
      return closedOnFailure(reply);
    }
    const learnerIds: string[] = [...new Set<string>(rels.map((id) => String(id)))].slice(0, 40);

    const brainBase = process.env.BRAIN_SVC_URL || "http://localhost:8010";
    const serviceToken = internalSenderSecret("INTERNAL_SERVICE_TOKEN");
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
          const rawActiveUnit = ctx.activeUnit;
          const unitTitle =
            typeof rawActiveUnit === "string"
              ? rawActiveUnit.trim() || null
              : rawActiveUnit && typeof rawActiveUnit === "object"
                ? typeof (rawActiveUnit as Record<string, unknown>).title === "string"
                  ? ((rawActiveUnit as Record<string, unknown>).title as string).trim() || null
                  : null
                : null;
          const objectives = Array.isArray(ctx.objectiveDetails) ? ctx.objectiveDetails : [];
          rows.push({
            learner,
            resolution: {
              deliveryMode: ctx.deliveryMode ?? null,
              curriculumSource: ctx.curriculumSource ?? null,
              sourceStatus: ctx.sourceStatus ?? null,
              curriculumVersionId: ctx.curriculumVersionId ?? null,
              framework: ctx.framework ?? null,
              unitTitle,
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

function registerParentCurriculumWorkspaceRoutes(app: FastifyInstance, db: any): void {
  const parentPath = "/api/parent/curriculum/learners/:learnerId";

  app.post(
    `${parentPath}/documents`,
    { bodyLimit: 30 * 1024 * 1024 },
    async (request: any, reply: any) => {
      const context = await authorizeParentCurriculumLearner(
        db,
        request,
        reply,
        request.params.learnerId,
      );
      if (!context) return;
      return uploadCurriculumDocumentForAuthor(
        db,
        request,
        reply,
        context.author,
        context.learner.id,
        (request.body ?? {}) as Record<string, any>,
      );
    },
  );

  app.post(`${parentPath}/documents/:documentId/parse`, async (request: any, reply: any) => {
    const context = await authorizeParentCurriculumLearner(
      db,
      request,
      reply,
      request.params.learnerId,
    );
    if (!context) return;
    const { author, learner } = context;
    const { documentId } = request.params as { documentId: string };
    return requeueCurriculumParseForAuthor(db, request, reply, author, learner.id, documentId);
  });

  app.get(`${parentPath}/versions/:versionId`, async (request: any, reply: any) => {
    const context = await authorizeParentCurriculumLearner(
      db,
      request,
      reply,
      request.params.learnerId,
    );
    if (!context) return;
    const { author, learner } = context;
    const { versionId } = request.params as { versionId: string };
    if (!isUuid(versionId)) return reply.code(400).send({ error: "Invalid version id" });
    const { version: found, owned } = await loadOwnVersion(db, versionId, author);
    if (!found || !owned) return reply.code(404).send({ error: "Version not found" });
    const { version, settled } = await readRevision(db, found);
    const units = projectDetailUnits(settled.tree);
    const assignments = await db
      .select()
      .from(curriculumAssignments)
      .where(
        and(
          eq(curriculumAssignments.curriculumVersionId, versionId),
          eq(curriculumAssignments.scopeType, "LEARNER"),
          eq(curriculumAssignments.scopeId, learner.id),
          eq(curriculumAssignments.tenantId, learner.tenantId),
        ),
      );
    const doc = version.documentId ? await loadSourceDocument(db, version.documentId) : null;
    const source = doc && String(doc.source_id) === String(version.sourceId) ? sourceInfoFromDocument(doc) : null;
    return {
      version,
      units,
      assignments,
      parseMode: version.parseMode ?? null,
      pacing: pacingFromProvenance(version.provenance),
      mappingSummary: summarizeMappings(
        units.flatMap((unit: any) =>
          unit.objectives.map((objective: any) => ({
            id: objective.id,
            mappingStatus: objective.mappingStatus,
            mappingSource: objective.mappingSource,
          })),
        ),
      ),
      revision: settled.revision,
      validatedRevision: settled.validatedRevision,
      source,
      readOnly: !isEditable(version.status),
    };
  });

  app.put(`${parentPath}/versions/:versionId/units`, async (request: any, reply: any) => {
    const context = await authorizeParentCurriculumLearner(
      db,
      request,
      reply,
      request.params.learnerId,
    );
    if (!context) return;
    const { author, learner } = context;
    const { versionId } = request.params as { versionId: string };
    if (!isUuid(versionId)) return reply.code(400).send({ error: "Invalid version id" });
    const { version, owned } = await loadOwnVersion(db, versionId, author);
    if (!version || !owned) return reply.code(404).send({ error: "Version not found" });
    if (!isEditable(version.status)) {
      return reply.code(409).send({ error: `A ${version.status} version is immutable — publish a new version instead.` });
    }
    const body = (request.body ?? {}) as { units?: any[]; expectedRevision?: unknown };
    const expected = parseExpectedRevision(body.expectedRevision);
    if (!expected.ok) return reply.code(400).send({ error: "expectedRevision must be a positive integer" });
    const normalized = normalizeUnitsBody(body.units);
    if (!normalized.ok) return reply.code(400).send({ error: normalized.error });
    const result = await writeDraft(
      db,
      versionId,
      expected.value,
      { units: normalized.units },
      async (tx, _locked, storedTree) => {
        const saved = await saveUnitTree(tx, versionId, normalized.units, storedTree);
        await tx
          .update(curriculumVersions)
          .set({ status: "NEEDS_REVIEW", updatedAt: new Date() })
          .where(eq(curriculumVersions.id, versionId));
        return saved;
      },
    );
    if (result.kind === "not_found") return reply.code(404).send({ error: "Version not found" });
    if (result.kind === "immutable") return reply.code(409).send({ error: "Version is immutable" });
    if (result.kind === "conflict") return reply.code(409).send(result.body);
    await emitFamilyAudit({
      db,
      request,
      eventType: "CURRICULUM_VERSION_EDITED",
      tenantId: learner.tenantId,
      learnerId: learner.id,
      resourceId: versionId,
      details: {
        unitCount: normalized.units.length,
        mappingDecisionsCarried: result.value.carried,
        mappingDecisionsDropped: result.value.droppedObjectiveIds.length,
        revision: result.revision.number,
        contentHash: result.revision.hash,
        revisionBound: expected.value !== null,
      },
      actor: { userId: author.userId, role: author.role },
    });
    return {
      ok: true,
      units: result.units,
      mappingDecisions: { carried: result.value.carried, droppedObjectiveIds: result.value.droppedObjectiveIds },
      revision: result.revision,
      validatedRevision: null,
    };
  });

  app.post(`${parentPath}/versions/:versionId/publish`, async (request: any, reply: any) => {
    const context = await authorizeParentCurriculumLearner(
      db,
      request,
      reply,
      request.params.learnerId,
    );
    if (!context) return;
    const { author, learner } = context;
    const { versionId } = request.params as { versionId: string };
    if (!isUuid(versionId)) return reply.code(400).send({ error: "Invalid version id" });
    const { version, owned } = await loadOwnVersion(db, versionId, author);
    if (!version || !owned) return reply.code(404).send({ error: "Version not found" });
    if (version.status === "PUBLISHED") return reply.code(409).send({ error: "Version is already published" });
    if (!(PUBLISHABLE_STATUSES as readonly string[]).includes(version.status)) {
      return reply.code(409).send({ error: `A ${version.status} version cannot be published — review it first.` });
    }
    const body = (request.body ?? {}) as Record<string, any>;
    const expected = parseExpectedRevision(body.expectedRevision);
    if (!expected.ok) return reply.code(400).send({ error: "expectedRevision must be a positive integer" });
    if (expected.value === null && process.env.CURRICULUM_REQUIRE_REVISION === "1") {
      return reply.code(428).send({ error: "expectedRevision is required to publish this draft.", code: "revision_required" });
    }
    const { settled } = await readRevision(db, version);
    if (expected.value !== null && settled.revision.number !== expected.value) {
      return reply.code(409).send({ error: "The draft changed after review.", code: "revision_conflict" });
    }
    const units = await versionDetail(db, versionId);
    if (units.length === 0) return reply.code(422).send({ error: "A version with no units cannot teach" });
    const standards = units.flatMap((unit: any) =>
      unit.objectives.flatMap((objective: any) => objective.standards),
    );
    const invalid = standards.filter((standard: any) => standard.validationStatus === "invalid");
    if (invalid.length > 0) {
      return reply.code(422).send({
        error: "Invalid standard codes block publication — fix or remove them.",
        code: "invalid_standards",
        invalidCodes: invalid.map((standard: any) => standard.code),
      });
    }
    const pending = standards.filter((standard: any) => standard.validationStatus === "pending");
    if (pending.length > 0 && body.acceptUnverifiedStandards !== true) {
      return reply.code(422).send({
        error: "Some standard codes are not yet verified against the catalogue.",
        code: "unverified_standards",
        pendingCodes: pending.map((standard: any) => standard.code),
      });
    }
    try {
      await mapCurriculumVersionObjectives(db, {
        versionId,
        tenantId: version.tenantId ?? learner.tenantId,
        subject: version.subject,
        grade: version.gradeLevel ?? null,
      });
    } catch (err) {
      familyRouteLog.logger.warn({ err: (err as Error)?.message, versionId }, "objective mapping failed");
    }
    const effectiveFrom =
      typeof body.effectiveFrom === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.effectiveFrom)
        ? body.effectiveFrom
        : new Date().toISOString().slice(0, 10);
    const effectiveTo =
      typeof body.effectiveTo === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.effectiveTo)
        ? body.effectiveTo
        : null;
    const idemHeader = request.headers["idempotency-key"];
    const idempotencyKey =
      typeof idemHeader === "string" && idemHeader.trim()
        ? `parent-homeschool-publish|${author.userId}|${idemHeader.trim()}`.slice(0, 120)
        : `parent-homeschool-publish|${versionId}|${learner.id}|${effectiveFrom}`;
    const outcome = await db.transaction(async (tx: any) => {
      const result = await publishCurriculumVersion(tx, {
        versionId,
        actorId: author.userId,
        actorRole: author.role,
        tenantId: learner.tenantId,
        scopes: [{ scopeType: "LEARNER", scopeId: learner.id, tenantId: learner.tenantId }],
        effectiveFrom,
        effectiveTo,
        gradeLevel: version.gradeLevel,
        changeSummary: body.changeSummary ?? null,
        authorityLevel: PARENT_HOMESCHOOL_AUTHORITY_LEVEL,
        reason: "parent_homeschool_publish",
        idempotencyKey,
        publishableStatuses: PUBLISHABLE_STATUSES,
        acceptUnverifiedStandards: body.acceptUnverifiedStandards === true,
        expectedRevision: expected.value,
        requestContext: {
          ip: (request.headers["x-forwarded-for"] as string | undefined)?.split(",")[0]?.trim() || request.ip || null,
          userAgent: (request.headers["user-agent"] as string | undefined) ?? null,
        },
        sourceService: "family-svc",
        auditEventType: "PARENT_HOMESCHOOL_CURRICULUM_PUBLISHED",
      });
      if (result.ok) {
        const assignmentIds = [
          ...result.assignmentIds,
          ...result.alreadyAssigned.map((assignment: any) => assignment.assignmentId),
        ];
        if (assignmentIds.length > 0) {
          await tx
            .update(curriculumAssignments)
            .set({ precedence: PARENT_HOMESCHOOL_PRECEDENCE })
            .where(
              and(
                inArray(curriculumAssignments.id, [...new Set(assignmentIds)]),
                eq(curriculumAssignments.scopeType, "LEARNER"),
                eq(curriculumAssignments.scopeId, learner.id),
                eq(curriculumAssignments.tenantId, learner.tenantId),
              ),
            );
        }
      }
      return result;
    });
    if (!outcome.ok) {
      if (outcome.code === "version_not_found") return reply.code(404).send({ error: "Version not found" });
      if (outcome.code === "revision_conflict") return reply.code(409).send({ error: outcome.message, code: outcome.code });
      if (outcome.code === "invalid_standards" || outcome.code === "unverified_standards" || outcome.code === "no_units") {
        return reply.code(422).send({ error: outcome.message, code: outcome.code });
      }
      return reply.code(409).send({ error: outcome.message, code: outcome.code });
    }
    return outcome;
  });

  app.post(`${parentPath}/versions/:versionId/archive`, async (request: any, reply: any) => {
    const context = await authorizeParentCurriculumLearner(
      db,
      request,
      reply,
      request.params.learnerId,
    );
    if (!context) return;
    const { author, learner } = context;
    const { versionId } = request.params as { versionId: string };
    if (!isUuid(versionId)) return reply.code(400).send({ error: "Invalid version id" });
    const { version, owned } = await loadOwnVersion(db, versionId, author);
    if (!version || !owned) return reply.code(404).send({ error: "Version not found" });
    if (!["PUBLISHED", "NEEDS_REVIEW", "APPROVED", "DRAFT"].includes(version.status)) {
      return reply.code(409).send({ error: `Cannot archive a ${version.status} version` });
    }
    await endCurriculumAssignments(db, {
      actorId: author.userId,
      actorRole: author.role,
      tenantId: learner.tenantId,
      versionId,
      endedReason: "version_archived",
      archiveVersion: true,
      sourceService: "family-svc",
      requestContext: {
        ip: (request.headers["x-forwarded-for"] as string | undefined)?.split(",")[0]?.trim() || request.ip || null,
        userAgent: (request.headers["user-agent"] as string | undefined) ?? null,
      },
    });
    await emitFamilyAudit({
      db,
      request,
      eventType: "CURRICULUM_VERSION_ARCHIVED",
      tenantId: learner.tenantId,
      learnerId: learner.id,
      resourceId: versionId,
      details: { previousStatus: version.status },
      actor: { userId: author.userId, role: author.role },
    });
    return { archived: true };
  });
}
