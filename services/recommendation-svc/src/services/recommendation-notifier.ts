/**
 * Care-team notification fan-out for recommendations (ADR 0011 §7,
 * Phase 9/10).
 *
 * Recipients are resolved from ACTIVE relationships — guardian +
 * co-parents always; delegated teachers/caregivers/therapists per the
 * recommendation's requiredRecipients and their real links — never just
 * `learners.parent_id`.
 *
 * Durability contract: one `notification_tasks` row per recipient is the
 * task of record (deduped at the DB level). Channel delivery (comms-svc
 * email/in-app) is attempted immediately and recorded on the task; a
 * delivery failure marks the task `failed` for the bounded retry sweep
 * (notification-retry.ts) but NEVER erases it. Nothing here is
 * fire-and-forget without a durable record.
 */
import { and, eq, gt, inArray, isNull, lte, or, sql } from "drizzle-orm";
import {
  caseloadAssignments,
  learnerAccessGrants,
  learnerCaregivers,
  learnerParents,
  learnerTeachers,
  learnerTherapists,
  learners,
  notificationTasks,
  users,
} from "@aivo/db";
import type { ProfileRecommendation } from "./types.js";
import { canonicalSubjectKey, normalizeGradeBand } from "@aivo/scoring";
import {
  deliverParentRecommendationNotice,
  deliverRecommendationNotice,
  deliveryAttemptPatch,
  type RecommendationNoticeKind,
} from "./notification-retry.js";

interface LogLike {
  info: (obj: object, msg?: string) => void;
  warn: (obj: object, msg?: string) => void;
}

interface DbLike {
  select: (...args: never[]) => unknown;
  insert?: (...args: never[]) => unknown;
  update?: (...args: never[]) => unknown;
}

export interface CareTeamRecipient {
  userId: string;
  role: "parent" | "teacher" | "caregiver" | "therapist";
  email?: string | null;
}

/** Resolve the learner's active care team from the relationship tables. */
export async function resolveCareTeamRecipients(
  dbLike: DbLike,
  learnerId: string,
): Promise<{ learnerName: string | null; recipients: CareTeamRecipient[] }> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = dbLike as any;
  const [learner] = await db
    .select({ id: learners.id, name: learners.name, parentId: learners.parentId, tenantId: learners.tenantId })
    .from(learners)
    .where(eq(learners.id, learnerId));
  if (!learner) return { learnerName: null, recipients: [] };

  const byUser = new Map<string, CareTeamRecipient>();
  const add = (userId: string | null | undefined, role: CareTeamRecipient["role"]) => {
    if (!userId) return;
    if (!byUser.has(userId)) byUser.set(userId, { userId, role });
  };

  add(learner.parentId, "parent");
  const seats = await db
    .select({ userId: learnerParents.userId })
    .from(learnerParents)
    .where(
      and(
        eq(learnerParents.learnerId, learnerId),
        inArray(learnerParents.status, ["ACCEPTED", "ACTIVE"]),
      ),
    );
  for (const s of seats) add(s.userId, "parent");

  const teachers = await db
    .select({ userId: learnerTeachers.teacherUserId })
    .from(learnerTeachers)
    .where(and(eq(learnerTeachers.learnerId, learnerId), eq(learnerTeachers.status, "ACCEPTED")));
  for (const t of teachers) add(t.userId, "teacher");

  const caregivers = await db
    .select({ userId: learnerCaregivers.caregiverUserId })
    .from(learnerCaregivers)
    .where(
      and(eq(learnerCaregivers.learnerId, learnerId), eq(learnerCaregivers.status, "ACCEPTED")),
    );
  for (const c of caregivers) add(c.userId, "caregiver");

  const therapists = await db
    .select({ userId: learnerTherapists.therapistUserId })
    .from(learnerTherapists)
    .where(
      and(eq(learnerTherapists.learnerId, learnerId), eq(learnerTherapists.status, "ACCEPTED")),
    );
  for (const t of therapists) add(t.userId, "therapist");

  const caseloads = await db
    .select({ userId: caseloadAssignments.therapistUserId })
    .from(caseloadAssignments)
    .where(
      and(
        eq(caseloadAssignments.learnerId, learnerId),
        eq(caseloadAssignments.status, "active"),
      ),
    );
  for (const c of caseloads) add(c.userId, "therapist");

  const grants = await db.select({
    userId: learnerAccessGrants.userId,
    relationship: learnerAccessGrants.relationship,
  }).from(learnerAccessGrants).where(and(
    eq(learnerAccessGrants.learnerId, learnerId),
    eq(learnerAccessGrants.tenantId, learner.tenantId),
    eq(learnerAccessGrants.status, "ACCEPTED"),
    lte(learnerAccessGrants.effectiveAt, sql`now()`),
    or(isNull(learnerAccessGrants.expiresAt), gt(learnerAccessGrants.expiresAt, sql`now()`)),
  ));
  for (const grant of grants) {
    switch (grant.relationship) {
      case "guardian": add(grant.userId, "parent"); break;
      case "caregiver": add(grant.userId, "caregiver"); break;
      case "district_teacher":
      case "parent_invited_teacher": add(grant.userId, "teacher"); break;
      case "district_therapist":
      case "parent_invited_therapist": add(grant.userId, "therapist"); break;
    }
  }

  const recipients = [...byUser.values()];
  // Emails for channel delivery (parents only get email today).
  const parentIds = recipients.filter((r) => r.role === "parent").map((r) => r.userId);
  if (parentIds.length > 0) {
    const rows = await db
      .select({ id: users.id, email: users.email })
      .from(users)
      .where(inArray(users.id, parentIds));
    const emails = new Map<string, string | null>(
      rows.map((r: { id: string; email: string | null }) => [r.id, r.email]),
    );
    for (const r of recipients) {
      if (emails.has(r.userId)) r.email = emails.get(r.userId) ?? null;
    }
  }
  return { learnerName: learner.name ?? null, recipients };
}

/**
 * Role-appropriate deep link to the learner's recommendations surface for
 * a task recipient. Each role lands on ITS OWN web route (a non-parent
 * cannot open /parent/** at all):
 *   parent    → the parent learner page (approval panel)
 *   teacher   → the teacher adaptive view (TeacherRecommendationDecisions)
 *   therapist → the therapist adaptive page (CareTeamRecommendationList)
 *   caregiver → the caregiver brain page (CareTeamRecommendationList)
 */
export function recommendationDeepLinkPath(
  role: CareTeamRecipient["role"],
  learnerId: string,
  recommendationId: string,
): string {
  const query = `?recommendation=${recommendationId}`;
  switch (role) {
    case "teacher":
      return `/teacher/students/${learnerId}/adaptive${query}`;
    case "therapist":
      return `/therapist/clients/${learnerId}/adaptive${query}`;
    case "caregiver":
      return `/caregiver/brain${query}`;
    case "parent":
    default:
      return `/parent/learners/${learnerId}${query}`;
  }
}

/**
 * Which resolved care-team roles receive a notification for this
 * recommendation. Parents always; other roles only when the recommendation
 * names them in requiredRecipients (policy-driven), so a therapist is not
 * notified about an instructional-only change and vice versa.
 */
function audienceRoles(rec: ProfileRecommendation): Set<CareTeamRecipient["role"]> {
  const roles = new Set<CareTeamRecipient["role"]>(["parent"]);
  for (const r of rec.requiredRecipients ?? []) {
    if (r.role === "teacher" || r.role === "caregiver" || r.role === "therapist") {
      roles.add(r.role);
    }
  }
  return roles;
}

async function createTasksAndDeliver(
  dbLike: DbLike,
  log: LogLike,
  rec: ProfileRecommendation,
  kind: string,
  title: string,
  body: (recipient: CareTeamRecipient) => string,
  /** Per-recipient kind/deep-link override (e.g. the parent's applied-change
   *  task becomes `profile_change` → the brain-profile change summary). */
  overrideFor?: (recipient: CareTeamRecipient) => { kind?: string; path?: string } | undefined,
  notice?: RecommendationNoticeKind,
  options: { dedupeStage?: number; include?: (recipient: CareTeamRecipient) => boolean; queueOnly?: boolean } = {},
): Promise<number> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = dbLike as any;
  const { learnerName, recipients } = await resolveCareTeamRecipients(dbLike, rec.learnerId);
  if (recipients.length === 0) {
    log.warn(
      { event: "recommendation.notify_no_recipients", learnerId: rec.learnerId, kind },
      "[recommendation-notifier] no active care-team recipients resolved",
    );
    return 0;
  }
  const roles = audienceRoles(rec);
  const audience = recipients.filter((r) => roles.has(r.role) && (options.include?.(r) ?? true));

  let created = 0;
  for (const recipient of audience) {
    const override = overrideFor?.(recipient);
    const recipientKind = override?.kind ?? kind;
    const recipientPath =
      override?.path ?? recommendationDeepLinkPath(recipient.role, rec.learnerId, rec.id);
    const message = body(recipient);
    const idempotencyKey = [recipientKind, rec.id, recipient.userId, options.dedupeStage]
      .filter((part) => part !== undefined).join(":");
    if (options.dedupeStage) {
      const [existing] = await db.select({ id: notificationTasks.id }).from(notificationTasks)
        .where(eq(notificationTasks.dedupeKey, idempotencyKey)).limit(1);
      if (existing) continue;
    }
    const isLevelChange = rec.type === "delivery_level_change";
    // 1. Durable task of record (deduped per recipient × recommendation × kind).
    const [task] = await db
      .insert(notificationTasks)
      .values({
        tenantId: rec.tenantId,
        schoolId: rec.schoolId ?? null,
        learnerId: rec.learnerId,
        audienceUserId: recipient.userId,
        audienceRole: recipient.role,
        kind: recipientKind,
        title,
        body: message,
        deepLink: {
          learnerId: rec.learnerId,
          recommendationId: rec.id,
          path: recipientPath,
        },
        recommendationId: rec.id,
        findingId: rec.findingId ?? null,
        priority: rec.severity === "critical" ? "high" : "normal",
        dedupeKey: idempotencyKey,
        ...(options.queueOnly ? { deliverAfter: new Date() } : {}),
      })
      .onConflictDoNothing()
      .returning({ id: notificationTasks.id });
    if (!task) continue; // deduped — already recorded
    created++;
    if (options.queueOnly) continue;

    const isParent = recipient.role === "parent";
    if (isParent || (isLevelChange && notice && (recipient.role === "teacher" || recipient.role === "caregiver"))) {
      const result = notice ? await deliverRecommendationNotice({
        tenantId: rec.tenantId,
        idempotencyKey,
        userId: recipient.userId,
        email: isParent ? recipient.email ?? null : null,
        learnerId: rec.learnerId,
        template: notice,
        body: message,
        link: recipientPath,
        push: isLevelChange && isParent,
      }) : await deliverParentRecommendationNotice({
        tenantId: rec.tenantId,
        idempotencyKey,
        parentId: recipient.userId,
        parentEmail: recipient.email ?? null,
        learnerId: rec.learnerId,
        learnerName,
        title,
      });
      await db
        .update(notificationTasks)
        .set(deliveryAttemptPatch(1, result, new Date()))
        .where(eq(notificationTasks.id, task.id));
      if (!result.ok) {
        log.warn(
          {
            event: "recommendation.notify_delivery_failed",
            taskId: task.id,
            recipient: recipient.userId,
            error: result.error,
            status: result.status,
          },
          "[recommendation-notifier] channel delivery failed; task kept for retry",
        );
      }
    }
  }
  log.info(
    {
      event: "recommendation.notify",
      learnerId: rec.learnerId,
      recommendationId: rec.id,
      kind,
      recipients: audience.length,
    },
    "[recommendation-notifier] care-team tasks recorded",
  );
  return created;
}

/** New PENDING recommendations → care-team review tasks. */
export async function notifyCareTeamOfPending(
  dbLike: DbLike,
  log: LogLike,
  input: { learnerId: string; recommendations: ProfileRecommendation[] },
): Promise<void> {
  for (const rec of input.recommendations) {
    try {
      const isLevelChange = rec.type === "delivery_level_change";
      await createTasksAndDeliver(
        dbLike,
        log,
        rec,
        "recommendation_ready_for_review",
        isLevelChange ? "Review a learning change" : rec.title,
        (recipient) =>
          isLevelChange
            ? `Please review ${describeLevelChange(rec)}.`
            : recipient.role === "teacher"
            ? (rec.teacherSummary ?? rec.parentSummary)
            : recipient.role === "therapist"
              ? (rec.therapistSummary ?? rec.parentSummary)
              : rec.parentSummary,
        undefined,
        isLevelChange ? "recommendation_pending" : undefined,
      );
    } catch (err) {
      log.warn(
        {
          event: "recommendation.notify_failed",
          learnerId: input.learnerId,
          recommendationId: rec.id,
          err,
        },
        "[recommendation-notifier] task creation failed",
      );
    }
  }
}

function describeLevelChange(rec: ProfileRecommendation): string {
  const proposal = rec.proposedValue as { subjectKey?: unknown; subjectId?: unknown; to?: unknown; level?: unknown } | null;
  const rawSubject = proposal?.subjectKey ?? proposal?.subjectId;
  const subject = typeof rawSubject === "string" ? canonicalSubjectKey(rawSubject) : null;
  const subjectLabel = subject && /^[a-z][a-z-]{0,50}$/.test(subject)
    ? subject.replace(/(^|-)([a-z])/g, (_, separator, letter) => `${separator ? " " : ""}${letter.toUpperCase()}`)
    : null;
  const target = rec.appliedReceipt?.details?.immediateDeliveryLevel ?? proposal?.to ?? proposal?.level ?? rec.proposedValue;
  const band = normalizeGradeBand(typeof target === "string" ? target : null);
  const level = band === "K" ? "kindergarten work" : band ? `grade ${band} work` : null;
  const lessons = subjectLabel ? `lessons in ${subjectLabel}` : "lesson difficulty";
  return level ? `the change to ${level} for ${lessons}` : `the change to ${lessons}`;
}

/** Decision outcomes → applied/failed/declined/expired tasks for the care team. */
export async function notifyDecisionOutcome(
  dbLike: DbLike,
  log: LogLike,
  rec: ProfileRecommendation,
  action: "approved" | "amended" | "declined",
): Promise<void> {
  try {
    const kind: RecommendationNoticeKind | null =
      rec.status === "APPLIED"
        ? "recommendation_applied"
        : rec.status === "FAILED"
          ? "recommendation_failed"
          : action === "declined"
            ? "recommendation_declined"
            : null;
    if (!kind) return;
    const change = rec.type === "delivery_level_change" ? describeLevelChange(rec) : "the learning plan change";
    const copy = {
      recommendation_applied: ["Learning change applied", `We applied ${change}.`],
      recommendation_failed: ["Learning change could not be applied", `We could not apply ${change}.`],
      recommendation_declined: ["Learning change declined", `You or another approver declined ${change}.`],
    };
    const [title, message] = copy[kind];
    // Doc-04 rung 3: an APPLIED governed-profile change the PARENT did not
    // decide is a "profile change awaiting acknowledgment" — the parent's
    // task carries the `profile_change` kind and deep-links to the
    // brain-profile change summary (the BC-04 surface). Reading/completing
    // the task in the task center IS the acknowledgment; other recipients
    // keep the plain applied notice. Mastery/rebaseline/teacher-review types
    // never revise the governed profile, so they never fire this rung.
    const revisesGovernedProfile = ![
      "mastery_adjustment",
      "rebaseline_request",
      "teacher_review_request",
    ].includes(rec.type);
    const parentDecided = String(rec.decidedRole ?? "").toLowerCase() === "parent";
    const parentProfileChange =
      rec.status === "APPLIED" && revisesGovernedProfile && !parentDecided;
    await createTasksAndDeliver(
      dbLike,
      log,
      rec,
      kind,
      title,
      () => message,
      (recipient) =>
        parentProfileChange && recipient.role === "parent"
          ? {
              kind: "profile_change",
              path: `/parent/learners/${rec.learnerId}/brain-profile`,
            }
          : undefined,
      kind,
    );
  } catch (err) {
    log.warn(
      {
        event: "recommendation.notify_failed",
        recommendationId: rec.id,
        err,
      },
      "[recommendation-notifier] decision notification failed",
    );
  }
}

export async function notifyProgressionReminder(
  db: DbLike,
  log: LogLike,
  rec: ProfileRecommendation,
  day: 3 | 7,
): Promise<number> {
  return createTasksAndDeliver(
    db, log, rec,
    "recommendation_reminder",
    "Reminder: review a learning change",
    () => `Please review ${describeLevelChange(rec)} before the suggestion expires.`,
    undefined,
    "recommendation_reminder",
    { dedupeStage: day, include: (recipient) => recipient.role !== "teacher" || Boolean(rec.schoolId) },
  );
}

export async function queueExpiredRecommendationNotice(db: DbLike, log: LogLike, rec: ProfileRecommendation) {
  return createTasksAndDeliver(
    db, log, rec, "recommendation_expired", "Learning suggestion expired",
    () => `The suggestion for ${describeLevelChange(rec)} expired without a decision.`,
    undefined, "recommendation_expired",
    { queueOnly: true, include: (recipient) => recipient.role === "parent" },
  );
}

export async function queueFailedRecommendationNotice(db: DbLike, log: LogLike, rec: ProfileRecommendation) {
  const change = rec.type === "delivery_level_change" ? describeLevelChange(rec) : "the learning plan change";
  return createTasksAndDeliver(
    db, log, rec, "recommendation_failed", "Learning change could not be applied",
    () => `We could not apply ${change}.`, undefined, "recommendation_failed",
    { queueOnly: true },
  );
}

/** @deprecated superseded by notifyCareTeamOfPending (kept for callers not yet migrated). */
export const notifyGuardianOfPending = notifyCareTeamOfPending;
