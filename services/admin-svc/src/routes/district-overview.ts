/**
 * District overview read model — real, district-scoped aggregates for the
 * district dashboard (apps/web /admin). No mock reads: KPIs,
 * learners-by-school, the named pilot list, the 90-day learner-progress trend
 * (from the district_mastery_daily snapshot), recent activity, and the
 * rostering banner all come from district-tenant tables.
 *
 * Per-source read-state envelope (redesign P0-2 / SPEC §18-2): every logical
 * source resolves INDEPENDENTLY — a failed sub-read degrades its own section
 * to `unavailable` in the `sources` map and nulls its fields; it never 500s
 * the whole dashboard and never renders as a fabricated zero. The legacy
 * response fields are kept additively during the migration, except the two
 * honesty-critical shapes that MUST change:
 *
 *   - `compliance` no longer carries a score computed from the GLOBAL
 *     security_controls register (P0-1 — that table is AIVO's own platform
 *     SOC-2 posture and has no tenant column). Until a TENANT-scoped
 *     evidence model ships, compliance reports `state: "not_configured"`
 *     with score null and the approved district control model listed.
 *   - `trend` days carry `hasObservations` via `observedDays`; a period with
 *     no snapshot rows reports `hasTrend: false` and the UI must render
 *     empty, not an all-zero line (P0-3).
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
import { DISTRICT_CONTROLS, DISTRICT_OVERVIEW_CONTRACT } from "@aivo/admin-contracts";
import { verifyJWT } from "@aivo/security";
import { attempt, envelopeOf, type SourceEnvelope, type SourceReadState } from "../lib/source-read.js";
import { resolvePeriodWindow } from "../lib/period-window.js";
import { districtOverviewResponseSchema } from "./district-overview-schema.js";
import { and, count, desc, eq, gte, isNotNull, isNull, lt } from "drizzle-orm";


const TREND_WINDOW_DAYS = 90;
const DAY_MS = 24 * 60 * 60 * 1000;
// Period handling (redesign follow-up: the dashboard period control is REAL
// end-to-end): fixed windows validate against an allowlist; "term"/"year"
// resolve against the tenant's dated school-calendar terms; anything else
// falls back to the 90-day default with `periodResolution` saying why.
// See ../lib/period-window.ts.
// Sponsor-org admins (nonprofit / foundation) are district-equivalent: they
// land on the SAME district console, whose landing widget is this overview.
// identity-svc's shared /api/district/* hook already admits them
// (hooks/require-district-admin.ts) — omitting them HERE 403'd the console
// landing page the moment a provisioned sponsor admin first signed in.
// Like district admins they are tenant-pinned below (no cross-tenant reads).
//
// PLATFORM_ADMIN is deliberately ABSENT (redesign P0-4): this is a CUSTOMER
// read model. A platform operator reaches it only through the audited
// impersonation workflow, whose token carries the customer role being
// impersonated (DISTRICT_ADMIN / NONPROFIT_ADMIN / FOUNDATION_ADMIN), the
// customer tenant scope, and `impersonatedBy` operator attribution — so it
// passes this gate as the customer role and the audit trail distinguishes
// the operator from the customer actor.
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
    // Tenant ownership: every caller may only read their OWN tenant's
    // overview — district admins, sponsor-org admins, and impersonation
    // tokens alike (an impersonation token carries the CUSTOMER tenant).
    // There is no cross-tenant path through this route.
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
  app.get<{ Params: { districtId: string }; Querystring: { period?: string } }>(
    "/admin/districts/:districtId/overview",
    // Provider response contract (P0-E): the Fastify schema declares the
    // district-overview.v1 shape (additive-tolerant), and the provider
    // contract test validates the serialized output against the SHARED
    // zod contract in @aivo/admin-contracts so the two cannot drift.
    { schema: districtOverviewResponseSchema },
    async (req, reply) => {
      const tid = req.params.districtId;
      // Every response names its contract version so consumers (and
      // incident triage) can pin exactly which shape they received.
      reply.header(DISTRICT_OVERVIEW_CONTRACT.header, DISTRICT_OVERVIEW_CONTRACT.headerValue);
      const actor = await requireDistrictAdmin(req, reply, tid);
      if (!actor) return;
      const now = new Date();
      const readAt = now.toISOString();
      const thirtyDaysAgo = new Date(now.getTime() - 30 * DAY_MS);
      const periodResolution = await resolvePeriodWindow(
        db,
        tid,
        req.query?.period,
        TREND_WINDOW_DAYS,
        now,
      );
      const trendWindowDays = periodResolution.windowDays;
      const trendSince = new Date(now.getTime() - (trendWindowDays - 1) * DAY_MS);
      trendSince.setUTCHours(0, 0, 0, 0);
      const trendSinceKey = trendSince.toISOString().slice(0, 10);

      // SPED roll-up window (Inc 33): same as the school-overview SPED
      // workspace so a district admin sees the same "due in the next ~4
      // months" boundary their SPED leads do.
      const spedReviewWindowEnd = new Date(
        now.getTime() + SPED_REVIEW_WINDOW_DAYS * DAY_MS,
      );
      const oneYearAgo = new Date(now.getTime() - 365 * DAY_MS);

      // ------------------------------------------------------------------
      // Independent source reads (P0-2). Each logical source resolves on
      // its own; a failure degrades ONE section to `unavailable` in the
      // sources map — it never rejects, never 500s the page, and never
      // becomes a fabricated zero. Queries inside one source share a fate
      // deliberately (they are one read model).
      // ------------------------------------------------------------------
      const [
        tenantRead,
        schoolsRead,
        learnersRead,
        pilotsRead,
        trendRead,
        activityRead,
        sisRead,
        invitesRead,
        settingsRead,
        spedRead,
      ] = await Promise.all([
        attempt(() =>
          db
            .select({ name: tenants.name, type: tenants.type, seatLimit: tenants.seatLimit })
            .from(tenants)
            .where(eq(tenants.id, tid)),
        ),
        attempt(() =>
          db
            .select({ id: schools.id, name: schools.name, createdAt: schools.createdAt })
            .from(schools)
            .where(eq(schools.tenantId, tid)),
        ),
        attempt(() =>
          db
            .select({ id: learners.id, schoolId: learners.schoolId, createdAt: learners.createdAt })
            .from(learners)
            .where(eq(learners.tenantId, tid)),
        ),
        attempt(async () => {
          const [programRows, programSchoolRows] = await Promise.all([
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
          ]);
          return { programRows, programSchoolRows };
        }),
        attempt(() =>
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
        attempt(() =>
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
        attempt(() =>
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
        attempt(() =>
          db
            .select({ id: districtAdminInvites.id })
            .from(districtAdminInvites)
            .where(and(eq(districtAdminInvites.tenantId, tid), isNull(districtAdminInvites.revokedAt))),
        ),
        attempt(() =>
          db.select({ branding: districtSettings.branding }).from(districtSettings).where(eq(districtSettings.tenantId, tid)),
        ),
        // SPED roll-up (Inc 33-34b): totals + per-school breakdown. The
        // eight queries are ONE read model — they degrade together.
        attempt(async () => {
          const [
            [activeIepGoalsRow],
            [activeCaseloadRow],
            [upcomingReviewsRow],
            [activeInterventionsRow],
            iepGoalsBySchoolRows,
            caseloadBySchoolRows,
            reviewsBySchoolRows,
            interventionsBySchoolRows,
          ] = await Promise.all([
            db
              .select({ count: count() })
              .from(iepGoals)
              .innerJoin(learners, eq(iepGoals.learnerId, learners.id))
              .where(and(eq(learners.tenantId, tid), eq(iepGoals.status, "active"))),
            db
              .select({ count: count() })
              .from(caseloadAssignments)
              .where(
                and(
                  eq(caseloadAssignments.tenantId, tid),
                  eq(caseloadAssignments.status, "active"),
                ),
              ),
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
            db
              .select({ count: count() })
              .from(interventions)
              .innerJoin(learners, eq(interventions.learnerId, learners.id))
              .where(and(eq(learners.tenantId, tid), eq(interventions.status, "active"))),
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
          return {
            activeIepGoalsRow,
            activeCaseloadRow,
            upcomingReviewsRow,
            activeInterventionsRow,
            iepGoalsBySchoolRows,
            caseloadBySchoolRows,
            reviewsBySchoolRows,
            interventionsBySchoolRows,
          };
        }),
      ]);

      // ------------------------------------------------------------------
      // Assemble sections. Every derived field checks its inputs' read
      // state; a failed input nulls the section rather than zeroing it.
      // ------------------------------------------------------------------
      const schoolRows = schoolsRead.ok
        ? (schoolsRead.value as Array<{ id: string; name: string; createdAt: Date | string }>)
        : null;
      const learnerRows = learnersRead.ok
        ? (learnersRead.value as Array<{ id: string; schoolId: string | null; createdAt: Date | string }>)
        : null;

      const schoolNameById = new Map<string, string>(
        (schoolRows ?? []).map((s) => [s.id, s.name]),
      );

      const schoolsSection = schoolRows
        ? {
            total: schoolRows.length,
            delta30d: schoolRows.filter((s) => new Date(s.createdAt) >= thirtyDaysAgo).length,
          }
        : null;
      const learnersSection = learnerRows
        ? {
            total: learnerRows.length,
            delta30d: learnerRows.filter((l) => new Date(l.createdAt) >= thirtyDaysAgo).length,
          }
        : null;

      // Learners grouped by school → top 5 + collapsed remainder. The
      // remainder slice carries a CODE (kind: "other" + schoolsInGroup) —
      // the client localizes the label (P2-2). When the schools lookup
      // failed but learners succeeded, the section reports PARTIAL and
      // names the missing relationship source instead of silently
      // rendering "Unknown" rows (redesign Phase 3).
      type LearnersBySchoolSlice = {
        schoolId: string;
        name: string | null;
        kind: "school" | "other";
        schoolsInGroup?: number;
        learners: number;
      };
      let learnersBySchool: { total: number; slices: LearnersBySchoolSlice[] } | null = null;
      if (learnerRows) {
        const bySchool = new Map<string, number>();
        for (const l of learnerRows) {
          if (!l.schoolId) continue;
          bySchool.set(l.schoolId, (bySchool.get(l.schoolId) ?? 0) + 1);
        }
        const ranked = [...bySchool.entries()]
          .map(([id, learnersCount]) => ({
            schoolId: id,
            name: schoolNameById.get(id) ?? null,
            kind: "school" as const,
            learners: learnersCount,
          }))
          .sort((a, b) => b.learners - a.learners);
        const top = ranked.slice(0, 5);
        const rest = ranked.slice(5);
        const slices: LearnersBySchoolSlice[] = [...top];
        if (rest.length > 0) {
          slices.push({
            schoolId: "other",
            name: null,
            kind: "other",
            schoolsInGroup: rest.length,
            learners: rest.reduce((sum, r) => sum + r.learners, 0),
          });
        }
        learnersBySchool = {
          total: slices.reduce((sum, s) => sum + s.learners, 0),
          slices,
        };
      }

      // Pilot list: schools-per-program + lead-school label.
      let pilotsSection: {
        activeTotal: number;
        delta30d: number;
        list: Array<{
          id: string;
          name: string;
          status: string;
          learners: number;
          leadSchool: string | null;
          extraSchools: number;
        }>;
      } | null = null;
      if (pilotsRead.ok) {
        const { programRows, programSchoolRows } = pilotsRead.value as {
          programRows: Array<{
            id: string;
            name: string;
            status: string;
            leadSchoolId: string | null;
            enrolledLearners: number;
            createdAt: Date | string;
          }>;
          programSchoolRows: Array<{ programId: string; schoolId: string }>;
        };
        const schoolsPerProgram = new Map<string, number>();
        for (const ps of programSchoolRows) {
          schoolsPerProgram.set(ps.programId, (schoolsPerProgram.get(ps.programId) ?? 0) + 1);
        }
        const statusRank: Record<string, number> = { active: 0, starting_soon: 1, paused: 2, completed: 3 };
        const list = programRows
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
        pilotsSection = {
          // "Active pilots" = every running pilot (active + starting soon +
          // paused); only completed pilots drop out of the count.
          activeTotal: programRows.filter((p) => p.status !== "completed").length,
          delta30d: programRows.filter((p) => new Date(p.createdAt) >= thirtyDaysAgo).length,
          list,
        };
      }

      // ------------------------------------------------------------------
      // Compliance (P0-1). The district compliance score is NOT calculable
      // today: the only control register in the platform is the GLOBAL
      // security_controls table — AIVO's own SOC-2 posture, no tenant
      // column — and rendering that as a district's score was the defect.
      // Until the TENANT-scoped evidence read model ships, this section
      // reports `not_configured` with the approved district control model
      // (weights TBD by the evidence model), an explicit reason, and a
      // remediation destination. Score is null — never 0, never platform
      // data. The calculation version names the pending methodology so the
      // drawer can render it the day evidence arrives.
      // ------------------------------------------------------------------
      const complianceSection = {
        state: "not_configured" as const,
        score: null as number | null,
        calculationVersion: "district-evidence-v1",
        controlModel: [...DISTRICT_CONTROLS],
        includedControls: [] as string[],
        excludedControls: [] as Array<{ id: string; reason: string }>,
        weights: {} as Record<string, number>,
        missingEvidence: [...DISTRICT_CONTROLS],
        reasonCode: "evidence_model_not_configured",
        remediationPath: "/admin/district/settings",
      };

      // Rostering: schools with an active SIS connection (externalOrgId =
      // school id). Needs BOTH the schools list and the SIS connections.
      const sisRows = sisRead.ok
        ? (sisRead.value as Array<{ externalOrgId: string | null; status: string }>)
        : null;
      let rosteredCount: number | null = null;
      let schoolsNotRostered: number | null = null;
      if (sisRows && schoolRows) {
        const rosteredSchoolIds = new Set<string>();
        for (const c of sisRows) {
          if (c.externalOrgId && CONNECTED_SIS_STATUSES.has(c.status)) rosteredSchoolIds.add(c.externalOrgId);
        }
        rosteredCount = [...rosteredSchoolIds].filter((id) => schoolNameById.has(id)).length;
        schoolsNotRostered = Math.max(0, schoolRows.length - rosteredCount);
      }

      const inviteRows = invitesRead.ok ? (invitesRead.value as Array<{ id: string }>) : null;
      const settingsRow = settingsRead.ok
        ? ((settingsRead.value as Array<{ branding: unknown }>)[0] ?? null)
        : null;
      const branding = (settingsRow?.branding ?? {}) as Record<string, unknown>;
      const brandingDone = settingsRead.ok
        ? Object.values(branding).some((v) => v !== null && v !== undefined && v !== "")
        : null;

      const setupSignals =
        schoolsSection && inviteRows && rosteredCount !== null && brandingDone !== null
          ? {
              schoolsCount: schoolsSection.total,
              adminsCount: inviteRows.length,
              rosteringCount: rosteredCount,
              brandingDone,
            }
          : null;

      // ------------------------------------------------------------------
      // Trend honesty (P0-3). Every day in the window is listed with an
      // `observed` flag; metric values are NULL on unobserved days — a
      // missing snapshot is a gap, not a zero. The legacy zero-filled
      // `trend` array is kept ONLY when at least one real row exists
      // (calendar continuity over a known-valid series); with no rows at
      // all it is EMPTY so no consumer can draw a convincing all-zero
      // line from it.
      // ------------------------------------------------------------------
      const trendRows = trendRead.ok
        ? (trendRead.value as Array<{ day: string; mastery: number; onTrack: number; atRisk: number; needsSupport: number }>)
        : null;
      let trend: Array<{ day: string; mastery: number; onTrack: number; atRisk: number; needsSupport: number }> = [];
      let trendDays: Array<{
        day: string;
        observed: boolean;
        mastery: number | null;
        onTrack: number | null;
        atRisk: number | null;
        needsSupport: number | null;
      }> | null = null;
      let hasTrend = false;
      let observedTrendDays = 0;
      let trendSourceAsOf: string | undefined;
      if (trendRows) {
        const trendByDay = new Map<string, { mastery: number; onTrack: number; atRisk: number; needsSupport: number }>();
        for (const r of trendRows) {
          trendByDay.set(String(r.day).slice(0, 10), {
            mastery: Number(r.mastery),
            onTrack: Number(r.onTrack),
            atRisk: Number(r.atRisk),
            needsSupport: Number(r.needsSupport),
          });
        }
        hasTrend = trendRows.length > 0;
        observedTrendDays = trendByDay.size;
        if (hasTrend) {
          const lastDay = [...trendByDay.keys()].sort().at(-1);
          if (lastDay) trendSourceAsOf = `${lastDay}T00:00:00.000Z`;
        }
        trendDays = Array.from({ length: trendWindowDays }, (_, index) => {
          const key = new Date(trendSince.getTime() + index * DAY_MS).toISOString().slice(0, 10);
          const point = trendByDay.get(key);
          return {
            day: key,
            observed: !!point,
            mastery: point?.mastery ?? null,
            onTrack: point?.onTrack ?? null,
            atRisk: point?.atRisk ?? null,
            needsSupport: point?.needsSupport ?? null,
          };
        });
        trend = hasTrend
          ? trendDays.map((d) => ({
              day: d.day,
              mastery: d.mastery ?? 0,
              onTrack: d.onTrack ?? 0,
              atRisk: d.atRisk ?? 0,
              needsSupport: d.needsSupport ?? 0,
            }))
          : [];
      }

      const activityRows = activityRead.ok
        ? (activityRead.value as Array<{
            id: string;
            action: string;
            resourceType: string;
            actorName: string | null;
            details: Record<string, unknown> | null;
            createdAt: Date | string;
          }>)
        : null;
      const recentActivity = activityRows
        ? activityRows.map((r) => {
            const present = activityPresentation(r.action);
            const detailObj = (r.details ?? {}) as Record<string, unknown>;
            const subtitle =
              (typeof detailObj.subtitle === "string" && detailObj.subtitle) ||
              (typeof detailObj.schoolName === "string" && detailObj.schoolName) ||
              r.actorName ||
              null;
            return {
              id: r.id,
              // Raw action CODE so the client can localize (P2-2); the
              // English `title` remains as a compat fallback during the
              // migration and is not authoritative copy.
              action: r.action,
              title: present.title,
              icon: present.icon,
              subtitle,
              actorName: r.actorName ?? null,
              createdAt: r.createdAt instanceof Date ? r.createdAt.toISOString() : String(r.createdAt),
            };
          })
        : null;

      // SPED roll-up assembly.
      let spedSummary: {
        activeIepGoals: number;
        activeCaseloadAssignments: number;
        upcomingIepReviews: number;
        activeInterventions: number;
        reviewWindowDays: number;
        bySchool: Array<{
          schoolId: string;
          schoolName: string | null;
          activeIepGoals: number;
          activeCaseloadAssignments: number;
          upcomingIepReviews: number;
          activeInterventions: number;
        }>;
      } | null = null;
      if (spedRead.ok) {
        const sped = spedRead.value as {
          activeIepGoalsRow?: { count: number };
          activeCaseloadRow?: { count: number };
          upcomingReviewsRow?: { count: number };
          activeInterventionsRow?: { count: number };
          iepGoalsBySchoolRows: Array<{ schoolId: string | null; count: number }>;
          caseloadBySchoolRows: Array<{ schoolId: string | null; count: number }>;
          reviewsBySchoolRows: Array<{ schoolId: string | null; count: number }>;
          interventionsBySchoolRows: Array<{ schoolId: string | null; count: number }>;
        };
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
        for (const r of sped.iepGoalsBySchoolRows) {
          if (r.schoolId) ensure(r.schoolId).activeIepGoals = Number(r.count);
        }
        for (const r of sped.caseloadBySchoolRows) {
          if (r.schoolId) ensure(r.schoolId).activeCaseloadAssignments = Number(r.count);
        }
        for (const r of sped.reviewsBySchoolRows) {
          if (r.schoolId) ensure(r.schoolId).upcomingIepReviews = Number(r.count);
        }
        for (const r of sped.interventionsBySchoolRows) {
          if (r.schoolId) ensure(r.schoolId).activeInterventions = Number(r.count);
        }
        spedSummary = {
          activeIepGoals: Number(sped.activeIepGoalsRow?.count ?? 0),
          activeCaseloadAssignments: Number(sped.activeCaseloadRow?.count ?? 0),
          upcomingIepReviews: Number(sped.upcomingReviewsRow?.count ?? 0),
          activeInterventions: Number(sped.activeInterventionsRow?.count ?? 0),
          reviewWindowDays: SPED_REVIEW_WINDOW_DAYS,
          // schoolName is NULL (not "Unknown") when the schools relationship
          // is missing — the client localizes the placeholder and the
          // sources map reports the failed relationship read (Phase 3).
          bySchool: [...bySchoolId.entries()]
            .map(([schoolId, c]) => ({
              schoolId,
              schoolName: schoolNameById.get(schoolId) ?? null,
              ...c,
            }))
            .sort(
              (a, b) =>
                b.activeIepGoals - a.activeIepGoals
                || b.activeCaseloadAssignments - a.activeCaseloadAssignments,
            ),
        };
      }

      // ------------------------------------------------------------------
      // Per-source read-state envelope (P0-2 / SPEC §18-2). Derived
      // sections (learnersBySchool, setupSignals, rostering) report
      // `partial` and NAME their missing inputs instead of degrading
      // silently.
      // ------------------------------------------------------------------
      const missingFor = (...reads: Array<{ read: { ok: boolean }; name: string }>) =>
        reads.filter((r) => !r.read.ok).map((r) => r.name);
      const learnersBySchoolMissing = missingFor(
        { read: schoolsRead, name: "schools" },
      );
      const setupMissing = missingFor(
        { read: schoolsRead, name: "schools" },
        { read: invitesRead, name: "adminInvites" },
        { read: sisRead, name: "integrationConnections" },
        { read: settingsRead, name: "districtSettings" },
      );
      const rosterMissing = missingFor(
        { read: schoolsRead, name: "schools" },
        { read: sisRead, name: "integrationConnections" },
      );
      const sources = {
        organizationSummary: envelopeOf(tenantRead, readAt, {
          empty: tenantRead.ok && (tenantRead.value as unknown[]).length === 0,
        }),
        schools: envelopeOf(schoolsRead, readAt, {
          empty: !!schoolRows && schoolRows.length === 0,
        }),
        learners: envelopeOf(learnersRead, readAt, {
          empty: !!learnerRows && learnerRows.length === 0,
        }),
        seats: envelopeOf(pilotsRead, readAt, {
          empty: !!pilotsSection && pilotsSection.list.length === 0,
        }),
        participationTrend: {
          ...envelopeOf(trendRead, readAt, {
            empty: !!trendRows && trendRows.length === 0,
            sourceAsOf: trendSourceAsOf,
          }),
        },
        integrationHealth: envelopeOf(sisRead, readAt, {
          empty: !!sisRows && sisRows.length === 0,
        }),
        staffInvites: envelopeOf(invitesRead, readAt, {
          empty: !!inviteRows && inviteRows.length === 0,
        }),
        branding: envelopeOf(settingsRead, readAt),
        districtSped: envelopeOf(spedRead, readAt),
        auditActivity: envelopeOf(activityRead, readAt, {
          empty: !!recentActivity && recentActivity.length === 0,
          sourceAsOf: recentActivity?.[0]?.createdAt,
        }),
        compliance: {
          state: "not_configured" as SourceReadState,
          readAt,
          reasonCode: "evidence_model_not_configured",
          retryable: false,
        },
        learnersBySchool: !learnersRead.ok
          ? envelopeOf(learnersRead, readAt)
          : learnersBySchoolMissing.length > 0
            ? { state: "partial" as const, readAt, missingSources: learnersBySchoolMissing }
            : envelopeOf(learnersRead, readAt, {
                empty: !!learnersBySchool && learnersBySchool.slices.length === 0,
              }),
        setupSignals:
          setupMissing.length > 0
            ? { state: "partial" as const, readAt, missingSources: setupMissing }
            : envelopeOf({ ok: true }, readAt),
        rosterHealth:
          rosterMissing.length > 0
            ? { state: "partial" as const, readAt, missingSources: rosterMissing }
            : envelopeOf({ ok: true }, readAt),
      } satisfies Record<string, SourceEnvelope & { missingSources?: string[] }>;

      // Sensitive-read audit (Inc 38). Counts only — never per-row
      // identifiers. Sections whose read failed audit as -1 (unknown)
      // rather than a fabricated 0.
      await auditDistrictRead(db, actor, tid, {
        surface: "district_overview",
        schools: schoolsSection?.total ?? -1,
        learners: learnersSection?.total ?? -1,
        activePilots: pilotsSection?.activeTotal ?? -1,
        spedActiveIepGoals: spedSummary?.activeIepGoals ?? -1,
        spedActiveCaseload: spedSummary?.activeCaseloadAssignments ?? -1,
        spedUpcomingReviews: spedSummary?.upcomingIepReviews ?? -1,
        spedActiveInterventions: spedSummary?.activeInterventions ?? -1,
        degradedSources: Object.entries(sources)
          .filter(([, s]) => s.state === "unavailable" || s.state === "partial")
          .map(([k]) => k),
      });

      return {
        districtId: tid,
        // Null (not a placeholder string) when the tenant read failed or
        // the row is missing — the client renders its localized fallback.
        districtName: tenantRead.ok
          ? ((tenantRead.value as Array<{ name: string }>)[0]?.name ?? null)
          : null,
        // Sponsor-org terminology adapts through orgKind (label substitution
        // only — one interface, no fork). Derived from the TENANT row, never
        // from anything the client sent. Null when the tenant read failed.
        orgKind: tenantRead.ok
          ? (() => {
              const t = (tenantRead.value as Array<{ type?: string }>)[0]?.type;
              if (t === "B2B_NONPROFIT") return "nonprofit" as const;
              if (t === "B2B_FOUNDATION") return "foundation" as const;
              return "district" as const;
            })()
          : null,
        // Contracted seat entitlement from the tenant record; null when the
        // read failed OR no limit is configured — seat utilization derives
        // client-side via null-propagating percentage (never a fake 0%).
        seatLimit: tenantRead.ok
          ? (() => {
              const limit = (tenantRead.value as Array<{ seatLimit?: number | null }>)[0]?.seatLimit;
              return typeof limit === "number" && limit > 0 ? limit : null;
            })()
          : null,
        generatedAt: readAt,
        windowDays: trendWindowDays,
        periodResolution,
        sources,
        schools: schoolsSection,
        learners: learnersSection,
        pilots: pilotsSection,
        compliance: complianceSection,
        setupSignals,
        trend,
        trendDays,
        hasTrend,
        observedTrendDays,
        learnersBySchool,
        spedSummary,
        recentActivity,
        schoolsNotRostered,
      };
    },
  );
}
