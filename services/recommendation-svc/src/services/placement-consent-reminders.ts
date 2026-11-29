/**
 * E2E-11 / LJ-D1: reminders and an escalation for a placement card no parent
 * has answered, and the facts the card shows meanwhile.
 *
 * After discovery, lessons keep the delivery-policy/1 level until a parent
 * approves the proposed placement (D2: parent only, in every enrollment
 * type). The proposal is a PENDING `delivery_level_change` recommendation.
 * Before this module the parent heard about it once. Now:
 *
 *   24 h   a reminder to every parent on the learner's care team;
 *   72 h   a second reminder to the same parents, and an escalation notice
 *          to the other adults the recommendation names (teacher, caregiver).
 *          They cannot decide. They can prompt the parent, or invite one when
 *          no parent contact is on record.
 *
 * What it reuses: the care-team resolver, the durable `notification_tasks`
 * row per recipient, comms-svc's recommendation-pending delivery (in-app and
 * email) and the fleet-safe cron in server.ts (advisory lock and run ledger).
 * No new table: the reminder state on the card is read back from the tasks.
 *
 * What it never does: decide. This module does not write
 * `profile_recommendations_v2` or `learners.curriculum_alignment`. An
 * unanswered card stays PENDING and the served level stays where it is, for
 * as long as nobody answers.
 *
 * Idempotency. One task per recipient, recommendation and stage. The
 * `uq_notification_tasks_dedupe` index only covers pending and delivered
 * rows, so a reminder a parent has already read would not block a second
 * insert; this module therefore looks the key up in every status first. The
 * cron's advisory lock keeps two replicas from racing that lookup.
 *
 * Missed stages. If the job was down past 72 h, only the 72 h stage is sent.
 * A parent never gets the 24 h reminder after the 72 h one.
 */
import { and, asc, eq, gt, inArray, isNull, lte, or } from "drizzle-orm";
import { learners, notificationTasks, profileRecommendationsV2 } from "@aivo/db";
import { DELIVERY_POLICY_VERSION, normalizeGradeBand } from "@aivo/scoring";
import { isPlacementConsentRecommendation } from "./difficulty-approvers.js";
import { NOTIFY_RETRY_MAX_ATTEMPTS, deliverParentRecommendationNotice, deliveryAttemptPatch } from "./notification-retry.js";
import { recommendationDeepLinkPath, resolveCareTeamRecipients } from "./recommendation-notifier.js";
import type { ProfileRecommendation } from "./types.js";

const HOUR_MS = 60 * 60 * 1000;

/** LJ-D1: remind the parent at 24 h and at 72 h. */
export const PLACEMENT_REMINDER_STAGES = [
  { stage: "24h", afterMs: 24 * HOUR_MS, kind: "placement_consent_reminder_24h" },
  { stage: "72h", afterMs: 72 * HOUR_MS, kind: "placement_consent_reminder_72h" },
] as const;
export type PlacementReminderStage = (typeof PLACEMENT_REMINDER_STAGES)[number]["stage"];
export const PLACEMENT_REMINDER_KINDS: readonly string[] = PLACEMENT_REMINDER_STAGES.map((s) => s.kind);

/** The escalation goes out with the last reminder. */
export const PLACEMENT_ESCALATION_AFTER_MS = 72 * HOUR_MS;
export const PLACEMENT_ESCALATION_KIND = "placement_consent_escalated";

/** A card is unanswered while its recommendation awaits review. "Not now" (DEFERRED) is an answer. */
const AWAITING_REVIEW_STATUSES = ["PENDING", "READY_FOR_REVIEW"];

interface LogLike {
  info: (obj: object, msg?: string) => void;
  warn: (obj: object, msg?: string) => void;
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

/* ------------------------------------------------------------------------- *
 * The card: which level is in use, and where the reminders stand
 * ------------------------------------------------------------------------- */

export interface PlacementInUse {
  /** The canonical subject the placement is for, or null for a global placement. */
  subjectKey: string | null;
  /** The grade band lessons use right now for that subject. Null when it cannot be read. */
  servedBand: string | null;
  /** The delivery policy that band was set under (delivery-policy/1 until a parent approves). */
  servedPolicy: string | null;
  /** The band the parent is asked to approve. */
  proposedBand: string | null;
  /** True while the card is unanswered: the served level stands in until the parent decides. */
  provisional: boolean;
}

/**
 * The level lessons use while a placement card is unanswered. Read from the
 * learner's live alignment, the same record learning-svc serves from, with
 * the recommendation's own "before" band as the fallback when the alignment
 * has no entry for the subject.
 */
export function placementInUseFor(
  rec: Pick<ProfileRecommendation, "status" | "currentValue" | "proposedValue">,
  curriculumAlignment: unknown,
): PlacementInUse {
  const proposed = record(rec.proposedValue);
  const alignment = record(curriculumAlignment);
  const subjectKey = typeof proposed.subjectKey === "string" && proposed.subjectKey ? proposed.subjectKey : null;
  const perSubject = record(alignment.delivery_levels);
  const fromAlignment =
    (subjectKey && typeof perSubject[subjectKey] === "string" ? (perSubject[subjectKey] as string) : null) ??
    (typeof alignment.delivery_level === "string" ? alignment.delivery_level : null);
  const fromRecommendation =
    (typeof proposed.beforeBand === "string" ? proposed.beforeBand : null) ??
    (typeof proposed.from === "string" ? proposed.from : null) ??
    (typeof rec.currentValue === "string" ? rec.currentValue : null);
  const servedBand = normalizeGradeBand(fromAlignment) ?? normalizeGradeBand(fromRecommendation);
  const policyFromAlignment =
    (subjectKey && typeof alignment.delivery_levels_policy === "string" ? alignment.delivery_levels_policy : null) ??
    (typeof alignment.delivery_level_policy === "string" ? alignment.delivery_level_policy : null);
  const proposedRaw =
    (typeof proposed.afterBand === "string" ? proposed.afterBand : null) ?? (typeof proposed.to === "string" ? proposed.to : null);
  return {
    subjectKey,
    servedBand,
    // An alignment written before policies were stamped is delivery-policy/1 by definition.
    servedPolicy: policyFromAlignment ?? (servedBand ? DELIVERY_POLICY_VERSION : null),
    proposedBand: normalizeGradeBand(proposedRaw),
    provisional: AWAITING_REVIEW_STATUSES.includes(rec.status),
  };
}

export interface PlacementReminderState {
  /** Reminder stages sent so far (0, 1 or 2). */
  remindersSent: number;
  lastReminderAt: string | null;
  /** When the next reminder is due. Null once both are sent or the card is answered. */
  nextReminderAt: string | null;
  /** When the other adults on the care team were told the card is still unanswered. */
  escalatedAt: string | null;
}

export interface PlacementConsentCard extends PlacementInUse, PlacementReminderState {}

type TaskFact = { kind: string; createdAt: Date | string };

/** Reminder state from the durable tasks of one recommendation. */
export function placementReminderStateFor(
  rec: Pick<ProfileRecommendation, "status" | "createdAt">,
  tasks: readonly TaskFact[],
): PlacementReminderState {
  const at = (t: TaskFact) => new Date(t.createdAt).getTime();
  const reminders = tasks.filter((t) => PLACEMENT_REMINDER_KINDS.includes(t.kind));
  const sentKinds = new Set(reminders.map((t) => t.kind));
  const escalations = tasks.filter((t) => t.kind === PLACEMENT_ESCALATION_KIND);
  const created = new Date(rec.createdAt).getTime();
  // A stage below one already sent is never sent later, so it is not "next".
  const highestSent = Math.max(-1, ...PLACEMENT_REMINDER_STAGES.map((s, i) => (sentKinds.has(s.kind) ? i : -1)));
  const next = AWAITING_REVIEW_STATUSES.includes(rec.status) ? PLACEMENT_REMINDER_STAGES[highestSent + 1] : undefined;
  return {
    remindersSent: sentKinds.size,
    lastReminderAt: reminders.length > 0 ? new Date(Math.max(...reminders.map(at))).toISOString() : null,
    nextReminderAt: next ? new Date(created + next.afterMs).toISOString() : null,
    escalatedAt: escalations.length > 0 ? new Date(Math.min(...escalations.map(at))).toISOString() : null,
  };
}

/**
 * The placement-card facts for a set of recommendations of ONE learner, keyed
 * by recommendation id. Recommendations that are not placement consent are
 * left out. Two reads in total, whatever the list length.
 */
export async function loadPlacementConsentCards(
  dbLike: unknown,
  learnerId: string,
  recommendations: readonly ProfileRecommendation[],
): Promise<Map<string, PlacementConsentCard>> {
  const out = new Map<string, PlacementConsentCard>();
  const placement = recommendations.filter((rec) => rec.learnerId === learnerId && isPlacementConsentRecommendation(rec));
  if (placement.length === 0 || !dbLike) return out;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = dbLike as any;
  const [learner] = await db
    .select({ curriculumAlignment: learners.curriculumAlignment })
    .from(learners)
    .where(eq(learners.id, learnerId))
    .limit(1);
  const tasks: Array<{ recommendationId: string | null; kind: string; createdAt: Date }> = await db
    .select({
      recommendationId: notificationTasks.recommendationId,
      kind: notificationTasks.kind,
      createdAt: notificationTasks.createdAt,
    })
    .from(notificationTasks)
    .where(
      and(
        inArray(
          notificationTasks.recommendationId,
          placement.map((rec) => rec.id),
        ),
        inArray(notificationTasks.kind, [...PLACEMENT_REMINDER_KINDS, PLACEMENT_ESCALATION_KIND]),
      ),
    );
  for (const rec of placement) {
    out.set(rec.id, {
      ...placementInUseFor(rec, learner?.curriculumAlignment ?? null),
      ...placementReminderStateFor(
        rec,
        tasks.filter((t) => t.recommendationId === rec.id),
      ),
    });
  }
  return out;
}

/* ------------------------------------------------------------------------- *
 * The job
 * ------------------------------------------------------------------------- */

export interface PlacementReminderPassResult {
  /** Unanswered placement cards old enough for a reminder. */
  due: number;
  /** Parent reminder tasks created in this pass. */
  reminded: number;
  /** Escalation tasks created for the other adults in this pass. */
  escalated: number;
  /** Parent deliveries comms-svc refused or could not take. The task stays, marked failed. */
  failed: number;
}

/** The stage to send now: the latest one that is due. Null before 24 h. */
export function dueReminderStage(createdAt: Date | string, now: Date): (typeof PLACEMENT_REMINDER_STAGES)[number] | null {
  const age = now.getTime() - new Date(createdAt).getTime();
  let due: (typeof PLACEMENT_REMINDER_STAGES)[number] | null = null;
  for (const stage of PLACEMENT_REMINDER_STAGES) if (age >= stage.afterMs) due = stage;
  return due;
}

function subjectLabel(subjectKey: string | null): string {
  return subjectKey ? subjectKey.replace(/[-_]+/g, " ") : "learning";
}

function inUseSentence(servedBand: string | null): string {
  if (servedBand === "K") return "Lessons keep using kindergarten level until a parent decides.";
  if (servedBand) return `Lessons keep using grade ${servedBand} until a parent decides.`;
  return "Lessons keep using the current level until a parent decides.";
}

/**
 * One pass: remind the parents of every placement card unanswered for 24 h
 * or 72 h, and escalate at 72 h. Never throws for one bad row, never decides
 * a recommendation, and is safe to run again at any time.
 */
export async function sendPlacementConsentRemindersOnce(
  dbLike: unknown,
  log: LogLike,
  options: {
    now?: Date;
    batchSize?: number;
    /** Narrow the pass to one tenant (operator re-drive and tests). */
    tenantId?: string;
    /** Parent channel delivery. Defaults to comms-svc's recommendation-pending route. */
    deliver?: typeof deliverParentRecommendationNotice;
  } = {},
): Promise<PlacementReminderPassResult> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = dbLike as any;
  const now = options.now ?? new Date();
  const deliver = options.deliver ?? deliverParentRecommendationNotice;
  const result: PlacementReminderPassResult = { due: 0, reminded: 0, escalated: 0, failed: 0 };
  const firstStageMs = PLACEMENT_REMINDER_STAGES[0].afterMs;

  const rows: Array<typeof profileRecommendationsV2.$inferSelect> = await db
    .select()
    .from(profileRecommendationsV2)
    .where(
      and(
        eq(profileRecommendationsV2.type, "delivery_level_change"),
        inArray(profileRecommendationsV2.status, AWAITING_REVIEW_STATUSES),
        lte(profileRecommendationsV2.createdAt, new Date(now.getTime() - firstStageMs)),
        or(isNull(profileRecommendationsV2.expiresAt), gt(profileRecommendationsV2.expiresAt, now)),
        ...(options.tenantId ? [eq(profileRecommendationsV2.tenantId, options.tenantId)] : []),
      ),
    )
    .orderBy(asc(profileRecommendationsV2.createdAt))
    .limit(options.batchSize ?? 500);

  type Due = {
    rec: Pick<ProfileRecommendation, "id" | "learnerId" | "tenantId" | "schoolId" | "type" | "title" | "status" | "currentValue" | "proposedValue" | "policyVersion" | "requiredRecipients" | "createdAt">;
    stage: (typeof PLACEMENT_REMINDER_STAGES)[number];
  };
  const byLearner = new Map<string, Due[]>();
  for (const row of rows) {
    const rec: Due["rec"] = {
      id: row.id,
      learnerId: row.learnerId,
      tenantId: row.tenantId,
      schoolId: row.schoolId ?? null,
      type: row.type as ProfileRecommendation["type"],
      title: row.title,
      status: row.status as ProfileRecommendation["status"],
      currentValue: row.currentValue,
      proposedValue: row.proposedValue,
      policyVersion: row.policyVersion ?? null,
      requiredRecipients: (row.requiredRecipients as ProfileRecommendation["requiredRecipients"]) ?? [],
      createdAt: row.createdAt.toISOString(),
    };
    if (!isPlacementConsentRecommendation(rec)) continue;
    const stage = dueReminderStage(rec.createdAt, now);
    if (!stage) continue;
    result.due += 1;
    byLearner.set(rec.learnerId, [...(byLearner.get(rec.learnerId) ?? []), { rec, stage }]);
  }

  for (const [learnerId, dueForLearner] of byLearner) {
    try {
      const [learner] = await db
        .select({ curriculumAlignment: learners.curriculumAlignment })
        .from(learners)
        .where(eq(learners.id, learnerId))
        .limit(1);
      const { learnerName, recipients } = await resolveCareTeamRecipients(db, learnerId);
      const parents = recipients.filter((r) => r.role === "parent");
      const existing: Array<{
        id: string;
        recommendationId: string | null;
        audienceUserId: string | null;
        kind: string;
        status: string;
        attempts: number;
        deliverAfter: Date | null;
      }> = await db
        .select({
          id: notificationTasks.id,
          recommendationId: notificationTasks.recommendationId,
          audienceUserId: notificationTasks.audienceUserId,
          kind: notificationTasks.kind,
          status: notificationTasks.status,
          attempts: notificationTasks.attempts,
          deliverAfter: notificationTasks.deliverAfter,
        })
        .from(notificationTasks)
        .where(
          and(
            inArray(
              notificationTasks.recommendationId,
              dueForLearner.map((d) => d.rec.id),
            ),
            inArray(notificationTasks.kind, [...PLACEMENT_REMINDER_KINDS, PLACEMENT_ESCALATION_KIND]),
          ),
        );
      const has = (recId: string, userId: string, kind: string) =>
        existing.some((t) => t.recommendationId === recId && t.audienceUserId === userId && t.kind === kind);
      /** A later stage already reached this parent for this card: an earlier one is never sent after it. */
      const reachedLaterStage = (recId: string, userId: string, stage: Due["stage"]) =>
        PLACEMENT_REMINDER_STAGES.some((s) => s.afterMs >= stage.afterMs && has(recId, userId, s.kind));

      // 1. Parent reminders: one durable task per card, one channel delivery
      //    per parent and stage (several subjects fold into one notice).
      for (const parent of parents) {
        const fresh = dueForLearner.filter((d) => !reachedLaterStage(d.rec.id, parent.userId, d.stage));
        for (const stage of PLACEMENT_REMINDER_STAGES) {
          const group = fresh.filter((d) => d.stage.kind === stage.kind);
          // A reminder whose delivery failed earlier is tried again here, on
          // the same task rows, with the notifier's backoff and attempt cap.
          const retry = existing.filter(
            (t) =>
              t.kind === stage.kind &&
              t.audienceUserId === parent.userId &&
              t.status === "failed" &&
              t.attempts < NOTIFY_RETRY_MAX_ATTEMPTS &&
              (!t.deliverAfter || t.deliverAfter.getTime() <= now.getTime()) &&
              // Only while this is still the card's current stage: a failed 24 h
              // reminder is not sent once the 72 h one is due.
              dueForLearner.some((d) => d.rec.id === t.recommendationId && d.stage.kind === stage.kind),
          );
          if (group.length === 0 && retry.length > 0) {
            const retried = dueForLearner.filter((d) => retry.some((t) => t.recommendationId === d.rec.id));
            const served = retried.map(({ rec }) => placementInUseFor(rec, learner?.curriculumAlignment ?? null).servedBand);
            const outcome = await deliver({
              tenantId: retried[0]!.rec.tenantId,
              idempotencyKey: `${stage.kind}:${learnerId}:${parent.userId}`,
              parentId: parent.userId,
              parentEmail: parent.email ?? null,
              learnerId,
              learnerName,
              title: retried[0]!.rec.title,
              count: retried.length,
              reminder: { stage: stage.stage, servedLevel: served.every((band) => band && band === served[0]) ? served[0]! : null },
            });
            if (!outcome.ok) result.failed += 1;
            for (const task of retry) {
              await db
                .update(notificationTasks)
                .set(deliveryAttemptPatch(task.attempts + 1, outcome, now))
                .where(and(eq(notificationTasks.id, task.id), eq(notificationTasks.status, "failed")));
            }
            continue;
          }
          if (group.length === 0) continue;
          const taskIds: string[] = [];
          for (const { rec } of group) {
            const inUse = placementInUseFor(rec, learner?.curriculumAlignment ?? null);
            const [task] = await db
              .insert(notificationTasks)
              .values({
                tenantId: rec.tenantId,
                schoolId: rec.schoolId ?? null,
                learnerId,
                audienceUserId: parent.userId,
                audienceRole: "parent",
                kind: stage.kind,
                title: `Reminder: ${rec.title}`,
                body:
                  `This ${subjectLabel(inUse.subjectKey)} placement is still waiting for your answer. ` +
                  `${inUseSentence(inUse.servedBand).replace("a parent decides", "you decide")} Nothing changes until you approve it.`,
                deepLink: {
                  learnerId,
                  recommendationId: rec.id,
                  path: recommendationDeepLinkPath("parent", learnerId, rec.id),
                },
                recommendationId: rec.id,
                priority: "normal",
                dedupeKey: `${stage.kind}:${rec.id}:${parent.userId}`,
              })
              .onConflictDoNothing()
              .returning({ id: notificationTasks.id });
            if (task) taskIds.push(task.id);
          }
          if (taskIds.length === 0) continue;
          result.reminded += taskIds.length;
          const first = group[0]!.rec;
          const served = group.map(({ rec }) => placementInUseFor(rec, learner?.curriculumAlignment ?? null).servedBand);
          const outcome = await deliver({
            tenantId: first.tenantId,
            // One key per parent, learner and stage: a retried pass is the same notice.
            idempotencyKey: `${stage.kind}:${learnerId}:${parent.userId}`,
            parentId: parent.userId,
            parentEmail: parent.email ?? null,
            learnerId,
            learnerName,
            title: first.title,
            count: group.length,
            reminder: {
              stage: stage.stage,
              // Name a level only when every card in the notice shares it.
              servedLevel: served.every((band) => band && band === served[0]) ? served[0]! : null,
            },
          });
          if (!outcome.ok) {
            result.failed += 1;
            log.warn(
              {
                event: "recommendation.placement_reminder_delivery_failed",
                learnerId,
                stage: stage.stage,
                error: outcome.error,
                status: outcome.status,
              },
              "[placement-reminders] parent delivery failed; the task is kept and marked failed",
            );
          }
          await db
            .update(notificationTasks)
            // The pass's own clock stamps the attempt, so the backoff counts from this pass.
            .set(deliveryAttemptPatch(1, outcome, now))
            .where(inArray(notificationTasks.id, taskIds));
        }
      }

      // 2. Escalation at 72 h: the other adults the card names learn that it
      //    is still unanswered. They cannot decide a placement (D2).
      const others = recipients.filter((r) => r.role !== "parent");
      const noParentContact = parents.every((p) => !p.email);
      for (const { rec } of dueForLearner) {
        if (now.getTime() - new Date(rec.createdAt).getTime() < PLACEMENT_ESCALATION_AFTER_MS) continue;
        const named = new Set((rec.requiredRecipients ?? []).map((r) => r.role));
        const inUse = placementInUseFor(rec, learner?.curriculumAlignment ?? null);
        for (const adult of others) {
          if (!named.has(adult.role) || has(rec.id, adult.userId, PLACEMENT_ESCALATION_KIND)) continue;
          const [task] = await db
            .insert(notificationTasks)
            .values({
              tenantId: rec.tenantId,
              schoolId: rec.schoolId ?? null,
              learnerId,
              audienceUserId: adult.userId,
              audienceRole: adult.role,
              kind: PLACEMENT_ESCALATION_KIND,
              title: `Still waiting for a parent: ${rec.title}`,
              body: escalationBody(inUse, noParentContact),
              deepLink: {
                learnerId,
                recommendationId: rec.id,
                path: recommendationDeepLinkPath(adult.role, learnerId, rec.id),
              },
              recommendationId: rec.id,
              priority: "high",
              dedupeKey: `${PLACEMENT_ESCALATION_KIND}:${rec.id}:${adult.userId}`,
              escalatedAt: now,
            })
            .onConflictDoNothing()
            .returning({ id: notificationTasks.id });
          if (task) result.escalated += 1;
        }
      }
    } catch (err) {
      log.warn(
        { event: "recommendation.placement_reminder_error", learnerId, err },
        "[placement-reminders] reminder pass failed for learner",
      );
    }
  }

  if (result.due > 0) {
    log.info({ event: "recommendation.placement_reminders", ...result }, "[placement-reminders] pass complete");
  }
  return result;
}

function escalationBody(inUse: PlacementInUse, noParentContact: boolean): string {
  const who = noParentContact
    ? "No parent contact is on record for this learner. Invite a parent from the learner's page."
    : "No parent has answered this placement after 72 hours. Only a parent can approve it; you can ask them to open the card.";
  return `${who} ${inUseSentence(inUse.servedBand)}`;
}
