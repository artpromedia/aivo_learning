/**
 * District/school adaptive posture API (ADR 0011 Phase 9/11).
 *
 * Serves the materialized `district_adaptive_daily` read model — never a
 * live tenant-wide scan, never child-level rows. District and sponsor-org
 * admins see their own tenant; school admins and SPED leads see only
 * schools they hold an active assignment for. Small cells are suppressed
 * before serving. Rows carry generated_at/freshness so a stale rollup
 * renders as DELAYED, never as zero progress.
 */
import type { FastifyInstance } from "fastify";
import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { verifyJWT } from "@aivo/security";
import {
  districtAdaptiveDaily,
  resolveSchoolRecord,
  schoolAdminAssignments,
  type Database,
} from "@aivo/db";
import {
  SMALL_CELL_THRESHOLD,
  suppressSmallCells,
} from "../lib/district-adaptive-rollup.js";
import { requireDistrictAdminPolicy } from "../lib/owner-route-policy.js";

// PLATFORM_ADMIN is deliberately ABSENT (redesign P0-4): platform operators
// enter customer read models only via audited impersonation tokens that
// carry the customer role + tenant + impersonatedBy attribution.
const DISTRICT_ROLES = new Set([
  "DISTRICT_ADMIN",
  "NONPROFIT_ADMIN",
  "FOUNDATION_ADMIN",
]);
const SCHOOL_ROLES = new Set(["SCHOOL_ADMIN", "SPED_LEAD"]);

interface Claims {
  sub: string;
  role: string;
  tenantId: string;
}

export function registerDistrictAdaptiveRoutes(app: FastifyInstance, db: Database): void {
  app.get<{
    Params: { tenantId: string };
    Querystring: { days?: string; schoolId?: string };
  }>("/api/admin-svc/district/:tenantId/adaptive-daily", { preHandler: requireDistrictAdminPolicy }, async (req, reply) => {
    const auth = req.headers.authorization;
    if (!auth?.startsWith("Bearer ")) {
      return reply.code(401).send({ error: "missing_bearer_token" });
    }
    let claims: Claims;
    try {
      claims = (await verifyJWT(auth.slice(7).trim())) as Claims;
    } catch {
      return reply.code(401).send({ error: "invalid_token" });
    }
    // "current" resolves to the caller's OWN tenant from the verified
    // claims — the browser never supplies a tenant id it could edit.
    const tenantId =
      req.params.tenantId === "current" ? claims.tenantId : req.params.tenantId;
    if (!tenantId) return reply.code(400).send({ error: "tenant_unresolvable" });
    const isDistrict = DISTRICT_ROLES.has(claims.role);
    const isSchool = SCHOOL_ROLES.has(claims.role);
    if (!isDistrict && !isSchool) {
      return reply.code(403).send({ error: "forbidden" });
    }
    if (claims.tenantId !== tenantId) {
      return reply.code(403).send({ error: "forbidden_cross_tenant" });
    }

    // School-scoped staff read only the schools they actually administer —
    // tenant membership alone never widens to the whole district.
    let allowedSchoolIds: string[] | null = null;
    if (isSchool && !isDistrict) {
      const assignments = await db
        .select({ schoolId: schoolAdminAssignments.schoolId })
        .from(schoolAdminAssignments)
        .where(
          and(
            eq(schoolAdminAssignments.userId, claims.sub),
            eq(schoolAdminAssignments.tenantId, tenantId),
            isNull(schoolAdminAssignments.removedAt),
          ),
        );
      allowedSchoolIds = assignments.map((a) => a.schoolId);
      if (allowedSchoolIds.length === 0) {
        return reply.code(403).send({ error: "no_school_assignment" });
      }
    }

    // Fail closed BEFORE any read (school-scope canonicalization): a
    // client-selected school must be inside the caller's authority — an
    // assigned school for school-scoped staff, a school OF THIS TENANT for
    // district-family admins. Nothing is queried for a request that will
    // be refused.
    if (req.query.schoolId) {
      if (allowedSchoolIds && !allowedSchoolIds.includes(req.query.schoolId)) {
        return reply.code(403).send({ error: "school_not_assigned" });
      }
      if (isDistrict) {
        const record = await resolveSchoolRecord(db, req.query.schoolId);
        if (!record || record.tenantId !== tenantId) {
          return reply.code(403).send({ error: "school_not_in_tenant" });
        }
      }
    }

    const days = Math.min(90, Math.max(1, Number(req.query.days ?? 30)));
    const sinceDay = new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);

    const conditions = [
      eq(districtAdaptiveDaily.tenantId, tenantId),
      // day is a DATE column; string compare is safe for ISO dates.
      // eslint-disable-next-line drizzle/enforce-where -- composed below
    ];
    let rows = await db
      .select()
      .from(districtAdaptiveDaily)
      .where(
        and(
          ...conditions,
          req.query.schoolId
            ? eq(districtAdaptiveDaily.schoolId, req.query.schoolId)
            : allowedSchoolIds
              ? inArray(districtAdaptiveDaily.schoolId, allowedSchoolIds)
              : undefined,
        ),
      )
      .orderBy(desc(districtAdaptiveDaily.day))
      .limit(days * 64);
    rows = rows.filter((r) => String(r.day) >= sinceDay);

    const suppressed = rows.map((r) => suppressSmallCells(r));
    const newest = suppressed[0];
    const staleHours = newest
      ? (Date.now() - new Date(newest.generatedAt as unknown as string).getTime()) / 3_600_000
      : null;
    return {
      tenantId,
      days,
      smallCellThreshold: SMALL_CELL_THRESHOLD,
      // Degraded is DELAYED, never zero: consumers must render freshness.
      freshness:
        newest == null ? "unavailable" : staleHours != null && staleHours > 30 ? "delayed" : "fresh",
      generatedAt: newest?.generatedAt ?? null,
      rows: suppressed,
    };
  });
}
