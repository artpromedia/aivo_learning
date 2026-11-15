/**
 * District curriculum console (DoD §15, /admin/district/curriculum).
 *
 * Real, tenant-scoped curriculum posture for the whole district, built from the
 * canonical learner education context (migration 0132 columns on `learners`:
 * `curriculum_framework`, `curriculum_source`, `jurisdiction`, `school_id`) plus
 * the district curriculum policy stored in `tenants.settings.curriculumPolicy`
 * (resolved through the SAME assembler the settings console uses). Location
 * preview reuses the real curriculum-lookup service (curriculum-svc + static
 * warm-start map). Nothing here fabricates counts or frameworks.
 *
 * Endpoints (all /api/district/* → auto tenant-scoped + RBAC-gated by the global
 * onRequest hook in hooks/require-district-admin.ts):
 *
 *   GET  /api/district/curriculum                  policy + mapping distribution + summary
 *   GET  /api/district/curriculum/unmapped         learners with no framework mapped (paged)
 *   GET  /api/district/curriculum/location-preview what a zip/country resolves to
 *   PUT  /api/district/curriculum/policy           edit the district curriculum policy (UserManage)
 */
import { FastifyInstance } from "fastify";
import {
  learners,
  schools,
  tenants,
  appendAudit,
  adminAuditLog,
  districtActivityLog,
  runAdminOperation,
  OperationConflictError,
  resolvePrincipalDisplayNames,
  toOperationReceiptWire,
} from "@aivo/db";
import { districtOperationActors } from "../lib/district-operations.js";
import { IDENTITY_SOURCE } from "../lib/staff-invite-operations.js";
import { Permission } from "@aivo/security";
import { eq, and, or, ilike, isNull, isNotNull, sql, count, asc } from "drizzle-orm";
import { resolveCurriculumPolicy } from "../lib/district-settings.js";
import { lookupCurriculumAsync } from "../services/curriculum-lookup.js";
import {
  getDistrictCurriculumSchema,
  getDistrictCurriculumUnmappedSchema,
  getDistrictCurriculumLocationPreviewSchema,
  updateDistrictCurriculumPolicySchema,
} from "./schemas.js";
import { delegatedAdminRbacV2Enabled, requestHasPermission } from "../lib/permissions.js";
import { identityRouteLog } from "../lib/route-log.js";

const MANUAL_SOURCE = "manual_override";

function ensureDistrictPermission(req: any, reply: any, permission: Permission): boolean {
  if (!delegatedAdminRbacV2Enabled() || requestHasPermission(req.user, permission)) {
    return true;
  }
  reply.status(403).send({ error: "Forbidden", code: "permission_denied" });
  return false;
}

async function auditRead(
  db: any,
  action: string,
  req: any,
  details: Record<string, unknown>,
) {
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

export async function registerDistrictCurriculumRoutes(app: FastifyInstance) {
  const db = (app as any).db;

  // --- OVERVIEW ----------------------------------------------------
  app.get(
    "/api/district/curriculum",
    { schema: getDistrictCurriculumSchema },
    async (req: any, reply: any) => {
      if (!ensureDistrictPermission(req, reply, Permission.DistrictRead)) return;
      const tid = req.tenantId;

      const [tenant] = await db
        .select({ settings: tenants.settings })
        .from(tenants)
        .where(eq(tenants.id, tid))
        .limit(1);
      const policy = resolveCurriculumPolicy(tenant?.settings ?? null);

      // Mapping distribution — real GROUP BY over the tenant's learners.
      const distRows = await db
        .select({
          framework: learners.curriculumFramework,
          learners: count(),
        })
        .from(learners)
        .where(eq(learners.tenantId, tid))
        .groupBy(learners.curriculumFramework);

      const sourceRows = await db
        .select({
          source: learners.curriculumSource,
          learners: count(),
        })
        .from(learners)
        .where(eq(learners.tenantId, tid))
        .groupBy(learners.curriculumSource);

      let total = 0;
      let mapped = 0;
      const distribution: Array<{ framework: string | null; learners: number }> = [];
      for (const r of distRows) {
        const n = Number(r.learners);
        total += n;
        if (r.framework) {
          mapped += n;
          distribution.push({ framework: r.framework, learners: n });
        }
      }
      distribution.sort((a, b) => b.learners - a.learners);
      const unmapped = total - mapped;

      const sources: Array<{ source: string; learners: number }> = [];
      let manualOverrides = 0;
      for (const r of sourceRows) {
        const n = Number(r.learners);
        const src = r.source ?? "unset";
        if (r.source === MANUAL_SOURCE) manualOverrides += n;
        sources.push({ source: src, learners: n });
      }
      sources.sort((a, b) => b.learners - a.learners);

      // Per-school mapping status (learners.school_id → schools). Learners with
      // no school assignment are aggregated under a null bucket the UI labels
      // "Unassigned" so nothing is silently dropped.
      const bySchoolRows = await db
        .select({
          schoolId: learners.schoolId,
          schoolName: schools.name,
          mapped: sql<number>`count(*) filter (where ${learners.curriculumFramework} is not null)`,
          unmapped: sql<number>`count(*) filter (where ${learners.curriculumFramework} is null)`,
        })
        .from(learners)
        .leftJoin(schools, eq(learners.schoolId, schools.id))
        .where(eq(learners.tenantId, tid))
        .groupBy(learners.schoolId, schools.name)
        .orderBy(asc(schools.name));
      const bySchool = bySchoolRows.map((r: any) => ({
        schoolId: r.schoolId ?? null,
        schoolName: r.schoolName ?? null,
        mapped: Number(r.mapped),
        unmapped: Number(r.unmapped),
      }));

      await auditRead(db, "district_curriculum_view", req, {
        totalLearners: total,
        mapped,
        unmapped,
        frameworks: distribution.length,
      });

      const readAt = new Date().toISOString();
      return {
        policy,
        // C2 (additive): the policy's write version — send it back as
        // `expectedVersion` on PUT …/policy to refuse a stale overwrite.
        policyVersion: curriculumPolicyVersion(tenant?.settings ?? null),
        readAt,
        sourceAsOf: readAt,
        summary: {
          totalLearners: total,
          mapped,
          unmapped,
          manualOverrides,
          mappedPct: total > 0 ? Math.round((mapped / total) * 100) : 0,
        },
        distribution,
        sources,
        bySchool,
      };
    },
  );

  // --- UNMAPPED LEARNERS -------------------------------------------
  app.get(
    "/api/district/curriculum/unmapped",
    { schema: getDistrictCurriculumUnmappedSchema },
    async (req: any, reply: any) => {
      if (!ensureDistrictPermission(req, reply, Permission.DistrictRead)) return;
      const tid = req.tenantId;
      const { page: pageStr, pageSize: pageSizeStr, search } = (req.query || {}) as {
        page?: string;
        pageSize?: string;
        search?: string;
      };
      const page = Math.max(1, Number.parseInt(pageStr ?? "1", 10) || 1);
      const pageSize = Math.min(100, Math.max(1, Number.parseInt(pageSizeStr ?? "25", 10) || 25));

      const conditions: any[] = [eq(learners.tenantId, tid), isNull(learners.curriculumFramework)];
      if (search) conditions.push(ilike(learners.name, `%${search}%`));
      const where = and(...conditions);

      const [totalRow] = await db.select({ c: count() }).from(learners).where(where);
      const total = Number(totalRow?.c ?? 0);

      const rows = await db
        .select({
          id: learners.id,
          name: learners.name,
          gradeLevel: learners.gradeLevel,
          schoolId: learners.schoolId,
          schoolName: schools.name,
          jurisdiction: learners.jurisdiction,
        })
        .from(learners)
        .leftJoin(schools, eq(learners.schoolId, schools.id))
        .where(where)
        .orderBy(asc(learners.name))
        .limit(pageSize)
        .offset((page - 1) * pageSize);

      await auditRead(db, "district_curriculum_unmapped_view", req, { returned: rows.length, total });

      return {
        learners: rows.map((r: any) => ({
          id: r.id,
          name: r.name,
          gradeLevel: r.gradeLevel ?? null,
          schoolName: r.schoolName ?? null,
          jurisdiction: r.jurisdiction ?? null,
        })),
        total,
        page,
        pageSize,
      };
    },
  );

  // --- LOCATION PREVIEW --------------------------------------------
  app.get(
    "/api/district/curriculum/location-preview",
    { schema: getDistrictCurriculumLocationPreviewSchema },
    async (req: any, reply: any) => {
      if (!ensureDistrictPermission(req, reply, Permission.DistrictRead)) return;
      const { zipCode, country } = (req.query || {}) as { zipCode?: string; country?: string };
      if (!zipCode && !country) {
        return reply.status(400).send({ error: "zipCode or country is required" });
      }
      const result = await lookupCurriculumAsync({ zipCode, country });
      return {
        curriculumFramework: result.curriculumFramework,
        standards: result.standards,
        state: result.state ?? null,
        region: result.region ?? null,
        districtName: result.districtName ?? null,
        source: result.curriculumAlignment?.source ?? "default",
      };
    },
  );

  // --- EDIT POLICY -------------------------------------------------
  app.put(
    "/api/district/curriculum/policy",
    { schema: updateDistrictCurriculumPolicySchema },
    async (req: any, reply: any) => {
      if (!ensureDistrictPermission(req, reply, Permission.UserManage)) return;
      const tid = req.tenantId;
      const body = (req.body || {}) as {
        mode?: string;
        defaultCurriculum?: string | null;
        allowSchoolOverrides?: boolean;
        allowManualOverrides?: boolean;
        unmappedLearnerBehavior?: string;
      };

      const ALLOWED_MODES = ["location_based", "district_default", "manual"];
      const ALLOWED_UNMAPPED = ["manual_review", "auto_default", "block"];
      if (body.mode !== undefined && !ALLOWED_MODES.includes(body.mode)) {
        return reply.status(400).send({ error: `mode must be one of ${ALLOWED_MODES.join(", ")}` });
      }
      if (
        body.unmappedLearnerBehavior !== undefined &&
        !ALLOWED_UNMAPPED.includes(body.unmappedLearnerBehavior)
      ) {
        return reply
          .status(400)
          .send({ error: `unmappedLearnerBehavior must be one of ${ALLOWED_UNMAPPED.join(", ")}` });
      }

      const expectedVersion = (body as { expectedVersion?: unknown }).expectedVersion;
      if (
        expectedVersion !== undefined &&
        (typeof expectedVersion !== "number" || !Number.isInteger(expectedVersion) || expectedVersion < 0)
      ) {
        return reply
          .status(422)
          .send({ error: "expectedVersion must be a non-negative integer", code: "invalid_expected_version" });
      }

      // C2: the policy write, its hash-chained audit row and the operation
      // receipt commit in ONE transaction (the audit used to be written
      // after the update, and its failure left an unaudited change). The
      // tenant row is locked so concurrent writers serialize on `version`.
      const names = await resolvePrincipalDisplayNames(db, [req.user.sub, req.user.impersonatedBy]);
      let out: any;
      try {
        out = await runAdminOperation<{ prior: any; nextPolicy: any; version: number }>(db, {
          ...districtOperationActors(req.user),
          tenantId: tid,
          capability: "district.curriculum_policy.update",
          resourceType: "district_settings",
          resourceId: tid,
          resourceNameOf: () => "Curriculum policy",
          sourceService: IDENTITY_SOURCE,
          ipAddress: req.ip ?? null,
          userAgent: (req.headers["user-agent"] as string) ?? null,
          mutate: async (tx: any) => {
            const [tenant] = await tx
              .select({ settings: tenants.settings })
              .from(tenants)
              .where(eq(tenants.id, tid))
              .limit(1)
              .for("update");
            if (!tenant) throw new OperationConflictError("District not found", { code: "district_not_found" });
            const settings = (tenant.settings as Record<string, unknown>) ?? {};
            const currentVersion = curriculumPolicyVersion(settings);
            if (expectedVersion !== undefined && expectedVersion !== currentVersion) {
              throw new OperationConflictError("The curriculum policy changed since you loaded it.", {
                code: "VERSION_CONFLICT",
                currentVersion,
              });
            }
            const prior = resolveCurriculumPolicy(settings);
            const nextPolicy = mergeCurriculumPolicy(body, prior);
            const version = currentVersion + 1;
            await tx
              .update(tenants)
              .set({
                settings: { ...settings, curriculumPolicy: nextPolicy, curriculumPolicyVersion: version },
                updatedAt: new Date(),
              })
              .where(eq(tenants.id, tid));
            return { prior, nextPolicy, version };
          },
          audit: (r) => ({
            action: "district.curriculum_policy_updated",
            details: { from: r.prior, to: r.nextPolicy, version: r.version },
          }),
          receipt: () => ({ actionLabel: "Update curriculum policy" }),
        });
      } catch (err) {
        if (err instanceof OperationConflictError) {
          const details = err.details as { code?: string; currentVersion?: number };
          if (details.code === "district_not_found") {
            return reply.status(404).send({ error: "District not found", code: "district_not_found" });
          }
          return reply.status(409).send({ error: err.message, ...details });
        }
        throw err;
      }
      if (out.replayed) return reply.status(out.status).send(out.body);
      const { prior, nextPolicy, version } = out.result;

      // Cosmetic activity feed row (the compliance audit row above is
      // transactional).
      await appendAudit(db, "district_activity_log", districtActivityLog, {
        tenantId: tid,
        action: "district.curriculum_policy_updated",
        actorId: req.user.sub,
        actorName: req.user.name || req.user.email,
        onBehalfOfId: null,
        resourceType: "district_settings",
        resourceId: tid,
        details: { from: prior, to: nextPolicy, version },
      });

      return {
        success: true,
        policy: { ...nextPolicy, source: "configured" as const },
        version,
        operationId: out.operation.operationId,
        operation: out.operation,
        receipt: toOperationReceiptWire(out.receipt, names),
      };
    },
  );
}

/** The curriculum policy's write version (0 until the first write). */
function curriculumPolicyVersion(settings: unknown): number {
  const v = (settings as Record<string, unknown> | null)?.curriculumPolicyVersion;
  return typeof v === "number" && Number.isInteger(v) && v >= 0 ? v : 0;
}

/** Merge a PUT body onto the prior policy (unset fields keep their value). */
function mergeCurriculumPolicy(body: any, prior: any) {
  return {
    mode: body.mode ?? prior.mode,
    defaultCurriculum:
      body.defaultCurriculum !== undefined ? body.defaultCurriculum : prior.defaultCurriculum,
    allowSchoolOverrides:
      body.allowSchoolOverrides !== undefined ? body.allowSchoolOverrides : prior.allowSchoolOverrides,
    allowManualOverrides:
      body.allowManualOverrides !== undefined ? body.allowManualOverrides : prior.allowManualOverrides,
    unmappedLearnerBehavior: body.unmappedLearnerBehavior ?? prior.unmappedLearnerBehavior,
  };
}
