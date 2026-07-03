/**
 * Weekly-quota notifications: when a Free-plan learner's metered tutor time
 * reaches the 60-minute weekly cap, the parent gets one email + in-app
 * notice for that week (idempotent on `quota_reached:{learnerId}:{week}` —
 * the outbox unique key AND comms' dedupe both collapse repeats, and the
 * week key rolls the latch automatically every Monday).
 *
 * Runs as a lightweight safe-cron scan (the usage ledger lives in
 * learning-svc's write path; billing-svc owns parent notifications).
 */

import { and, eq, gte } from "drizzle-orm";
import { learnerWeeklyUsage, learners } from "@aivo/db";
import {
  usageWeekKey,
  usageWeekResetsAt,
  weeklyAllowanceSeconds,
} from "@aivo/billing-entitlements";
import { enqueueQuotaReached } from "./subscription-emails.js";

export interface QuotaScanResult {
  status: "ok";
  scanned: number;
  enqueued: number;
}

export async function runQuotaNotificationScan(
  db: any,
  now: Date = new Date(),
): Promise<QuotaScanResult> {
  const week = usageWeekKey(now);
  const freeLimit = weeklyAllowanceSeconds("free");
  if (freeLimit == null) return { status: "ok", scanned: 0, enqueued: 0 };

  const rows = await db
    .select({
      learnerId: learnerWeeklyUsage.learnerId,
      tenantId: learnerWeeklyUsage.tenantId,
      committedSeconds: learnerWeeklyUsage.committedSeconds,
      planId: learnerWeeklyUsage.planId,
      parentId: learners.parentId,
      learnerTenantId: learners.tenantId,
    })
    .from(learnerWeeklyUsage)
    .leftJoin(learners, eq(learners.id, learnerWeeklyUsage.learnerId))
    .where(
      and(
        eq(learnerWeeklyUsage.usageWeek, week),
        eq(learnerWeeklyUsage.planId, "free"),
        gte(learnerWeeklyUsage.committedSeconds, freeLimit),
      ),
    );

  let enqueued = 0;
  for (const row of rows) {
    const parentId = (row.parentId as string | null) ?? null;
    if (!parentId) continue;
    await enqueueQuotaReached(db, {
      tenantId: (row.tenantId as string | null) ?? (row.learnerTenantId as string | null),
      userId: parentId,
      learnerId: row.learnerId as string,
      usageWeek: week,
      weeklyLimitSeconds: freeLimit,
      resetsAt: usageWeekResetsAt(now),
    });
    enqueued += 1;
  }
  return { status: "ok", scanned: rows.length, enqueued };
}
