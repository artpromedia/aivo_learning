import { and, eq, inArray, isNull, lte, sql } from "drizzle-orm";
import { profileRecommendationsV2 as recommendations, type Database } from "@aivo/db";
import { rowToRecommendation } from "./drizzle-recommendation-store.js";
import { CANDIDATE_POLICY_VERSION, DOWNWARD_DELIVERY_POLICY_VERSION } from "./progression-candidates.js";
import { notifyDecisionOutcome, notifyProgressionReminder } from "./recommendation-notifier.js";
import {
  DAY_MS, PROGRESSION_EXPIRY_DAYS, PROGRESSION_REMINDER_DAYS, PROGRESSION_UNANSWERED_STATUSES,
  progressionReminderDay,
} from "./progression-timing.js";

type Log = Parameters<typeof notifyProgressionReminder>[1];

export async function sweepProgressionRecommendations(
  db: Database,
  log: Log,
  { now = new Date(), tenantId }: { now?: Date; tenantId?: string } = {},
) {
  const scope = and(
    eq(recommendations.type, "delivery_level_change"),
    inArray(recommendations.policyVersion, [CANDIDATE_POLICY_VERSION, DOWNWARD_DELIVERY_POLICY_VERSION]),
    inArray(recommendations.status, PROGRESSION_UNANSWERED_STATUSES),
    tenantId ? eq(recommendations.tenantId, tenantId) : undefined,
  );
  await db.update(recommendations)
    .set({ expiresAt: sql`${recommendations.createdAt} + ${PROGRESSION_EXPIRY_DAYS * DAY_MS} * interval '1 millisecond'` })
    .where(and(scope, isNull(recommendations.expiresAt)));

  const result = { reminded: 0, expired: 0, failed: 0 };
  const due = await db.select().from(recommendations).where(and(
    scope,
    lte(recommendations.createdAt, new Date(now.getTime() - PROGRESSION_REMINDER_DAYS[0] * DAY_MS)),
  ));
  for (const row of due) {
    try {
      if (row.expiresAt && row.expiresAt <= now) {
        const [expired] = await db.update(recommendations).set({ status: "EXPIRED", updatedAt: now })
          .where(and(
            eq(recommendations.id, row.id),
            inArray(recommendations.status, PROGRESSION_UNANSWERED_STATUSES),
            lte(recommendations.expiresAt, now),
          )).returning();
        if (!expired) continue;
        await notifyDecisionOutcome(db, log, rowToRecommendation(expired), "expired");
        result.expired++;
      } else {
        const day = progressionReminderDay(row.createdAt, now);
        if (!day) continue;
        result.reminded += await notifyProgressionReminder(db, log, rowToRecommendation(row), day);
      }
    } catch (err) {
      result.failed++;
      log.warn({ err, recommendationId: row.id }, "[progression-sweep] failed to process recommendation");
    }
  }
  return result;
}
