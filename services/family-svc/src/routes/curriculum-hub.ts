/**
 * Parent Curriculum Hub composite read (GEN-ED Curriculum Alignment,
 * ADR 0013; design board 1c).
 *
 * One endpoint the hub renders from: per-subject resolved context (brain-svc
 * shared resolver — the SAME truth every lesson uses), the request
 * lifecycle, upcoming scheduled assignments, and affiliation identity. The
 * honesty-aware truth-state model is computed HERE from persisted conditions so no
 * client ever invents a "connected" claim:
 *
 *   CLASSROOM_CONNECTED  active PUBLISHED teacher/classroom assignment (never
 *                        the legacy upload) — or, on a break day (BX08), that
 *                        same live assignment (provenance.assignmentId) while
 *                        a skill-graph preview pins no version, so the row's
 *                        source.status is standards_catalogue, not published
 *   DISTRICT_CONNECTED   active published school/district assignment — or
 *                        that live assignment on a break day, as above
 *   TEACHER_CURRICULUM   legacy teacher weekly focus (curriculum_uploads) —
 *                        real teacher signal, NOT a published connection
 *   LMS_CONNECTED        healthy canonical LMS connection + ≥1 CONFIRMED
 *                        mapped course containing this learner
 *   LMS_SYNC_STALE       LMS-connected but the last successful sync is old
 *   LMS_PERMISSION_REQUIRED  LMS connection needs reauthorization
 *   LMS_NO_MAPPED_COURSES    LMS connection healthy, nothing mapped for the
 *                        learner yet
 *   LMS_PARTIAL_SYNC     LMS-connected but the latest run only partially
 *                        succeeded
 *   STANDARDS_ALIGNED    jurisdiction standards only (pacing NOT connected),
 *                        with validated source honesty
 *   LABEL_ONLY           framework is a label, not verified alignment
 *   STANDARDS_STAND_IN   another framework's standards are standing in
 *   ALIGNMENT_UNVERIFIED pre-CX7 context has no honesty verdict
 *   TEACHER_REQUESTED    open request sent/delivered/accepted
 *   TEACHER_WORKING      request in progress
 *   NEEDS_REVIEW         parsed draft awaiting review
 *   SCHEDULED            published assignment with a future window
 *   STALE_OR_EXPIRED     the only assignment's window has closed
 *   NO_MATCH             no district confirmed and no framework resolvable
 *   FALLBACK             grade-level fallback while nothing better exists
 *
 * Classroom Sync (ADR 0044) semantics fix: TEACHER curriculum sources no
 * longer collapse into CLASSROOM_CONNECTED. A published assignment keeps
 * CLASSROOM_CONNECTED; the legacy weekly upload is truthfully
 * TEACHER_CURRICULUM; and LMS states require a live canonical connection
 * plus a confirmed course mapping — never inferred from mere affiliation.
 */
import { FastifyInstance } from "fastify";
import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { curriculumHonestyAllowsAlignedClaim } from "@aivo/aivo-intelligence-contracts";
import {
  curriculumAssignments,
  curriculumRequests,
  curriculumVersions,
  externalCourseMappings,
  externalCourses,
  externalLearnerAssignments,
  integrationConnections,
  integrationSyncLogs,
  learnerAffiliationHistory,
  learners,
} from "@aivo/db";
import { authenticateRequest, isUuid, verifyLearnerAccess, verifyParentOwnership } from "../auth.js";
import { CURRICULUM_HUB_READ, sendLearnerReadDenied } from "../lib/learner-read-access.js";
import { fetchCurriculumContext } from "../lib/curriculum-context-client.js";
import {
  resolveParentHomeCurriculumVerdict,
  type ParentHomeCurriculumReason,
} from "../lib/parent-home-curriculum-eligibility.js";
import { registerCurriculumEffectiveSourcesRoutes } from "./curriculum-effective-sources.js";
import { getLearnerCurriculumHubSchema } from "./schemas.js";
import { familyRouteLog } from "../lib/route-log.js";

/** Subjects the hub always shows (canonical short keys). */
export const HUB_SUBJECTS = ["math", "reading", "science", "social_studies"] as const;

const OPEN_REQUEST_STATUSES = ["SENT", "DELIVERED", "ACCEPTED"] as const;

const fetchContext = (learnerId: string, subject: string) => fetchCurriculumContext(learnerId, subject);

export interface LmsStatus {
  /** LMS_CONNECTED | LMS_SYNC_STALE | LMS_PERMISSION_REQUIRED | LMS_NO_MAPPED_COURSES | LMS_PARTIAL_SYNC */
  state: string;
  provider: string;
  connectionId: string;
  mappedCourseCount: number;
  lastSuccessAt: string | null;
}

const LMS_STALE_HOURS = 48;

/**
 * Persisted-truth LMS status for one learner: requires a canonical
 * connection AND (for the connected states) at least one CONFIRMED mapped
 * course whose imported items include this learner. Never derived from
 * school/district affiliation alone.
 */
export async function resolveLmsStatus(db: any, tenantId: string, learnerId: string): Promise<LmsStatus | null> {
  const connections = await db
    .select()
    .from(integrationConnections)
    .where(
      and(
        eq(integrationConnections.tenantId, tenantId),
        eq(integrationConnections.connectorType, "lms"),
        inArray(integrationConnections.status, ["active", "authorized", "syncing", "error"]),
      ),
    );
  if (connections.length === 0) return null;

  for (const connection of connections) {
    const base = {
      provider: String(connection.connectorId),
      connectionId: String(connection.id),
    };
    if (connection.status === "error") {
      return { ...base, state: "LMS_PERMISSION_REQUIRED", mappedCourseCount: 0, lastSuccessAt: null };
    }
    // Confirmed mapped courses whose imported items reach this learner.
    const [mapped] = await db
      .select({ n: sql<number>`count(distinct ${externalCourses.id})` })
      .from(externalLearnerAssignments)
      .innerJoin(
        externalCourses,
        sql`${externalCourses.id} = (select external_course_id from external_classwork_items where id = ${externalLearnerAssignments.classworkItemId})`,
      )
      .innerJoin(externalCourseMappings, eq(externalCourseMappings.externalCourseId, externalCourses.id))
      .where(
        and(
          eq(externalLearnerAssignments.learnerId, learnerId),
          isNull(externalLearnerAssignments.deletedAt),
          eq(externalCourses.connectionId, connection.id),
          eq(externalCourseMappings.mappingStatus, "CONFIRMED"),
        ),
      );
    const mappedCourseCount = Number(mapped?.n ?? 0);
    if (mappedCourseCount === 0) {
      return { ...base, state: "LMS_NO_MAPPED_COURSES", mappedCourseCount: 0, lastSuccessAt: null };
    }

    const [lastRun] = await db
      .select()
      .from(integrationSyncLogs)
      .where(
        and(
          eq(integrationSyncLogs.connectionId, connection.id),
          inArray(integrationSyncLogs.status, ["completed", "partial"]),
        ),
      )
      .orderBy(desc(integrationSyncLogs.startedAt))
      .limit(1);
    const lastSuccessAt = lastRun?.completedAt ? new Date(lastRun.completedAt).toISOString() : null;
    if (!lastSuccessAt || Date.now() - new Date(lastSuccessAt).getTime() > LMS_STALE_HOURS * 3600_000) {
      return { ...base, state: "LMS_SYNC_STALE", mappedCourseCount, lastSuccessAt };
    }
    if (lastRun.status === "partial") {
      return { ...base, state: "LMS_PARTIAL_SYNC", mappedCourseCount, lastSuccessAt };
    }
    return { ...base, state: "LMS_CONNECTED", mappedCourseCount, lastSuccessAt };
  }
  return null;
}

/** The connected state an assignment-backed curriculum source earns. */
function connectedStateFor(curriculumSource: unknown): string | null {
  if (curriculumSource === "teacher_uploaded_plan") return "CLASSROOM_CONNECTED";
  if (curriculumSource === "school_curriculum" || curriculumSource === "district_curriculum") {
    return "DISTRICT_CONNECTED";
  }
  return null;
}

/**
 * BX08: a skill-graph break preview pins no version, so brain-svc sends
 * `standards_catalogue`, not `published` — but the class's live assignment
 * still governs (provenance.assignmentId) and the break ends back in it, so
 * the row keeps that source's connected label through the break. Only the
 * label carries over: the preview is catalogue content, never the class's
 * unit (brain-svc sends no activeUnit for it, so nowLearning names none).
 */
function breakDayConnectedState(context: any | null): string | null {
  if (!context?.breakTarget || !context?.provenance?.assignmentId) return null;
  return connectedStateFor(context.curriculumSource);
}

function standardsHonestyState(context: any): string {
  if (curriculumHonestyAllowsAlignedClaim(context?.honesty)) return "STANDARDS_ALIGNED";
  switch (context?.honesty?.state) {
    case "label_only":
      return "LABEL_ONLY";
    case "stand_in":
      return "STANDARDS_STAND_IN";
    case "fallback":
      return context?.framework ? "FALLBACK" : "NO_MATCH";
    default:
      return "ALIGNMENT_UNVERIFIED";
  }
}

export function deriveState(args: {
  context: any | null;
  request: any | null;
  scheduled: boolean;
  expiredOnly: boolean;
  lms?: LmsStatus | null;
  lmsHasSubjectWork?: boolean;
}): string {
  const { context, request, scheduled, expiredOnly, lms, lmsHasSubjectWork } = args;
  if (request) {
    if (request.status === "IN_PROGRESS") return "TEACHER_WORKING";
    if (request.status === "NEEDS_REVIEW") return "NEEDS_REVIEW";
    if ((OPEN_REQUEST_STATUSES as readonly string[]).includes(request.status)) {
      // A pending request only labels the row while nothing published
      // resolves — a live connection always outranks a request-in-flight,
      // including one held through a break day.
      if (context?.sourceStatus !== "published" && !breakDayConnectedState(context)) {
        return "TEACHER_REQUESTED";
      }
    }
  }
  // LMS classwork for this subject, with a live confirmed connection,
  // reports the LMS truth-state — including its stale/partial variants.
  if (lms && lmsHasSubjectWork) {
    return lms.state;
  }
  if (context?.sourceStatus === "published") {
    const connected = connectedStateFor(context.curriculumSource);
    if (connected) return connected;
  }
  const breakConnected = breakDayConnectedState(context);
  if (breakConnected) return breakConnected;
  if (scheduled) return "SCHEDULED";
  if (expiredOnly) return "STALE_OR_EXPIRED";
  if (context?.curriculumSource === "teacher_uploaded_plan") {
    // Legacy weekly focus (pre-assignment cutover): a real teacher signal,
    // but NOT a published classroom connection — say what it actually is.
    return "TEACHER_CURRICULUM";
  }
  if (
    context?.curriculumSource === "jurisdictional_curriculum" ||
    context?.curriculumSource === "homeschool_framework"
  ) {
    return standardsHonestyState(context);
  }
  if (!context || context.fallbackUsed || context.curriculumSource === "grade_level_fallback") {
    return context?.framework ? "FALLBACK" : "NO_MATCH";
  }
  return "FALLBACK";
}

export async function registerCurriculumHubRoutes(
  app: FastifyInstance,
  dependencies: {
    resolveParentHomeCurriculumVerdict?: typeof resolveParentHomeCurriculumVerdict;
  } = {},
) {
  const db = (app as any).db;
  const resolveParentHomeCurriculum =
    dependencies.resolveParentHomeCurriculumVerdict ?? resolveParentHomeCurriculumVerdict;

  app.get("/api/family/learners/:learnerId/curriculum", { schema: getLearnerCurriculumHubSchema }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const { learnerId } = request.params as { learnerId: string };
    if (!isUuid(learnerId)) return reply.code(400).send({ error: "Invalid learner id" });
    const owns = await verifyParentOwnership(db, claims.tenantId, claims.sub, learnerId);
    // Caregivers see the hub read-only, but ONLY for learners they hold a
    // grant carrying an assignments/resources action for — a CAREGIVER role
    // claim alone is not access, and neither is a scope-less or expired link
    // (the hub carries the canonical education context + school identity).
    // The denial is the uniform learner-read body with the policy reason so
    // a caregiver whose grant expired / was revoked learns that, not "not
    // authorized" — and never a learner field.
    if (!owns && claims.role !== "PLATFORM_ADMIN") {
      const readDecision =
        claims.role === "CAREGIVER"
          ? await verifyLearnerAccess(db, claims, learnerId, CURRICULUM_HUB_READ)
          : ({ allow: false, reason: "no_relationship" } as const);
      if (!readDecision.allow) return sendLearnerReadDenied(reply, readDecision);
    }

    const [learner] = await db.select().from(learners).where(eq(learners.id, learnerId));
    if (!learner) return reply.code(404).send({ error: "Learner not found" });

    let parentHomeCurriculum: {
      enabled: boolean;
      eligible: boolean;
      reason: ParentHomeCurriculumReason;
    } = { enabled: false, eligible: false, reason: "flag_off" };
    try {
      const verdict = await resolveParentHomeCurriculum(
        db,
        claims,
        learnerId,
        String(learner.tenantId),
      );
      parentHomeCurriculum = {
        enabled: verdict.enabled,
        eligible: verdict.eligible,
        reason: verdict.reason,
      };
    } catch (error) {
      familyRouteLog.logger.error({ err: error, learnerId }, "Parent homeschool curriculum eligibility lookup failed");
    }

    const requests = await db
      .select()
      .from(curriculumRequests)
      .where(eq(curriculumRequests.learnerId, learnerId))
      .orderBy(desc(curriculumRequests.createdAt));

    const assignments = await db
      .select()
      .from(curriculumAssignments)
      .where(
        and(
          eq(curriculumAssignments.scopeId, learnerId),
          inArray(curriculumAssignments.status, ["active", "scheduled", "ended"]),
        ),
      );

    const subjects = new Set<string>(HUB_SUBJECTS);
    for (const r of requests) subjects.add(String(r.subject));
    for (const a of assignments) subjects.add(String(a.subject));

    // Classroom Sync (ADR 0044): persisted LMS truth for this learner, plus
    // which subjects actually have approved imported classwork.
    const lms = await resolveLmsStatus(db, String(learner.tenantId), learnerId).catch(() => null);
    const lmsSubjects = new Set<string>();
    if (lms) {
      try {
        const subjectRows = await db.execute(sql`
          SELECT DISTINCT lower(coalesce(a.subject, '')) AS subject
          FROM external_learner_assignments ela
          JOIN external_classwork_items i ON i.id = ela.classwork_item_id
          LEFT JOIN external_content_alignments a ON a.classwork_item_id = i.id
          WHERE ela.learner_id = ${learnerId}
            AND ela.deleted_at IS NULL
            AND i.deleted_at IS NULL
            AND a.review_status IN ('APPROVED', 'EDITED', 'SUPPLEMENTAL')
        `);
        const iter = Array.isArray(subjectRows) ? subjectRows : (subjectRows as any).rows ?? [];
        for (const row of iter) {
          if (row.subject) lmsSubjects.add(String(row.subject));
        }
      } catch {
        // Missing tables (pre-migration environments) degrade to no LMS
        // subject rows — never a fabricated connected claim.
      }
    }

    const today = new Date().toISOString().slice(0, 10);
    const rows = [];
    for (const subject of subjects) {
      const context = await fetchContext(learnerId, subject);
      const openRequest =
        requests.find(
          (r: any) =>
            r.subject === subject &&
            ["SENT", "DELIVERED", "ACCEPTED", "IN_PROGRESS", "NEEDS_REVIEW"].includes(r.status),
        ) ?? null;
      const subjectAssignments = assignments.filter((a: any) => a.subject === subject);
      const scheduled = subjectAssignments.some(
        (a: any) => a.status === "scheduled" || (a.status === "active" && String(a.effectiveFrom) > today),
      );
      const active = subjectAssignments.some(
        (a: any) =>
          a.status === "active" &&
          String(a.effectiveFrom) <= today &&
          (!a.effectiveTo || String(a.effectiveTo) >= today),
      );
      const expiredOnly =
        !active &&
        !scheduled &&
        subjectAssignments.some((a: any) => a.effectiveTo && String(a.effectiveTo) < today);

      const upcoming = subjectAssignments
        .filter((a: any) => a.status === "scheduled" || String(a.effectiveFrom) > today)
        .map((a: any) => ({ id: a.id, versionId: a.curriculumVersionId, effectiveFrom: a.effectiveFrom }));

      rows.push({
        subject,
        state: deriveState({
          context,
          request: openRequest,
          scheduled,
          expiredOnly,
          lms,
          lmsHasSubjectWork: lmsSubjects.has(subject),
        }),
        honesty: {
          state: context?.honesty?.state ?? null,
          standardsStandIn: context?.honesty?.standardsStandIn ?? null,
        },
        source: context
          ? {
              type: context.curriculumSource,
              id: context.curriculumSourceId,
              versionId: context.curriculumVersionId ?? null,
              status: context.sourceStatus ?? null,
              authority: context.sourceAuthority ?? null,
            }
          : null,
        nowLearning: context
          ? {
              unit: context.activeUnit ?? null,
              unitId: context.activeUnitId ?? null,
              objectives: (context.objectiveDetails ?? []).map((o: any) => ({
                id: o.id,
                text: o.text,
                standardCodes: o.standardCodes ?? [],
              })),
              standards: context.standards ?? [],
              course: context.course ?? null,
            }
          : null,
        framework: context?.framework ?? null,
        deliveryMode: context?.deliveryMode ?? null,
        degradationReason: context?.degradationReason ?? null,
        fallbackUsed: context?.fallbackUsed ?? null,
        request: openRequest
          ? {
              id: openRequest.id,
              status: openRequest.status,
              teacherEmail: openRequest.teacherEmail,
              expiresAt: openRequest.expiresAt,
            }
          : null,
        upcoming,
        resolverUnavailable: context === null,
      });
    }

    // Version history for the learner's assignments (published lineage).
    const versionIds = [
      ...new Set(assignments.map((a: any) => String(a.curriculumVersionId))),
    ] as string[];
    const history =
      versionIds.length > 0
        ? await db
            .select({
              id: curriculumVersions.id,
              title: curriculumVersions.title,
              subject: curriculumVersions.subject,
              status: curriculumVersions.status,
              versionNumber: curriculumVersions.versionNumber,
              publishedAt: curriculumVersions.publishedAt,
              supersedesVersionId: curriculumVersions.supersedesVersionId,
              changeSummary: curriculumVersions.changeSummary,
            })
            .from(curriculumVersions)
            .where(inArray(curriculumVersions.id, versionIds))
        : [];

    const affiliationHistory = await db
      .select()
      .from(learnerAffiliationHistory)
      .where(eq(learnerAffiliationHistory.learnerId, learnerId))
      .orderBy(desc(learnerAffiliationHistory.createdAt))
      .limit(20);

    return {
      learnerId,
      affiliation: {
        schoolingMode: learner.schoolingMode ?? null,
        districtId: learner.districtId ?? null,
        districtName: learner.districtName ?? null,
        schoolId: learner.schoolId ?? null,
        externalSchool: learner.externalSchool ?? null,
        academicYear: learner.academicYear ?? null,
        // Education-context CTX fields — prefill for the hub's canonical
        // "Update learning context" editor (same command, no re-capture).
        curriculumFramework: learner.curriculumFramework ?? null,
        scheduleRhythm: learner.scheduleRhythm ?? null,
        subjectSourcePolicies: (learner.subjectSourcePolicies ?? null) as Record<
          string,
          string
        > | null,
        status: learner.affiliationStatus ?? null,
        confirmed: learner.affiliationStatus === "confirmed",
        parentConfirmedAt: learner.parentConfirmedAt ?? null,
      },
      parentHomeCurriculum,
      subjects: rows,
      lms,
      versions: history,
      affiliationHistory: affiliationHistory.map((h: any) => ({
        id: h.id,
        changeType: h.changeType,
        at: h.createdAt,
        previous: h.previous,
        next: h.next,
      })),
      readOnly: claims.role === "CAREGIVER",
    };
  });

  // Contract §4: the per-subject, per-week effective source (same access
  // rules as the hub above).
  await registerCurriculumEffectiveSourcesRoutes(app, { baseSubjects: HUB_SUBJECTS });
}
