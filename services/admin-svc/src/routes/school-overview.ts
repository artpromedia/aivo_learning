/**
 * School overview read model — real counts, completion, IEP, rostering, and
 * per-class metrics for the school dashboard (apps/web-admin/app/school). No
 * mock reads: every figure is aggregated from the identity/learning tables
 * scoped to the school tenant.
 */
import type { FastifyInstance } from "fastify";
import {
  adminClassrooms,
  gradebookEntries,
  iepGoals,
  iepProfiles,
  learnerImportJobs,
  learners,
  lessonSessions,
  teacherLessonAssignments,
  users,
  caseloadAssignments,
  interventions,
  consentRecords,
  tenants,
  adminAuditLog,
  appendAudit,
} from "@aivo/db";
import { verifyJWT } from "@aivo/security";
import { and, count, desc, eq, gte, inArray, isNotNull, isNull, asc, lt, or } from "drizzle-orm";
import { utcDayKey } from "../lib/usage-trends.js";

/** Window used for the term-progress trend + completion rate. */
const TERM_WINDOW_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;
/**
 * SPED workspace (SCHOOL-SPED-001/002): early-warning window for annual IEP
 * reviews. Any review due within this many days — plus anything already
 * overdue (negative days-until) — is surfaced so a SPED lead can schedule
 * meetings before the legal deadline lapses.
 */
const UPCOMING_REVIEW_WINDOW_DAYS = 120;
/** Cap on the number of upcoming reviews returned per request. */
const UPCOMING_REVIEW_LIMIT = 10;
/** Cap on the number of therapists surfaced in the SPED caseload section. */
const CASELOAD_THERAPIST_LIMIT = 10;
/** Sample of learner names returned per therapist (preview, not the full list). */
const CASELOAD_SAMPLE_LEARNER_LIMIT = 5;
/** Cap on the per-tier intervention rows we scan for the SPED workspace. */
const INTERVENTION_ROW_LIMIT = 200;
/** Cap on the number of recent interventions surfaced in the preview list. */
const INTERVENTION_RECENT_LIMIT = 10;
/**
 * Cap on the caseload rows we scan for the per-therapist preview.
 * Mirrors INTERVENTION_ROW_LIMIT so the two SPED-workspace previews
 * share a window; if more rows exist, `caseloadByTherapist.truncated`
 * surfaces it honestly instead of silently dropping them.
 */
const CASELOAD_SCAN_LIMIT = 200;
/** Cap on the consent rows we scan for the parent-acknowledgments rollup. */
const CONSENT_ROW_LIMIT = 200;
/**
 * Pagination bounds for the per-therapist caseload drilldown
 * (Inc 39c / Phase 5 hardening). The hard cap stays at 500 — a single
 * therapist shouldn't carry that many learners — but the response is
 * now sliced into pages so a "view all" doesn't blow the modal up.
 */
const CASELOAD_PAGE_SIZE_DEFAULT = 25;
const CASELOAD_PAGE_SIZE_MAX = 100;
const CASELOAD_HARD_CAP = 500;
/** Cap on the number of recent acknowledgments surfaced in the preview list. */
const CONSENT_RECENT_LIMIT = 10;

const ALLOWED_ROLES = new Set([
  "SCHOOL_ADMIN",
  // SPED leads (school-scoped special-education administrators) consume the
  // same school-overview read model to power the SPED workspace
  // (`/admin/school/sped`, SCHOOL-SPED-001). Read-only — every mutation
  // route in admin-svc still admits SCHOOL_ADMIN-only.
  "SPED_LEAD",
  "DISTRICT_ADMIN",
  "PLATFORM_ADMIN",
]);

/**
 * Functioning level → display label + stable ordering. This is the real,
 * truthful "support type" breakdown for a school (the platform's 5 functioning
 * levels), not a fabricated General-Ed / Reading / Speech split.
 */
const FUNCTIONING_LEVELS: Array<{ key: string; label: string }> = [
  { key: "STANDARD", label: "Standard" },
  { key: "SUPPORTED", label: "Supported" },
  { key: "LOW_VERBAL", label: "Low verbal" },
  { key: "NON_VERBAL", label: "Non-verbal" },
  { key: "PRE_SYMBOLIC", label: "Pre-symbolic" },
];

/**
 * RBAC: allowed for SCHOOL_ADMIN, DISTRICT_ADMIN, PLATFORM_ADMIN.
 *
 * Tenant ownership: the web-admin BFF only ever calls this with the caller's
 * own `session.tenantId` as `:schoolId`, so a SCHOOL_ADMIN/DISTRICT_ADMIN is
 * pinned to their own tenant — requesting any other `:schoolId` is refused
 * (closes the IDOR). PLATFORM_ADMIN is intentionally allowed cross-tenant.
 */
async function requireSchoolAdmin(req: any, reply: any, schoolId: string) {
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
      /** Set when this token is an impersonation token (Sprint 9). */
      impersonatedBy?: string;
    };
    if (!ALLOWED_ROLES.has(payload.role)) {
      reply.code(403).send({ error: "forbidden", required_roles: [...ALLOWED_ROLES] });
      return null;
    }
    if (payload.role !== "PLATFORM_ADMIN" && payload.tenantId !== schoolId) {
      reply.code(403).send({ error: "forbidden_cross_tenant" });
      return null;
    }
    return payload;
  } catch {
    reply.code(401).send({ error: "invalid_token" });
    return null;
  }
}

/** Class health from its strongest available signal (mastery, then completion). */
function classStatus(metric: number | null): "on_track" | "at_risk" | "needs_support" | "no_data" {
  if (metric === null) return "no_data";
  if (metric >= 75) return "on_track";
  if (metric >= 60) return "at_risk";
  return "needs_support";
}

/** Gradebook mastery is stored 0..1; tolerate already-scaled 0..100 values. */
function toPct(score: number): number {
  return score <= 1 ? score * 100 : score;
}

/**
 * Sensitive-read audit (Phase 5 hardening from the admin-review plan).
 * Best-effort: a failed audit write must NOT block the read it's
 * tracking — admins viewing learner data should never get a 500 when
 * the audit table is briefly unavailable. Each event records the actor
 * (real and on-behalf-of for impersonation), the school in scope, and
 * an action string the audit consumer can filter on.
 */
async function auditSpedRead(
  db: any,
  action: "school_sped_overview_view" | "school_caseload_drilldown_view",
  actor: {
    sub: string;
    role: string;
    tenantId: string;
    email?: string;
    impersonatedBy?: string;
  },
  resource: { type: "school" | "school_caseload"; id: string },
  details: Record<string, unknown>,
): Promise<void> {
  try {
    await appendAudit(db, "admin_audit_log", adminAuditLog, {
      action,
      actorId: actor.impersonatedBy || actor.sub,
      actorEmail: actor.email || "",
      actorRole: actor.role,
      onBehalfOfId: actor.impersonatedBy ? actor.sub : null,
      resourceType: resource.type,
      resourceId: resource.id,
      details,
      ipAddress: null,
      userAgent: null,
      tenantId: actor.tenantId ?? null,
    });
  } catch {
    /* best-effort — read continues even when audit write fails */
  }
}

export function registerSchoolOverviewRoutes(app: FastifyInstance, db: any) {
  app.get<{ Params: { schoolId: string } }>(
    "/admin/schools/:schoolId/overview",
    async (req, reply) => {
      const { schoolId } = req.params;
      const actor = await requireSchoolAdmin(req, reply, schoolId);
      if (!actor) return;
      // The school's display name (the school IS a tenant). Lightweight indexed
      // lookup so the overview header can render the REAL school name instead of
      // a generic workspace label. Null when the tenant row is missing — the
      // client falls back to its generic label rather than crashing.
      const [schoolRow] = await db
        .select({ name: tenants.name })
        .from(tenants)
        .where(eq(tenants.id, schoolId))
        .limit(1);
      const now = new Date();
      const termSince = new Date(now.getTime() - (TERM_WINDOW_DAYS - 1) * DAY_MS);
      termSince.setUTCHours(0, 0, 0, 0);
      const thirtyDaysAgo = new Date(now.getTime() - 30 * DAY_MS);
      const todayKey = utcDayKey(now);
      // Upcoming IEP review window: surface anything in the next 120 days
      // PLUS anything already overdue. 120 ≈ 4 months which is the early-
      // warning window most SPED teams plan annual reviews against.
      const reviewWindowEnd = new Date(now.getTime() + UPCOMING_REVIEW_WINDOW_DAYS * DAY_MS);

      const [
        learnerRows,
        teacherRows,
        classRows,
        sessionRows,
        gradebookRows,
        iepLearnerRows,
        [iepGoalRow],
        assignmentRows,
        importRows,
        upcomingReviewRows,
        caseloadRows,
        [caseloadTotalRow],
        interventionRows,
        [interventionTotalRow],
        consentRows,
      ] = await Promise.all([
        db
          .select({
            id: learners.id,
            functioningLevel: learners.functioningLevel,
            createdAt: learners.createdAt,
          })
          .from(learners)
          .where(eq(learners.tenantId, schoolId)),
        db
          .select({ id: users.id, name: users.name })
          .from(users)
          .where(
            and(
              eq(users.tenantId, schoolId),
              eq(users.role, "TEACHER"),
              isNull(users.deactivatedAt),
            ),
          ),
        db
          .select({
            id: adminClassrooms.id,
            name: adminClassrooms.name,
            grade: adminClassrooms.grade,
            teacherIds: adminClassrooms.teacherIds,
            learnerIds: adminClassrooms.learnerIds,
            createdAt: adminClassrooms.createdAt,
          })
          .from(adminClassrooms)
          .where(eq(adminClassrooms.schoolId, schoolId)),
        db
          .select({
            learnerId: lessonSessions.learnerId,
            status: lessonSessions.status,
            startedAt: lessonSessions.startedAt,
          })
          .from(lessonSessions)
          .where(and(eq(lessonSessions.tenantId, schoolId), gte(lessonSessions.startedAt, termSince))),
        db
          .select({ learnerId: gradebookEntries.learnerId, masteryScore: gradebookEntries.masteryScore })
          .from(gradebookEntries)
          .where(eq(gradebookEntries.tenantId, schoolId)),
        db
          .select({ learnerId: iepProfiles.learnerId })
          .from(iepProfiles)
          .innerJoin(learners, eq(iepProfiles.learnerId, learners.id))
          .where(eq(learners.tenantId, schoolId)),
        db
          .select({ count: count() })
          .from(iepGoals)
          .innerJoin(learners, eq(iepGoals.learnerId, learners.id))
          .where(and(eq(learners.tenantId, schoolId), eq(iepGoals.status, "active"))),
        db
          .select({
            learnerIds: teacherLessonAssignments.learnerIds,
            dueDate: teacherLessonAssignments.dueDate,
          })
          .from(teacherLessonAssignments)
          .where(
            and(
              eq(teacherLessonAssignments.tenantId, schoolId),
              eq(teacherLessonAssignments.status, "active"),
            ),
          ),
        db
          .select({
            jobId: learnerImportJobs.jobId,
            status: learnerImportJobs.status,
            progress: learnerImportJobs.progress,
            errors: learnerImportJobs.errors,
            createdAt: learnerImportJobs.createdAt,
          })
          .from(learnerImportJobs)
          .where(eq(learnerImportJobs.schoolId, schoolId))
          .orderBy(desc(learnerImportJobs.createdAt))
          .limit(6),
        // Upcoming IEP review deadlines (SCHOOL-SPED-001 / Inc 26):
        // every learner in this tenant whose IEP profile has a real
        // reviewDate within the early-warning window (or overdue). Joined
        // to learners so we can show the name; ordered earliest-first so
        // overdue reviews land at the top of the SPED workspace. Cap to
        // UPCOMING_REVIEW_LIMIT — the SPED workspace surface, not a
        // search interface; the full list lives in the per-learner IEP
        // view.
        db
          .select({
            learnerId: iepProfiles.learnerId,
            learnerName: learners.name,
            reviewDate: iepProfiles.reviewDate,
            lifecycleState: iepProfiles.lifecycleState,
          })
          .from(iepProfiles)
          .innerJoin(learners, eq(iepProfiles.learnerId, learners.id))
          .where(
            and(
              eq(learners.tenantId, schoolId),
              isNotNull(iepProfiles.reviewDate),
              // Active IEPs only — archived/draft don't have legal
              // review obligations.
              eq(iepProfiles.lifecycleState, "finalised"),
              // Anything due in the next N days OR already overdue
              // (the < condition catches the upper bound; overdue rows
              // are naturally below `now`).
              gte(iepProfiles.reviewDate, new Date(now.getTime() - 365 * DAY_MS)),
              // Upper bound: stop fetching reviews more than ~4 months
              // out so the planner doesn't scan a year of future rows
              // when only the imminent ones matter.
              lt(iepProfiles.reviewDate, reviewWindowEnd),
            ),
          )
          .orderBy(asc(iepProfiles.reviewDate))
          .limit(UPCOMING_REVIEW_LIMIT * 2),
        // SPED caseload (SCHOOL-SPED-002 / Inc 31). Active therapist↔
        // learner assignments scoped to the school's tenant, joined to
        // user (therapist name/email) and learner (name). Grouped in JS
        // because Drizzle's TS API doesn't ergonomically express
        // array_agg + group-by. Hard-limited to 200 rows so a huge
        // tenant doesn't blow up — covers 20 therapists × 10 learners
        // each, well over typical school caseload size. Schools with
        // more caseload than this surface only the top therapists by
        // learner count; the per-therapist drill-down (later increment)
        // will paginate.
        db
          .select({
            therapistUserId: caseloadAssignments.therapistUserId,
            therapistName: users.name,
            therapistEmail: users.email,
            learnerId: caseloadAssignments.learnerId,
            learnerName: learners.name,
          })
          .from(caseloadAssignments)
          .innerJoin(users, eq(caseloadAssignments.therapistUserId, users.id))
          .innerJoin(learners, eq(caseloadAssignments.learnerId, learners.id))
          .where(
            and(
              eq(caseloadAssignments.tenantId, schoolId),
              eq(caseloadAssignments.status, "active"),
              isNull(users.deactivatedAt),
              eq(learners.tenantId, schoolId),
            ),
          )
          .orderBy(asc(users.name), asc(learners.name))
          .limit(CASELOAD_SCAN_LIMIT),
        // Total active caseload assignments for honest truncation
        // labelling (Inc 40b). Without this, the SPED workspace shows
        // "top 10 therapists" silently truncated when a school has
        // more than CASELOAD_SCAN_LIMIT active rows.
        db
          .select({ count: count() })
          .from(caseloadAssignments)
          .where(
            and(
              eq(caseloadAssignments.tenantId, schoolId),
              eq(caseloadAssignments.status, "active"),
            ),
          ),
        // SPED interventions (SCHOOL-SPED-002 / Inc 32). Active
        // interventions for learners in this school's tenant. The
        // interventions table has no tenant_id column — scope is
        // enforced via the learners.tenant_id join. `progress_notes`
        // and `description` are excluded from this rollup (they can be
        // large/free-form); the per-learner intervention detail is a
        // future drill-down. Hard-limit at INTERVENTION_ROW_LIMIT to
        // keep this read O(1) for very large schools.
        db
          .select({
            id: interventions.id,
            learnerId: interventions.learnerId,
            learnerName: learners.name,
            type: interventions.type,
            tier: interventions.tier,
            status: interventions.status,
            startDate: interventions.startDate,
            endDate: interventions.endDate,
          })
          .from(interventions)
          .innerJoin(learners, eq(interventions.learnerId, learners.id))
          .where(
            and(
              eq(learners.tenantId, schoolId),
              eq(interventions.status, "active"),
            ),
          )
          .orderBy(desc(interventions.startDate))
          .limit(INTERVENTION_ROW_LIMIT),
        // Total active interventions for honest truncation labelling
        // (Inc 40b). When more than INTERVENTION_ROW_LIMIT exist, the
        // tier histogram is undercounted relative to this total — the
        // UI surfaces `truncated: true` so the SPED lead knows the
        // histogram only reflects the most-recent N rows.
        db
          .select({ count: count() })
          .from(interventions)
          .innerJoin(learners, eq(interventions.learnerId, learners.id))
          .where(
            and(
              eq(learners.tenantId, schoolId),
              eq(interventions.status, "active"),
            ),
          ),
        // Parent acknowledgments / consent (SCHOOL-SPED-002 / Inc 34a).
        // consent_records has no tenant_id column — scoping is via the
        // double join `consent_records.child_id (uuid → users.id) →
        // learners.user_id → learners.tenant_id`. The parent_id join is
        // deferred to a follow-up query in JS to avoid aliasing the
        // users table twice (drizzle's TS API for aliasing is verbose;
        // a second indexed-by-id lookup is simpler and just as fast for
        // 200-row windows).
        db
          .select({
            id: consentRecords.id,
            consentType: consentRecords.consentType,
            version: consentRecords.version,
            grantedAt: consentRecords.grantedAt,
            revokedAt: consentRecords.revokedAt,
            parentId: consentRecords.parentId,
            learnerId: learners.id,
            learnerName: learners.name,
          })
          .from(consentRecords)
          .innerJoin(users, eq(consentRecords.childId, users.id))
          .innerJoin(learners, eq(learners.userId, users.id))
          .where(eq(learners.tenantId, schoolId))
          .orderBy(desc(consentRecords.grantedAt))
          .limit(CONSENT_ROW_LIMIT),
      ]);

      const teacherMap = new Map<string, string>(
        (teacherRows as Array<{ id: string; name: string }>).map((row) => [row.id, row.name]),
      );

      // Lesson-session rollups: school-wide completion, per-day trend, per-learner.
      let schoolCompleted = 0;
      let schoolTotal = 0;
      const sessByLearner = new Map<string, { c: number; t: number }>();
      const sessByDay = new Map<string, { c: number; t: number }>();
      for (const s of sessionRows as Array<{ learnerId: string; status: string | null; startedAt: Date | string }>) {
        const done = s.status === "COMPLETED";
        schoolTotal += 1;
        if (done) schoolCompleted += 1;
        const lb = sessByLearner.get(s.learnerId) ?? { c: 0, t: 0 };
        lb.t += 1;
        if (done) lb.c += 1;
        sessByLearner.set(s.learnerId, lb);
        const day = utcDayKey(new Date(s.startedAt));
        const dayBucket = sessByDay.get(day) ?? { c: 0, t: 0 };
        dayBucket.t += 1;
        if (done) dayBucket.c += 1;
        sessByDay.set(day, dayBucket);
      }
      const completionRate = schoolTotal > 0 ? Math.round((schoolCompleted / schoolTotal) * 100) : 0;

      // Continuous zero-filled completion trend across the term window (UTC).
      const termTrend = Array.from({ length: TERM_WINDOW_DAYS }, (_, index) => {
        const day = utcDayKey(new Date(termSince.getTime() + index * DAY_MS));
        const bucket = sessByDay.get(day);
        return { day, completionRate: bucket && bucket.t > 0 ? Math.round((bucket.c / bucket.t) * 100) : 0 };
      });

      // Per-learner mastery (averaged across the learner's gradebook skills).
      const masteryByLearner = new Map<string, { sum: number; count: number }>();
      for (const g of gradebookRows as Array<{ learnerId: string; masteryScore: number | null }>) {
        // Skip rows with no recorded mastery so they don't drag averages to 0.
        if (g.masteryScore === null || g.masteryScore === undefined) continue;
        const m = masteryByLearner.get(g.learnerId) ?? { sum: 0, count: 0 };
        m.sum += toPct(Number(g.masteryScore));
        m.count += 1;
        masteryByLearner.set(g.learnerId, m);
      }

      const iepSet = new Set(
        (iepLearnerRows as Array<{ learnerId: string }>).map((row) => row.learnerId),
      );

      // Assignments still due (real future due dates, school-scoped, active only).
      const dueAssignments = (assignmentRows as Array<{ learnerIds: unknown; dueDate: string | null }>).filter(
        (a) => {
          const due = a.dueDate ? String(a.dueDate).slice(0, 10) : null;
          return due !== null && due >= todayKey;
        },
      );

      // Support breakdown by functioning level (real, ordered).
      const flCount = new Map<string, number>();
      for (const l of learnerRows as Array<{ functioningLevel: string | null }>) {
        const key = l.functioningLevel ?? "STANDARD";
        flCount.set(key, (flCount.get(key) ?? 0) + 1);
      }
      const supportBreakdown = FUNCTIONING_LEVELS.filter((f) => (flCount.get(f.key) ?? 0) > 0).map((f) => ({
        label: f.label,
        count: flCount.get(f.key) ?? 0,
      }));

      const newLearners30d = (learnerRows as Array<{ createdAt: Date | string }>).filter(
        (l) => new Date(l.createdAt) >= thirtyDaysAgo,
      ).length;
      const newClasses30d = (classRows as Array<{ createdAt: Date | string }>).filter(
        (c) => new Date(c.createdAt) >= thirtyDaysAgo,
      ).length;

      // Per-class metrics.
      const classes = (
        classRows as Array<{
          id: string;
          name: string;
          grade: string | null;
          teacherIds: string[] | null;
          learnerIds: string[] | null;
          createdAt: Date | string;
        }>
      )
        .map((c) => {
          const ids = Array.isArray(c.learnerIds) ? c.learnerIds : [];
          const idSet = new Set(ids);

          let masterySum = 0;
          let masteryCount = 0;
          let completed = 0;
          let totalSessions = 0;
          let iepLearners = 0;
          for (const id of ids) {
            const m = masteryByLearner.get(id);
            if (m && m.count > 0) {
              masterySum += m.sum / m.count;
              masteryCount += 1;
            }
            const s = sessByLearner.get(id);
            if (s) {
              completed += s.c;
              totalSessions += s.t;
            }
            if (iepSet.has(id)) iepLearners += 1;
          }
          const avgMastery = masteryCount > 0 ? Math.round(masterySum / masteryCount) : null;
          const classCompletion = totalSessions > 0 ? Math.round((completed / totalSessions) * 100) : null;

          let assignmentsDue = 0;
          for (const a of dueAssignments) {
            const al = Array.isArray(a.learnerIds) ? (a.learnerIds as string[]) : [];
            if (al.some((x) => idSet.has(x))) assignmentsDue += 1;
          }

          const teacherName =
            Array.isArray(c.teacherIds) && c.teacherIds.length > 0
              ? teacherMap.get(c.teacherIds[0]) ?? null
              : null;

          return {
            id: c.id,
            name: c.name,
            grade: c.grade,
            teacherName,
            learners: ids.length,
            avgMastery,
            assignmentsDue,
            iepLearners,
            completionRate: classCompletion,
            status: classStatus(avgMastery ?? classCompletion),
          };
        })
        .sort((a, b) => a.name.localeCompare(b.name));

      // Rostering: learners assigned to at least one class vs. unassigned.
      const assignedSet = new Set<string>();
      for (const c of classRows as Array<{ learnerIds: string[] | null }>) {
        for (const id of Array.isArray(c.learnerIds) ? c.learnerIds : []) assignedSet.add(id);
      }
      const totalLearners = (learnerRows as Array<{ id: string }>).length;
      let complete = 0;
      for (const l of learnerRows as Array<{ id: string }>) {
        if (assignedSet.has(l.id)) complete += 1;
      }
      const rostering = { total: totalLearners, complete, unassigned: totalLearners - complete };

      const recentImports = (
        importRows as Array<{
          jobId: string;
          status: string;
          progress: unknown;
          errors: string[] | null;
          createdAt: Date | string;
        }>
      ).map((r) => {
        const progress = (r.progress && typeof r.progress === "object" ? r.progress : {}) as Record<
          string,
          unknown
        >;
        return {
          jobId: r.jobId,
          status: String(r.status),
          total: Number(progress.total ?? 0),
          errors: Array.isArray(r.errors) ? r.errors.length : 0,
          createdAt: r.createdAt instanceof Date ? r.createdAt.toISOString() : String(r.createdAt),
        };
      });

      // Upcoming IEP reviews (SCHOOL-SPED-001 / Inc 26). Compute
      // `daysUntilReview` server-side so the client doesn't have to
      // re-implement timezone handling; negative values are overdue.
      const upcomingIepReviews = (
        upcomingReviewRows as Array<{
          learnerId: string;
          learnerName: string;
          reviewDate: Date | string | null;
          lifecycleState: string;
        }>
      )
        .map((r) => {
          const reviewDate = r.reviewDate instanceof Date
            ? r.reviewDate
            : r.reviewDate
              ? new Date(r.reviewDate)
              : null;
          if (!reviewDate) return null;
          const daysUntilReview = Math.round(
            (reviewDate.getTime() - now.getTime()) / DAY_MS,
          );
          return {
            learnerId: r.learnerId,
            learnerName: r.learnerName,
            reviewDate: reviewDate.toISOString(),
            daysUntilReview,
            overdue: daysUntilReview < 0,
          };
        })
        .filter(
          (r): r is {
            learnerId: string;
            learnerName: string;
            reviewDate: string;
            daysUntilReview: number;
            overdue: boolean;
          } => r !== null,
        )
        .slice(0, UPCOMING_REVIEW_LIMIT);

      // SPED caseload aggregation (SCHOOL-SPED-002 / Inc 31). Group the
      // flat (therapist, learner) row stream by therapist, count active
      // learners, and keep the first CASELOAD_SAMPLE_LEARNER_LIMIT
      // learner names as a preview. Sorted by learner count descending
      // so the heaviest caseloads land at the top of the SPED workspace.
      const caseloadByTherapist = (() => {
        const byTherapist = new Map<
          string,
          {
            therapistUserId: string;
            therapistName: string | null;
            therapistEmail: string | null;
            activeLearnerCount: number;
            sampleLearners: Array<{ id: string; name: string }>;
          }
        >();
        for (const r of caseloadRows as Array<{
          therapistUserId: string;
          therapistName: string | null;
          therapistEmail: string | null;
          learnerId: string;
          learnerName: string;
        }>) {
          let entry = byTherapist.get(r.therapistUserId);
          if (!entry) {
            entry = {
              therapistUserId: r.therapistUserId,
              therapistName: r.therapistName,
              therapistEmail: r.therapistEmail,
              activeLearnerCount: 0,
              sampleLearners: [],
            };
            byTherapist.set(r.therapistUserId, entry);
          }
          entry.activeLearnerCount += 1;
          if (entry.sampleLearners.length < CASELOAD_SAMPLE_LEARNER_LIMIT) {
            entry.sampleLearners.push({ id: r.learnerId, name: r.learnerName });
          }
        }
        return [...byTherapist.values()]
          .sort((a, b) => b.activeLearnerCount - a.activeLearnerCount)
          .slice(0, CASELOAD_THERAPIST_LIMIT);
      })();
      // Truncation metadata (Inc 40b). The aggregation is computed
      // over the bounded CASELOAD_SCAN_LIMIT rows; when the school's
      // total active caseload exceeds the scan window, the SPED
      // workspace needs to know — otherwise a school with 250 active
      // assignments shows "top 10 therapists out of … unknown" with
      // no indication that 50 rows were dropped from the rollup.
      const caseloadTotalActive = Number(caseloadTotalRow?.count ?? 0);
      const caseloadTruncated =
        caseloadTotalActive > (caseloadRows as unknown[]).length;

      // SPED interventions aggregation (SCHOOL-SPED-002 / Inc 32).
      // Count active interventions by tier (the MTSS standard: tier 1 =
      // universal, tier 2 = targeted, tier 3 = intensive) and surface
      // the most-recent INTERVENTION_RECENT_LIMIT rows as a preview.
      // The tier histogram drives the SPED workspace's intensity-mix
      // metric; the recent list shows what's just been added.
      const interventionRowsTyped = interventionRows as Array<{
        id: string;
        learnerId: string;
        learnerName: string;
        type: string;
        tier: number;
        status: string | null;
        startDate: Date | string | null;
        endDate: Date | string | null;
      }>;
      const interventionsByTier = new Map<number, number>();
      for (const r of interventionRowsTyped) {
        interventionsByTier.set(r.tier, (interventionsByTier.get(r.tier) ?? 0) + 1);
      }
      // Truncation metadata (Inc 40b). `activeTotal` is the real
      // unbounded COUNT from the DB; `inHistogram` is the bounded
      // count the tier histogram covers. When activeTotal > inHistogram
      // the UI surfaces `truncated: true` so the SPED lead knows the
      // histogram only reflects the most-recent INTERVENTION_ROW_LIMIT
      // rows. The `recent` list is always a true preview (≤ 10).
      const interventionsRealTotal = Number(interventionTotalRow?.count ?? 0);
      const interventionsInHistogram = interventionRowsTyped.length;
      const interventionsSummary = {
        activeTotal: interventionsRealTotal,
        inHistogram: interventionsInHistogram,
        truncated: interventionsRealTotal > interventionsInHistogram,
        byTier: [...interventionsByTier.entries()]
          .sort((a, b) => a[0] - b[0])
          .map(([tier, count]) => ({ tier, count })),
        recent: interventionRowsTyped
          .slice(0, INTERVENTION_RECENT_LIMIT)
          .map((r) => ({
            id: r.id,
            learnerId: r.learnerId,
            learnerName: r.learnerName,
            type: r.type,
            tier: r.tier,
            startDate: r.startDate
              ? (r.startDate instanceof Date
                  ? r.startDate.toISOString()
                  : new Date(r.startDate).toISOString())
              : null,
          })),
      };

      // Parent acknowledgments aggregation (SCHOOL-SPED-002 / Inc 34a).
      // Roll up active vs revoked + a per-type histogram, then load
      // parent display names for the recent slice so the SPED page can
      // render "Granted by <parent>" without each row triggering a
      // round trip.
      const consentRowsTyped = consentRows as Array<{
        id: string;
        consentType: string;
        version: string;
        grantedAt: Date | string;
        revokedAt: Date | string | null;
        parentId: string;
        learnerId: string;
        learnerName: string;
      }>;
      let activeAck = 0;
      let revokedAck = 0;
      const byType = new Map<string, number>();
      for (const r of consentRowsTyped) {
        if (r.revokedAt) revokedAck += 1;
        else activeAck += 1;
        byType.set(r.consentType, (byType.get(r.consentType) ?? 0) + 1);
      }
      // Resolve parent display names for the recent slice only — the
      // histogram/count metrics don't need them.
      const recentSlice = consentRowsTyped.slice(0, CONSENT_RECENT_LIMIT);
      const parentNameById = new Map<string, { name: string; email: string | null }>();
      if (recentSlice.length > 0) {
        const parentIds = [...new Set(recentSlice.map((r) => r.parentId))];
        const parentRows = await db
          .select({ id: users.id, name: users.name, email: users.email })
          .from(users)
          .where(inArray(users.id, parentIds));
        for (const p of parentRows as Array<{ id: string; name: string; email: string | null }>) {
          parentNameById.set(p.id, { name: p.name, email: p.email });
        }
      }
      const parentAcknowledgmentsSummary = {
        activeTotal: activeAck,
        revokedTotal: revokedAck,
        byType: [...byType.entries()]
          .sort((a, b) => b[1] - a[1])
          .map(([consentType, count]) => ({ consentType, count })),
        recent: recentSlice.map((r) => ({
          id: r.id,
          consentType: r.consentType,
          version: r.version,
          learnerId: r.learnerId,
          learnerName: r.learnerName,
          parentId: r.parentId,
          parentName: parentNameById.get(r.parentId)?.name ?? null,
          parentEmail: parentNameById.get(r.parentId)?.email ?? null,
          grantedAt:
            r.grantedAt instanceof Date
              ? r.grantedAt.toISOString()
              : new Date(r.grantedAt).toISOString(),
          revokedAt: r.revokedAt
            ? (r.revokedAt instanceof Date
                ? r.revokedAt.toISOString()
                : new Date(r.revokedAt).toISOString())
            : null,
        })),
      };

      // Sensitive-read audit (Inc 35). The SchoolOverview surface
      // includes learner names (upcoming reviews, caseload preview,
      // interventions, parent acks), so each fetch is a sensitive read
      // that should leave an audit trail. Details record what was in
      // scope (counts) without copying learner-identifiable rows into
      // the audit row — the underlying data is recoverable from the
      // database if it's needed later.
      await auditSpedRead(
        db,
        "school_sped_overview_view",
        actor,
        { type: "school", id: schoolId },
        {
          surface: "sped_workspace",
          learners: totalLearners,
          activeIepGoals: Number(iepGoalRow?.count ?? 0),
          upcomingReviews: upcomingIepReviews.length,
          caseloadTherapists: caseloadByTherapist.length,
          activeInterventions: interventionsSummary.activeTotal,
          parentAcknowledgments:
            parentAcknowledgmentsSummary.activeTotal
            + parentAcknowledgmentsSummary.revokedTotal,
        },
      );

      return {
        schoolId,
        schoolName: schoolRow?.name ?? null,
        generatedAt: now.toISOString(),
        windowDays: TERM_WINDOW_DAYS,
        counts: {
          learners: totalLearners,
          teachers: (teacherRows as unknown[]).length,
          classes: (classRows as unknown[]).length,
        },
        completionRate,
        activeIepGoals: Number(iepGoalRow?.count ?? 0),
        newLearners30d,
        newClasses30d,
        supportBreakdown,
        termTrend,
        classes,
        rostering,
        recentImports,
        upcomingIepReviews,
        caseloadByTherapist,
        caseloadTotalActive,
        caseloadTruncated,
        interventionsSummary,
        parentAcknowledgmentsSummary,
      };
    },
  );

  // --------------------------------------------------------------------
  // Per-therapist caseload drilldown (SCHOOL-SPED-002 / Inc 34c). The
  // SPED workspace's caseload table caps the per-therapist preview at
  // 5 learners; this endpoint returns the full active roster for a
  // single therapist, scoped to the same school's tenant. Same auth
  // gate as the school-overview parent route — SCHOOL_ADMIN / SPED_LEAD
  // / DISTRICT / PLATFORM.
  // --------------------------------------------------------------------
  app.get<{
    Params: { schoolId: string; therapistId: string };
    Querystring: { page?: string; pageSize?: string };
  }>(
    "/admin/schools/:schoolId/caseload/:therapistId",
    async (req, reply) => {
      const { schoolId, therapistId } = req.params;
      const actor = await requireSchoolAdmin(req, reply, schoolId);
      if (!actor) return;
      // Pagination (Inc 39c / Phase 5 hardening). Default page=1 with
      // a 25-row window keeps the modal fast; the client can request
      // a larger page (capped) for an "export-style" view. Bounds:
      //   page     ≥ 1 (clamped)
      //   pageSize ∈ [1, CASELOAD_PAGE_SIZE_MAX] (clamped)
      // Hard ceiling: the legacy 500-row cap stays as the absolute
      // upper bound; this just slices it server-side instead of
      // returning the whole slab unconditionally.
      const page = Math.max(1, Number.parseInt(req.query.page ?? "1", 10) || 1);
      const pageSize = Math.min(
        CASELOAD_PAGE_SIZE_MAX,
        Math.max(
          1,
          Number.parseInt(req.query.pageSize ?? String(CASELOAD_PAGE_SIZE_DEFAULT), 10)
            || CASELOAD_PAGE_SIZE_DEFAULT,
        ),
      );
      const [therapistRow] = await db
        .select({ id: users.id, name: users.name, email: users.email })
        .from(users)
        .where(
          and(
            eq(users.id, therapistId),
            // The therapist must belong to the same tenant — a SPED
            // lead in tenant A can't peek at tenant B's therapist
            // roster even if they correctly guess a uuid.
            eq(users.tenantId, schoolId),
            isNull(users.deactivatedAt),
          ),
        )
        .limit(1);
      if (!therapistRow) {
        return reply.code(404).send({ error: "Therapist not found in your scope" });
      }

      // Total active assignments for this therapist — drives the
      // "showing N of M" UI and lets the client know whether there
      // are more pages. Single COUNT query is cheap vs. fetching the
      // bounded list separately for the count.
      const baseConditions = and(
        eq(caseloadAssignments.tenantId, schoolId),
        eq(caseloadAssignments.therapistUserId, therapistId),
        eq(caseloadAssignments.status, "active"),
        eq(learners.tenantId, schoolId),
      );
      const [totalRow] = await db
        .select({ count: count() })
        .from(caseloadAssignments)
        .innerJoin(learners, eq(caseloadAssignments.learnerId, learners.id))
        .where(baseConditions);
      const total = Math.min(Number(totalRow?.count ?? 0), CASELOAD_HARD_CAP);

      const learnerRows = await db
        .select({
          assignmentId: caseloadAssignments.id,
          learnerId: learners.id,
          learnerName: learners.name,
          gradeLevel: learners.gradeLevel,
          assignedAt: caseloadAssignments.assignedAt,
        })
        .from(caseloadAssignments)
        .innerJoin(learners, eq(caseloadAssignments.learnerId, learners.id))
        .where(baseConditions)
        .orderBy(asc(learners.name))
        .limit(pageSize)
        .offset((page - 1) * pageSize);

      // Sensitive-read audit (Inc 35). The drilldown returns the FULL
      // active learner roster for one therapist — a tighter sensitive
      // read than the SPED workspace's 5-learner preview. Audit the
      // call with the therapist id + roster size so a compliance
      // review can answer "who looked at this therapist's roster
      // and when". Audit row now also records the page slice so a
      // pagination-based exfil pattern is recoverable.
      await auditSpedRead(
        db,
        "school_caseload_drilldown_view",
        actor,
        { type: "school_caseload", id: therapistRow.id },
        {
          schoolId,
          therapistEmail: therapistRow.email ?? null,
          page,
          pageSize,
          rowsReturned: (learnerRows as unknown[]).length,
          total,
        },
      );

      return {
        schoolId,
        therapist: {
          id: therapistRow.id,
          name: therapistRow.name,
          email: therapistRow.email,
        },
        learners: (learnerRows as Array<{
          assignmentId: string;
          learnerId: string;
          learnerName: string;
          gradeLevel: string | null;
          assignedAt: Date | string;
        }>).map((r) => ({
          assignmentId: r.assignmentId,
          learnerId: r.learnerId,
          learnerName: r.learnerName,
          gradeLevel: r.gradeLevel,
          assignedAt:
            r.assignedAt instanceof Date
              ? r.assignedAt.toISOString()
              : new Date(r.assignedAt).toISOString(),
        })),
        // Pagination metadata (Inc 39c). `total` is bounded by the
        // CASELOAD_HARD_CAP so a runaway data-entry caseload doesn't
        // overflow the page-count math; the UI's "showing N of M"
        // label is honest under that ceiling.
        page,
        pageSize,
        total,
      };
    },
  );
}
