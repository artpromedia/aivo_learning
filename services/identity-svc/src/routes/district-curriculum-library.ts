/**
 * District curriculum LIBRARY administration (GEN-ED Curriculum Alignment,
 * ADR 0013 §"District/school library administration"). The district-side
 * lifecycle console over the canonical curriculum domain tables:
 *
 *   review queue (NEEDS_REVIEW → APPROVED/REJECTED, two-person publish gate)
 *   → publish (DISTRICT/SCHOOL effective-dated assignments, supersede)
 *   → end/rollback (explicit re-publish, never auto-resurrect)
 *   → jurisdiction-public (BX10 item 6: a district admin may let consumer
 *     learners whose ZIP resolves to this district follow its published unit
 *     order; default OFF, per assignment, audited)
 *   → coverage (per-school assigned/override/unmapped truth)
 *   → documents (tenant-scoped list + authenticated streaming download).
 *
 * All /api/district/* routes ride the global tenant-scope hook
 * (hooks/require-district-admin.ts): req.tenantId + req.user are injected and
 * RBAC-checked before any handler runs. EVERY query below is additionally
 * tenant-scoped (eq(table.tenantId, req.tenantId)) so cross-tenant reads and
 * writes are impossible even if the hook ever regressed. One documented
 * exception: the jurisdiction-public toggle checks, existence-only, that no
 * OTHER tenant is already public for the same LEAID (nothing is returned).
 *
 * A separate PLATFORM-only ops feed (/api/platform/curriculum-ops) lives at
 * the bottom: cross-tenant ingestion/coverage aggregates (counts only, no
 * learner names), gated to PLATFORM_ADMIN via its own JWT check because
 * platform operators are not tenant-bound (the district hook would 400 them).
 */
import { FastifyInstance } from "fastify";
import {
  tenants,
  learners,
  schools,
  classroomEnrollments,
  curriculumSources,
  curriculumDocuments,
  curriculumParseJobs,
  curriculumVersions,
  curriculumVersionUnits,
  curriculumUnitObjectives,
  curriculumObjectiveStandards,
  curriculumAssignments,
  appendAudit,
  adminAuditLog,
  districtActivityLog,
  publishCurriculumVersion,
} from "@aivo/db";
import { Permission } from "@aivo/security";
import { requireCurriculumSourcesCapability } from "./platform-curriculum-sources.js";
import { and, asc, count, desc, eq, inArray, isNotNull, lt, sql } from "drizzle-orm";
import { S3Client, GetObjectCommand } from "@aws-sdk/client-s3";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { delegatedAdminRbacV2Enabled, requestHasPermission } from "../lib/permissions.js";
import { canonicalizeDistrictId } from "../services/district-id-aliases.js";
import { identityRouteLog } from "../lib/route-log.js";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const isUuid = (v: unknown): v is string => typeof v === "string" && UUID_RE.test(v);
const todayIso = () => new Date().toISOString().slice(0, 10);
const plusDaysIso = (days: number) =>
  new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

const REVIEWABLE = ["NEEDS_REVIEW", "APPROVED"] as const;
const LIVE_ASSIGNMENT = ["active", "scheduled"] as const;

/**
 * BX10 item 6 — `jurisdiction_public` district curricula (contract §F).
 *
 * Stored WITHOUT a migration on the assignment's version:
 * `curriculum_versions.provenance.jurisdictionPublic` is an object keyed by
 * assignment id — `{"<assignmentId>": {enabled, districtLeaid, setBy, setAt,
 * reason}}`. Absent = OFF. It is per DISTRICT assignment, so a superseding
 * publish (a new assignment) starts OFF until a district admin re-enables it.
 * brain-svc reads it only inside its `zip_jurisdiction` tier, for consumer /
 * not-in-school learners whose ZIP (or LEAID) resolves to this district —
 * never for homeschool learners (D-30: they follow their state's standards).
 */
export const JURISDICTION_PUBLIC_KEY = "jurisdictionPublic";
const LEAID_RE = /^\d{7}$/;
/** Roles that may open a district's published order to its ZIP's public. */
const JURISDICTION_PUBLIC_ROLES = new Set(["DISTRICT_ADMIN"]);
/**
 * The tenant ↔ LEAID binding. Publishing only proves a LEAID is "carried by
 * this tenant's learners" (an explicit affiliation may set any LEAID), which
 * is not ownership of the district. Because brain-svc reads
 * jurisdiction_public rows ACROSS tenants by LEAID alone, the toggle requires
 * the caller's tenant to BE that district: a `B2B_DISTRICT` tenant whose
 * `tenants.settings.ncesLeaid` (recorded by the platform operator at
 * district onboarding) canonicalizes to the assignment's LEAID.
 */
export const TENANT_LEAID_SETTING = "ncesLeaid";

export function jurisdictionPublicOf(provenance: unknown, assignmentId: string): boolean {
  if (!provenance || typeof provenance !== "object") return false;
  const map = (provenance as Record<string, unknown>)[JURISDICTION_PUBLIC_KEY];
  if (!map || typeof map !== "object") return false;
  const entry = (map as Record<string, unknown>)[assignmentId];
  return Boolean(entry && typeof entry === "object" && (entry as { enabled?: unknown }).enabled === true);
}

function ensureDistrictPermission(req: any, reply: any, permission: Permission): boolean {
  if (!delegatedAdminRbacV2Enabled() || requestHasPermission(req.user, permission)) {
    return true;
  }
  reply.status(403).send({ error: "Forbidden" });
  return false;
}

async function auditRead(db: any, action: string, req: any, details: Record<string, unknown>) {
  try {
    await appendAudit(db, "admin_audit_log", adminAuditLog, {
      tenantId: req.tenantId,
      action,
      actorId: req.user.sub,
      actorEmail: req.user.email,
      actorRole: req.user.role,
      onBehalfOfId: null,
      resourceType: "district",
      resourceId: req.tenantId,
      details,
      ipAddress: req.ip ?? null,
      userAgent: (req.headers["user-agent"] as string) ?? null,
    });
  } catch (err) {
    identityRouteLog.logger.warn({ err: String(err) }, `${action} audit append failed`);
  }
}

/** Dual-log a mutation: cosmetic district feed + hash-chained compliance log. */
async function auditMutation(
  db: any,
  req: any,
  action: string,
  resourceType: string,
  resourceId: string,
  details: Record<string, unknown>,
) {
  await appendAudit(db, "district_activity_log", districtActivityLog, {
    tenantId: req.tenantId,
    action,
    actorId: req.user.sub,
    actorName: req.user.name || req.user.email,
    onBehalfOfId: null,
    resourceType,
    resourceId,
    details,
  });
  await appendAudit(db, "admin_audit_log", adminAuditLog, {
    tenantId: req.tenantId,
    action,
    actorId: req.user.sub,
    actorEmail: req.user.email,
    actorRole: req.user.role,
    onBehalfOfId: null,
    resourceType,
    resourceId,
    details,
    ipAddress: req.ip ?? null,
    userAgent: (req.headers["user-agent"] as string) ?? null,
  });
}

// ---------------------------------------------------------------------------
// Document body retrieval — minimal re-implementation of family-svc's
// curriculum storage READ path (services/family-svc/src/lib/curriculum-storage
// .ts readCurriculumDocument). Deliberately not imported across services: same
// env contract (SYLLABUS_S3_* bucket, `curriculum/` prefix, local-dir dev
// fallback), read-only, no public URLs ever.
// ---------------------------------------------------------------------------
const CURRICULUM_S3_BUCKET = process.env.SYLLABUS_S3_BUCKET || "";
const CURRICULUM_LOCAL_DIR =
  process.env.SYLLABUS_STORAGE_DIR || path.resolve(process.cwd(), "../../data/syllabi");

let curriculumS3: S3Client | null = null;
function curriculumS3Client(): S3Client {
  if (!curriculumS3) {
    curriculumS3 = new S3Client({
      region: process.env.SYLLABUS_S3_REGION || "eu-central",
      endpoint: process.env.SYLLABUS_S3_ENDPOINT || undefined,
      forcePathStyle: (process.env.SYLLABUS_S3_FORCE_PATH_STYLE || "true") === "true",
      credentials: process.env.SYLLABUS_S3_ACCESS_KEY_ID
        ? {
            accessKeyId: process.env.SYLLABUS_S3_ACCESS_KEY_ID,
            secretAccessKey: process.env.SYLLABUS_S3_SECRET_ACCESS_KEY || "",
          }
        : undefined,
    });
  }
  return curriculumS3;
}

/** Authenticated read by storage key (curriculum/ prefix only). Null = missing. */
async function readCurriculumDocumentBody(key: string): Promise<Buffer | null> {
  if (!key.startsWith("curriculum/") || key.includes("..")) return null;
  if (CURRICULUM_S3_BUCKET) {
    try {
      const res = await curriculumS3Client().send(
        new GetObjectCommand({ Bucket: CURRICULUM_S3_BUCKET, Key: key }),
      );
      const bytes = await res.Body?.transformToByteArray();
      return bytes ? Buffer.from(bytes) : null;
    } catch {
      return null;
    }
  }
  const src = path.join(CURRICULUM_LOCAL_DIR, key);
  if (!path.resolve(src).startsWith(path.resolve(CURRICULUM_LOCAL_DIR))) return null;
  if (!existsSync(src)) return null;
  try {
    return readFileSync(src);
  } catch {
    return null;
  }
}

/** Full unit → objective → standard tree for one version (review drawer). */
async function versionTree(db: any, versionId: string) {
  const units = await db
    .select()
    .from(curriculumVersionUnits)
    .where(eq(curriculumVersionUnits.versionId, versionId))
    .orderBy(asc(curriculumVersionUnits.termNumber), asc(curriculumVersionUnits.orderIndex));
  const out: any[] = [];
  for (const unit of units) {
    const objectives = await db
      .select()
      .from(curriculumUnitObjectives)
      .where(eq(curriculumUnitObjectives.unitId, unit.id))
      .orderBy(asc(curriculumUnitObjectives.orderIndex));
    const objOut: any[] = [];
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

/** Flatten every standard row of a version tree. */
function flatStandards(units: any[]): Array<{ id: string; code: string; validationStatus: string }> {
  return units.flatMap((u: any) => u.objectives.flatMap((o: any) => o.standards));
}

const versionSummaryShape = (v: any) => ({
  id: v.id,
  title: v.title,
  subject: v.subject,
  gradeLevel: v.gradeLevel,
  gradeLevelHigh: v.gradeLevelHigh ?? null,
  academicYear: v.academicYear,
  term: v.term,
  status: v.status,
  versionNumber: v.versionNumber,
  effectiveFrom: v.effectiveFrom,
  effectiveTo: v.effectiveTo,
  supersedesVersionId: v.supersedesVersionId,
  changeSummary: v.changeSummary,
  rejectedReason: v.rejectedReason ?? null,
  submittedForReviewAt: v.submittedForReviewAt,
  approvedAt: v.approvedAt,
  approvedBy: v.approvedBy ?? null,
  publishedAt: v.publishedAt,
  createdAt: v.createdAt,
});

export async function registerDistrictCurriculumLibraryRoutes(app: FastifyInstance) {
  const db = (app as any).db;

  /** Load one version, tenant-guarded: null == not found OR foreign (no leak). */
  async function loadTenantVersion(versionId: string, tenantId: string) {
    const [version] = await db
      .select()
      .from(curriculumVersions)
      .where(and(eq(curriculumVersions.id, versionId), eq(curriculumVersions.tenantId, tenantId)))
      .limit(1);
    return version ?? null;
  }

  // --- 1. LIBRARY SUMMARY + PAGED VERSIONS ---------------------------------
  app.get("/api/district/curriculum/library", async (req: any, reply: any) => {
    if (!ensureDistrictPermission(req, reply, Permission.DistrictRead)) return;
    const tid = req.tenantId;
    const q = (req.query || {}) as {
      page?: string;
      pageSize?: string;
      status?: string;
      subject?: string;
    };
    const page = Math.max(1, Number.parseInt(q.page ?? "1", 10) || 1);
    const pageSize = Math.min(100, Math.max(1, Number.parseInt(q.pageSize ?? "20", 10) || 20));

    const sourceRows = await db
      .select({ status: curriculumSources.verificationStatus, n: count() })
      .from(curriculumSources)
      .where(eq(curriculumSources.tenantId, tid))
      .groupBy(curriculumSources.verificationStatus);
    const documentRows = await db
      .select({ status: curriculumDocuments.parseStatus, n: count() })
      .from(curriculumDocuments)
      .where(eq(curriculumDocuments.tenantId, tid))
      .groupBy(curriculumDocuments.parseStatus);
    const versionRows = await db
      .select({ status: curriculumVersions.status, n: count() })
      .from(curriculumVersions)
      .where(eq(curriculumVersions.tenantId, tid))
      .groupBy(curriculumVersions.status);
    const assignmentRows = await db
      .select({ status: curriculumAssignments.status, n: count() })
      .from(curriculumAssignments)
      .where(eq(curriculumAssignments.tenantId, tid))
      .groupBy(curriculumAssignments.status);

    const toMap = (rows: any[]) => {
      const m: Record<string, number> = {};
      let total = 0;
      for (const r of rows) {
        const n = Number(r.n);
        m[r.status ?? "unknown"] = n;
        total += n;
      }
      return { total, byStatus: m };
    };
    const versions = toMap(versionRows);
    const reviewQueue =
      (versions.byStatus["NEEDS_REVIEW"] ?? 0) + (versions.byStatus["APPROVED"] ?? 0);

    // Assignments whose effective window ends within 30 days (still live).
    const expiringRows = await db
      .select({
        id: curriculumAssignments.id,
        scopeType: curriculumAssignments.scopeType,
        scopeId: curriculumAssignments.scopeId,
        subject: curriculumAssignments.subject,
        gradeLevel: curriculumAssignments.gradeLevel,
        effectiveFrom: curriculumAssignments.effectiveFrom,
        effectiveTo: curriculumAssignments.effectiveTo,
        status: curriculumAssignments.status,
        versionId: curriculumVersions.id,
        versionTitle: curriculumVersions.title,
        versionProvenance: curriculumVersions.provenance,
      })
      .from(curriculumAssignments)
      .innerJoin(
        curriculumVersions,
        eq(curriculumAssignments.curriculumVersionId, curriculumVersions.id),
      )
      .where(
        and(
          eq(curriculumAssignments.tenantId, tid),
          inArray(curriculumAssignments.status, [...LIVE_ASSIGNMENT]),
          isNotNull(curriculumAssignments.effectiveTo),
          sql`${curriculumAssignments.effectiveTo} >= ${todayIso()}`,
          sql`${curriculumAssignments.effectiveTo} <= ${plusDaysIso(30)}`,
        ),
      )
      .orderBy(asc(curriculumAssignments.effectiveTo))
      .limit(50);

    // Paged version list (newest first) with optional status/subject filters.
    const filters: any[] = [eq(curriculumVersions.tenantId, tid)];
    if (q.status) filters.push(eq(curriculumVersions.status, q.status.toUpperCase()));
    if (q.subject) filters.push(eq(curriculumVersions.subject, q.subject.toLowerCase()));
    const [versionTotalRow] = await db
      .select({ n: count() })
      .from(curriculumVersions)
      .where(and(...filters));
    const versionList = await db
      .select()
      .from(curriculumVersions)
      .where(and(...filters))
      .orderBy(desc(curriculumVersions.createdAt))
      .limit(pageSize)
      .offset((page - 1) * pageSize);

    await auditRead(db, "district_curriculum_library_view", req, {
      versions: versions.total,
      reviewQueue,
      expiring: expiringRows.length,
    });

    return {
      summary: {
        sources: toMap(sourceRows),
        documents: toMap(documentRows),
        versions,
        assignments: toMap(assignmentRows),
        reviewQueue,
        expiringSoon: expiringRows.length,
      },
      expiringAssignments: expiringRows.map(({ versionProvenance, ...row }: any) => ({
        ...row,
        jurisdictionPublic: row.scopeType === "DISTRICT" && jurisdictionPublicOf(versionProvenance, row.id),
      })),
      versions: {
        items: versionList.map(versionSummaryShape),
        total: Number(versionTotalRow?.n ?? 0),
        page,
        pageSize,
      },
    };
  });

  // --- 2. VERSION DETAIL ---------------------------------------------------
  app.get(
    "/api/district/curriculum/library/versions/:versionId",
    async (req: any, reply: any) => {
      if (!ensureDistrictPermission(req, reply, Permission.DistrictRead)) return;
      const { versionId } = req.params as { versionId: string };
      if (!isUuid(versionId)) return reply.status(400).send({ error: "Invalid version id" });
      const version = await loadTenantVersion(versionId, req.tenantId);
      if (!version) return reply.status(404).send({ error: "Version not found" });

      const [source] = await db
        .select({
          id: curriculumSources.id,
          authorityType: curriculumSources.authorityType,
          authorityName: curriculumSources.authorityName,
          verificationStatus: curriculumSources.verificationStatus,
        })
        .from(curriculumSources)
        .where(eq(curriculumSources.id, version.sourceId))
        .limit(1);

      const units = await versionTree(db, versionId);
      const standards = flatStandards(units);
      const standardsSummary = { total: standards.length, valid: 0, invalid: 0, pending: 0, unrecognized: 0 };
      for (const s of standards) {
        if (s.validationStatus === "valid") standardsSummary.valid++;
        else if (s.validationStatus === "invalid") standardsSummary.invalid++;
        else if (s.validationStatus === "unrecognized") standardsSummary.unrecognized++;
        else standardsSummary.pending++;
      }

      const assignments = await db
        .select()
        .from(curriculumAssignments)
        .where(
          and(
            eq(curriculumAssignments.curriculumVersionId, versionId),
            eq(curriculumAssignments.tenantId, req.tenantId),
          ),
        )
        .orderBy(desc(curriculumAssignments.createdAt));

      // Resolve SCHOOL scope names (tenant-scoped) for a readable table.
      const schoolIds = assignments
        .filter((a: any) => a.scopeType === "SCHOOL" && isUuid(a.scopeId))
        .map((a: any) => a.scopeId);
      const schoolNames = new Map<string, string>();
      if (schoolIds.length > 0) {
        const rows = await db
          .select({ id: schools.id, name: schools.name })
          .from(schools)
          .where(and(eq(schools.tenantId, req.tenantId), inArray(schools.id, schoolIds)));
        for (const r of rows) schoolNames.set(r.id, r.name);
      }

      await auditRead(db, "district_curriculum_version_view", req, { versionId });

      return {
        version: versionSummaryShape(version),
        source: source ?? null,
        units,
        standardsSummary,
        assignments: assignments.map((a: any) => ({
          id: a.id,
          scopeType: a.scopeType,
          scopeId: a.scopeId,
          scopeName: a.scopeType === "SCHOOL" ? (schoolNames.get(a.scopeId) ?? null) : null,
          subject: a.subject,
          gradeLevel: a.gradeLevel,
          effectiveFrom: a.effectiveFrom,
          effectiveTo: a.effectiveTo,
          status: a.status,
          assignedBy: a.assignedBy,
          endedBy: a.endedBy,
          endedReason: a.endedReason,
          createdAt: a.createdAt,
          jurisdictionPublic:
            a.scopeType === "DISTRICT" && jurisdictionPublicOf(version.provenance, a.id),
        })),
      };
    },
  );

  // --- 3. REVIEW (approve / reject) ----------------------------------------
  app.post(
    "/api/district/curriculum/library/versions/:versionId/review",
    async (req: any, reply: any) => {
      if (!ensureDistrictPermission(req, reply, Permission.UserManage)) return;
      const { versionId } = req.params as { versionId: string };
      if (!isUuid(versionId)) return reply.status(400).send({ error: "Invalid version id" });
      const body = (req.body || {}) as { action?: string; reason?: string };
      if (body.action !== "approve" && body.action !== "reject") {
        return reply.status(400).send({ error: 'action must be "approve" or "reject"' });
      }
      const version = await loadTenantVersion(versionId, req.tenantId);
      if (!version) return reply.status(404).send({ error: "Version not found" });
      const now = new Date();

      if (body.action === "approve") {
        // Idempotent: approving an APPROVED version is a no-op success.
        if (version.status === "APPROVED") {
          return { versionId, status: "APPROVED", alreadyInState: true };
        }
        if (version.status !== "NEEDS_REVIEW") {
          return reply
            .status(409)
            .send({ error: `A ${version.status} version cannot be approved.` });
        }
        await db
          .update(curriculumVersions)
          .set({ status: "APPROVED", approvedAt: now, approvedBy: req.user.sub, updatedAt: now })
          .where(
            and(eq(curriculumVersions.id, versionId), eq(curriculumVersions.tenantId, req.tenantId)),
          );
        await auditMutation(db, req, "district.curriculum_version_approved", "curriculum_version", versionId, {
          title: version.title,
          subject: version.subject,
          previousStatus: version.status,
          reason: body.reason ?? null,
        });
        return { versionId, status: "APPROVED" };
      }

      // reject
      const reason = typeof body.reason === "string" ? body.reason.trim() : "";
      if (version.status === "REJECTED") {
        return { versionId, status: "REJECTED", alreadyInState: true };
      }
      if (!reason) {
        return reply.status(400).send({ error: "A reason is required to reject a version." });
      }
      if (!(REVIEWABLE as readonly string[]).includes(version.status)) {
        return reply.status(409).send({ error: `A ${version.status} version cannot be rejected.` });
      }
      await db
        .update(curriculumVersions)
        .set({ status: "REJECTED", rejectedReason: reason.slice(0, 2000), updatedAt: now })
        .where(
          and(eq(curriculumVersions.id, versionId), eq(curriculumVersions.tenantId, req.tenantId)),
        );
      await auditMutation(db, req, "district.curriculum_version_rejected", "curriculum_version", versionId, {
        title: version.title,
        subject: version.subject,
        previousStatus: version.status,
        reason: reason.slice(0, 2000),
      });
      return { versionId, status: "REJECTED" };
    },
  );

  // --- 4. PUBLISH (district / school assignment) ---------------------------
  app.post(
    "/api/district/curriculum/library/versions/:versionId/publish",
    async (req: any, reply: any) => {
      if (!ensureDistrictPermission(req, reply, Permission.UserManage)) return;
      const { versionId } = req.params as { versionId: string };
      if (!isUuid(versionId)) return reply.status(400).send({ error: "Invalid version id" });
      const body = (req.body || {}) as {
        scopeType?: string;
        scopeId?: string;
        gradeLevel?: string;
        effectiveFrom?: string;
        effectiveTo?: string;
        changeSummary?: string;
        acceptUnverifiedStandards?: boolean;
        secondApproval?: boolean;
      };
      const tid = req.tenantId;
      const version = await loadTenantVersion(versionId, tid);
      if (!version) return reply.status(404).send({ error: "Version not found" });

      // Lifecycle gate: first publish requires APPROVED; PUBLISHED/SUPERSEDED
      // may be (re-)published to a scope again (explicit rollback path).
      if (!["APPROVED", "PUBLISHED", "SUPERSEDED"].includes(version.status)) {
        return reply.status(409).send({
          error: `A ${version.status} version cannot be published — it must be approved first.`,
          code: "not_approved",
        });
      }

      // Two-person rule: the approver may not also publish unless they
      // explicitly acknowledge acting as both (recorded in the audit trail).
      const sameActor = version.approvedBy != null && version.approvedBy === req.user.sub;
      if (sameActor && body.secondApproval !== true) {
        return reply.status(409).send({
          error:
            "You approved this version. Publishing also requires a second admin, or an explicit second-approval acknowledgement.",
          code: "second_approval_required",
        });
      }

      const scopeType = body.scopeType;
      if (scopeType !== "DISTRICT" && scopeType !== "SCHOOL") {
        return reply
          .status(400)
          .send({ error: 'scopeType must be "DISTRICT" or "SCHOOL"' });
      }
      const rawScopeId = typeof body.scopeId === "string" ? body.scopeId.trim() : "";
      if (!rawScopeId) return reply.status(400).send({ error: "scopeId is required" });
      // BX10 one district id: a DISTRICT scope is stored as its canonical NCES
      // LEAID (an admin may still type a legacy id or catalogue slug), the
      // same id learners.district_id now carries — brain-svc matches the two
      // verbatim.
      const scopeId =
        scopeType === "DISTRICT"
          ? ((await canonicalizeDistrictId(rawScopeId, db))?.canonicalNcesId ?? rawScopeId)
          : rawScopeId;

      // Scope must belong to THIS tenant: a school row in the tenant, or a
      // district id actually carried by the tenant's learners.
      if (scopeType === "SCHOOL") {
        if (!isUuid(scopeId)) return reply.status(400).send({ error: "Invalid school id" });
        const [school] = await db
          .select({ id: schools.id })
          .from(schools)
          .where(and(eq(schools.id, scopeId), eq(schools.tenantId, tid)))
          .limit(1);
        if (!school) return reply.status(404).send({ error: "School not found in this district" });
      } else {
        const rows = await db
          .selectDistinct({ districtId: learners.districtId })
          .from(learners)
          .where(and(eq(learners.tenantId, tid), isNotNull(learners.districtId)));
        const districtIds = new Set(rows.map((r: any) => String(r.districtId)));
        if (!districtIds.has(scopeId)) {
          return reply.status(400).send({
            error: "scopeId must be a district id carried by this tenant's learners.",
            code: "unknown_district_scope",
            knownDistrictIds: [...districtIds].slice(0, 20),
          });
        }
      }

      if (typeof body.effectiveFrom !== "string" || !DATE_RE.test(body.effectiveFrom)) {
        return reply.status(400).send({ error: "effectiveFrom (YYYY-MM-DD) is required" });
      }
      const effectiveFrom = body.effectiveFrom;
      const effectiveTo =
        typeof body.effectiveTo === "string" && DATE_RE.test(body.effectiveTo)
          ? body.effectiveTo
          : null;
      if (effectiveTo && effectiveTo <= effectiveFrom) {
        return reply.status(400).send({ error: "effectiveTo must be after effectiveFrom" });
      }

      // Standards gate (mirrors the family-svc workspace publish rule):
      // invalid codes block outright; pending codes require an explicit ack.
      const units = await versionTree(db, versionId);
      if (units.length === 0) {
        return reply.status(422).send({ error: "A version with no units cannot teach" });
      }
      const standards = flatStandards(units);
      const invalid = standards.filter((s) => s.validationStatus === "invalid");
      if (invalid.length > 0) {
        return reply.status(422).send({
          error: "Invalid standard codes block publication — fix or remove them.",
          code: "invalid_standards",
          invalidCodes: invalid.map((s) => s.code),
        });
      }
      const pending = standards.filter((s) => s.validationStatus === "pending");
      if (pending.length > 0 && body.acceptUnverifiedStandards !== true) {
        return reply.status(422).send({
          error:
            "Some standard codes are not yet verified against the catalogue. Validate them, or acknowledge publishing without verified-standards claims.",
          code: "unverified_standards",
          pendingCodes: pending.map((s) => s.code),
        });
      }

      // ATOMIC publication (syllabus-sync WS5): supersede + publish + assign
      // + outbox events + audit chain commit in ONE transaction, serialized
      // by a per-(scope, subject) advisory lock. An identical live assignment
      // (same version, scope, window start) or a replayed Idempotency-Key
      // returns the existing assignment instead of duplicating it.
      const headerIdemKey = req.headers?.["idempotency-key"];
      const idempotencyKey =
        typeof headerIdemKey === "string" && headerIdemKey.trim()
          ? `district-publish|${tid}|${headerIdemKey.trim()}`.slice(0, 120)
          : `district-publish|${versionId}|${scopeType}|${scopeId}|${effectiveFrom}`.slice(0, 120);
      const outcome = await publishCurriculumVersion(db, {
        versionId,
        actorId: req.user.sub,
        actorRole: req.user.role ?? "DISTRICT_ADMIN",
        tenantId: tid,
        scopes: [{ scopeType, scopeId }],
        effectiveFrom,
        effectiveTo,
        gradeLevel: body.gradeLevel ? String(body.gradeLevel).slice(0, 20) : version.gradeLevel,
        changeSummary: body.changeSummary ?? null,
        authorityLevel: "district",
        reason: "district_publish",
        idempotencyKey,
        // First publish requires APPROVED; PUBLISHED/SUPERSEDED may be
        // re-published (the explicit rollback path).
        publishableStatuses: ["APPROVED", "PUBLISHED", "SUPERSEDED"],
        acceptUnverifiedStandards: body.acceptUnverifiedStandards === true,
        separationOfDuty: {
          require: true,
          secondApprovalAcknowledged: body.secondApproval === true,
        },
        requestContext: {
          ip: req.ip ?? null,
          userAgent: (req.headers?.["user-agent"] as string | undefined) ?? null,
        },
        sourceService: "identity-svc",
      });
      if (!outcome.ok) {
        switch (outcome.code) {
          case "version_not_found":
            return reply.status(404).send({ error: "Version not found" });
          case "second_approval_required":
            return reply.status(409).send({ error: outcome.message, code: "second_approval_required" });
          case "not_publishable":
          case "already_published":
            return reply.status(409).send({
              error: `A ${version.status} version cannot be published — it must be approved first.`,
              code: "not_approved",
            });
          case "no_units":
            return reply.status(422).send({ error: "A version with no units cannot teach" });
          case "invalid_standards":
            return reply.status(422).send({
              error: "Invalid standard codes block publication — fix or remove them.",
              code: "invalid_standards",
              invalidCodes: outcome.invalidCodes ?? [],
            });
          case "unverified_standards":
            return reply.status(422).send({
              error:
                "Some standard codes are not yet verified against the catalogue. Validate them, or acknowledge publishing without verified-standards claims.",
              code: "unverified_standards",
              pendingCodes: outcome.pendingCodes ?? [],
            });
          default:
            return reply.status(400).send({ error: outcome.message });
        }
      }
      const scheduled = outcome.scheduled;
      // Exact-duplicate / idempotent replay: report the existing assignment.
      if (
        outcome.idempotentReplay ||
        (outcome.assignmentIds.length === 0 && outcome.alreadyAssigned.length > 0)
      ) {
        const existingId = outcome.alreadyAssigned[0]?.assignmentId ?? outcome.assignmentIds[0];
        const [existingRow] = await db
          .select({ status: curriculumAssignments.status })
          .from(curriculumAssignments)
          .where(eq(curriculumAssignments.id, existingId));
        return {
          published: true,
          versionId,
          assignmentId: existingId,
          assignmentStatus: existingRow?.status ?? "active",
          alreadyAssigned: true,
        };
      }
      const assignmentId = outcome.assignmentIds[0];

      await auditMutation(db, req, "district.curriculum_version_published", "curriculum_version", versionId, {
        title: version.title,
        subject: version.subject,
        scopeType,
        scopeId,
        effectiveFrom,
        effectiveTo,
        scheduled,
        assignmentId,
        supersededVersionIds: outcome.supersededVersionIds,
        endedPriorAssignments: outcome.endedAssignmentIds.length,
        unverifiedStandardsAccepted: pending.length > 0,
        // The two-person gate outcome is part of the compliance record.
        sameActorApproveAndPublish: sameActor,
        secondApprovalAcknowledged: sameActor ? body.secondApproval === true : null,
      });
      await auditMutation(
        db,
        req,
        "district.curriculum_assignment_created",
        "curriculum_assignment",
        assignmentId,
        { versionId, scopeType, scopeId, effectiveFrom, effectiveTo, scheduled },
      );

      return {
        published: true,
        versionId,
        assignmentId,
        assignmentStatus: scheduled ? "scheduled" : "active",
        effectiveFrom,
        supersededVersionIds: outcome.supersededVersionIds,
      };
    },
  );

  // --- 5. END / ROLLBACK ---------------------------------------------------
  app.post(
    "/api/district/curriculum/library/assignments/:assignmentId/end",
    async (req: any, reply: any) => {
      if (!ensureDistrictPermission(req, reply, Permission.UserManage)) return;
      const { assignmentId } = req.params as { assignmentId: string };
      if (!isUuid(assignmentId)) return reply.status(400).send({ error: "Invalid assignment id" });
      const body = (req.body || {}) as { reason?: string };
      const reason = typeof body.reason === "string" ? body.reason.trim() : "";

      const [assignment] = await db
        .select()
        .from(curriculumAssignments)
        .where(
          and(
            eq(curriculumAssignments.id, assignmentId),
            eq(curriculumAssignments.tenantId, req.tenantId),
          ),
        )
        .limit(1);
      if (!assignment) return reply.status(404).send({ error: "Assignment not found" });

      const [version] = await db
        .select({
          id: curriculumVersions.id,
          supersedesVersionId: curriculumVersions.supersedesVersionId,
          title: curriculumVersions.title,
          subject: curriculumVersions.subject,
        })
        .from(curriculumVersions)
        .where(
          and(
            eq(curriculumVersions.id, assignment.curriculumVersionId),
            eq(curriculumVersions.tenantId, req.tenantId),
          ),
        )
        .limit(1);

      // Rollback offer: the previous version in the supersedes chain — the
      // caller re-publishes it explicitly, nothing is auto-resurrected.
      let previousVersionId: string | null = version?.supersedesVersionId ?? null;
      let previousVersionHasLiveAssignment = false;
      if (previousVersionId) {
        const live = await db
          .select({ id: curriculumAssignments.id })
          .from(curriculumAssignments)
          .where(
            and(
              eq(curriculumAssignments.curriculumVersionId, previousVersionId),
              eq(curriculumAssignments.tenantId, req.tenantId),
              inArray(curriculumAssignments.status, [...LIVE_ASSIGNMENT]),
            ),
          )
          .limit(1);
        previousVersionHasLiveAssignment = live.length > 0;
      }

      // Idempotent: ending an already-ended/revoked assignment is a no-op.
      if (!(LIVE_ASSIGNMENT as readonly string[]).includes(assignment.status)) {
        return {
          ended: true,
          assignmentId,
          alreadyEnded: true,
          previousVersionId,
          previousVersionHasLiveAssignment,
        };
      }
      if (!reason) {
        return reply.status(400).send({ error: "A reason is required to end an assignment." });
      }

      const now = new Date();
      await db
        .update(curriculumAssignments)
        .set({
          status: "ended",
          effectiveTo: todayIso(),
          endedBy: req.user.sub,
          endedReason: reason.slice(0, 2000),
          updatedAt: now,
        })
        .where(
          and(
            eq(curriculumAssignments.id, assignmentId),
            eq(curriculumAssignments.tenantId, req.tenantId),
          ),
        );

      await auditMutation(
        db,
        req,
        "district.curriculum_assignment_ended",
        "curriculum_assignment",
        assignmentId,
        {
          versionId: assignment.curriculumVersionId,
          versionTitle: version?.title ?? null,
          scopeType: assignment.scopeType,
          scopeId: assignment.scopeId,
          subject: assignment.subject,
          reason: reason.slice(0, 2000),
          previousVersionId,
        },
      );

      return {
        ended: true,
        assignmentId,
        previousVersionId,
        previousVersionHasLiveAssignment,
      };
    },
  );

  // --- 5b. JURISDICTION-PUBLIC (BX10 item 6) -------------------------------
  // A district admin marks ONE live DISTRICT assignment as jurisdiction_public
  // so consumer learners whose ZIP resolves to this district (LEAID) get its
  // unit order too. Default off; idempotent; dual-audited. Only that key of
  // the version's provenance is merged — other assignments' entries and the
  // rest of the provenance blob are preserved by a single jsonb UPDATE.
  app.post(
    "/api/district/curriculum/library/assignments/:assignmentId/jurisdiction-public",
    async (req: any, reply: any) => {
      if (!ensureDistrictPermission(req, reply, Permission.UserManage)) return;
      if (!JURISDICTION_PUBLIC_ROLES.has(String(req.user?.role ?? ""))) {
        return reply.status(403).send({
          error: "Only a district administrator can open the district's curriculum to its ZIP area.",
          code: "district_admin_required",
        });
      }
      const { assignmentId } = req.params as { assignmentId: string };
      if (!isUuid(assignmentId)) return reply.status(400).send({ error: "Invalid assignment id" });
      const body = (req.body || {}) as { enabled?: unknown; reason?: unknown };
      if (typeof body.enabled !== "boolean") {
        return reply.status(400).send({ error: "enabled (boolean) is required", code: "invalid_body" });
      }
      if (body.reason != null && typeof body.reason !== "string") {
        return reply.status(400).send({ error: "reason must be a string", code: "invalid_body" });
      }
      const enabled = body.enabled;
      const reason =
        typeof body.reason === "string" && body.reason.trim() ? body.reason.trim().slice(0, 500) : null;
      const tid = req.tenantId;

      const [assignment] = await db
        .select()
        .from(curriculumAssignments)
        .where(and(eq(curriculumAssignments.id, assignmentId), eq(curriculumAssignments.tenantId, tid)))
        .limit(1);
      if (!assignment) return reply.status(404).send({ error: "Assignment not found" });
      if (assignment.scopeType !== "DISTRICT") {
        return reply.status(409).send({
          error: "Only a district-wide assignment can be opened to the district's ZIP area.",
          code: "not_district_scope",
        });
      }
      if (!(LIVE_ASSIGNMENT as readonly string[]).includes(assignment.status)) {
        return reply.status(409).send({
          error: `A ${assignment.status} assignment cannot be changed — publish the curriculum again first.`,
          code: "assignment_not_live",
        });
      }
      const districtLeaid = String(assignment.scopeId ?? "");
      if (!LEAID_RE.test(districtLeaid)) {
        return reply.status(409).send({
          error:
            "This assignment's district id is not an NCES district id, so no ZIP can resolve to it. Re-publish it to the district's NCES id first.",
          code: "district_scope_not_leaid",
        });
      }
      // The caller's tenant must BE that district (see TENANT_LEAID_SETTING).
      // Checked for enable AND disable: only the owning district changes it.
      const [tenant] = await db
        .select({ type: tenants.type, settings: tenants.settings })
        .from(tenants)
        .where(eq(tenants.id, tid))
        .limit(1);
      const rawBound = (tenant?.settings as Record<string, unknown> | null)?.[TENANT_LEAID_SETTING];
      const boundLeaid =
        typeof rawBound === "string" && rawBound.trim()
          ? ((await canonicalizeDistrictId(rawBound, db))?.canonicalNcesId ?? null)
          : null;
      if (tenant?.type !== "B2B_DISTRICT" || boundLeaid !== districtLeaid) {
        return reply.status(409).send({
          error:
            "Only the district that owns this NCES district id can open its curriculum to the district's ZIP area. Ask AIVO support to record your district's NCES id on your account first.",
          code: "district_not_bound_to_leaid",
        });
      }

      const version = await loadTenantVersion(assignment.curriculumVersionId, tid);
      if (!version) return reply.status(404).send({ error: "Version not found" });

      // One public owner per LEAID. A deliberate, existence-only cross-tenant
      // read (no other tenant's ids or content are returned): brain-svc picks
      // the public order by LEAID alone, so two tenants must never both be
      // public for one district.
      if (enabled) {
        const [elsewhere] = await db
          .select({ id: curriculumAssignments.id })
          .from(curriculumAssignments)
          .innerJoin(
            curriculumVersions,
            eq(curriculumVersions.id, curriculumAssignments.curriculumVersionId),
          )
          .where(
            and(
              eq(curriculumAssignments.scopeType, "DISTRICT"),
              eq(curriculumAssignments.scopeId, districtLeaid),
              inArray(curriculumAssignments.status, [...LIVE_ASSIGNMENT]),
              sql`${curriculumAssignments.tenantId} <> ${tid}`,
              sql`(${curriculumVersions.provenance} -> 'jurisdictionPublic' -> (${curriculumAssignments.id}::text) ->> 'enabled') = 'true'`,
            ),
          )
          .limit(1);
        if (elsewhere) {
          return reply.status(409).send({
            error:
              "Another account already shares a curriculum for this NCES district id with its ZIP area. Contact AIVO support to resolve which account owns the district.",
            code: "jurisdiction_public_owned_elsewhere",
          });
        }
      }

      const [source] = await db
        .select({ verificationStatus: curriculumSources.verificationStatus })
        .from(curriculumSources)
        .where(and(eq(curriculumSources.id, version.sourceId), eq(curriculumSources.tenantId, tid)))
        .limit(1);
      const sourceVerificationStatus: string | null = source?.verificationStatus ?? null;

      // Idempotent: the requested state is already recorded → no write, no audit.
      if (jurisdictionPublicOf(version.provenance, assignmentId) === enabled) {
        return {
          assignmentId,
          versionId: version.id,
          districtLeaid,
          jurisdictionPublic: enabled,
          changed: false,
          sourceVerificationStatus,
        };
      }

      const entry = {
        enabled,
        districtLeaid,
        setBy: req.user.sub,
        setAt: new Date().toISOString(),
        reason,
      };
      await db
        .update(curriculumVersions)
        .set({
          provenance: sql`jsonb_set(
            coalesce(${curriculumVersions.provenance}, '{}'::jsonb),
            '{jurisdictionPublic}',
            coalesce(${curriculumVersions.provenance} -> 'jurisdictionPublic', '{}'::jsonb)
              || jsonb_build_object(${assignmentId}::text, ${JSON.stringify(entry)}::jsonb),
            true
          )`,
          updatedAt: new Date(),
        } as any)
        .where(and(eq(curriculumVersions.id, version.id), eq(curriculumVersions.tenantId, tid)));

      await auditMutation(
        db,
        req,
        "district.curriculum_jurisdiction_public_set",
        "curriculum_assignment",
        assignmentId,
        { enabled, versionId: version.id, districtLeaid, reason },
      );

      return {
        assignmentId,
        versionId: version.id,
        districtLeaid,
        jurisdictionPublic: enabled,
        changed: true,
        sourceVerificationStatus,
      };
    },
  );

  // --- 6. COVERAGE ---------------------------------------------------------
  app.get("/api/district/curriculum/library/coverage", async (req: any, reply: any) => {
    if (!ensureDistrictPermission(req, reply, Permission.DistrictRead)) return;
    const tid = req.tenantId;
    const today = todayIso();

    // An assignment is APPLICABLE when live (active, or scheduled whose
    // window has arrived — activation is date-driven, no writes) and today is
    // inside [effective_from, effective_to].
    const applicable = sql`
      ${curriculumAssignments.tenantId} = ${tid}
      and ${curriculumAssignments.status} in ('active','scheduled')
      and ${curriculumAssignments.effectiveFrom} <= ${today}
      and (${curriculumAssignments.effectiveTo} is null or ${curriculumAssignments.effectiveTo} >= ${today})`;

    // Per-school learner truth in ONE grouped scan: covered = an applicable
    // assignment reaches the learner through any tier; overridden = reached
    // through a LEARNER/CLASSROOM (teacher) tier specifically.
    const coveredExists = sql<number>`count(*) filter (where exists (
      select 1 from ${curriculumAssignments}
      where ${applicable}
        and (
          (${curriculumAssignments.scopeType} = 'DISTRICT' and ${curriculumAssignments.scopeId} = ${learners.districtId})
          or (${curriculumAssignments.scopeType} = 'SCHOOL' and ${learners.schoolId} is not null and ${curriculumAssignments.scopeId} = ${learners.schoolId}::text)
          or (${curriculumAssignments.scopeType} = 'LEARNER' and ${curriculumAssignments.scopeId} = ${learners.id}::text)
          or (${curriculumAssignments.scopeType} = 'CLASSROOM' and ${curriculumAssignments.scopeId} in (
            select ${classroomEnrollments.classroomId}::text from ${classroomEnrollments}
            where ${classroomEnrollments.learnerId} = ${learners.id} and ${classroomEnrollments.removedAt} is null))
        )
    ))`;
    const overriddenExists = sql<number>`count(*) filter (where exists (
      select 1 from ${curriculumAssignments}
      where ${applicable}
        and (
          (${curriculumAssignments.scopeType} = 'LEARNER' and ${curriculumAssignments.scopeId} = ${learners.id}::text)
          or (${curriculumAssignments.scopeType} = 'CLASSROOM' and ${curriculumAssignments.scopeId} in (
            select ${classroomEnrollments.classroomId}::text from ${classroomEnrollments}
            where ${classroomEnrollments.learnerId} = ${learners.id} and ${classroomEnrollments.removedAt} is null))
        )
    ))`;

    const schoolRows = await db
      .select({
        schoolId: learners.schoolId,
        schoolName: schools.name,
        learners: count(),
        covered: coveredExists,
        overridden: overriddenExists,
      })
      .from(learners)
      .leftJoin(schools, eq(learners.schoolId, schools.id))
      .where(eq(learners.tenantId, tid))
      .groupBy(learners.schoolId, schools.name)
      .orderBy(asc(schools.name));

    // Which subjects are covered at district/school tier (drives the publish
    // dialog + the per-school subject chips).
    const scopeSubjectRows = await db
      .select({
        scopeType: curriculumAssignments.scopeType,
        scopeId: curriculumAssignments.scopeId,
        subject: curriculumAssignments.subject,
        n: count(),
      })
      .from(curriculumAssignments)
      .where(
        and(
          eq(curriculumAssignments.tenantId, tid),
          inArray(curriculumAssignments.status, [...LIVE_ASSIGNMENT]),
          sql`${curriculumAssignments.effectiveFrom} <= ${today}`,
          sql`(${curriculumAssignments.effectiveTo} is null or ${curriculumAssignments.effectiveTo} >= ${today})`,
        ),
      )
      .groupBy(
        curriculumAssignments.scopeType,
        curriculumAssignments.scopeId,
        curriculumAssignments.subject,
      );

    const districtSubjects = new Set<string>();
    const schoolSubjects = new Map<string, Set<string>>();
    for (const r of scopeSubjectRows) {
      if (r.scopeType === "DISTRICT") districtSubjects.add(r.subject);
      if (r.scopeType === "SCHOOL") {
        if (!schoolSubjects.has(r.scopeId)) schoolSubjects.set(r.scopeId, new Set());
        schoolSubjects.get(r.scopeId)!.add(r.subject);
      }
    }

    // Expiring within 30 days (same window as the summary tile).
    const expiring = await db
      .select({
        id: curriculumAssignments.id,
        scopeType: curriculumAssignments.scopeType,
        scopeId: curriculumAssignments.scopeId,
        subject: curriculumAssignments.subject,
        effectiveTo: curriculumAssignments.effectiveTo,
        versionTitle: curriculumVersions.title,
        versionId: curriculumVersions.id,
      })
      .from(curriculumAssignments)
      .innerJoin(
        curriculumVersions,
        eq(curriculumAssignments.curriculumVersionId, curriculumVersions.id),
      )
      .where(
        and(
          eq(curriculumAssignments.tenantId, tid),
          inArray(curriculumAssignments.status, [...LIVE_ASSIGNMENT]),
          isNotNull(curriculumAssignments.effectiveTo),
          sql`${curriculumAssignments.effectiveTo} >= ${today}`,
          sql`${curriculumAssignments.effectiveTo} <= ${plusDaysIso(30)}`,
        ),
      )
      .orderBy(asc(curriculumAssignments.effectiveTo))
      .limit(100);

    // The tenant's learner district ids — the only legal DISTRICT scope ids
    // for publish, surfaced so the UI never asks an admin to guess one.
    const districtIdRows = await db
      .selectDistinct({ districtId: learners.districtId, districtName: learners.districtName })
      .from(learners)
      .where(and(eq(learners.tenantId, tid), isNotNull(learners.districtId)));

    const schoolsOut = schoolRows.map((r: any) => {
      const total = Number(r.learners);
      const covered = Number(r.covered);
      return {
        schoolId: r.schoolId ?? null,
        schoolName: r.schoolName ?? null,
        learners: total,
        covered,
        overridden: Number(r.overridden),
        unmapped: total - covered,
        assignedPct: total > 0 ? Math.round((covered / total) * 100) : 0,
        schoolSubjects: r.schoolId ? [...(schoolSubjects.get(r.schoolId) ?? [])].sort() : [],
        districtSubjects: [...districtSubjects].sort(),
      };
    });

    await auditRead(db, "district_curriculum_coverage_view", req, {
      schools: schoolsOut.length,
      expiring: expiring.length,
    });

    return {
      schools: schoolsOut,
      districtSubjects: [...districtSubjects].sort(),
      districtIds: districtIdRows.map((r: any) => ({
        districtId: r.districtId,
        districtName: r.districtName ?? null,
      })),
      expiring,
      totals: {
        learners: schoolsOut.reduce((a: number, s: any) => a + s.learners, 0),
        covered: schoolsOut.reduce((a: number, s: any) => a + s.covered, 0),
        overridden: schoolsOut.reduce((a: number, s: any) => a + s.overridden, 0),
        unmapped: schoolsOut.reduce((a: number, s: any) => a + s.unmapped, 0),
      },
    };
  });

  // --- 7. DOCUMENTS: LIST + AUTHENTICATED DOWNLOAD -------------------------
  app.get("/api/district/curriculum/library/documents", async (req: any, reply: any) => {
    if (!ensureDistrictPermission(req, reply, Permission.DistrictRead)) return;
    const tid = req.tenantId;
    const q = (req.query || {}) as { page?: string; pageSize?: string };
    const page = Math.max(1, Number.parseInt(q.page ?? "1", 10) || 1);
    const pageSize = Math.min(100, Math.max(1, Number.parseInt(q.pageSize ?? "25", 10) || 25));

    const [totalRow] = await db
      .select({ n: count() })
      .from(curriculumDocuments)
      .where(eq(curriculumDocuments.tenantId, tid));
    const docs = await db
      .select({
        id: curriculumDocuments.id,
        fileName: curriculumDocuments.originalFileName,
        mimeType: curriculumDocuments.mimeType,
        byteSize: curriculumDocuments.byteSize,
        sha256: curriculumDocuments.sha256,
        malwareScanStatus: curriculumDocuments.malwareScanStatus,
        extractionStatus: curriculumDocuments.extractionStatus,
        parseStatus: curriculumDocuments.parseStatus,
        errorMeta: curriculumDocuments.errorMeta,
        createdAt: curriculumDocuments.createdAt,
        sourceName: curriculumSources.authorityName,
        sourceAuthorityType: curriculumSources.authorityType,
      })
      .from(curriculumDocuments)
      .leftJoin(curriculumSources, eq(curriculumDocuments.sourceId, curriculumSources.id))
      .where(eq(curriculumDocuments.tenantId, tid))
      .orderBy(desc(curriculumDocuments.createdAt))
      .limit(pageSize)
      .offset((page - 1) * pageSize);

    await auditRead(db, "district_curriculum_documents_view", req, {
      returned: docs.length,
      total: Number(totalRow?.n ?? 0),
    });

    return { documents: docs, total: Number(totalRow?.n ?? 0), page, pageSize };
  });

  app.get(
    "/api/district/curriculum/library/documents/:documentId/download",
    async (req: any, reply: any) => {
      if (!ensureDistrictPermission(req, reply, Permission.DistrictRead)) return;
      const { documentId } = req.params as { documentId: string };
      if (!isUuid(documentId)) return reply.status(400).send({ error: "Invalid document id" });
      const [doc] = await db
        .select()
        .from(curriculumDocuments)
        .where(
          and(
            eq(curriculumDocuments.id, documentId),
            eq(curriculumDocuments.tenantId, req.tenantId),
          ),
        )
        .limit(1);
      if (!doc) return reply.status(404).send({ error: "Document not found" });
      if (doc.malwareScanStatus === "infected") {
        return reply.status(410).send({ error: "This file failed the malware scan." });
      }
      const body = await readCurriculumDocumentBody(doc.storageKey);
      if (!body) return reply.status(404).send({ error: "Document body unavailable" });
      await auditRead(db, "district_curriculum_document_downloaded", req, {
        documentId,
        fileName: doc.originalFileName,
        byteSize: doc.byteSize,
      });
      reply.header("content-type", doc.mimeType || "application/octet-stream");
      reply.header(
        "content-disposition",
        `attachment; filename="${(doc.originalFileName || "document").replace(/"/g, "")}"`,
      );
      return reply.send(body);
    },
  );

  // ==========================================================================
  // PLATFORM OPS FEED — cross-tenant, PLATFORM_ADMIN only, counts not names.
  // Lives OUTSIDE /api/district/* because platform operators are not tenant-
  // bound (the district hook requires a tenant context). Read-only v1.
  // ==========================================================================
  app.get("/api/platform/curriculum-ops", async (req: any, reply: any) => {
    // Same PLATFORM_ADMIN gate the source-registry routes use — platform
    // operators are cross-tenant by design (this feed returns counts only).
    const payload = await requireCurriculumSourcesCapability(req, reply);
    if (!payload) return;

    const today = todayIso();

    // Ingestion queue truth: parse jobs by status + the failed/dead-letter
    // rows an operator has to act on (with lastError + retry counts).
    const jobStatusRows = await db
      .select({ status: curriculumParseJobs.status, n: count() })
      .from(curriculumParseJobs)
      .groupBy(curriculumParseJobs.status);
    const jobsByStatus: Record<string, number> = {};
    for (const r of jobStatusRows) jobsByStatus[r.status] = Number(r.n);

    const problemJobs = await db
      .select({
        id: curriculumParseJobs.id,
        tenantId: curriculumParseJobs.tenantId,
        documentId: curriculumParseJobs.documentId,
        status: curriculumParseJobs.status,
        attempts: curriculumParseJobs.attempts,
        maxAttempts: curriculumParseJobs.maxAttempts,
        nextAttemptAt: curriculumParseJobs.nextAttemptAt,
        lastError: curriculumParseJobs.lastError,
        updatedAt: curriculumParseJobs.updatedAt,
        fileName: curriculumDocuments.originalFileName,
      })
      .from(curriculumParseJobs)
      .leftJoin(curriculumDocuments, eq(curriculumParseJobs.documentId, curriculumDocuments.id))
      .where(inArray(curriculumParseJobs.status, ["failed", "dead_letter", "running", "pending"]))
      .orderBy(desc(curriculumParseJobs.updatedAt))
      .limit(100);

    // Version + assignment aggregates ACROSS tenants (counts only).
    const versionStatusRows = await db
      .select({ status: curriculumVersions.status, n: count() })
      .from(curriculumVersions)
      .groupBy(curriculumVersions.status);
    const versionsByStatus: Record<string, number> = {};
    for (const r of versionStatusRows) versionsByStatus[r.status] = Number(r.n);

    const assignmentScopeRows = await db
      .select({
        scopeType: curriculumAssignments.scopeType,
        status: curriculumAssignments.status,
        n: count(),
      })
      .from(curriculumAssignments)
      .groupBy(curriculumAssignments.scopeType, curriculumAssignments.status);

    // Coverage/fallback aggregate: how many learners platform-wide are inside
    // an applicable published-assignment window vs on grade-level fallback.
    const applicable = sql`
      ${curriculumAssignments.status} in ('active','scheduled')
      and ${curriculumAssignments.effectiveFrom} <= ${today}
      and (${curriculumAssignments.effectiveTo} is null or ${curriculumAssignments.effectiveTo} >= ${today})`;
    const [coverageRow] = await db
      .select({
        learners: count(),
        covered: sql<number>`count(*) filter (where exists (
          select 1 from ${curriculumAssignments}
          where ${applicable}
            and (
              (${curriculumAssignments.scopeType} = 'DISTRICT' and ${curriculumAssignments.scopeId} = ${learners.districtId})
              or (${curriculumAssignments.scopeType} = 'SCHOOL' and ${learners.schoolId} is not null and ${curriculumAssignments.scopeId} = ${learners.schoolId}::text)
              or (${curriculumAssignments.scopeType} = 'LEARNER' and ${curriculumAssignments.scopeId} = ${learners.id}::text)
              or (${curriculumAssignments.scopeType} = 'CLASSROOM' and ${curriculumAssignments.scopeId} in (
                select ${classroomEnrollments.classroomId}::text from ${classroomEnrollments}
                where ${classroomEnrollments.learnerId} = ${learners.id} and ${classroomEnrollments.removedAt} is null))
            )
        ))`,
      })
      .from(learners);

    // Stale sources: nothing touched in 180 days (rot candidates).
    const staleCutoff = new Date(Date.now() - 180 * 86_400_000);
    const staleSources = await db
      .select({
        id: curriculumSources.id,
        tenantId: curriculumSources.tenantId,
        authorityType: curriculumSources.authorityType,
        authorityName: curriculumSources.authorityName,
        verificationStatus: curriculumSources.verificationStatus,
        updatedAt: curriculumSources.updatedAt,
      })
      .from(curriculumSources)
      .where(lt(curriculumSources.updatedAt, staleCutoff))
      .orderBy(asc(curriculumSources.updatedAt))
      .limit(50);

    // Low-confidence versions: any parsed unit under 0.7 confidence.
    const lowConfidence = await db
      .select({
        versionId: curriculumVersions.id,
        tenantId: curriculumVersions.tenantId,
        title: curriculumVersions.title,
        subject: curriculumVersions.subject,
        status: curriculumVersions.status,
        minConfidence: sql<number>`min(${curriculumVersionUnits.confidence})`,
        avgConfidence: sql<number>`avg(${curriculumVersionUnits.confidence})`,
        units: count(),
      })
      .from(curriculumVersionUnits)
      .innerJoin(
        curriculumVersions,
        eq(curriculumVersionUnits.versionId, curriculumVersions.id),
      )
      .where(isNotNull(curriculumVersionUnits.confidence))
      .groupBy(
        curriculumVersions.id,
        curriculumVersions.tenantId,
        curriculumVersions.title,
        curriculumVersions.subject,
        curriculumVersions.status,
      )
      .having(sql`min(${curriculumVersionUnits.confidence}) < 0.7`)
      .orderBy(sql`min(${curriculumVersionUnits.confidence}) asc`)
      .limit(50);

    // Best-effort platform audit trail (no tenant scope; actor recorded).
    try {
      await appendAudit(db, "admin_audit_log", adminAuditLog, {
        tenantId: isUuid(payload.tenantId) ? payload.tenantId : null,
        action: "platform.curriculum_ops_view",
        actorId: payload.sub,
        actorEmail: payload.email,
        actorRole: payload.role,
        onBehalfOfId: null,
        resourceType: "platform",
        resourceId: null,
        details: { jobs: jobsByStatus, versions: versionsByStatus },
        ipAddress: req.ip ?? null,
        userAgent: (req.headers["user-agent"] as string) ?? null,
      });
    } catch (err) {
      identityRouteLog.logger.warn({ err: String(err) }, "platform curriculum ops audit append failed");
    }

    return {
      jobs: { byStatus: jobsByStatus, problems: problemJobs },
      versions: { byStatus: versionsByStatus },
      assignments: assignmentScopeRows.map((r: any) => ({
        scopeType: r.scopeType,
        status: r.status,
        count: Number(r.n),
      })),
      coverage: {
        learners: Number(coverageRow?.learners ?? 0),
        covered: Number(coverageRow?.covered ?? 0),
        fallback: Number(coverageRow?.learners ?? 0) - Number(coverageRow?.covered ?? 0),
      },
      staleSources,
      lowConfidenceVersions: lowConfidence.map((r: any) => ({
        ...r,
        minConfidence: r.minConfidence == null ? null : Number(r.minConfidence),
        avgConfidence: r.avgConfidence == null ? null : Number(r.avgConfidence),
        units: Number(r.units),
      })),
    };
  });
}
