/**
 * Session authorization: compose the learner's effective plan + weekly
 * usage into the canonical `resolveLearnerTutorAccess` decision, and (for
 * usage-limited plans) atomically reserve time so concurrent devices
 * cannot exceed the weekly pool.
 *
 * `resolveTutorSessionAccess` is the tutor-keyed entry point used by
 * tutor-svc (chat, agent, homework): a tutor may back more than one
 * subject (Sage: reading + writing), so the decision allows the session
 * when ANY backed subject is allowed for this learner.
 */

import {
  resolveLearnerTutorAccess,
  usageWeekKey,
  normalizeTimeZone,
  getSubjectsForTutor,
  type LearnerTutorAccess,
  type PlanId,
  type SubjectId,
  type TutorKey,
} from "@aivo/billing-entitlements";
import { loadLearnerPlan, toSubscriptionStatus, type EffectivePlan } from "./learner-plan.js";
import {
  DEFAULT_RESERVE_SECONDS,
  readWeeklyUsage,
  reserve,
} from "./usage-ledger.js";

export interface SessionAccessArgs {
  learnerId: string;
  tenantId: string | null;
  tutorKey: TutorKey;
  subjectId: SubjectId;
  requestedAt: Date;
  timeZone?: string;
}

export interface AuthorizeArgs extends SessionAccessArgs {
  sourcePlatform?: string;
  /** Seconds to reserve up front (capped by what remains). */
  reserveSeconds?: number;
  /** Lesson/tutor session id this usage session meters, when known. */
  lessonSessionId?: string | null;
}

export interface AuthorizeResult {
  access: LearnerTutorAccess;
  usageWeek: string;
  planId: PlanId;
  /** Present only when a reservation was opened (usage-limited + allowed). */
  reservation: { sessionId: string; reservedSeconds: number } | null;
}

function enterpriseContractFor(plan: EffectivePlan) {
  return plan.sponsorshipType === "enterprise"
    ? {
        contractId: "tenant",
        status: "active" as const,
        allowedSubjects: null,
        allowedTutors: null,
      }
    : null;
}

/**
 * Resolve the entitlement + quota decision for a session WITHOUT reserving
 * time. Used by pure gates (plan preview, entitlement snapshots).
 */
export async function resolveSessionAccess(
  db: any,
  args: SessionAccessArgs,
): Promise<{ access: LearnerTutorAccess; usageWeek: string; planId: PlanId }> {
  const plan = await loadLearnerPlan(db, args.learnerId, args.tenantId);
  const timeZone = normalizeTimeZone(args.timeZone);
  const week = usageWeekKey(args.requestedAt, timeZone);
  const snapshot = await readWeeklyUsage(db, args.learnerId, week);
  const access = resolveLearnerTutorAccess({
    learnerId: args.learnerId,
    tutorKey: args.tutorKey,
    subjectId: args.subjectId,
    requestedAt: args.requestedAt,
    storedPlan: plan.source === "none" ? null : plan.storedPlan,
    subscriptionStatus: toSubscriptionStatus(plan.status),
    selectedSubjects: plan.selectedSubjects,
    usage: snapshot,
    timeZone,
    enterpriseContract: enterpriseContractFor(plan),
  });
  return { access, usageWeek: week, planId: access.planId };
}

/**
 * Authorize a session: resolve entitlement + quota, and (for usage-limited
 * learners) atomically reserve time.
 */
export async function authorizeSession(db: any, args: AuthorizeArgs): Promise<AuthorizeResult> {
  const plan = await loadLearnerPlan(db, args.learnerId, args.tenantId);
  const timeZone = normalizeTimeZone(args.timeZone);
  const week = usageWeekKey(args.requestedAt, timeZone);
  const snapshot = await readWeeklyUsage(db, args.learnerId, week);

  const access = resolveLearnerTutorAccess({
    learnerId: args.learnerId,
    tutorKey: args.tutorKey,
    subjectId: args.subjectId,
    requestedAt: args.requestedAt,
    storedPlan: plan.source === "none" ? null : plan.storedPlan,
    subscriptionStatus: toSubscriptionStatus(plan.status),
    selectedSubjects: plan.selectedSubjects,
    usage: snapshot,
    timeZone,
    enterpriseContract: enterpriseContractFor(plan),
  });

  if (!access.allowed || !access.usageLimited) {
    return { access, usageWeek: week, planId: access.planId, reservation: null };
  }

  const reserveSeconds = Math.max(60, args.reserveSeconds ?? DEFAULT_RESERVE_SECONDS);
  const reservation = await reserve(db, {
    learnerId: args.learnerId,
    tenantId: args.tenantId,
    // Meter under the EFFECTIVE plan (free for downgraded learners).
    planId: access.planId,
    planVersion: access.planVersion,
    subjectId: args.subjectId,
    tutorKey: args.tutorKey,
    week,
    requestedSeconds: reserveSeconds,
    sourcePlatform: args.sourcePlatform ?? null,
    lessonSessionId: args.lessonSessionId ?? null,
  });
  return { access, usageWeek: week, planId: access.planId, reservation };
}

export interface TutorSessionAccessArgs {
  learnerId: string;
  tenantId: string | null;
  tutorKey: TutorKey;
  /** Explicit subject when the caller knows it (homework detection). */
  subjectId?: SubjectId | null;
  requestedAt: Date;
  timeZone?: string;
}

export interface TutorSessionAccessResult {
  access: LearnerTutorAccess;
  /** The subject the decision was made for. */
  subjectId: SubjectId;
  usageWeek: string;
}

/**
 * Tutor-keyed gate: allowed when ANY subject the tutor backs is allowed
 * for this learner. Denials return the decision for the tutor's primary
 * subject with the most actionable denial found.
 */
export async function resolveTutorSessionAccess(
  db: any,
  args: TutorSessionAccessArgs,
): Promise<TutorSessionAccessResult> {
  const plan = await loadLearnerPlan(db, args.learnerId, args.tenantId);
  const timeZone = normalizeTimeZone(args.timeZone);
  const week = usageWeekKey(args.requestedAt, timeZone);
  const snapshot = await readWeeklyUsage(db, args.learnerId, week);

  const subjects: SubjectId[] = args.subjectId
    ? [args.subjectId]
    : getSubjectsForTutor(args.tutorKey);

  let firstDenial: TutorSessionAccessResult | null = null;
  for (const subjectId of subjects) {
    const access = resolveLearnerTutorAccess({
      learnerId: args.learnerId,
      tutorKey: args.tutorKey,
      subjectId,
      requestedAt: args.requestedAt,
      storedPlan: plan.source === "none" ? null : plan.storedPlan,
      subscriptionStatus: toSubscriptionStatus(plan.status),
      selectedSubjects: plan.selectedSubjects,
      usage: snapshot,
      timeZone,
      enterpriseContract: enterpriseContractFor(plan),
    });
    if (access.allowed) return { access, subjectId, usageWeek: week };
    if (!firstDenial) firstDenial = { access, subjectId, usageWeek: week };
  }
  // subjects is never empty: every tutor backs at least one subject.
  return firstDenial!;
}

/**
 * Tutor-keyed authorize-with-reservation, used at tutor session start so
 * tutor chat/agent/homework minutes are metered against the weekly pool.
 */
export async function authorizeTutorSession(
  db: any,
  args: TutorSessionAccessArgs & {
    sourcePlatform?: string;
    reserveSeconds?: number;
    lessonSessionId?: string | null;
  },
): Promise<AuthorizeResult & { subjectId: SubjectId }> {
  const resolved = await resolveTutorSessionAccess(db, args);
  if (!resolved.access.allowed || !resolved.access.usageLimited) {
    return {
      access: resolved.access,
      usageWeek: resolved.usageWeek,
      planId: resolved.access.planId,
      reservation: null,
      subjectId: resolved.subjectId,
    };
  }
  const reserveSeconds = Math.max(60, args.reserveSeconds ?? DEFAULT_RESERVE_SECONDS);
  const reservation = await reserve(db, {
    learnerId: args.learnerId,
    tenantId: args.tenantId,
    planId: resolved.access.planId,
    planVersion: resolved.access.planVersion,
    subjectId: resolved.subjectId,
    tutorKey: args.tutorKey,
    week: resolved.usageWeek,
    requestedSeconds: reserveSeconds,
    sourcePlatform: args.sourcePlatform ?? null,
    lessonSessionId: args.lessonSessionId ?? null,
  });
  return {
    access: resolved.access,
    usageWeek: resolved.usageWeek,
    planId: resolved.access.planId,
    reservation,
    subjectId: resolved.subjectId,
  };
}
