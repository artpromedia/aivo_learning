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
  adminAuditLog,
  appendAudit,
  campusKeyFilter,
  enqueueAdaptiveEvent,
  tenantCampusFilter,
  campusLearnerFilter,
} from "@aivo/db";
import { and, count, desc, eq, gte, inArray, isNotNull, isNull, asc, lt, notExists, or, sql } from "drizzle-orm";
import { createCounter } from "@aivo/observability";
import { requireSchoolScope, type SchoolAccessContext } from "../lib/school-scope.js";
import { ADMIN_SVC_SOURCE, AUDIT_APPEND_EVENT } from "../lib/operations.js";
import { utcDayKey } from "../lib/usage-trends.js";
import { attempt, envelopeOf, type SourceEnvelope } from "../lib/source-read.js";
import { resolvePeriodWindow } from "../lib/period-window.js";
import { adminRouteLog } from "../lib/route-log.js";
import { requireSchoolAdminPolicy } from "../lib/owner-route-policy.js";

/** Default window used for the term-progress trend + completion rate. */
const TERM_WINDOW_DAYS = 30;
// Period handling (redesign follow-up: the dashboard period control is REAL
// end-to-end): fixed windows validate against an allowlist; "term"/"year"
// resolve against the tenant's dated school-calendar terms; anything else —
// including a tenant with no term calendar — falls back to the 30-day
// default and the response's `periodResolution` says exactly what happened.
// See ../lib/period-window.ts.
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
/** Bounded consent-gap preview (the unbounded truth stays in the COUNT). */
const CONSENT_GAP_PREVIEW_LIMIT = 10;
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

const ALLOWED_ROLES = [
  "SCHOOL_ADMIN",
  // SPED leads (school-scoped special-education administrators) consume the
  // same school-overview read model to power the SPED workspace
  // (`/admin/school/sped`, SCHOOL-SPED-001). Read-only — every mutation
  // route in admin-svc still admits SCHOOL_ADMIN-only.
  "SPED_LEAD",
  // DISTRICT_ADMIN is admitted by ROLE but never by role alone: the shared
  // school-scope guard requires the requested school to BELONG TO the
  // caller's tenant (schools.tenant_id / the legacy alias mapping) — a
  // district admin whose organization does not own this school is refused
  // school_not_in_tenant. The former payload.tenantId === :schoolId pin
  // (the "school IS a tenant" equality) is gone (school-scope
  // canonicalization).
  "DISTRICT_ADMIN",
] as const;
// PLATFORM_ADMIN is deliberately ABSENT (redesign P0-4): this is a CUSTOMER
// read model carrying learner names and parent contact PII. Platform
// operators enter only through audited impersonation, whose token carries
// the customer role + customer tenant + `impersonatedBy` attribution.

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

/** Sensitive-read audits that failed BOTH the direct append and the durable
 *  outbox fallback — any nonzero rate is an ops incident. */
const spedReadAuditLost = createCounter("admin_sped_read_audit_lost_total", ["action"]);

/**
 * Sensitive-read audit (Phase 5 hardening from the admin-review plan).
 * A failed audit write must NOT block the read it's tracking — admins
 * viewing learner data should never get a 500 when the audit table is
 * briefly unavailable — but it is never silently discarded either
 * (admin-estate Prompt 4): the failed append is deferred onto the durable
 * outbox, where the drain worker replays it into the ledger; only if even
 * that fails does it become an error log + counter, never a bare `catch {}`.
 * Each event records the actor (real and on-behalf-of for impersonation),
 * the school in scope, and an action string the audit consumer can filter on.
 */
async function auditSpedRead(
  db: any,
  action: "school_sped_overview_view" | "school_caseload_drilldown_view",
  actor: {
    sub: string;
    role: string;
    tenantId?: string;
    email?: string;
    impersonatedBy?: string;
  },
  resource: { type: "school" | "school_caseload"; id: string },
  details: Record<string, unknown>,
  log?: { warn: (o: object, m?: string) => void; error: (o: object, m?: string) => void },
): Promise<void> {
  const event = {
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
  };
  try {
    await appendAudit(db, "admin_audit_log", adminAuditLog, event);
  } catch (auditErr) {
    try {
      await enqueueAdaptiveEvent(db, {
        tenantId: actor.tenantId ?? null,
        eventType: AUDIT_APPEND_EVENT,
        aggregateType: "sensitive_read",
        aggregateId: resource.id,
        payload: event,
        sourceService: ADMIN_SVC_SOURCE,
        audience: ADMIN_SVC_SOURCE,
        // Each read is its own audit fact — never dedupe two views away.
        idempotencyKey: `audit:${action}:${crypto.randomUUID()}`,
      });
      log?.warn(
        { action, resourceId: resource.id, err: (auditErr as Error)?.message },
        "sensitive-read audit deferred to outbox",
      );
    } catch (outboxErr) {
      spedReadAuditLost.increment(1, { action });
      log?.error(
        {
          action,
          resourceId: resource.id,
          auditErr: (auditErr as Error)?.message,
          outboxErr: (outboxErr as Error)?.message,
        },
        "sensitive-read audit could not be persisted OR deferred",
      );
    }
  }
}

export function registerSchoolOverviewRoutes(app: FastifyInstance, db: any) {
  app.get<{ Params: { schoolId: string }; Querystring: { period?: string } }>(
    "/admin/schools/:schoolId/overview",
    { preHandler: requireSchoolAdminPolicy }, async (req, reply) => {
      const ctx = await requireSchoolScope(req, reply, db, { roles: ALLOWED_ROLES });
      if (!ctx) return;
      const actor = ctx.payload;
      // The CANONICAL campus id — echoed in the response and used for every
      // campus-keyed read. The raw path param may have been a legacy alias.
      const schoolId = ctx.schoolId;
      const now = new Date();
      const readAt = now.toISOString();
      const periodResolution = await resolvePeriodWindow(
        db,
        // The school-calendar terms are tenant records.
        ctx.tenantId,
        req.query?.period,
        TERM_WINDOW_DAYS,
        now,
      );
      const activityWindowDays = periodResolution.windowDays;
      const termSince = new Date(now.getTime() - (activityWindowDays - 1) * DAY_MS);
      termSince.setUTCHours(0, 0, 0, 0);
      // Equal elapsed duration to [termSince, now) so early-in-UTC-day comparisons never bias low (Note b).
      const currentWindowMs = Math.max(1, now.getTime() - termSince.getTime());
      const previousWindowStart = new Date(termSince.getTime() - currentWindowMs);
      const thirtyDaysAgo = new Date(now.getTime() - 30 * DAY_MS);
      const todayKey = utcDayKey(now);
      // Upcoming IEP review window: surface anything in the next 120 days
      // PLUS anything already overdue. 120 ≈ 4 months which is the early-
      // warning window most SPED teams plan annual reviews against.
      const reviewWindowEnd = new Date(now.getTime() + UPCOMING_REVIEW_WINDOW_DAYS * DAY_MS);

      // ------------------------------------------------------------------
      // Independent source reads (P0-2 / SPEC §18-2). Each logical source
      // resolves on its own: a failed read degrades ONE section to
      // `unavailable` in the `sources` map and nulls its fields — it never
      // 500s the dashboard and never renders as zero.
      // ------------------------------------------------------------------
      const [
        summaryRead,
        learnersRead,
        staffRead,
        classesRead,
        sessionsRead,
        gradebookRead,
        iepRead,
        assignmentsRead,
        importsRead,
        caseloadRead,
        interventionsRead,
        consentRead,
        auditRead,
      ] = await Promise.all([
        // The school's display name was resolved (schools table / legacy
        // alias mapping) by the scope guard — one authoritative read.
        attempt(async () => (ctx.schoolName ? [{ name: ctx.schoolName }] : [])),
        attempt(() =>
          db
            .select({
              id: learners.id,
              functioningLevel: learners.functioningLevel,
              createdAt: learners.createdAt,
            })
            .from(learners)
            .where(campusLearnerFilter(ctx)),
        ),
        attempt(() =>
          db
            .select({ id: users.id, name: users.name })
            .from(users)
            .where(
              and(
                tenantCampusFilter(ctx, users.tenantId, users.schoolId),
                eq(users.role, "TEACHER"),
                isNull(users.deactivatedAt),
              ),
            ),
        ),
        attempt(() =>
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
            .where(campusKeyFilter(ctx, adminClassrooms.schoolId)),
        ),
        attempt(async () => {
          const readSessionsSince = (start: Date) =>
            db
              .select({
                learnerId: lessonSessions.learnerId,
                status: lessonSessions.status,
                startedAt: lessonSessions.startedAt,
              })
              .from(lessonSessions)
              // Sessions are tenant-keyed; they are narrowed to the campus's
              // learners through learner membership — always, so a learner
              // released from the district (round 2 / R) never counts, even on
              // a single-campus tenant.
              .innerJoin(learners, eq(lessonSessions.learnerId, learners.id))
              .where(
                and(
                  eq(lessonSessions.tenantId, ctx.tenantId),
                  gte(lessonSessions.startedAt, start),
                  campusLearnerFilter(ctx),
                ),
              );
          // Fallback to current window only if the widened two-window read fails (Note e).
          try {
            const rows = await readSessionsSince(previousWindowStart);
            return { rows, previousAvailable: true };
          } catch {
            const rows = await readSessionsSince(termSince);
            return { rows, previousAvailable: false };
          }
        }),
        attempt(() => {
          const base = db
            .select({ learnerId: gradebookEntries.learnerId, masteryScore: gradebookEntries.masteryScore })
            .from(gradebookEntries);
          return base
            .innerJoin(learners, eq(gradebookEntries.learnerId, learners.id))
            .where(and(eq(gradebookEntries.tenantId, ctx.tenantId), campusLearnerFilter(ctx)));
        }),
        // IEP read model: learners-with-IEPs + active goal count + the
        // upcoming review deadlines + REAL window counts (redesign Phase 8:
        // SPED KPIs must come from unbounded COUNTs, never derived from the
        // capped preview list). One legal-obligation source, one fate.
        attempt(async () => {
          const dueIn = (days: number) => new Date(now.getTime() + days * DAY_MS);
          const [
            iepLearnerRows,
            [iepGoalRow],
            upcomingReviewRows,
            [activeIepRow],
            [overdueRow],
            [due7Row],
            [due30Row],
            [due120Row],
          ] = await Promise.all([
            db
              .select({ learnerId: iepProfiles.learnerId })
              .from(iepProfiles)
              .innerJoin(learners, eq(iepProfiles.learnerId, learners.id))
              .where(campusLearnerFilter(ctx)),
            db
              .select({ count: count() })
              .from(iepGoals)
              .innerJoin(learners, eq(iepGoals.learnerId, learners.id))
              .where(and(campusLearnerFilter(ctx), eq(iepGoals.status, "active"))),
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
                  campusLearnerFilter(ctx),
                  isNotNull(iepProfiles.reviewDate),
                  eq(iepProfiles.lifecycleState, "finalised"),
                  gte(iepProfiles.reviewDate, new Date(now.getTime() - 365 * DAY_MS)),
                  lt(iepProfiles.reviewDate, reviewWindowEnd),
                ),
              )
              .orderBy(asc(iepProfiles.reviewDate))
              .limit(UPCOMING_REVIEW_LIMIT * 2),
            // Active (finalised) IEPs — learners under legal obligations.
            db
              .select({ count: count() })
              .from(iepProfiles)
              .innerJoin(learners, eq(iepProfiles.learnerId, learners.id))
              .where(
                and(
                  campusLearnerFilter(ctx),
                  eq(iepProfiles.lifecycleState, "finalised"),
                ),
              ),
            // Overdue reviews (reviewDate in the past, within a year back).
            db
              .select({ count: count() })
              .from(iepProfiles)
              .innerJoin(learners, eq(iepProfiles.learnerId, learners.id))
              .where(
                and(
                  campusLearnerFilter(ctx),
                  isNotNull(iepProfiles.reviewDate),
                  eq(iepProfiles.lifecycleState, "finalised"),
                  gte(iepProfiles.reviewDate, new Date(now.getTime() - 365 * DAY_MS)),
                  lt(iepProfiles.reviewDate, now),
                ),
              ),
            // Due within 7 days (not yet overdue).
            db
              .select({ count: count() })
              .from(iepProfiles)
              .innerJoin(learners, eq(iepProfiles.learnerId, learners.id))
              .where(
                and(
                  campusLearnerFilter(ctx),
                  isNotNull(iepProfiles.reviewDate),
                  eq(iepProfiles.lifecycleState, "finalised"),
                  gte(iepProfiles.reviewDate, now),
                  lt(iepProfiles.reviewDate, dueIn(7)),
                ),
              ),
            // Due within 30 days (not yet overdue).
            db
              .select({ count: count() })
              .from(iepProfiles)
              .innerJoin(learners, eq(iepProfiles.learnerId, learners.id))
              .where(
                and(
                  campusLearnerFilter(ctx),
                  isNotNull(iepProfiles.reviewDate),
                  eq(iepProfiles.lifecycleState, "finalised"),
                  gte(iepProfiles.reviewDate, now),
                  lt(iepProfiles.reviewDate, dueIn(30)),
                ),
              ),
            // Due within the 120-day early-warning window (not yet overdue).
            db
              .select({ count: count() })
              .from(iepProfiles)
              .innerJoin(learners, eq(iepProfiles.learnerId, learners.id))
              .where(
                and(
                  campusLearnerFilter(ctx),
                  isNotNull(iepProfiles.reviewDate),
                  eq(iepProfiles.lifecycleState, "finalised"),
                  gte(iepProfiles.reviewDate, now),
                  lt(iepProfiles.reviewDate, dueIn(UPCOMING_REVIEW_WINDOW_DAYS)),
                ),
              ),
          ]);
          return {
            iepLearnerRows,
            iepGoalRow,
            upcomingReviewRows,
            windows: {
              activeIeps: Number(activeIepRow?.count ?? 0),
              reviewsOverdue: Number(overdueRow?.count ?? 0),
              reviewsDue7: Number(due7Row?.count ?? 0),
              reviewsDue30: Number(due30Row?.count ?? 0),
              reviewsDue120: Number(due120Row?.count ?? 0),
              windowDays: UPCOMING_REVIEW_WINDOW_DAYS,
            },
          };
        }),
        attempt(() =>
          db
            .select({
              learnerIds: teacherLessonAssignments.learnerIds,
              dueDate: teacherLessonAssignments.dueDate,
            })
            .from(teacherLessonAssignments)
            .where(
              and(
                eq(teacherLessonAssignments.tenantId, ctx.tenantId),
                eq(teacherLessonAssignments.status, "active"),
              ),
            ),
        ),
        attempt(() =>
          db
            .select({
              jobId: learnerImportJobs.jobId,
              status: learnerImportJobs.status,
              progress: learnerImportJobs.progress,
              errors: learnerImportJobs.errors,
              createdAt: learnerImportJobs.createdAt,
            })
            .from(learnerImportJobs)
            .where(campusKeyFilter(ctx, learnerImportJobs.schoolId))
            .orderBy(desc(learnerImportJobs.createdAt))
            .limit(6),
        ),
        // SPED caseload: bounded scan + honest unbounded total (Inc 31/40b).
        attempt(async () => {
          const [caseloadRows, [caseloadTotalRow]] = await Promise.all([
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
                  eq(caseloadAssignments.tenantId, ctx.tenantId),
                  eq(caseloadAssignments.status, "active"),
                  isNull(users.deactivatedAt),
                  campusLearnerFilter(ctx),
                ),
              )
              .orderBy(asc(users.name), asc(learners.name))
              .limit(CASELOAD_SCAN_LIMIT),
            db
              .select({ count: count() })
              .from(caseloadAssignments)
              .where(
                and(
                  eq(caseloadAssignments.tenantId, ctx.tenantId),
                  eq(caseloadAssignments.status, "active"),
                ),
              ),
          ]);
          return { caseloadRows, caseloadTotalRow };
        }),
        // SPED interventions: bounded rows + honest unbounded total (Inc 32/40b).
        attempt(async () => {
          const [interventionRows, [interventionTotalRow]] = await Promise.all([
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
                  campusLearnerFilter(ctx),
                  eq(interventions.status, "active"),
                ),
              )
              .orderBy(desc(interventions.startDate))
              .limit(INTERVENTION_ROW_LIMIT),
            db
              .select({ count: count() })
              .from(interventions)
              .innerJoin(learners, eq(interventions.learnerId, learners.id))
              .where(
                and(
                  campusLearnerFilter(ctx),
                  eq(interventions.status, "active"),
                ),
              ),
          ]);
          return { interventionRows, interventionTotalRow };
        }),
        // Parent acknowledgments / consent (Inc 34a) — scoping path:
        // consent_records.child_id → users.id → learners.user_id →
        // learners.tenant_id (consent_records has no tenant column).
        // A row is the family's consent only when the learner's parent of
        // record filed it (consent_records.parent_id = learners.parent_id):
        // a row anyone else put on the ledger for this child neither closes
        // a gap nor is listed as an acknowledgment.
        attempt(async () => {
          // Learners under a finalised IEP with NO active consent record.
          // Reused twice below: once counted (unbounded), once previewed
          // (bounded list the resend-consent action needs REAL ids from).
          const consentGapWhere = and(
            campusLearnerFilter(ctx),
            eq(iepProfiles.lifecycleState, "finalised"),
            isNotNull(learners.userId),
            notExists(
              db
                .select({ one: consentRecords.id })
                .from(consentRecords)
                .where(
                  and(
                    eq(consentRecords.childId, learners.userId),
                    eq(consentRecords.parentId, learners.parentId),
                    isNull(consentRecords.revokedAt),
                  ),
                ),
            ),
          );
          const [consentRows, [consentGapRow], consentGapPreview] = await Promise.all([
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
              .where(and(campusLearnerFilter(ctx), eq(consentRecords.parentId, learners.parentId)))
              .orderBy(desc(consentRecords.grantedAt))
              .limit(CONSENT_ROW_LIMIT),
            // Consent GAPS (redesign follow-up): real unbounded COUNT of
            // DISTINCT learners; "no active record" = no consent row for
            // the learner's user that isn't revoked.
            db
              .select({ count: count() })
              .from(iepProfiles)
              .innerJoin(learners, eq(iepProfiles.learnerId, learners.id))
              .where(consentGapWhere),
            // Bounded preview of the SAME gap set (Round 2): the SPED
            // console's "resend consent request" action must point at a
            // REAL learner row. Explicitly truncated via the count above.
            db
              .select({ learnerId: learners.id, learnerName: learners.name })
              .from(iepProfiles)
              .innerJoin(learners, eq(iepProfiles.learnerId, learners.id))
              .where(consentGapWhere)
              .orderBy(asc(learners.name))
              .limit(CONSENT_GAP_PREVIEW_LIMIT),
          ]);
          const consentGapCount = Number(consentGapRow?.count ?? 0);
          return {
            consentRows,
            consentGapCount,
            consentGapPreview,
            consentGapPreviewTruncated: consentGapCount > consentGapPreview.length,
          };
        }),
        // School-scoped AUDITED ACTIVITY (redesign follow-up). The hash-
        // chained admin_audit_log already records every sensitive admin
        // action with the school's tenantId; this is a read over that
        // real trail. SPED leads see their OWN actions only (design §7:
        // "audited activity — own actions") — the school-wide feed names
        // other staff and is a principal surface.
        attempt(() => {
          // The hash-chained audit log is tenant-keyed. A multi-campus
          // tenant narrows the school feed to rows stamped with this campus
          // (details.schoolId) — rows without a campus stamp stay in the
          // DISTRICT feed, never leak into a school console.
          const tenantScoped = eq(adminAuditLog.tenantId, ctx.tenantId);
          const base = ctx.singleCampusTenant
            ? tenantScoped
            : and(
                tenantScoped,
                inArray(sql`${adminAuditLog.details} ->> 'schoolId'`, [...ctx.campusKeys]),
              );
          const scoped =
            actor.role === "SPED_LEAD"
              ? and(
                  base,
                  or(
                    eq(adminAuditLog.actorId, actor.sub),
                    eq(adminAuditLog.onBehalfOfId, actor.sub),
                  ),
                )
              : base;
          return db
            .select({
              seq: adminAuditLog.seq,
              action: adminAuditLog.action,
              actorEmail: adminAuditLog.actorEmail,
              actorRole: adminAuditLog.actorRole,
              onBehalfOfId: adminAuditLog.onBehalfOfId,
              resourceType: adminAuditLog.resourceType,
              createdAt: adminAuditLog.createdAt,
            })
            .from(adminAuditLog)
            .where(scoped)
            .orderBy(desc(adminAuditLog.seq))
            .limit(6);
        }),
      ]);

      // ------------------------------------------------------------------
      // Section assembly. Failed inputs null their sections (never zero).
      // ------------------------------------------------------------------
      const learnerRows = learnersRead.ok
        ? (learnersRead.value as Array<{ id: string; functioningLevel: string | null; createdAt: Date | string }>)
        : null;
      const teacherRows = staffRead.ok
        ? (staffRead.value as Array<{ id: string; name: string }>)
        : null;
      const classRows = classesRead.ok
        ? (classesRead.value as Array<{
            id: string;
            name: string;
            grade: string | null;
            teacherIds: string[] | null;
            learnerIds: string[] | null;
            createdAt: Date | string;
          }>)
        : null;
      const sessionsPayload = sessionsRead.ok
        ? (sessionsRead.value as {
            rows: Array<{ learnerId: string; status: string | null; startedAt: Date | string }>;
            previousAvailable: boolean;
          })
        : null;
      const sessionRows = sessionsPayload?.rows ?? null;
      const previousSessionsAvailable = sessionsPayload?.previousAvailable === true;
      const currentSessionRows = sessionRows?.filter(
        (session) => new Date(session.startedAt).getTime() >= termSince.getTime(),
      );
      const previousSessionRows = previousSessionsAvailable
        ? sessionRows?.filter((session) => {
            const startedAt = new Date(session.startedAt).getTime();
            return startedAt >= previousWindowStart.getTime() && startedAt < termSince.getTime();
          })
        : null;
      const gradebookRows = gradebookRead.ok
        ? (gradebookRead.value as Array<{ learnerId: string; masteryScore: number | null }>)
        : null;

      const teacherMap = new Map<string, string>((teacherRows ?? []).map((row) => [row.id, row.name]));

      // ------------------------------------------------------------------
      // Lesson-session rollups (P0-3). "No sessions in the window" is an
      // EMPTY observation set: completionRate is NULL — the UI says "No
      // lesson activity in this period", never 0%. A day with sessions
      // but zero completions is a TRUE 0. Each trend day carries its
      // session count so the client can render gaps for unobserved days.
      // ------------------------------------------------------------------
      let completionRate: number | null = null;
      let hasLessonActivity: boolean | null = null;
      let sessionsInWindow: number | null = null;
      let activeLearnersInPeriod: number | null = null;
      let previousActiveLearnersInPeriod: number | null = null;
      let previousCompletionRate: number | null = null;
      let previousSessionsInWindow: number | null = null;
      let termTrend: Array<{ day: string; completionRate: number | null; sessions: number }> | null = null;
      const sessByLearner = new Map<string, { c: number; t: number }>();
      if (sessionRows) {
        const currentRows = currentSessionRows ?? [];
        const previousRows = previousSessionRows ?? [];
        let schoolCompleted = 0;
        let schoolTotal = 0;
        const sessByDay = new Map<string, { c: number; t: number }>();
        for (const s of currentRows) {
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
        sessionsInWindow = schoolTotal;
        activeLearnersInPeriod = new Set(currentRows.map((session) => session.learnerId)).size;
        hasLessonActivity = schoolTotal > 0;
        completionRate = schoolTotal > 0 ? Math.round((schoolCompleted / schoolTotal) * 100) : null;
        termTrend = Array.from({ length: activityWindowDays }, (_, index) => {
          const day = utcDayKey(new Date(termSince.getTime() + index * DAY_MS));
          const bucket = sessByDay.get(day);
          return {
            day,
            sessions: bucket?.t ?? 0,
            completionRate: bucket && bucket.t > 0 ? Math.round((bucket.c / bucket.t) * 100) : null,
          };
        });
        if (previousSessionRows) {
          previousSessionsInWindow = previousSessionRows.length;
          previousActiveLearnersInPeriod = new Set(
            previousSessionRows.map((session) => session.learnerId),
          ).size;
          const previousCompleted = previousSessionRows.filter(
            (session) => session.status === "COMPLETED",
          ).length;
          previousCompletionRate =
            previousSessionRows.length > 0
              ? Math.round((previousCompleted / previousSessionRows.length) * 100)
              : null;
        }
      }

      // Per-learner mastery (averaged across the learner's gradebook skills).
      const masteryByLearner = new Map<string, { sum: number; count: number }>();
      for (const g of gradebookRows ?? []) {
        // Skip rows with no recorded mastery so they don't drag averages to 0.
        if (g.masteryScore === null || g.masteryScore === undefined) continue;
        const m = masteryByLearner.get(g.learnerId) ?? { sum: 0, count: 0 };
        m.sum += toPct(Number(g.masteryScore));
        m.count += 1;
        masteryByLearner.set(g.learnerId, m);
      }

      const iep = iepRead.ok
        ? (iepRead.value as {
            iepLearnerRows: Array<{ learnerId: string }>;
            iepGoalRow?: { count: number };
            upcomingReviewRows: Array<{
              learnerId: string;
              learnerName: string;
              reviewDate: Date | string | null;
              lifecycleState: string;
            }>;
            windows: {
              activeIeps: number;
              reviewsOverdue: number;
              reviewsDue7: number;
              reviewsDue30: number;
              reviewsDue120: number;
              windowDays: number;
            };
          })
        : null;
      const iepSet = new Set((iep?.iepLearnerRows ?? []).map((row) => row.learnerId));

      // Assignments still due (real future due dates, school-scoped, active only).
      const assignmentRows = assignmentsRead.ok
        ? (assignmentsRead.value as Array<{ learnerIds: unknown; dueDate: string | null }>)
        : null;
      const dueAssignments = (assignmentRows ?? []).filter((a) => {
        const due = a.dueDate ? String(a.dueDate).slice(0, 10) : null;
        return due !== null && due >= todayKey;
      });

      // Support breakdown by functioning level (real, ordered).
      let supportBreakdown: Array<{ label: string; count: number }> | null = null;
      if (learnerRows) {
        const flCount = new Map<string, number>();
        for (const l of learnerRows) {
          const key = l.functioningLevel ?? "STANDARD";
          flCount.set(key, (flCount.get(key) ?? 0) + 1);
        }
        supportBreakdown = FUNCTIONING_LEVELS.filter((f) => (flCount.get(f.key) ?? 0) > 0).map((f) => ({
          label: f.label,
          count: flCount.get(f.key) ?? 0,
        }));
      }

      const newLearners30d = learnerRows
        ? learnerRows.filter((l) => new Date(l.createdAt) >= thirtyDaysAgo).length
        : null;
      const newClasses30d = classRows
        ? classRows.filter((c) => new Date(c.createdAt) >= thirtyDaysAgo).length
        : null;

      // Per-class metrics. Derived from classes + gradebook + sessions +
      // IEP membership; the class list renders when the classes read
      // succeeded, and the sources map records which enrichment inputs
      // were missing (partial) so the client can label the columns.
      const classes = classRows
        ? classRows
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
            .sort((a, b) => a.name.localeCompare(b.name))
        : null;

      // Rostering: learners assigned to at least one class vs. unassigned.
      let rostering: { total: number; complete: number; unassigned: number } | null = null;
      if (learnerRows && classRows) {
        const assignedSet = new Set<string>();
        for (const c of classRows) {
          for (const id of Array.isArray(c.learnerIds) ? c.learnerIds : []) assignedSet.add(id);
        }
        let complete = 0;
        for (const l of learnerRows) {
          if (assignedSet.has(l.id)) complete += 1;
        }
        rostering = { total: learnerRows.length, complete, unassigned: learnerRows.length - complete };
      }

      const importRows = importsRead.ok
        ? (importsRead.value as Array<{
            jobId: string;
            status: string;
            progress: unknown;
            errors: string[] | null;
            createdAt: Date | string;
          }>)
        : null;
      const recentImports = importRows
        ? importRows.map((r) => {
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
          })
        : null;

      // Upcoming IEP reviews (SCHOOL-SPED-001 / Inc 26). daysUntilReview is
      // computed server-side; negative values are overdue.
      const upcomingIepReviews = iep
        ? iep.upcomingReviewRows
            .map((r) => {
              const reviewDate = r.reviewDate instanceof Date
                ? r.reviewDate
                : r.reviewDate
                  ? new Date(r.reviewDate)
                  : null;
              if (!reviewDate) return null;
              const daysUntilReview = Math.round((reviewDate.getTime() - now.getTime()) / DAY_MS);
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
            .slice(0, UPCOMING_REVIEW_LIMIT)
        : null;

      // SPED caseload aggregation (Inc 31/40b) with truthful truncation.
      let caseloadByTherapist: Array<{
        therapistUserId: string;
        therapistName: string | null;
        therapistEmail: string | null;
        activeLearnerCount: number;
        sampleLearners: Array<{ id: string; name: string }>;
      }> | null = null;
      let caseloadTotalActive: number | null = null;
      let caseloadTruncated: boolean | null = null;
      let caseloadScanned: number | null = null;
      if (caseloadRead.ok) {
        const { caseloadRows, caseloadTotalRow } = caseloadRead.value as {
          caseloadRows: Array<{
            therapistUserId: string;
            therapistName: string | null;
            therapistEmail: string | null;
            learnerId: string;
            learnerName: string;
          }>;
          caseloadTotalRow?: { count: number };
        };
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
        caseloadByTherapist = [...byTherapist.values()]
          .sort((a, b) => b.activeLearnerCount - a.activeLearnerCount)
          .slice(0, CASELOAD_THERAPIST_LIMIT);
        // Truncation metadata (Inc 40b): the rollup covers a bounded scan;
        // the true total names how many active assignments exist so the UI
        // can say "showing N of M" and link to the paginated console.
        caseloadTotalActive = Number(caseloadTotalRow?.count ?? 0);
        caseloadScanned = caseloadRows.length;
        caseloadTruncated = caseloadTotalActive > caseloadRows.length;
      }

      // SPED interventions aggregation (Inc 32/40b) with truthful truncation.
      let interventionsSummary: {
        activeTotal: number;
        inHistogram: number;
        truncated: boolean;
        byTier: Array<{ tier: number; count: number }>;
        recent: Array<{
          id: string;
          learnerId: string;
          learnerName: string;
          type: string;
          tier: number;
          startDate: string | null;
        }>;
      } | null = null;
      if (interventionsRead.ok) {
        const { interventionRows, interventionTotalRow } = interventionsRead.value as {
          interventionRows: Array<{
            id: string;
            learnerId: string;
            learnerName: string;
            type: string;
            tier: number;
            status: string | null;
            startDate: Date | string | null;
            endDate: Date | string | null;
          }>;
          interventionTotalRow?: { count: number };
        };
        const interventionsByTier = new Map<number, number>();
        for (const r of interventionRows) {
          interventionsByTier.set(r.tier, (interventionsByTier.get(r.tier) ?? 0) + 1);
        }
        const interventionsRealTotal = Number(interventionTotalRow?.count ?? 0);
        interventionsSummary = {
          activeTotal: interventionsRealTotal,
          inHistogram: interventionRows.length,
          truncated: interventionsRealTotal > interventionRows.length,
          byTier: [...interventionsByTier.entries()]
            .sort((a, b) => a[0] - b[0])
            .map(([tier, tierCount]) => ({ tier, count: tierCount })),
          recent: interventionRows.slice(0, INTERVENTION_RECENT_LIMIT).map((r) => ({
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
      }

      // Parent acknowledgments aggregation (Inc 34a).
      let parentAcknowledgmentsSummary: {
        activeTotal: number;
        revokedTotal: number;
        /**
         * Learners under a finalised IEP with NO active consent on file —
         * a real unbounded COUNT (redesign follow-up: the consent-gaps
         * KPI is backed, never derived from the bounded preview).
         */
        consentGapCount: number;
        /** Bounded, explicitly-truncated preview of the gap set (Round 2):
         *  the resend-consent action targets these REAL learner rows. */
        consentGapPreview: Array<{ learnerId: string; learnerName: string }>;
        consentGapPreviewTruncated: boolean;
        byType: Array<{ consentType: string; count: number }>;
        recent: Array<{
          id: string;
          consentType: string;
          version: string;
          learnerId: string;
          learnerName: string;
          parentId: string;
          parentName: string | null;
          parentEmail: string | null;
          grantedAt: string;
          revokedAt: string | null;
        }>;
      } | null = null;
      if (consentRead.ok) {
        const consentGroup = consentRead.value as {
          consentRows: Array<{
            id: string;
            consentType: string;
            version: string;
            grantedAt: Date | string;
            revokedAt: Date | string | null;
            parentId: string;
            learnerId: string;
            learnerName: string;
          }>;
          consentGapCount: number;
          consentGapPreview: Array<{ learnerId: string; learnerName: string }>;
          consentGapPreviewTruncated: boolean;
        };
        const consentRowsTyped = consentGroup.consentRows;
        let activeAck = 0;
        let revokedAck = 0;
        const byType = new Map<string, number>();
        for (const r of consentRowsTyped) {
          if (r.revokedAt) revokedAck += 1;
          else activeAck += 1;
          byType.set(r.consentType, (byType.get(r.consentType) ?? 0) + 1);
        }
        // Resolve parent display names for the recent slice only — a
        // failed name lookup degrades names to null, not the section.
        const recentSlice = consentRowsTyped.slice(0, CONSENT_RECENT_LIMIT);
        const parentNameById = new Map<string, { name: string; email: string | null }>();
        if (recentSlice.length > 0) {
          const parentIds = [...new Set(recentSlice.map((r) => r.parentId))];
          const parentsRead = await attempt(() =>
            db
              .select({ id: users.id, name: users.name, email: users.email })
              .from(users)
              .where(inArray(users.id, parentIds)),
          );
          if (parentsRead.ok) {
            for (const p of parentsRead.value as Array<{ id: string; name: string; email: string | null }>) {
              parentNameById.set(p.id, { name: p.name, email: p.email });
            }
          }
        }
        parentAcknowledgmentsSummary = {
          activeTotal: activeAck,
          revokedTotal: revokedAck,
          consentGapCount: consentGroup.consentGapCount,
          consentGapPreview: consentGroup.consentGapPreview,
          consentGapPreviewTruncated: consentGroup.consentGapPreviewTruncated,
          byType: [...byType.entries()]
            .sort((a, b) => b[1] - a[1])
            .map(([consentType, typeCount]) => ({ consentType, count: typeCount })),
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
      }

      // School-scoped audited activity rows (already role-narrowed at the
      // query: SPED leads read their own actions only).
      const auditRows = auditRead.ok
        ? (auditRead.value as Array<{
            seq: number | string;
            action: string;
            actorEmail: string | null;
            actorRole: string | null;
            onBehalfOfId: string | null;
            resourceType: string | null;
            createdAt: Date | string;
          }>)
        : null;
      const recentAuditActivity = auditRows
        ? auditRows.map((r) => ({
            id: String(r.seq),
            action: r.action,
            actorEmail: r.actorEmail,
            actorRole: r.actorRole,
            onBehalfOf: r.onBehalfOfId !== null,
            resourceType: r.resourceType,
            createdAt: r.createdAt instanceof Date ? r.createdAt.toISOString() : String(r.createdAt),
          }))
        : null;

      // ------------------------------------------------------------------
      // SPED-scoped projection narrowing (P1-2 / SPEC §18-4). A SPED lead's
      // fetch must not carry data their workspace never renders and their
      // role does not own:
      //   - exact class mastery (avgMastery) is dropped; the class list is
      //     narrowed to classes with IEP learners (their staff context),
      //   - parent EMAIL addresses are dropped from consent records
      //     (display name is what the workspace renders),
      //   - roster/import operations are principal consoles — those
      //     sections null out and report `permission_limited`, which the
      //     client renders as absent, not broken.
      // Narrowing happens SERVER-side so the data is never serialized to
      // the browser, not hidden with CSS.
      // ------------------------------------------------------------------
      const isSpedLead = actor.role === "SPED_LEAD";
      const classesOut = isSpedLead
        ? (classes ? classes.filter((c) => c.iepLearners > 0).map((c) => ({ ...c, avgMastery: null })) : null)
        : classes;
      const rosteringOut = isSpedLead ? null : rostering;
      const recentImportsOut = isSpedLead ? null : recentImports;
      const parentAcknowledgmentsOut = parentAcknowledgmentsSummary
        ? {
            ...parentAcknowledgmentsSummary,
            recent: parentAcknowledgmentsSummary.recent.map((r) =>
              isSpedLead ? { ...r, parentEmail: null } : r,
            ),
          }
        : null;

      // ------------------------------------------------------------------
      // Per-source read-state envelope (P0-2). Derived sections report
      // `partial` and NAME missing inputs.
      // ------------------------------------------------------------------
      const missingFor = (...reads: Array<{ read: { ok: boolean }; name: string }>) =>
        reads.filter((r) => !r.read.ok).map((r) => r.name);
      const classHealthMissing = missingFor(
        { read: gradebookRead, name: "gradebook" },
        { read: sessionsRead, name: "lessonSessions" },
        { read: iepRead, name: "iepProfiles" },
        { read: assignmentsRead, name: "teacherLessonAssignments" },
        { read: staffRead, name: "staff" },
      );
      const rosteringMissing = missingFor(
        { read: learnersRead, name: "learners" },
        { read: classesRead, name: "classes" },
      );
      const sources = {
        schoolSummary: envelopeOf(summaryRead, readAt, {
          empty: summaryRead.ok && (summaryRead.value as unknown[]).length === 0,
        }),
        learners: envelopeOf(learnersRead, readAt, {
          empty: !!learnerRows && learnerRows.length === 0,
        }),
        staff: envelopeOf(staffRead, readAt, {
          empty: !!teacherRows && teacherRows.length === 0,
        }),
        classes: envelopeOf(classesRead, readAt, {
          empty: !!classRows && classRows.length === 0,
        }),
        lessonActivity: envelopeOf(sessionsRead, readAt, {
          empty: hasLessonActivity === false,
        }),
        classHealth: !classesRead.ok
          ? envelopeOf(classesRead, readAt)
          : classHealthMissing.length > 0
            ? { state: "partial" as const, readAt, missingSources: classHealthMissing }
            : envelopeOf(classesRead, readAt, { empty: !!classes && classes.length === 0 }),
        rosterHealth: isSpedLead
          ? { state: "permission_limited" as const, readAt, retryable: false }
          : rosteringMissing.length > 0
            ? { state: "partial" as const, readAt, missingSources: rosteringMissing }
            : envelopeOf({ ok: true }, readAt, { empty: rostering?.total === 0 }),
        imports: isSpedLead
          ? { state: "permission_limited" as const, readAt, retryable: false }
          : envelopeOf(importsRead, readAt, {
              empty: !!recentImports && recentImports.length === 0,
              sourceAsOf: recentImports?.[0]?.createdAt,
            }),
        schoolIep: envelopeOf(iepRead, readAt, {
          empty: !!iep && iep.iepLearnerRows.length === 0,
        }),
        caseload: envelopeOf(caseloadRead, readAt, {
          empty: caseloadTotalActive === 0,
        }),
        interventions: envelopeOf(interventionsRead, readAt, {
          empty: interventionsSummary?.activeTotal === 0,
        }),
        consent: envelopeOf(consentRead, readAt, {
          empty:
            !!parentAcknowledgmentsSummary
            && parentAcknowledgmentsSummary.activeTotal + parentAcknowledgmentsSummary.revokedTotal === 0
            && parentAcknowledgmentsSummary.consentGapCount === 0,
        }),
        auditActivity: envelopeOf(auditRead, readAt, {
          empty: !!recentAuditActivity && recentAuditActivity.length === 0,
          sourceAsOf: recentAuditActivity?.[0]?.createdAt,
        }),
      } satisfies Record<string, SourceEnvelope & { missingSources?: string[] }>;

      // Sensitive-read audit (Inc 35). Counts only; failed sections audit
      // as -1 (unknown) rather than a fabricated 0.
      await auditSpedRead(
        db,
        "school_sped_overview_view",
        actor,
        { type: "school", id: schoolId },
        {
          surface: "sped_workspace",
          learners: learnerRows?.length ?? -1,
          activeIepGoals: iep ? Number(iep.iepGoalRow?.count ?? 0) : -1,
          upcomingReviews: upcomingIepReviews?.length ?? -1,
          caseloadTherapists: caseloadByTherapist?.length ?? -1,
          activeInterventions: interventionsSummary?.activeTotal ?? -1,
          parentAcknowledgments: parentAcknowledgmentsSummary
            ? parentAcknowledgmentsSummary.activeTotal + parentAcknowledgmentsSummary.revokedTotal
            : -1,
          degradedSources: Object.entries(sources)
            .filter(([, s]) => s.state === "unavailable" || s.state === "partial")
            .map(([k]) => k),
        },
        adminRouteLog.logger,
      );

      return {
        schoolId,
        schoolName: summaryRead.ok
          ? ((summaryRead.value as Array<{ name: string }>)[0]?.name ?? null)
          : null,
        generatedAt: readAt,
        windowDays: activityWindowDays,
        periodResolution,
        sources,
        counts: {
          learners: learnerRows?.length ?? null,
          teachers: teacherRows?.length ?? null,
          classes: classRows?.length ?? null,
        },
        // NULL when there is no lesson activity in the window (or the read
        // failed) — "no observations" must never render as 0% (P0-3).
        completionRate,
        hasLessonActivity,
        sessionsInWindow,
        activeLearnersInPeriod,
        previousActiveLearnersInPeriod,
        previousCompletionRate,
        previousSessionsInWindow,
        previousWindow: {
          windowStart: previousWindowStart.toISOString(),
          windowEnd: termSince.toISOString(),
        },
        previousWindowState: previousSessionsAvailable ? "ok" : "unavailable",
        activeIepGoals: iep ? Number(iep.iepGoalRow?.count ?? 0) : null,
        // Real window COUNTs for the review-deadline KPIs (never derived
        // from the capped preview list below). Null when the read failed.
        iepWindows: iep ? iep.windows : null,
        newLearners30d,
        newClasses30d,
        supportBreakdown,
        termTrend,
        classes: classesOut,
        rostering: rosteringOut,
        recentImports: recentImportsOut,
        upcomingIepReviews,
        caseloadByTherapist,
        caseloadTotalActive,
        caseloadScanned,
        caseloadTruncated,
        interventionsSummary,
        parentAcknowledgmentsSummary: parentAcknowledgmentsOut,
        recentAuditActivity,
      };
    },
  );

  // --------------------------------------------------------------------
  // Per-therapist caseload drilldown (SCHOOL-SPED-002 / Inc 34c). The
  // SPED workspace's caseload table caps the per-therapist preview at
  // 5 learners; this endpoint returns the full active roster for a
  // single therapist, scoped to the owning tenant + campus. Same auth
  // gate as the school-overview parent route — SCHOOL_ADMIN / SPED_LEAD
  // / DISTRICT (no direct PLATFORM path; impersonation only).
  // --------------------------------------------------------------------
  app.get<{
    Params: { schoolId: string; therapistId: string };
    Querystring: { page?: string; pageSize?: string };
  }>(
    "/admin/schools/:schoolId/caseload/:therapistId",
    { preHandler: requireSchoolAdminPolicy }, async (req, reply) => {
      const { therapistId } = req.params;
      const ctx = await requireSchoolScope(req, reply, db, { roles: ALLOWED_ROLES });
      if (!ctx) return;
      const actor = ctx.payload;
      const schoolId = ctx.schoolId;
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
            // roster even if they correctly guess a uuid. Therapists
            // serve at TENANT level (they cross campuses), so this is a
            // tenant pin, not a campus pin — the CASELOAD below is what
            // narrows to this campus's learners.
            eq(users.tenantId, ctx.tenantId),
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
        eq(caseloadAssignments.tenantId, ctx.tenantId),
        eq(caseloadAssignments.therapistUserId, therapistId),
        eq(caseloadAssignments.status, "active"),
        campusLearnerFilter(ctx),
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
        adminRouteLog.logger,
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
