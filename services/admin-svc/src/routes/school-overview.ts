/**
 * School overview read model — real counts, completion, IEP, rostering, and
 * per-class metrics for the school dashboard (apps/web /admin). No mock reads:
 * every figure is aggregated from the identity/learning tables scoped to the
 * school tenant.
 *
 * Enterprise-admin redesign (SPEC §3/§17-1/§17-5):
 *  - Every source resolves independently; a failed sub-read degrades its own
 *    card via the additive `readState` envelope instead of 500ing the page
 *    (closes P0-2).
 *  - PLATFORM_ADMIN is no longer admitted: operators reach customer consoles
 *    through impersonation tokens that carry the customer role and tenant pin
 *    (closes P0-4).
 *  - Role-filtered source registry: a SPED lead's request never executes the
 *    class-mastery, lesson-session, assignment, import, or SIS reads, and the
 *    consent rollup omits parent emails — the SPED payload carries only what
 *    the SPED workspace renders (closes P1-2).
 *  - `completionObserved` / per-point `observed` flags distinguish "no
 *    sessions yet" from a real 0% (closes P0-3).
 *  - SIS connection state is served from integration_connections so the
 *    client renders server truth, never a local flag (closes P1-1).
 */
import type { FastifyInstance } from "fastify";
import {
  adminClassrooms,
  gradebookEntries,
  iepGoals,
  iepProfiles,
  integrationConnections,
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
import type { AdminSourceRead } from "@aivo/admin-contracts";
import { and, count, desc, eq, gte, inArray, isNotNull, isNull, asc, lt } from "drizzle-orm";
import { utcDayKey } from "../lib/usage-trends.js";
import {
  roleExcluded,
  settle,
  sourceState,
  valueOr,
  type Settled,
} from "../lib/read-state.js";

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

/** SIS connection states that count as "connected" (server truth, P1-1). */
const CONNECTED_SIS_STATUSES = new Set(["authorized", "active", "syncing"]);

// PLATFORM_ADMIN is intentionally ABSENT (SPEC P0-4): operators reach this
// surface only through impersonation tokens minted by identity-svc, which
// carry the impersonated customer role + tenant pin.
const ALLOWED_ROLES = new Set([
  "SCHOOL_ADMIN",
  // SPED leads (school-scoped special-education administrators) consume this
  // read model to power the SPED workspace (`/admin/school/sped`,
  // SCHOOL-SPED-001) — with the role-filtered source registry below, so the
  // SPED payload never carries class mastery or parent emails (P1-2).
  "SPED_LEAD",
  "DISTRICT_ADMIN",
]);

/**
 * Functioning level → stable key + reference label. `key` is the i18n handle
 * the client localizes from; `label` remains for transition-shape
 * compatibility. This is the real, truthful "support type" breakdown for a
 * school (the platform's 5 functioning levels), not a fabricated
 * General-Ed / Reading / Speech split.
 */
const FUNCTIONING_LEVELS: Array<{ key: string; label: string }> = [
  { key: "STANDARD", label: "Standard" },
  { key: "SUPPORTED", label: "Supported" },
  { key: "LOW_VERBAL", label: "Low verbal" },
  { key: "NON_VERBAL", label: "Non-verbal" },
  { key: "PRE_SYMBOLIC", label: "Pre-symbolic" },
];

/**
 * RBAC: allowed for SCHOOL_ADMIN, SPED_LEAD, DISTRICT_ADMIN — all pinned to
 * their own tenant. The web BFF only ever calls this with the caller's own
 * `session.tenantId` as `:schoolId`; requesting any other `:schoolId` is
 * refused (closes the IDOR). There is no cross-tenant bypass (SPEC P0-4).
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
    if (payload.tenantId !== schoolId) {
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

/** A source the caller's role excludes: read never executed, payload neutral. */
const SKIPPED: Settled<never[]> = { ok: true, value: [] };

export function registerSchoolOverviewRoutes(app: FastifyInstance, db: any) {
  app.get<{ Params: { schoolId: string } }>(
    "/admin/schools/:schoolId/overview",
    async (req, reply) => {
      const { schoolId } = req.params;
      const actor = await requireSchoolAdmin(req, reply, schoolId);
      if (!actor) return;
      // Role-filtered source registry (SPEC §3, closes P1-2): a SPED lead's
      // request never triggers the principal-only reads. The envelope marks
      // them `permission_limited` so the client renders honest state words,
      // not fabricated zeros.
      const isSped = actor.role === "SPED_LEAD";
      const now = new Date();
      const readAt = now.toISOString();
      const termSince = new Date(now.getTime() - (TERM_WINDOW_DAYS - 1) * DAY_MS);
      termSince.setUTCHours(0, 0, 0, 0);
      const thirtyDaysAgo = new Date(now.getTime() - 30 * DAY_MS);
      const todayKey = utcDayKey(now);
      // Upcoming IEP review window: surface anything in the next 120 days
      // PLUS anything already overdue. 120 ≈ 4 months which is the early-
      // warning window most SPED teams plan annual reviews against.
      const reviewWindowEnd = new Date(now.getTime() + UPCOMING_REVIEW_WINDOW_DAYS * DAY_MS);
      const in7Days = new Date(now.getTime() + 7 * DAY_MS);
      const in30Days = new Date(now.getTime() + 30 * DAY_MS);
      const oneYearAgo = new Date(now.getTime() - 365 * DAY_MS);

      // Review-deadline urgency buckets (SPEC §7/§8): real COUNTs over the
      // same finalised-IEP/review-date shape as the preview list — never
      // derived from the capped preview rows.
      const reviewCount = (upper: Date, lower?: Date) =>
        db
          .select({ count: count() })
          .from(iepProfiles)
          .innerJoin(learners, eq(iepProfiles.learnerId, learners.id))
          .where(
            and(
              eq(learners.tenantId, schoolId),
              isNotNull(iepProfiles.reviewDate),
              eq(iepProfiles.lifecycleState, "finalised"),
              gte(iepProfiles.reviewDate, lower ?? oneYearAgo),
              lt(iepProfiles.reviewDate, upper),
            ),
          );

      // ── independent source reads (SPEC §3) ──────────────────────────────
      const [
        identityRes,
        learnersRes,
        teachersRes,
        classesRes,
        sessionsRes,
        gradebookRes,
        iepLearnersRes,
        iepGoalsRes,
        assignmentsRes,
        importsRes,
        sisRes,
        upcomingReviewsRes,
        overdueRes,
        due7Res,
        due30Res,
        due120Res,
        caseloadRes,
        caseloadTotalRes,
        interventionsRes,
        interventionsTotalRes,
        consentRes,
      ] = await Promise.all([
        // The school's display name (the school IS a tenant). Null when the
        // tenant row is missing — the client falls back to its localized
        // generic label rather than crashing.
        settle(() =>
          db
            .select({ name: tenants.name })
            .from(tenants)
            .where(eq(tenants.id, schoolId))
            .limit(1),
        ),
        settle(() =>
          db
            .select({
              id: learners.id,
              functioningLevel: learners.functioningLevel,
              createdAt: learners.createdAt,
            })
            .from(learners)
            .where(eq(learners.tenantId, schoolId)),
        ),
        settle(() =>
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
        ),
        settle(() =>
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
        ),
        // Lesson sessions power the completion KPI + term trend — principal
        // surfaces only; the SPED dashboard renders neither (P1-2).
        isSped
          ? Promise.resolve(SKIPPED)
          : settle(() =>
              db
                .select({
                  learnerId: lessonSessions.learnerId,
                  status: lessonSessions.status,
                  startedAt: lessonSessions.startedAt,
                })
                .from(lessonSessions)
                .where(and(eq(lessonSessions.tenantId, schoolId), gte(lessonSessions.startedAt, termSince))),
            ),
        // Gradebook mastery — the class-mastery read a SPED lead must never
        // trigger (P1-2).
        isSped
          ? Promise.resolve(SKIPPED)
          : settle(() =>
              db
                .select({ learnerId: gradebookEntries.learnerId, masteryScore: gradebookEntries.masteryScore })
                .from(gradebookEntries)
                .where(eq(gradebookEntries.tenantId, schoolId)),
            ),
        settle(() =>
          db
            .select({ learnerId: iepProfiles.learnerId })
            .from(iepProfiles)
            .innerJoin(learners, eq(iepProfiles.learnerId, learners.id))
            .where(eq(learners.tenantId, schoolId)),
        ),
        settle(() =>
          db
            .select({ count: count() })
            .from(iepGoals)
            .innerJoin(learners, eq(iepGoals.learnerId, learners.id))
            .where(and(eq(learners.tenantId, schoolId), eq(iepGoals.status, "active"))),
        ),
        isSped
          ? Promise.resolve(SKIPPED)
          : settle(() =>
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
            ),
        isSped
          ? Promise.resolve(SKIPPED)
          : settle(() =>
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
            ),
        // SIS connection state — server truth for the "Connected · X" chip
        // (P1-1). Principal-only: SPED leads have no rostering authority.
        isSped
          ? Promise.resolve(SKIPPED)
          : settle(() =>
              db
                .select({
                  connectorId: integrationConnections.connectorId,
                  connectorName: integrationConnections.connectorName,
                  status: integrationConnections.status,
                  lastSyncAt: integrationConnections.lastSyncAt,
                })
                .from(integrationConnections)
                .where(
                  and(
                    eq(integrationConnections.tenantId, schoolId),
                    eq(integrationConnections.connectorType, "sis"),
                    isNull(integrationConnections.disconnectedAt),
                  ),
                ),
            ),
        // Upcoming IEP review deadlines (SCHOOL-SPED-001 / Inc 26):
        // every learner in this tenant whose IEP profile has a real
        // reviewDate within the early-warning window (or overdue). Joined
        // to learners so we can show the name; ordered earliest-first so
        // overdue reviews land at the top of the SPED workspace. Cap to
        // UPCOMING_REVIEW_LIMIT — the SPED workspace surface, not a
        // search interface; the full list lives in the per-learner IEP
        // view.
        settle(() =>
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
                eq(iepProfiles.lifecycleState, "finalised"),
                gte(iepProfiles.reviewDate, oneYearAgo),
                lt(iepProfiles.reviewDate, reviewWindowEnd),
              ),
            )
            .orderBy(asc(iepProfiles.reviewDate))
            .limit(UPCOMING_REVIEW_LIMIT * 2),
        ),
        settle(() => reviewCount(now)),
        settle(() => reviewCount(in7Days, now)),
        settle(() => reviewCount(in30Days, now)),
        settle(() => reviewCount(reviewWindowEnd)),
        // SPED caseload (SCHOOL-SPED-002 / Inc 31). Active therapist↔
        // learner assignments scoped to the school's tenant, joined to
        // user (therapist name/email) and learner (name). Grouped in JS
        // because Drizzle's TS API doesn't ergonomically express
        // array_agg + group-by. Hard-limited so a huge tenant doesn't
        // blow up; `caseloadTruncated` surfaces overflow honestly.
        settle(() =>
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
        ),
        // Total active caseload assignments for honest truncation
        // labelling (Inc 40b).
        settle(() =>
          db
            .select({ count: count() })
            .from(caseloadAssignments)
            .where(
              and(
                eq(caseloadAssignments.tenantId, schoolId),
                eq(caseloadAssignments.status, "active"),
              ),
            ),
        ),
        // SPED interventions (SCHOOL-SPED-002 / Inc 32). Active
        // interventions for learners in this school's tenant. The
        // interventions table has no tenant_id column — scope is
        // enforced via the learners.tenant_id join.
        settle(() =>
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
        ),
        settle(() =>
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
        ),
        // Parent acknowledgments / consent (SCHOOL-SPED-002 / Inc 34a).
        // consent_records has no tenant_id column — scoping is via the
        // double join `consent_records.child_id (uuid → users.id) →
        // learners.user_id → learners.tenant_id`.
        settle(() =>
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
        ),
      ]);

      const schoolRows = valueOr(identityRes, [] as Array<{ name: string }>);
      const learnerRows = valueOr(learnersRes, [] as Array<{
        id: string;
        functioningLevel: string | null;
        createdAt: Date | string;
      }>);
      const teacherRows = valueOr(teachersRes, [] as Array<{ id: string; name: string }>);
      const classRows = valueOr(classesRes, [] as Array<{
        id: string;
        name: string;
        grade: string | null;
        teacherIds: string[] | null;
        learnerIds: string[] | null;
        createdAt: Date | string;
      }>);
      const sessionRows = valueOr(sessionsRes, [] as Array<{
        learnerId: string;
        status: string | null;
        startedAt: Date | string;
      }>);
      const gradebookRows = valueOr(gradebookRes, [] as Array<{
        learnerId: string;
        masteryScore: number | null;
      }>);
      const iepLearnerRows = valueOr(iepLearnersRes, [] as Array<{ learnerId: string }>);
      const assignmentRows = valueOr(assignmentsRes, [] as Array<{
        learnerIds: unknown;
        dueDate: string | null;
      }>);
      const importRows = valueOr(importsRes, [] as Array<{
        jobId: string;
        status: string;
        progress: unknown;
        errors: string[] | null;
        createdAt: Date | string;
      }>);
      const sisRows = valueOr(sisRes, [] as Array<{
        connectorId: string;
        connectorName: string;
        status: string;
        lastSyncAt: Date | string | null;
      }>);
      const upcomingReviewRows = valueOr(upcomingReviewsRes, [] as Array<{
        learnerId: string;
        learnerName: string;
        reviewDate: Date | string | null;
        lifecycleState: string;
      }>);
      const caseloadRows = valueOr(caseloadRes, [] as Array<{
        therapistUserId: string;
        therapistName: string | null;
        therapistEmail: string | null;
        learnerId: string;
        learnerName: string;
      }>);
      const interventionRowsTyped = valueOr(interventionsRes, [] as Array<{
        id: string;
        learnerId: string;
        learnerName: string;
        type: string;
        tier: number;
        status: string | null;
        startDate: Date | string | null;
        endDate: Date | string | null;
      }>);
      const consentRowsTyped = valueOr(consentRes, [] as Array<{
        id: string;
        consentType: string;
        version: string;
        grantedAt: Date | string;
        revokedAt: Date | string | null;
        parentId: string;
        learnerId: string;
        learnerName: string;
      }>);

      const countOf = (res: Settled<unknown>) =>
        Number(valueOr(res, [] as Array<{ count: number }>)[0]?.count ?? 0);

      const teacherMap = new Map<string, string>(
        teacherRows.map((row) => [row.id, row.name]),
      );

      // Lesson-session rollups: school-wide completion, per-day trend, per-learner.
      let schoolCompleted = 0;
      let schoolTotal = 0;
      const sessByLearner = new Map<string, { c: number; t: number }>();
      const sessByDay = new Map<string, { c: number; t: number }>();
      for (const s of sessionRows) {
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
      // No observations ≠ 0% (SPEC P0-3): `completionObserved` tells the
      // client whether the rate is a measurement or absence of evidence. The
      // 0 value remains only for transition-shape compatibility.
      const completionObserved = schoolTotal > 0;
      const completionRate = completionObserved ? Math.round((schoolCompleted / schoolTotal) * 100) : 0;

      // Continuous completion trend across the term window (UTC). Days with
      // no sessions carry observed:false — the client renders gaps, never a
      // fabricated 0% (SPEC P0-3).
      const termTrend = Array.from({ length: TERM_WINDOW_DAYS }, (_, index) => {
        const day = utcDayKey(new Date(termSince.getTime() + index * DAY_MS));
        const bucket = sessByDay.get(day);
        const observed = bucket !== undefined && bucket.t > 0;
        return {
          day,
          observed,
          completionRate: observed ? Math.round((bucket.c / bucket.t) * 100) : 0,
        };
      });
      const hasTermTrend = sessionRows.length > 0;

      // Per-learner mastery (averaged across the learner's gradebook skills).
      const masteryByLearner = new Map<string, { sum: number; count: number }>();
      for (const g of gradebookRows) {
        // Skip rows with no recorded mastery so they don't drag averages to 0.
        if (g.masteryScore === null || g.masteryScore === undefined) continue;
        const m = masteryByLearner.get(g.learnerId) ?? { sum: 0, count: 0 };
        m.sum += toPct(Number(g.masteryScore));
        m.count += 1;
        masteryByLearner.set(g.learnerId, m);
      }

      const iepSet = new Set(iepLearnerRows.map((row) => row.learnerId));

      // Assignments still due (real future due dates, school-scoped, active only).
      const dueAssignments = assignmentRows.filter((a) => {
        const due = a.dueDate ? String(a.dueDate).slice(0, 10) : null;
        return due !== null && due >= todayKey;
      });

      // Support breakdown by functioning level (real, ordered; `key` is the
      // client's i18n handle — SPEC P2 copy rules).
      const flCount = new Map<string, number>();
      for (const l of learnerRows) {
        const key = l.functioningLevel ?? "STANDARD";
        flCount.set(key, (flCount.get(key) ?? 0) + 1);
      }
      const supportBreakdown = FUNCTIONING_LEVELS.filter((f) => (flCount.get(f.key) ?? 0) > 0).map((f) => ({
        key: f.key,
        label: f.label,
        count: flCount.get(f.key) ?? 0,
      }));

      const newLearners30d = learnerRows.filter(
        (l) => new Date(l.createdAt) >= thirtyDaysAgo,
      ).length;
      const newClasses30d = classRows.filter(
        (c) => new Date(c.createdAt) >= thirtyDaysAgo,
      ).length;

      // Per-class metrics. For a SPED lead the list is narrowed to classes
      // with IEP learners and carries no mastery/completion-derived fields
      // (P1-2): the SPED workspace renders name/grade/teacher/IEP-count only.
      const classes = classRows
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
          const avgMastery = !isSped && masteryCount > 0 ? Math.round(masterySum / masteryCount) : null;
          const classCompletion = !isSped && totalSessions > 0 ? Math.round((completed / totalSessions) * 100) : null;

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
        .filter((c) => !isSped || c.iepLearners > 0)
        .sort((a, b) => a.name.localeCompare(b.name));

      // Rostering: learners assigned to at least one class vs. unassigned.
      const assignedSet = new Set<string>();
      for (const c of classRows) {
        for (const id of Array.isArray(c.learnerIds) ? c.learnerIds : []) assignedSet.add(id);
      }
      const totalLearners = learnerRows.length;
      let complete = 0;
      for (const l of learnerRows) {
        if (assignedSet.has(l.id)) complete += 1;
      }
      const rostering = { total: totalLearners, complete, unassigned: totalLearners - complete };

      const recentImports = importRows.map((r) => {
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

      // SIS connection rollup (P1-1): server truth the client renders after
      // every mutation re-read. Never a local client flag.
      const sis = {
        connections: sisRows.map((r) => ({
          connectorId: r.connectorId,
          connectorName: r.connectorName,
          status: r.status,
          lastSyncAt: r.lastSyncAt
            ? (r.lastSyncAt instanceof Date
                ? r.lastSyncAt.toISOString()
                : new Date(r.lastSyncAt).toISOString())
            : null,
        })),
        connected: sisRows.some((r) => CONNECTED_SIS_STATUSES.has(r.status)),
      };

      // Upcoming IEP reviews (SCHOOL-SPED-001 / Inc 26). Compute
      // `daysUntilReview` server-side so the client doesn't have to
      // re-implement timezone handling; negative values are overdue.
      const upcomingIepReviews = upcomingReviewRows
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

      // Real urgency buckets (SPEC §7/§8) — counted in the database, never
      // derived from the capped preview list above.
      const reviewBuckets = {
        overdue: countOf(overdueRes),
        due7: countOf(due7Res),
        due30: countOf(due30Res),
        due120: countOf(due120Res),
      };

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
        for (const r of caseloadRows) {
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
      // Truncation metadata (Inc 40b): computed over the bounded
      // CASELOAD_SCAN_LIMIT rows; overflow surfaces honestly.
      const caseloadTotalActive = countOf(caseloadTotalRes);
      const caseloadTruncated = caseloadTotalActive > caseloadRows.length;

      // SPED interventions aggregation (SCHOOL-SPED-002 / Inc 32).
      const interventionsByTier = new Map<number, number>();
      for (const r of interventionRowsTyped) {
        interventionsByTier.set(r.tier, (interventionsByTier.get(r.tier) ?? 0) + 1);
      }
      const interventionsRealTotal = countOf(interventionsTotalRes);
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
      // parent display names for the recent slice. A SPED lead's read
      // never fetches parent emails (P1-2 / privacy decision §18-4).
      let activeAck = 0;
      let revokedAck = 0;
      const byType = new Map<string, number>();
      for (const r of consentRowsTyped) {
        if (r.revokedAt) revokedAck += 1;
        else activeAck += 1;
        byType.set(r.consentType, (byType.get(r.consentType) ?? 0) + 1);
      }
      const recentSlice = consentRowsTyped.slice(0, CONSENT_RECENT_LIMIT);
      const parentNameById = new Map<string, { name: string; email: string | null }>();
      let parentNamesFailed = false;
      if (recentSlice.length > 0) {
        const parentIds = [...new Set(recentSlice.map((r) => r.parentId))];
        const parentRes = await settle(() =>
          isSped
            ? db
                .select({ id: users.id, name: users.name })
                .from(users)
                .where(inArray(users.id, parentIds))
            : db
                .select({ id: users.id, name: users.name, email: users.email })
                .from(users)
                .where(inArray(users.id, parentIds)),
        );
        if (parentRes.ok) {
          for (const p of parentRes.value as Array<{ id: string; name: string; email?: string | null }>) {
            parentNameById.set(p.id, { name: p.name, email: isSped ? null : p.email ?? null });
          }
        } else {
          parentNamesFailed = true;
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

      // ── envelope (SPEC §18-2, additive) ──────────────────────────────────
      const iepParts: Array<Settled<unknown>> = [
        iepLearnersRes,
        iepGoalsRes,
        upcomingReviewsRes,
        overdueRes,
        due7Res,
        due30Res,
        due120Res,
      ];
      const consentState = sourceState(readAt, [consentRes], {
        empty: consentRowsTyped.length === 0,
      });
      if (consentState.state === "ok" && parentNamesFailed) {
        consentState.state = "partial";
        consentState.missingSources = ["parent_names"];
      }
      const sources: Record<string, AdminSourceRead> = {
        identity: sourceState(readAt, [identityRes], { empty: schoolRows.length === 0 }),
        roster: sourceState(readAt, [learnersRes, teachersRes, classesRes], {
          empty: learnerRows.length === 0 && classRows.length === 0,
        }),
        sessions: isSped
          ? roleExcluded(readAt)
          : sourceState(readAt, [sessionsRes], { empty: !hasTermTrend }),
        mastery: isSped
          ? roleExcluded(readAt)
          : sourceState(readAt, [gradebookRes], { empty: gradebookRows.length === 0 }),
        iep: sourceState(readAt, iepParts),
        assignments: isSped
          ? roleExcluded(readAt)
          : sourceState(readAt, [assignmentsRes], { empty: assignmentRows.length === 0 }),
        imports: isSped
          ? roleExcluded(readAt)
          : sourceState(readAt, [importsRes], { empty: importRows.length === 0 }),
        sis: isSped
          ? roleExcluded(readAt)
          : sourceState(readAt, [sisRes], { empty: sisRows.length === 0 }),
        caseload: sourceState(readAt, [caseloadRes, caseloadTotalRes], {
          empty: caseloadRows.length === 0,
        }),
        interventions: sourceState(readAt, [interventionsRes, interventionsTotalRes], {
          empty: interventionRowsTyped.length === 0,
        }),
        consent: consentState,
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
          activeIepGoals: countOf(iepGoalsRes),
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
        schoolName: schoolRows[0]?.name ?? null,
        generatedAt: readAt,
        windowDays: TERM_WINDOW_DAYS,
        counts: {
          learners: totalLearners,
          teachers: teacherRows.length,
          classes: classRows.length,
        },
        completionRate,
        completionObserved,
        activeIepGoals: countOf(iepGoalsRes),
        newLearners30d,
        newClasses30d,
        supportBreakdown,
        termTrend,
        hasTermTrend,
        classes,
        rostering,
        recentImports,
        sis,
        upcomingIepReviews,
        reviewBuckets,
        caseloadByTherapist,
        caseloadTotalActive,
        caseloadTruncated,
        interventionsSummary,
        parentAcknowledgmentsSummary,
        // Per-source read outcomes (SPEC §18-2, additive): which of the
        // payload's sources may render numbers, which are excluded for this
        // role, and which degrade to their state word.
        readState: { contractVersion: 1 as const, sources },
      };
    },
  );

  // --------------------------------------------------------------------
  // Per-therapist caseload drilldown (SCHOOL-SPED-002 / Inc 34c). The
  // SPED workspace's caseload table caps the per-therapist preview at
  // 5 learners; this endpoint returns the full active roster for a
  // single therapist, scoped to the same school's tenant. Same auth
  // gate as the school-overview parent route — SCHOOL_ADMIN / SPED_LEAD
  // / DISTRICT (operators impersonate; SPEC P0-4).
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
