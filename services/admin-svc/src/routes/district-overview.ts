/**
 * District overview read model — real, district-scoped aggregates for the
 * district dashboard (apps/web /admin). No mock reads: KPIs, learners-by-
 * school, the named pilot list, the 90-day learner-progress trend (from the
 * district_mastery_daily snapshot), recent activity, and the rostering banner
 * all come from district-tenant tables.
 *
 * Enterprise-admin redesign (SPEC §3/§17-1):
 *  - Every source resolves independently; a failed sub-read degrades its own
 *    card via the additive `readState` envelope instead of 500ing the page
 *    (closes P0-2).
 *  - PLATFORM_ADMIN is no longer admitted: operators reach customer consoles
 *    through impersonation tokens that carry the customer role and tenant pin
 *    (closes P0-4; the app layouts already document this boundary).
 *  - The compliance KPI is gated to `not_configured`: no tenant-scoped
 *    compliance evidence model exists, and the platform-global
 *    security_controls register must never render as a district's own score
 *    (closes P0-1).
 *  - Trend points carry `observed` so a day with no snapshot renders as a gap,
 *    never a fabricated zero (closes P0-3).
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
  tenants,
  adminAuditLog,
  appendAudit,
} from "@aivo/db";
import { verifyJWT } from "@aivo/security";
import type { AdminSourceRead, OrgKind } from "@aivo/admin-contracts";
import { and, count, desc, eq, gte, isNotNull, isNull, lt } from "drizzle-orm";
import {
  notConfigured,
  settle,
  sourceState,
  valueOr,
  type Settled,
} from "../lib/read-state.js";

const TREND_WINDOW_DAYS = 90;
const DAY_MS = 24 * 60 * 60 * 1000;
// Sponsor-org admins (nonprofit / foundation) are district-equivalent: they
// land on the SAME district console, whose landing widget is this overview.
// identity-svc's shared /api/district/* hook already admits them
// (hooks/require-district-admin.ts) — omitting them HERE 403'd the console
// landing page the moment a provisioned sponsor admin first signed in.
// Like district admins they are tenant-pinned below (no cross-tenant reads).
//
// PLATFORM_ADMIN is intentionally ABSENT (SPEC P0-4): operators reach this
// surface only through impersonation tokens minted by identity-svc, which
// carry the impersonated customer role + tenant pin. A raw operator token
// must be refused here exactly like any other non-customer role.
const ALLOWED_ROLES = new Set([
  "DISTRICT_ADMIN",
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
    // Tenant ownership: every admitted role — district admins AND sponsor-org
    // admins — may only read their OWN tenant's overview. There is no
    // cross-tenant bypass on this route (SPEC P0-4).
    if (payload.tenantId !== districtId) {
      reply.code(403).send({ error: "forbidden_cross_tenant" });
      return null;
    }
    return payload;
  } catch {
    reply.code(401).send({ error: "invalid_token" });
    return null;
  }
}

/**
 * Terminology-only org kind (admin design doc 02; @aivo/admin-contracts/org):
 * derived from the tenant row's type + optional settings.orgKind refinement,
 * mirroring identity-svc's resolveOrgType. Drives label substitution in the
 * client — never permissions or IA.
 */
function resolveOrgKind(tenantType: string | null | undefined, settings: unknown): OrgKind {
  const refined =
    settings && typeof settings === "object"
      ? (settings as Record<string, unknown>).orgKind
      : undefined;
  const kind = typeof refined === "string" ? refined.toLowerCase() : "";
  if (kind === "nonprofit" || kind === "foundation") return kind;
  if (kind === "district") return "district";
  if (tenantType === "B2B_NONPROFIT") return "nonprofit";
  if (tenantType === "B2B_FOUNDATION") return "foundation";
  return "district";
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
      const readAt = now.toISOString();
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
      const in7Days = new Date(now.getTime() + 7 * DAY_MS);
      const in30Days = new Date(now.getTime() + 30 * DAY_MS);
      const oneYearAgo = new Date(now.getTime() - 365 * DAY_MS);

      // Shared filter for SPED review-deadline counts: finalised IEPs with a
      // real review date inside the look-back window, bucketed client-side by
      // urgency below. All four buckets derive from the same reviewDate query
      // shape the school workspace uses (SPEC §7).
      const reviewCount = (upper: Date, lower?: Date) =>
        db
          .select({ count: count() })
          .from(iepProfiles)
          .innerJoin(learners, eq(iepProfiles.learnerId, learners.id))
          .where(
            and(
              eq(learners.tenantId, tid),
              isNotNull(iepProfiles.reviewDate),
              eq(iepProfiles.lifecycleState, "finalised"),
              gte(iepProfiles.reviewDate, lower ?? oneYearAgo),
              lt(iepProfiles.reviewDate, upper),
            ),
          );

      // ── independent source reads (SPEC §3: one failed sub-read degrades
      //    one card, never the page) ────────────────────────────────────────
      const [
        identityRes,
        schoolsRes,
        learnersRes,
        programsRes,
        programSchoolsRes,
        trendRes,
        activityRes,
        sisRes,
        invitesRes,
        settingsRes,
        spedIepGoalsRes,
        spedCaseloadRes,
        spedReviewsRes,
        spedInterventionsRes,
        spedOverdueRes,
        spedDue7Res,
        spedDue30Res,
        spedGoalsBySchoolRes,
        spedCaseloadBySchoolRes,
        spedReviewsBySchoolRes,
        spedInterventionsBySchoolRes,
      ] = await Promise.all([
        settle(() =>
          db
            .select({ name: tenants.name, type: tenants.type, settings: tenants.settings })
            .from(tenants)
            .where(eq(tenants.id, tid)),
        ),
        settle(() =>
          db
            .select({ id: schools.id, name: schools.name, createdAt: schools.createdAt })
            .from(schools)
            .where(eq(schools.tenantId, tid)),
        ),
        settle(() =>
          db
            .select({ id: learners.id, schoolId: learners.schoolId, createdAt: learners.createdAt })
            .from(learners)
            .where(eq(learners.tenantId, tid)),
        ),
        settle(() =>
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
        ),
        settle(() =>
          db
            .select({ programId: pilotProgramSchools.programId, schoolId: pilotProgramSchools.schoolId })
            .from(pilotProgramSchools)
            .innerJoin(pilotPrograms, eq(pilotProgramSchools.programId, pilotPrograms.id))
            .where(eq(pilotPrograms.tenantId, tid)),
        ),
        settle(() =>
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
        ),
        settle(() =>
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
        ),
        settle(() =>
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
        ),
        settle(() =>
          db
            .select({ id: districtAdminInvites.id })
            .from(districtAdminInvites)
            .where(and(eq(districtAdminInvites.tenantId, tid), isNull(districtAdminInvites.revokedAt))),
        ),
        settle(() =>
          db
            .select({ branding: districtSettings.branding })
            .from(districtSettings)
            .where(eq(districtSettings.tenantId, tid)),
        ),
        // SPED roll-up (Inc 33). Active IEP goals across the district —
        // mirrors the school-overview equivalent but unscoped from any
        // single school. JOIN through learners.tenant_id because
        // iep_goals has no direct tenant column.
        settle(() =>
          db
            .select({ count: count() })
            .from(iepGoals)
            .innerJoin(learners, eq(iepGoals.learnerId, learners.id))
            .where(and(eq(learners.tenantId, tid), eq(iepGoals.status, "active"))),
        ),
        // Active caseload assignments across the district. The
        // caseload_assignments.tenantId column already lives at the
        // district tenant level so no join needed for the count.
        settle(() =>
          db
            .select({ count: count() })
            .from(caseloadAssignments)
            .where(
              and(
                eq(caseloadAssignments.tenantId, tid),
                eq(caseloadAssignments.status, "active"),
              ),
            ),
        ),
        // Upcoming + overdue IEP reviews (same 365-day-back / 120-day-
        // forward window as the school workspace so a district admin's
        // metric matches what their SPED leads see).
        settle(() => reviewCount(spedReviewWindowEnd)),
        // Active interventions across the district. interventions has
        // no tenant column — scope via learners.
        settle(() =>
          db
            .select({ count: count() })
            .from(interventions)
            .innerJoin(learners, eq(interventions.learnerId, learners.id))
            .where(and(eq(learners.tenantId, tid), eq(interventions.status, "active"))),
        ),
        // Review-deadline urgency buckets (SPEC §7: overdue / ≤7d / ≤30d,
        // with the ≤120d window above). Real COUNTs — never derived from a
        // capped preview list.
        settle(() => reviewCount(now)),
        settle(() => reviewCount(in7Days, now)),
        settle(() => reviewCount(in30Days, now)),
        // Per-school SPED breakdown (Inc 34b). Same 4 metrics as the
        // top-level spedSummary but GROUPed BY learners.school_id so
        // the district console can render a school-by-school table.
        // Schools with NULL school_id (learners not yet rostered to a
        // school) are dropped from the rollup — they show on the
        // top-level totals but can't anchor a per-school row.
        settle(() =>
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
        ),
        settle(() =>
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
        ),
        settle(() =>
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
        ),
        settle(() =>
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
        ),
      ]);

      const identityRows = valueOr(identityRes, [] as Array<{ name: string; type: string | null; settings: unknown }>);
      const schoolRows = valueOr(schoolsRes, [] as Array<{ id: string; name: string; createdAt: Date | string }>);
      const learnerRows = valueOr(learnersRes, [] as Array<{ id: string; schoolId: string | null; createdAt: Date | string }>);
      const programRows = valueOr(programsRes, [] as Array<{
        id: string;
        name: string;
        status: string;
        leadSchoolId: string | null;
        enrolledLearners: number;
        createdAt: Date | string;
      }>);
      const programSchoolRows = valueOr(programSchoolsRes, [] as Array<{ programId: string; schoolId: string }>);
      const trendRows = valueOr(trendRes, [] as Array<{
        day: string;
        mastery: number;
        onTrack: number;
        atRisk: number;
        needsSupport: number;
      }>);
      const activityRows = valueOr(activityRes, [] as Array<{
        id: string;
        action: string;
        resourceType: string;
        actorName: string | null;
        details: Record<string, unknown> | null;
        createdAt: Date | string;
      }>);
      const sisRows = valueOr(sisRes, [] as Array<{ externalOrgId: string | null; status: string }>);
      const inviteRows = valueOr(invitesRes, [] as Array<{ id: string }>);
      const settingsRows = valueOr(settingsRes, [] as Array<{ branding: unknown }>);

      // ── envelope (SPEC §18-2, additive) ──────────────────────────────────
      const spedParts: Array<Settled<unknown>> = [
        spedIepGoalsRes,
        spedCaseloadRes,
        spedReviewsRes,
        spedInterventionsRes,
        spedOverdueRes,
        spedDue7Res,
        spedDue30Res,
        spedGoalsBySchoolRes,
        spedCaseloadBySchoolRes,
        spedReviewsBySchoolRes,
        spedInterventionsBySchoolRes,
      ];
      const sources: Record<string, AdminSourceRead> = {
        identity: sourceState(readAt, [identityRes], { empty: identityRows.length === 0 }),
        roster: sourceState(readAt, [schoolsRes, learnersRes], {
          empty: schoolRows.length === 0 && learnerRows.length === 0,
        }),
        pilots: sourceState(readAt, [programsRes, programSchoolsRes], {
          empty: programRows.length === 0,
        }),
        trend: sourceState(readAt, [trendRes], { empty: trendRows.length === 0 }),
        activity: sourceState(readAt, [activityRes], { empty: activityRows.length === 0 }),
        rosterSync: sourceState(readAt, [sisRes], { empty: sisRows.length === 0 }),
        setup: sourceState(readAt, [invitesRes, settingsRes]),
        sped: sourceState(readAt, spedParts),
        // District compliance renders `not_configured` until a TENANT-scoped
        // evidence model ships (SPEC P0-1/§12/§18-1). The platform-global
        // security_controls register is intentionally NOT read here.
        compliance: notConfigured(readAt, "tenant_evidence_model_missing"),
      };

      const schoolNameById = new Map<string, string>(
        schoolRows.map((s) => [s.id, s.name]),
      );

      // KPI deltas (rows created in the last 30 days). These are one-way
      // "added" counts, not a net comparison — the client labels them as
      // additions and never renders them as a trend delta (honesty rule 5).
      const schoolsDelta = schoolRows.filter(
        (s) => new Date(s.createdAt) >= thirtyDaysAgo,
      ).length;
      const learnersDelta = learnerRows.filter(
        (l) => new Date(l.createdAt) >= thirtyDaysAgo,
      ).length;

      // Learners grouped by school → top 5 named slices + an "others" rollup
      // the client localizes (SPEC P2-2: no server-authored display English).
      const bySchool = new Map<string, number>();
      for (const l of learnerRows) {
        if (!l.schoolId) continue;
        bySchool.set(l.schoolId, (bySchool.get(l.schoolId) ?? 0) + 1);
      }
      const ranked = [...bySchool.entries()]
        .map(([id, learnersCount]) => ({
          schoolId: id,
          name: schoolNameById.get(id) ?? null,
          learners: learnersCount,
        }))
        .sort((a, b) => b.learners - a.learners);
      const slices = ranked.slice(0, 5);
      const rest = ranked.slice(5);
      const others =
        rest.length > 0
          ? { schools: rest.length, learners: rest.reduce((sum, r) => sum + r.learners, 0) }
          : null;
      const learnersBySchoolTotal =
        slices.reduce((sum, s) => sum + s.learners, 0) + (others?.learners ?? 0);

      // Pilot list: schools-per-program + lead-school label.
      const schoolsPerProgram = new Map<string, number>();
      for (const ps of programSchoolRows) {
        schoolsPerProgram.set(ps.programId, (schoolsPerProgram.get(ps.programId) ?? 0) + 1);
      }
      const statusRank: Record<string, number> = { active: 0, starting_soon: 1, paused: 2, completed: 3 };
      const pilotList = programRows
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
      const activePilots = programRows.filter((p) => p.status !== "completed").length;
      const pilotsDelta = programRows.filter(
        (p) => new Date(p.createdAt) >= thirtyDaysAgo,
      ).length;

      // Rostering: schools with an active SIS connection (externalOrgId = school id).
      const rosteredSchoolIds = new Set<string>();
      for (const c of sisRows) {
        if (c.externalOrgId && CONNECTED_SIS_STATUSES.has(c.status)) rosteredSchoolIds.add(c.externalOrgId);
      }
      const rosteredCount = [...rosteredSchoolIds].filter((id) => schoolNameById.has(id)).length;
      const schoolsNotRostered = Math.max(0, schoolRows.length - rosteredCount);

      // Branding configured = any non-empty branding key.
      const branding = (settingsRows[0]?.branding ?? {}) as Record<string, unknown>;
      const brandingDone = Object.values(branding).some((v) => v !== null && v !== undefined && v !== "");

      // Continuous 90-day trend (UTC days). Days without a snapshot carry
      // observed:false — the client renders them as gaps, never zeros
      // (SPEC P0-3). The zero-filled values remain only for shape
      // compatibility during the migration.
      const trendByDay = new Map<string, { mastery: number; onTrack: number; atRisk: number; needsSupport: number }>();
      for (const r of trendRows) {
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
          observed: point !== undefined,
          mastery: point?.mastery ?? 0,
          onTrack: point?.onTrack ?? 0,
          atRisk: point?.atRisk ?? 0,
          needsSupport: point?.needsSupport ?? 0,
        };
      });
      const hasTrend = trendRows.length > 0;

      // Recent activity: the server ships the machine `action` code plus a
      // subtitle resolved from row details; the client owns all display
      // strings (SPEC P2-2 — no server-authored English titles).
      const recentActivity = activityRows.map((r) => {
        const detailObj = (r.details ?? {}) as Record<string, unknown>;
        const subtitle =
          (typeof detailObj.subtitle === "string" && detailObj.subtitle) ||
          (typeof detailObj.schoolName === "string" && detailObj.schoolName) ||
          r.actorName ||
          null;
        return {
          id: r.id,
          action: r.action,
          resourceType: r.resourceType,
          subtitle,
          createdAt: r.createdAt instanceof Date ? r.createdAt.toISOString() : String(r.createdAt),
        };
      });

      const countOf = (res: Settled<unknown>) =>
        Number(valueOr(res, [] as Array<{ count: number }>)[0]?.count ?? 0);

      // Sensitive-read audit (Inc 38). The DistrictOverview includes
      // learner-count rollups (learnersBySchool slices) and the per-
      // school SPED breakdown (bySchool) that names schools alongside
      // their workload; both are read-side sensitive even though no
      // individual learner identity is in the payload. Details carry
      // counts only — never per-row identifiers — to keep the audit
      // row compact.
      await auditDistrictRead(db, actor, tid, {
        surface: "district_overview",
        schools: schoolRows.length,
        learners: learnerRows.length,
        activePilots,
        spedActiveIepGoals: countOf(spedIepGoalsRes),
        spedActiveCaseload: countOf(spedCaseloadRes),
        spedUpcomingReviews: countOf(spedReviewsRes),
        spedActiveInterventions: countOf(spedInterventionsRes),
      });

      const identityRow = identityRows[0];

      return {
        districtId: tid,
        // Null when the tenant read failed or found no row — the client
        // renders its localized generic workspace label, never a canned name.
        districtName: identityRow?.name ?? null,
        orgKind: resolveOrgKind(identityRow?.type, identityRow?.settings),
        generatedAt: readAt,
        windowDays: TREND_WINDOW_DAYS,
        schools: { total: schoolRows.length, delta30d: schoolsDelta },
        learners: { total: learnerRows.length, delta30d: learnersDelta },
        pilots: { activeTotal: activePilots, delta30d: pilotsDelta, list: pilotList },
        // SPEC P0-1: never the platform SOC-2 register. The KPI renders its
        // state word until a tenant-scoped evidence model exists.
        compliance: { state: "not_configured" as const },
        setupSignals: {
          schoolsCount: schoolRows.length,
          adminsCount: inviteRows.length,
          rosteringCount: rosteredCount,
          brandingDone,
        },
        trend,
        hasTrend,
        learnersBySchool: { total: learnersBySchoolTotal, slices, others },
        // SPED roll-up (Inc 33-34b). Top-level totals are district-wide
        // counts; `bySchool` is the per-school breakdown so the
        // district console can render a school-by-school table. Schools
        // with NO SPED workload across all four metrics are dropped
        // from the breakdown (the metric-collapsed empty row would be
        // noise). A school missing from `bySchool` may still appear in
        // `learnersBySchool` — they aren't constrained to match.
        spedSummary: {
          activeIepGoals: countOf(spedIepGoalsRes),
          activeCaseloadAssignments: countOf(spedCaseloadRes),
          upcomingIepReviews: countOf(spedReviewsRes),
          activeInterventions: countOf(spedInterventionsRes),
          reviewWindowDays: SPED_REVIEW_WINDOW_DAYS,
          // Real urgency buckets (SPEC §7/§8): counted in the database, never
          // derived from a capped preview list.
          reviewBuckets: {
            overdue: countOf(spedOverdueRes),
            due7: countOf(spedDue7Res),
            due30: countOf(spedDue30Res),
            due120: countOf(spedReviewsRes),
          },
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
            for (const r of valueOr(spedGoalsBySchoolRes, [] as Array<{ schoolId: string | null; count: number }>)) {
              if (r.schoolId) ensure(r.schoolId).activeIepGoals = Number(r.count);
            }
            for (const r of valueOr(spedCaseloadBySchoolRes, [] as Array<{ schoolId: string | null; count: number }>)) {
              if (r.schoolId) ensure(r.schoolId).activeCaseloadAssignments = Number(r.count);
            }
            for (const r of valueOr(spedReviewsBySchoolRes, [] as Array<{ schoolId: string | null; count: number }>)) {
              if (r.schoolId) ensure(r.schoolId).upcomingIepReviews = Number(r.count);
            }
            for (const r of valueOr(spedInterventionsBySchoolRes, [] as Array<{ schoolId: string | null; count: number }>)) {
              if (r.schoolId) ensure(r.schoolId).activeInterventions = Number(r.count);
            }
            return [...bySchoolId.entries()]
              .map(([schoolId, c]) => ({
                schoolId,
                schoolName: schoolNameById.get(schoolId) ?? null,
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
        // Per-source read outcomes (SPEC §18-2, additive): which of the
        // payload's sources may render numbers, and which degrade to their
        // state word. Consumers MUST check this before rendering a figure.
        readState: { contractVersion: 1 as const, sources },
      };
    },
  );
}
