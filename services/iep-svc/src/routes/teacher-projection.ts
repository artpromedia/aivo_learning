/**
 * Canonical classroom-teacher implementation projection (design handoff
 * 2026-09, slice S7 / Surface F; red-team P0-05).
 *
 *   GET /api/iep/teachers/me/implementation                 the priority-inbox roster
 *   GET /api/iep/teachers/me/implementation/:learnerId      one learner, class context only
 *
 * Access basis is the caller's ACTIVE roster relationship with each
 * learner (an ACCEPTED `learner_access_grants` teacher/therapist grant or a
 * legacy `learner_teachers` link — the same relationships the platform
 * resolver treats as `teacher` / `therapist`). Ending that relationship
 * drops the learner from this projection on the next read; there is no
 * cached copy to revoke.
 *
 * Every figure comes from the version IN FORCE (shared selector), plus a
 * replacement already activated for a later start date, whose duties can be
 * acknowledged ahead of it: effective dates from
 * the version row, never inferred from a goal edit; goals/measures ONLY
 * where this person holds a live responsibility; accommodations as
 * classroom instruction cards. Drafts, present levels, meeting notes /
 * decisions, other people's responsibilities, and unrelated services are
 * never selected. This replaces the family-svc composite's legacy
 * `iepGoals`-derived `hasIep` / review-date inference for teacher surfaces.
 */
import { and, asc, desc, eq, gte, inArray } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import {
  learnerAccessGrants,
  learnerTeachers,
  learners,
  spedAccommodations,
  spedGoalObservations,
  spedGoals,
  spedImplementationBlockers,
  spedImplementationResponsibilities,
  spedMeasurementPlans,
  spedMeetings,
  spedTeamMemberships,
  users,
  loadEffectiveIepVersion,
  type Database,
} from "@aivo/db";
import { authenticate, supportReasonFrom } from "../lib/auth.js";
import { actionAuditStamp, authorizeIepAction } from "../lib/iep-actions.js";
import { emitIepAudit } from "../lib/audit.js";
import { LIVE_RESPONSIBILITY_STATES } from "../lib/implementation.js";
import { getIepTeacherImplementationLearnerSchema, getIepTeacherImplementationSchema } from "./schemas.js";

const TEACHER_GRANT_KINDS = ["district_teacher", "parent_invited_teacher", "district_therapist", "parent_invited_therapist"] as const;

/** Learner ids the actor holds an ACTIVE classroom/roster relationship with, tenant-scoped. */
async function rosterLearnerIds(db: Database, tenantId: string, actorId: string): Promise<string[]> {
  const [grants, legacy] = await Promise.all([
    db
      .select({ learnerId: learnerAccessGrants.learnerId })
      .from(learnerAccessGrants)
      .where(and(eq(learnerAccessGrants.tenantId, tenantId), eq(learnerAccessGrants.userId, actorId), eq(learnerAccessGrants.status, "ACCEPTED"), inArray(learnerAccessGrants.relationship, [...TEACHER_GRANT_KINDS]))),
    db
      .select({ learnerId: learnerTeachers.learnerId })
      .from(learnerTeachers)
      .where(and(eq(learnerTeachers.tenantId, tenantId), eq(learnerTeachers.teacherUserId, actorId), eq(learnerTeachers.status, "ACCEPTED"))),
  ]);
  return [...new Set([...grants.map((g) => g.learnerId), ...legacy.map((l) => l.learnerId)])];
}

interface ActiveVersionSummary {
  id: string;
  versionNumber: number;
  effectiveStart: string | null;
  effectiveEnd: string | null;
  activatedAt: Date | null;
  contentHash8: string;
}

interface StaffVersionView {
  planId: string;
  /** The version in force today (what the classroom delivers now). */
  version: ActiveVersionSummary;
  /** An activated replacement with a later start date: duties can be acknowledged now, supports apply from its start. */
  scheduled: ActiveVersionSummary | null;
  planStatus: string;
}

function summarize(v: { id: string; versionNumber: number; effectiveStart: string | null; effectiveEnd: string | null; activatedAt: Date | null; contentHash: string }): ActiveVersionSummary {
  return { id: v.id, versionNumber: v.versionNumber, effectiveStart: v.effectiveStart, effectiveEnd: v.effectiveEnd, activatedAt: v.activatedAt, contentHash8: v.contentHash.slice(0, 8) };
}

/**
 * The version in force (shared `@aivo/db` selector, same as the family
 * overview and Discovery). Before: the newest plan's active pointer, so an
 * amendment approved with a later start date showed the teacher V2's
 * supports while V1 still governed the classroom and the family saw V1.
 * An initial plan whose start is still ahead is shown with its scheduled
 * version as the one to prepare for.
 */
async function activeVersionFor(db: Database, tenantId: string, learnerId: string): Promise<StaffVersionView | null> {
  const selection = await loadEffectiveIepVersion(db, { tenantId, learnerId });
  const scheduled = selection.scheduled ? summarize(selection.scheduled.version) : null;
  if (selection.version && selection.plan && (selection.status === "in_force" || selection.status === "lapsed")) {
    return { planId: selection.plan.id, version: summarize(selection.version), scheduled, planStatus: selection.status };
  }
  if (selection.status === "scheduled_only" && selection.scheduled) {
    return { planId: selection.scheduled.plan.id, version: scheduled!, scheduled: null, planStatus: selection.status };
  }
  return null;
}

/** Version ids whose duties are live for staff: the one in force plus a scheduled replacement. */
function dutyVersionIds(view: StaffVersionView): string[] {
  return [view.version.id, ...(view.scheduled ? [view.scheduled.id] : [])];
}

async function caseManagerContact(db: Database, planId: string): Promise<{ personId: string; name: string | null } | null> {
  const [m] = await db
    .select({ personId: spedTeamMemberships.personId })
    .from(spedTeamMemberships)
    .where(and(eq(spedTeamMemberships.planId, planId), eq(spedTeamMemberships.role, "case_manager"), eq(spedTeamMemberships.state, "active")))
    .limit(1);
  if (!m) return null;
  const [u] = await db.select({ name: users.name }).from(users).where(eq(users.id, m.personId)).limit(1);
  return { personId: m.personId, name: u?.name ?? null };
}

/** Next scheduled/proposed meeting — type and time only, never notes or decisions. */
async function upcomingMeeting(db: Database, planId: string, now: Date) {
  const [m] = await db
    .select({ id: spedMeetings.id, meetingType: spedMeetings.meetingType, agreedTime: spedMeetings.agreedTime, status: spedMeetings.status })
    .from(spedMeetings)
    .where(and(eq(spedMeetings.planId, planId), inArray(spedMeetings.status, ["proposed", "scheduled"]), gte(spedMeetings.agreedTime, now)))
    .orderBy(asc(spedMeetings.agreedTime))
    .limit(1);
  return m ?? null;
}

export function registerTeacherProjectionRoutes(app: FastifyInstance, db: Database): void {
  app.get(
    "/api/iep/teachers/me/implementation",
    { schema: getIepTeacherImplementationSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      if (!claims.tenantId || !claims.sub || claims.sub === "service") return reply.status(403).send({ error: "Forbidden" });
      const now = new Date();
      const learnerIds = await rosterLearnerIds(db, claims.tenantId, claims.sub);

      const rows = await Promise.all(
        learnerIds.map(async (learnerId) => {
          const active = await activeVersionFor(db, claims.tenantId!, learnerId);
          if (!active) return null;
          const [mine, accommodationRows, cm, meeting, name] = await Promise.all([
            db
              .select()
              .from(spedImplementationResponsibilities)
              .where(and(inArray(spedImplementationResponsibilities.versionId, dutyVersionIds(active)), eq(spedImplementationResponsibilities.personId, claims.sub), inArray(spedImplementationResponsibilities.state, [...LIVE_RESPONSIBILITY_STATES]))),
            db.select({ id: spedAccommodations.id }).from(spedAccommodations).where(eq(spedAccommodations.versionId, active.version.id)),
            caseManagerContact(db, active.planId),
            upcomingMeeting(db, active.planId, now),
            db.select({ name: learners.name }).from(learners).where(and(eq(learners.id, learnerId), eq(learners.tenantId, claims.tenantId!))).limit(1),
          ]);
          const openBlockers = mine.length
            ? await db
                .select({ id: spedImplementationBlockers.id, state: spedImplementationBlockers.state })
                .from(spedImplementationBlockers)
                .where(and(inArray(spedImplementationBlockers.responsibilityId, mine.map((r) => r.id)), inArray(spedImplementationBlockers.state, ["open", "responded"])))
            : [];
          return {
            learnerId,
            learnerName: name[0]?.name ?? null,
            planId: active.planId,
            activeVersion: active.version,
            scheduledVersion: active.scheduled,
            planStatus: active.planStatus,
            caseManager: cm,
            upcomingMeeting: meeting,
            accommodationCount: accommodationRows.length,
            responsibilities: mine.map((r) => ({ id: r.id, versionId: r.versionId, appliesFromScheduledVersion: r.versionId === active.scheduled?.id, subjectKind: r.subjectKind, subjectId: r.subjectId, subjectSummary: r.subjectSummary, classContext: r.classContext, state: r.state, acknowledgedAt: r.acknowledgedAt, effectiveStart: r.effectiveStart, effectiveEnd: r.effectiveEnd, assignedAt: r.assignedAt, revision: r.revision })),
            pendingAcknowledgmentCount: mine.filter((r) => !r.acknowledgedAt).length,
            assignedMeasureCount: mine.filter((r) => r.subjectKind === "goal_measure").length,
            openBlockers: openBlockers.map((b) => ({ id: b.id, state: b.state })),
          };
        }),
      );
      const learnersWithActivePlans = rows.filter((r): r is NonNullable<typeof r> => r !== null);

      await emitIepAudit({
        db,
        request: req,
        eventType: "IEP_TEACHER_IMPLEMENTATION_READ",
        tenantId: claims.tenantId,
        details: { route: "getIepTeacherImplementation", rosterLearnerCount: learnerIds.length, activePlanCount: learnersWithActivePlans.length },
      });
      return reply.send({
        generatedAt: now.toISOString(),
        rosterLearnerCount: learnerIds.length,
        learners: learnersWithActivePlans,
      });
    },
  );

  app.get(
    "/api/iep/teachers/me/implementation/:learnerId",
    { schema: getIepTeacherImplementationLearnerSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { learnerId } = req.params as { learnerId: string };
      const access = await authorizeIepAction(req, reply, db, "implementation.read", { learnerId, supportReason: supportReasonFrom(req) });
      if (!access) return;
      const tenantId = claims.tenantId ?? "";
      const now = new Date();

      const active = await activeVersionFor(db, tenantId, learnerId);
      const [nameRow] = await db.select({ name: learners.name }).from(learners).where(and(eq(learners.id, learnerId), eq(learners.tenantId, tenantId))).limit(1);
      if (!active) {
        return reply.send({ generatedAt: now.toISOString(), learnerId, learnerName: nameRow?.name ?? null, state: "no_active_version", activeVersion: null });
      }

      const [mine, accommodations, cm, meeting] = await Promise.all([
        db
          .select()
          .from(spedImplementationResponsibilities)
          .where(and(inArray(spedImplementationResponsibilities.versionId, dutyVersionIds(active)), eq(spedImplementationResponsibilities.personId, claims.sub), inArray(spedImplementationResponsibilities.state, [...LIVE_RESPONSIBILITY_STATES]))),
        db
          .select({ id: spedAccommodations.id, versionId: spedAccommodations.versionId, name: spedAccommodations.name, description: spedAccommodations.description, contexts: spedAccommodations.contexts, frequency: spedAccommodations.frequency, settings: spedAccommodations.settings })
          .from(spedAccommodations)
          .where(inArray(spedAccommodations.versionId, dutyVersionIds(active))),
        caseManagerContact(db, active.planId),
        upcomingMeeting(db, active.planId, now),
      ]);
      const mineByKey = new Map(mine.map((r) => [`${r.subjectKind}:${r.subjectId}`, r]));
      const inForceAccommodations = accommodations.filter((a) => a.versionId === active.version.id);
      const scheduledAccommodations = active.scheduled ? accommodations.filter((a) => a.versionId === active.scheduled!.id) : [];

      // Assigned measures: goals where THIS person holds a goal_measure
      // responsibility — the goal statement, its team-approved measurement
      // plan, and the last observation this person recorded.
      const measureGoalIds = mine.filter((r) => r.subjectKind === "goal_measure").map((r) => r.subjectId);
      const goals = measureGoalIds.length ? await db.select({ id: spedGoals.id, statement: spedGoals.statement, domain: spedGoals.domain, measurementPlanId: spedGoals.measurementPlanId }).from(spedGoals).where(inArray(spedGoals.id, measureGoalIds)) : [];
      const mpIds = goals.map((g) => g.measurementPlanId).filter((id): id is string => !!id);
      const plans = mpIds.length
        ? await db
            .select({ id: spedMeasurementPlans.id, planVersion: spedMeasurementPlans.planVersion, metricType: spedMeasurementPlans.metricType, unit: spedMeasurementPlans.unit, cadencePeriod: spedMeasurementPlans.cadencePeriod, cadencePerPeriod: spedMeasurementPlans.cadencePerPeriod, minimumObservations: spedMeasurementPlans.minimumObservations })
            .from(spedMeasurementPlans)
            .where(inArray(spedMeasurementPlans.id, mpIds))
        : [];
      const planById = new Map(plans.map((p) => [p.id, p]));
      const measures = await Promise.all(
        goals.map(async (g) => {
          const [last] = await db
            .select({ id: spedGoalObservations.id, observedAt: spedGoalObservations.observedAt, valueRaw: spedGoalObservations.valueRaw, supersededById: spedGoalObservations.supersededById })
            .from(spedGoalObservations)
            .where(and(eq(spedGoalObservations.goalId, g.id), eq(spedGoalObservations.observerId, claims.sub)))
            .orderBy(desc(spedGoalObservations.observedAt))
            .limit(1);
          const responsibility = mineByKey.get(`goal_measure:${g.id}`)!;
          return {
            goalId: g.id,
            statement: g.statement,
            domain: g.domain,
            measurementPlan: g.measurementPlanId ? (planById.get(g.measurementPlanId) ?? null) : null,
            responsibilityId: responsibility.id,
            responsibilityState: responsibility.state,
            lastObservationByMe: last ? { id: last.id, observedAt: last.observedAt, valueRaw: last.valueRaw, corrected: !!last.supersededById } : null,
          };
        }),
      );

      const blockers = mine.length
        ? await db
            .select({ id: spedImplementationBlockers.id, responsibilityId: spedImplementationBlockers.responsibilityId, state: spedImplementationBlockers.state, urgency: spedImplementationBlockers.urgency, reasonCode: spedImplementationBlockers.reasonCode, createdAt: spedImplementationBlockers.createdAt, respondedAt: spedImplementationBlockers.respondedAt, resolvedAt: spedImplementationBlockers.resolvedAt, response: spedImplementationBlockers.response })
            .from(spedImplementationBlockers)
            .where(and(inArray(spedImplementationBlockers.responsibilityId, mine.map((r) => r.id)), eq(spedImplementationBlockers.raisedBy, claims.sub)))
            .orderBy(desc(spedImplementationBlockers.createdAt))
        : [];

      await emitIepAudit({
        db,
        request: req,
        eventType: access.reason === "granted_support_access" ? "IEP_DRILLDOWN_READ" : "IEP_TEACHER_IMPLEMENTATION_READ",
        tenantId,
        learnerId,
        resourceId: active.version.id,
        details: actionAuditStamp(access, { learnerId, planId: active.planId, supportReason: supportReasonFrom(req) }),
      });

      return reply.send({
        generatedAt: now.toISOString(),
        learnerId,
        learnerName: nameRow?.name ?? null,
        state: "active",
        planId: active.planId,
        activeVersion: active.version,
        scheduledVersion: active.scheduled,
        planStatus: active.planStatus,
        caseManager: cm,
        upcomingMeeting: meeting,
        // What the classroom delivers TODAY: the version in force.
        accommodations: inForceAccommodations.map((a) => {
          const r = mineByKey.get(`accommodation:${a.id}`);
          return { ...a, responsibilityId: r?.id ?? null, responsibilityState: r?.state ?? null, acknowledgedAt: r?.acknowledgedAt ?? null };
        }),
        // What changes on the scheduled version's start date. Duties on it can be acknowledged now.
        scheduledAccommodations: scheduledAccommodations.map((a) => {
          const r = mineByKey.get(`accommodation:${a.id}`);
          return { ...a, responsibilityId: r?.id ?? null, responsibilityState: r?.state ?? null, acknowledgedAt: r?.acknowledgedAt ?? null };
        }),
        responsibilities: mine.map((r) => ({ id: r.id, versionId: r.versionId, appliesFromScheduledVersion: r.versionId === active.scheduled?.id, subjectKind: r.subjectKind, subjectId: r.subjectId, subjectSummary: r.subjectSummary, classContext: r.classContext, state: r.state, acknowledgedAt: r.acknowledgedAt, effectiveStart: r.effectiveStart, effectiveEnd: r.effectiveEnd, assignedAt: r.assignedAt, assignedBy: r.assignedBy, revision: r.revision })),
        measures,
        blockers,
      });
    },
  );
}
