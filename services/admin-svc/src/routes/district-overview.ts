/**
 * District overview read model — real, district-scoped aggregates for the
 * district dashboard (apps/web-admin/app/district). No mock reads: KPIs,
 * learners-by-school, the named pilot list, the 90-day learner-progress trend
 * (from the district_mastery_daily snapshot), recent activity, and the
 * rostering banner all come from district-tenant tables.
 */
import type { FastifyInstance } from "fastify";
import {
  caseloadAssignments,
  districtActivityLog,
  districtAdminInvites,
  districtMasteryDaily,
  districtSettings,
  integrationConnections,
  interventions,
  iepGoals,
  iepProfiles,
  learners,
  pilotProgramSchools,
  pilotPrograms,
  schools,
  securityControls,
  tenants,
  adminAuditLog,
  appendAudit,
} from "@aivo/db";
import { verifyJWT } from "@aivo/security";
import { and, count, desc, eq, gte, isNotNull, isNull, lt } from "drizzle-orm";

const TREND_WINDOW_DAYS = 90;
const DAY_MS = 24 * 60 * 60 * 1000;
// Sponsor-org admins (nonprofit / foundation) are district-equivalent: they
// land on the SAME district console, whose landing widget is this overview.
// identity-svc's shared /api/district/* hook already admits them
// (hooks/require-district-admin.ts) — omitting them HERE 403'd the console
// landing page the moment a provisioned sponsor admin first signed in.
// Like district admins they are tenant-pinned below (no cross-tenant reads).
const ALLOWED_ROLES = new Set([
  "DISTRICT_ADMIN",
  "PLATFORM_ADMIN",
  "NONPROFIT_ADMIN",
  "FOUNDATION_ADMIN",
]);

/**
 * Same early-warning window as the SPED workspace
 * (services/admin-svc/src/routes/school-overview.ts UPCOMING_REVIEW_WINDOW_DAYS).
 * Kept duplicated rather than shared because the school-overview module
 * doesn't export it; the district roll-up reuses the convention so a
 * district admin's "due in the next ~4 months" matches what a SPED
 * lead sees in their own workspace.
 */
const SPED_REVIEW_WINDOW_DAYS = 120;

/** SIS connection states that count as "rostering connected". */
const CONNECTED_SIS_STATUSES = new Set(["authorized", "active", "syncing"]);

async function requireDistrictAdmin(req: any, reply: any, districtId: string) {
  const auth = req.headers.authorization as string | undefined;
  if (!auth?.startsWith("Bearer ")) {
    reply.code(401).send({ error: "missing_bearer_token" });
    return null;
  }
  try {
    const payload = (await verifyJWT(auth.slice(7).trim())) as {
      sub: string;
      role: string;
      tenantId: string;
      email?: string;
      impersonatedBy?: string;
    };
    if (!ALLOWED_ROLES.has(payload.role)) {
      reply.code(403).send({ error: "forbidden", required_roles: [...ALLOWED_ROLES] });
      return null;
    }
    // Tenant ownership: everyone except PLATFORM_ADMIN (intentionally
    // cross-tenant) may only read their OWN tenant's overview — district
    // admins AND sponsor-org admins alike.
    if (payload.role !== "PLATFORM_ADMIN" && payload.tenantId !== districtId) {
      reply.code(403).send({ error: "forbidden_cross_tenant" });
      return null;
    }
    return payload;
  } catch {
    reply.code(401).send({ error: "invalid_token" });
    return null;
  }
}

function complianceBand(score: number): string {
  if (score >= 95) return "Excellent";
  if (score >= 85) return "Good";
  if (score >= 70) return "Fair";
  return "Needs attention";
}

/** Human title + icon hint for a recent-activity row. */
function activityPresentation(action: string): { title: string; icon: string } {
  const map: Record<string, { title: string; icon: string }> = {
    "sis.sync.completed": { title: "SIS sync completed", icon: "sync" },
    "admin.invited": { title: "New admin invited", icon: "user" },
    "report.generated": { title: "District report generated", icon: "report" },
    "compliance.check.passed": { title: "Compliance check passed", icon: "shield" },
    "school.created": { title: "School added", icon: "school" },
    "branding.updated": { title: "Branding updated", icon: "report" },
  };
  if (map[action]) return map[action];
  const title = action
    .split(/[._]/)
    .join(" ")
    .replace(/^\w/, (c) => c.toUpperCase());
  return { title, icon: "default" };
}

/**
 * Sensitive-read audit (Phase 5 hardening, mirror of school-overview's
 * auditSpedRead helper from Inc 35). The DistrictOverview response
 * carries learner-count data (learnersBySchool, spedSummary.bySchool
 * per-school breakdown) and recent activity rows that reference
 * district staff and learners; each fetch is a sensitive read that
 * should leave an audit trail. Best-effort: a failed audit write must
 * NOT block the response — district admins viewing their overview
 * must never get a 500 because the audit table briefly went sideways.
 */
async function auditDistrictRead(
  db: any,
  actor: {
    sub: string;
    role: string;
    tenantId: string;
    email?: string;
    impersonatedBy?: string;
  },
  districtId: string,
  details: Record<string, unknown>,
): Promise<void> {
  try {
    await appendAudit(db, "admin_audit_log", adminAuditLog, {
      action: "district_overview_view",
      actorId: actor.impersonatedBy || actor.sub,
      actorEmail: actor.email || "",
      actorRole: actor.role,
      onBehalfOfId: actor.impersonatedBy ? actor.sub : null,
      resourceType: "district",
      resourceId: districtId,
      details,
      ipAddress: null,
      userAgent: null,
      tenantId: actor.tenantId ?? null,
    });
  } catch {
    /* best-effort — read continues even when audit write fails */
  }
}

export function registerDistrictOverviewRoutes(app: FastifyInstance, db: any) {
  app.get<{ Params: { districtId: string } }>(
    "/admin/districts/:districtId/overview",
    async (req, reply) => {
      const tid = req.params.districtId;
      const actor = await requireDistrictAdmin(req, reply, tid);
      if (!actor) return;
      const now = new Date();
      const thirtyDaysAgo = new Date(now.getTime() - 30 * DAY_MS);
      const trendSince = new Date(now.getTime() - (TREND_WINDOW_DAYS - 1) * DAY_MS);
      trendSince.setUTCHours(0, 0, 0, 0);
      const trendSinceKey = trendSince.toISOString().slice(0, 10);

      // SPED roll-up window (Inc 33): same as the school-overview SPED
      // workspace so a district admin sees the same "due in the next ~4
      // months" boundary their SPED leads do.
      const spedReviewWindowEnd = new Date(
        now.getTime() + SPED_REVIEW_WINDOW_DAYS * DAY_MS,
      );
      const oneYearAgo = new Date(now.getTime() - 365 * DAY_MS);

      const [
        tenantRow,
        schoolRows,
        learnerRows,
        programRows,
        programSchoolRows,
        trendRows,
        activityRows,
        sisRows,
        inviteRows,
        controlRows,
        [settingsRow],
        [spedActiveIepGoalsRow],
        [spedActiveCaseloadRow],
        [spedUpcomingReviewsRow],
        [spedActiveInterventionsRow],
        spedIepGoalsBySchoolRows,
        spedCaseloadBySchoolRows,
        spedReviewsBySchoolRows,
        spedInterventionsBySchoolRows,
      ] = await Promise.all([
        db.select({ name: tenants.name }).from(tenants).where(eq(tenants.id, tid)),
        db
          .select({ id: schools.id, name: schools.name, createdAt: schools.createdAt })
          .from(schools)
          .where(eq(schools.tenantId, tid)),
        db
          .select({ id: learners.id, schoolId: learners.schoolId, createdAt: learners.createdAt })
          .from(learners)
          .where(eq(learners.tenantId, tid)),
        db
          .select({
            id: pilotPrograms.id,
            name: pilotPrograms.name,
            status: pilotPrograms.status,
            leadSchoolId: pilotPrograms.leadSchoolId,
            enrolledLearners: pilotPrograms.enrolledLearners,
            createdAt: pilotPrograms.createdAt,
          })
          .from(pilotPrograms)
          .where(eq(pilotPrograms.tenantId, tid)),
        db
          .select({ programId: pilotProgramSchools.programId, schoolId: pilotProgramSchools.schoolId })
          .from(pilotProgramSchools)
          .innerJoin(pilotPrograms, eq(pilotProgramSchools.programId, pilotPrograms.id))
          .where(eq(pilotPrograms.tenantId, tid)),
        db
          .select({
            day: districtMasteryDaily.day,
            mastery: districtMasteryDaily.mastery,
            onTrack: districtMasteryDaily.onTrack,
            atRisk: districtMasteryDaily.atRisk,
            needsSupport: districtMasteryDaily.needsSupport,
          })
          .from(districtMasteryDaily)
          .where(and(eq(districtMasteryDaily.tenantId, tid), gte(districtMasteryDaily.day, trendSinceKey)))
          .orderBy(districtMasteryDaily.day),
        db
          .select({
            id: districtActivityLog.id,
            action: districtActivityLog.action,
            resourceType: districtActivityLog.resourceType,
            actorName: districtActivityLog.actorName,
            details: districtActivityLog.details,
            createdAt: districtActivityLog.createdAt,
          })
          .from(districtActivityLog)
          .where(eq(districtActivityLog.tenantId, tid))
          .orderBy(desc(districtActivityLog.createdAt))
          .limit(6),
        db
          .select({
            externalOrgId: integrationConnections.externalOrgId,
            status: integrationConnections.status,
          })
          .from(integrationConnections)
          .where(
            and(
              eq(integrationConnections.tenantId, tid),
              eq(integrationConnections.connectorType, "sis"),
            ),
          ),
        db
          .select({ id: districtAdminInvites.id })
          .from(districtAdminInvites)
          .where(and(eq(districtAdminInvites.tenantId, tid), isNull(districtAdminInvites.revokedAt))),
        db.select({ status: securityControls.status }).from(securityControls),
        db.select({ branding: districtSettings.branding }).from(districtSettings).where(eq(districtSettings.tenantId, tid)),
        // SPED roll-up (Inc 33). Active IEP goals across the district —
        // mirrors the school-overview equivalent but unscoped from any
        // single school. JOIN through learners.tenant_id because
        // iep_goals has no direct tenant column.
        db
          .select({ count: count() })
          .from(iepGoals)
          .innerJoin(learners, eq(iepGoals.learnerId, learners.id))
          .where(
            and(
              eq(learners.tenantId, tid),
              eq(iepGoals.status, "active"),
            ),
          ),
        // Active caseload assignments across the district. The
        // caseload_assignments.tenantId column already lives at the
        // district tenant level so no join needed for the count.
        db
          .select({ count: count() })
          .from(caseloadAssignments)
          .where(
            and(
              eq(caseloadAssignments.tenantId, tid),
              eq(caseloadAssignments.status, "active"),
            ),
          ),
        // Upcoming + overdue IEP reviews (same 365-day-back / 120-day-
        // forward window as the school workspace so a district admin's
        // metric matches what their SPED leads see).
        db
          .select({ count: count() })
          .from(iepProfiles)
          .innerJoin(learners, eq(iepProfiles.learnerId, learners.id))
          .where(
            and(
              eq(learners.tenantId, tid),
              isNotNull(iepProfiles.reviewDate),
              eq(iepProfiles.lifecycleState, "finalised"),
              gte(iepProfiles.reviewDate, oneYearAgo),
              lt(iepProfiles.reviewDate, spedReviewWindowEnd),
            ),
          ),
        // Active interventions across the district. interventions has
        // no tenant column — scope via learners.
        db
          .select({ count: count() })
          .from(interventions)
          .innerJoin(learners, eq(interventions.learnerId, learners.id))
          .where(
            and(
              eq(learners.tenantId, tid),
              eq(interventions.status, "active"),
            ),
          ),
        // Per-school SPED breakdown (Inc 34b). Same 4 metrics as the
        // top-level spedSummary but GROUPed BY learners.school_id so
        // the district console can render a school-by-school table.
        // Schools with NULL school_id (learners not yet rostered to a
        // school) are dropped from the rollup — they show on the
        // top-level totals but can't anchor a per-school row.
        db
          .select({ schoolId: learners.schoolId, count: count() })
          .from(iepGoals)
          .innerJoin(learners, eq(iepGoals.learnerId, learners.id))
          .where(
            and(
              eq(learners.tenantId, tid),
              eq(iepGoals.status, "active"),
              isNotNull(learners.schoolId),
            ),
          )
          .groupBy(learners.schoolId),
        db
          .select({ schoolId: caseloadAssignments.schoolId, count: count() })
          .from(caseloadAssignments)
          .where(
            and(
              eq(caseloadAssignments.tenantId, tid),
              eq(caseloadAssignments.status, "active"),
              isNotNull(caseloadAssignments.schoolId),
            ),
          )
          .groupBy(caseloadAssignments.schoolId),
        db
          .select({ schoolId: learners.schoolId, count: count() })
          .from(iepProfiles)
          .innerJoin(learners, eq(iepProfiles.learnerId, learners.id))
          .where(
            and(
              eq(learners.tenantId, tid),
              isNotNull(iepProfiles.reviewDate),
              eq(iepProfiles.lifecycleState, "finalised"),
              gte(iepProfiles.reviewDate, oneYearAgo),
              lt(iepProfiles.reviewDate, spedReviewWindowEnd),
              isNotNull(learners.schoolId),
            ),
          )
          .groupBy(learners.schoolId),
        db
          .select({ schoolId: learners.schoolId, count: count() })
          .from(interventions)
          .innerJoin(learners, eq(interventions.learnerId, learners.id))
          .where(
            and(
              eq(learners.tenantId, tid),
              eq(interventions.status, "active"),
              isNotNull(learners.schoolId),
            ),
          )
          .groupBy(learners.schoolId),
      ]);

      const schoolNameById = new Map<string, string>(
        (schoolRows as Array<{ id: string; name: string }>).map((s) => [s.id, s.name]),
      );

      // KPI deltas (rows created in the last 30 days).
      const schoolsDelta = (schoolRows as Array<{ createdAt: Date | string }>).filter(
        (s) => new Date(s.createdAt) >= thirtyDaysAgo,
      ).length;
      const learnersDelta = (learnerRows as Array<{ createdAt: Date | string }>).filter(
        (l) => new Date(l.createdAt) >= thirtyDaysAgo,
      ).length;

      // Learners grouped by school → top 5 + "Other (N schools)".
      const bySchool = new Map<string, number>();
      for (const l of learnerRows as Array<{ schoolId: string | null }>) {
        if (!l.schoolId) continue;
        bySchool.set(l.schoolId, (bySchool.get(l.schoolId) ?? 0) + 1);
      }
      const ranked = [...bySchool.entries()]
        .map(([id, learnersCount]) => ({ schoolId: id, name: schoolNameById.get(id) ?? "Unknown", learners: learnersCount }))
        .sort((a, b) => b.learners - a.learners);
      const top = ranked.slice(0, 5);
      const rest = ranked.slice(5);
      const slices = [...top];
      if (rest.length > 0) {
        slices.push({
          schoolId: "other",
          name: `Other (${rest.length} ${rest.length === 1 ? "school" : "schools"})`,
          learners: rest.reduce((sum, r) => sum + r.learners, 0),
        });
      }
      const learnersBySchoolTotal = slices.reduce((sum, s) => sum + s.learners, 0);

      // Pilot list: schools-per-program + lead-school label.
      const schoolsPerProgram = new Map<string, number>();
      for (const ps of programSchoolRows as Array<{ programId: string }>) {
        schoolsPerProgram.set(ps.programId, (schoolsPerProgram.get(ps.programId) ?? 0) + 1);
      }
      const statusRank: Record<string, number> = { active: 0, starting_soon: 1, paused: 2, completed: 3 };
      const pilotList = (
        programRows as Array<{
          id: string;
          name: string;
          status: string;
          leadSchoolId: string | null;
          enrolledLearners: number;
        }>
      )
        .map((p) => {
          const schoolCount = schoolsPerProgram.get(p.id) ?? 0;
          return {
            id: p.id,
            name: p.name,
            status: p.status,
            learners: Number(p.enrolledLearners ?? 0),
            leadSchool: p.leadSchoolId ? schoolNameById.get(p.leadSchoolId) ?? null : null,
            extraSchools: Math.max(0, schoolCount - 1),
          };
        })
        .sort((a, b) => (statusRank[a.status] ?? 9) - (statusRank[b.status] ?? 9) || b.learners - a.learners);
      // "Active pilots" = every running pilot (active + starting soon + paused);
      // only completed pilots drop out of the count.
      const activePilots = (programRows as Array<{ status: string }>).filter(
        (p) => p.status !== "completed",
      ).length;
      const pilotsDelta = (programRows as Array<{ createdAt: Date | string }>).filter(
        (p) => new Date(p.createdAt) >= thirtyDaysAgo,
      ).length;

      // Compliance score from the control register (implemented=1, partial=0.5).
      const controls = controlRows as Array<{ status: string }>;
      let compliancePts = 0;
      for (const c of controls) {
        if (c.status === "implemented") compliancePts += 1;
        else if (c.status === "partial") compliancePts += 0.5;
      }
      const complianceScore = controls.length > 0 ? Math.round((compliancePts / controls.length) * 100) : 0;

      // Rostering: schools with an active SIS connection (externalOrgId = school id).
      const rosteredSchoolIds = new Set<string>();
      for (const c of sisRows as Array<{ externalOrgId: string | null; status: string }>) {
        if (c.externalOrgId && CONNECTED_SIS_STATUSES.has(c.status)) rosteredSchoolIds.add(c.externalOrgId);
      }
      const rosteredCount = [...rosteredSchoolIds].filter((id) => schoolNameById.has(id)).length;
      const schoolsNotRostered = Math.max(0, (schoolRows as unknown[]).length - rosteredCount);

      // Branding configured = any non-empty branding key.
      const branding = (settingsRow?.branding ?? {}) as Record<string, unknown>;
      const brandingDone = Object.values(branding).some((v) => v !== null && v !== undefined && v !== "");

      // Continuous zero-filled 90-day trend (UTC days).
      const trendByDay = new Map<string, { mastery: number; onTrack: number; atRisk: number; needsSupport: number }>();
      for (const r of trendRows as Array<{ day: string; mastery: number; onTrack: number; atRisk: number; needsSupport: number }>) {
        trendByDay.set(String(r.day).slice(0, 10), {
          mastery: Number(r.mastery),
          onTrack: Number(r.onTrack),
          atRisk: Number(r.atRisk),
          needsSupport: Number(r.needsSupport),
        });
      }
      const trend = Array.from({ length: TREND_WINDOW_DAYS }, (_, index) => {
        const key = new Date(trendSince.getTime() + index * DAY_MS).toISOString().slice(0, 10);
        const point = trendByDay.get(key);
        return {
          day: key,
          mastery: point?.mastery ?? 0,
          onTrack: point?.onTrack ?? 0,
          atRisk: point?.atRisk ?? 0,
          needsSupport: point?.needsSupport ?? 0,
        };
      });
      const hasTrend = trendRows.length > 0;

      const recentActivity = (
        activityRows as Array<{
          id: string;
          action: string;
          resourceType: string;
          actorName: string | null;
          details: Record<string, unknown> | null;
          createdAt: Date | string;
        }>
      ).map((r) => {
        const present = activityPresentation(r.action);
        const detailObj = (r.details ?? {}) as Record<string, unknown>;
        const subtitle =
          (typeof detailObj.subtitle === "string" && detailObj.subtitle) ||
          (typeof detailObj.schoolName === "string" && detailObj.schoolName) ||
          r.actorName ||
          null;
        return {
          id: r.id,
          title: present.title,
          icon: present.icon,
          subtitle,
          createdAt: r.createdAt instanceof Date ? r.createdAt.toISOString() : String(r.createdAt),
        };
      });

      // Sensitive-read audit (Inc 38). The DistrictOverview includes
      // learner-count rollups (learnersBySchool slices) and the per-
      // school SPED breakdown (bySchool) that names schools alongside
      // their workload; both are read-side sensitive even though no
      // individual learner identity is in the payload. Details carry
      // counts only — never per-row identifiers — to keep the audit
      // row compact.
      await auditDistrictRead(db, actor, tid, {
        surface: "district_overview",
        schools: (schoolRows as unknown[]).length,
        learners: (learnerRows as unknown[]).length,
        activePilots,
        spedActiveIepGoals: Number(spedActiveIepGoalsRow?.count ?? 0),
        spedActiveCaseload: Number(spedActiveCaseloadRow?.count ?? 0),
        spedUpcomingReviews: Number(spedUpcomingReviewsRow?.count ?? 0),
        spedActiveInterventions: Number(spedActiveInterventionsRow?.count ?? 0),
      });

      return {
        districtId: tid,
        districtName: tenantRow[0]?.name ?? "District",
        generatedAt: now.toISOString(),
        windowDays: TREND_WINDOW_DAYS,
        schools: { total: (schoolRows as unknown[]).length, delta30d: schoolsDelta },
        learners: { total: (learnerRows as unknown[]).length, delta30d: learnersDelta },
        pilots: { activeTotal: activePilots, delta30d: pilotsDelta, list: pilotList },
        compliance: { score: complianceScore, band: complianceBand(complianceScore) },
        setupSignals: {
          schoolsCount: (schoolRows as unknown[]).length,
          adminsCount: (inviteRows as unknown[]).length,
          rosteringCount: rosteredCount,
          brandingDone,
        },
        trend,
        hasTrend,
        learnersBySchool: { total: learnersBySchoolTotal, slices },
        // SPED roll-up (Inc 33-34b). Top-level totals are district-wide
        // counts; `bySchool` is the per-school breakdown so the
        // district console can render a school-by-school table. Schools
        // with NO SPED workload across all four metrics are dropped
        // from the breakdown (the metric-collapsed empty row would be
        // noise). A school missing from `bySchool` may still appear in
        // `learnersBySchool` — they aren't constrained to match.
        spedSummary: {
          activeIepGoals: Number(spedActiveIepGoalsRow?.count ?? 0),
          activeCaseloadAssignments: Number(spedActiveCaseloadRow?.count ?? 0),
          upcomingIepReviews: Number(spedUpcomingReviewsRow?.count ?? 0),
          activeInterventions: Number(spedActiveInterventionsRow?.count ?? 0),
          reviewWindowDays: SPED_REVIEW_WINDOW_DAYS,
          bySchool: (() => {
            type Counts = {
              activeIepGoals: number;
              activeCaseloadAssignments: number;
              upcomingIepReviews: number;
              activeInterventions: number;
            };
            const bySchoolId = new Map<string, Counts>();
            const ensure = (id: string): Counts => {
              let c = bySchoolId.get(id);
              if (!c) {
                c = {
                  activeIepGoals: 0,
                  activeCaseloadAssignments: 0,
                  upcomingIepReviews: 0,
                  activeInterventions: 0,
                };
                bySchoolId.set(id, c);
              }
              return c;
            };
            for (const r of spedIepGoalsBySchoolRows as Array<{
              schoolId: string | null;
              count: number;
            }>) {
              if (r.schoolId) ensure(r.schoolId).activeIepGoals = Number(r.count);
            }
            for (const r of spedCaseloadBySchoolRows as Array<{
              schoolId: string | null;
              count: number;
            }>) {
              if (r.schoolId) ensure(r.schoolId).activeCaseloadAssignments = Number(r.count);
            }
            for (const r of spedReviewsBySchoolRows as Array<{
              schoolId: string | null;
              count: number;
            }>) {
              if (r.schoolId) ensure(r.schoolId).upcomingIepReviews = Number(r.count);
            }
            for (const r of spedInterventionsBySchoolRows as Array<{
              schoolId: string | null;
              count: number;
            }>) {
              if (r.schoolId) ensure(r.schoolId).activeInterventions = Number(r.count);
            }
            return [...bySchoolId.entries()]
              .map(([schoolId, c]) => ({
                schoolId,
                schoolName: schoolNameById.get(schoolId) ?? "Unknown",
                ...c,
              }))
              .sort(
                (a, b) =>
                  b.activeIepGoals - a.activeIepGoals
                  || b.activeCaseloadAssignments - a.activeCaseloadAssignments,
              );
          })(),
        },
        recentActivity,
        schoolsNotRostered,
      };
    },
  );
}
