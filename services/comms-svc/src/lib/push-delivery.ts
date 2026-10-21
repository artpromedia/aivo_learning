import { resolveNotificationDestination } from "./notification-destination.js";
import { notificationStillRelevant } from "./notification-relevance.js";
import { createHash } from "node:crypto";
import {
  and,
  desc,
  eq,
  gte,
  inArray,
  isNotNull,
  lte,
  ne,
  sql,
} from "drizzle-orm";
import {
  notificationPushDispatches as dispatches,
  parentNotificationPreferences,
} from "@aivo/db";
import { civilDayWindow } from "@aivo/aivo-intelligence-contracts";
import {
  listDeviceTargets,
  deleteInvalidTokens,
  type PushMessage,
} from "./device-tokens.js";
import { pushDeliveryDecision } from "./push-delivery-policy.js";
import { resolveNotificationTimezone } from "./notification-timezone.js";
import type { PushTarget } from "../providers/push-router.js";

export interface PushDeliveryOutcome {
  status: string;
  reason: string;
  sent: number;
  devices: number;
  pruned: number;
  dispatchId?: string;
  nextAttemptAt?: string;
}
type Send = (
  targets: PushTarget[],
  message: PushMessage,
) => Promise<Array<{ ok: boolean; token: string; invalidToken?: boolean }>>;
const empty = (
  status: string,
  reason: string,
  dispatchId?: string,
): PushDeliveryOutcome => ({
  status,
  reason,
  sent: 0,
  devices: 0,
  pruned: 0,
  ...(dispatchId ? { dispatchId } : {}),
});

export async function queuePushForUser(
  db: any,
  userId: string,
  message: PushMessage,
  now = new Date(),
): Promise<PushDeliveryOutcome> {
  try {
    // No registered device: nothing to deliver now or on a retry, so the push
    // stays the documented safe no-op and writes no durable dispatch row.
    if (!(await listDeviceTargets(db, userId)).length)
      return empty("suppressed", "no_devices");
    const data: Record<string, string> = {};
    for (const key of [
      "category",
      "template",
      "link",
      "notificationId",
      "notificationTaskId",
      "recipientUserId",
      "learnerId",
    ]) {
      const value = message.data?.[key];
      if (typeof value === "string" && value.length <= 1024) data[key] = value;
    }
    if (data.link) {
      try {
        if (!data.link.startsWith("/") || data.link.startsWith("//"))
          delete data.link;
        else {
          const url = new URL(data.link, "https://aivo.invalid");
          for (const key of [...url.searchParams.keys()])
            if (
              ![
                "learnerId",
                "sessionId",
                "assignmentId",
                "assignmentVersion",
                "tab",
                "holidayItem",
              ].includes(key)
            )
              url.searchParams.delete(key);
          data.link = url.pathname + url.search;
        }
      } catch {
        delete data.link;
      }
    }
    if (data.link) {
      const destination = resolveNotificationDestination({
        link: data.link,
        learnerId: data.learnerId,
      });
      if (destination.path) data.link = destination.path;
      else delete data.link;
    }
    const category = (data.category ?? "other").slice(0, 60);
    const source =
      data.notificationId ??
      data.notificationTaskId ??
      `${category}:${Math.floor(now.getTime() / 900_000)}`;
    const dedupeKey = createHash("sha256")
      .update(JSON.stringify([userId, source]))
      .digest("hex");
    // Body/title deliberately stay in the existing private in-app record.
    const [created] = await db
      .insert(dispatches)
      .values({
        userId,
        category,
        dedupeKey,
        data,
        learnerId: /^[0-9a-f-]{36}$/i.test(data.learnerId ?? "")
          ? data.learnerId
          : null,
        expiresAt: new Date(now.getTime() + 24 * 3_600_000),
        nextAttemptAt: now,
      })
      .onConflictDoNothing()
      .returning();
    if (!created) return empty("suppressed", "coalesced_or_duplicate");
    return dispatchPushRow(db, created.id, now);
  } catch {
    return empty("failed", "dispatch_store_unavailable");
  }
}

/** Every provider attempt re-reads preferences and relevance; neither intake nor retries grant delivery. */
export async function dispatchPushRow(
  db: any,
  id: string,
  now = new Date(),
  send?: Send,
): Promise<PushDeliveryOutcome> {
  const [initial] = await db
    .select()
    .from(dispatches)
    .where(eq(dispatches.id, id));
  if (!initial) return empty("suppressed", "dispatch_absent");
  const claim = await db.transaction(async (tx: any) => {
    // Recipient-wide frequency is shared across categories, producers and replicas.
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtextextended(${initial.userId}, 4019))`,
    );
    const [row] = await tx
      .select()
      .from(dispatches)
      .where(eq(dispatches.id, id))
      .for("update");
    if (!row || !["queued", "deferred"].includes(row.status))
      return {
        outcome: empty(
          row?.status ?? "suppressed",
          row?.reason ?? "already_claimed",
          id,
        ),
      };
    if (row.nextAttemptAt > now)
      return {
        outcome: {
          ...empty("deferred", row.reason ?? "not_due", id),
          nextAttemptAt: row.nextAttemptAt.toISOString(),
        },
      };
    const [preference] = await tx
      .select()
      .from(parentNotificationPreferences)
      .where(eq(parentNotificationPreferences.parentId, row.userId));
    const prefs = preference?.prefs ?? {};
    const timezone = await resolveNotificationTimezone(tx, row.userId, prefs);
    const start = civilDayWindow(now, timezone).start;
    const attempts = await tx
      .select({ at: dispatches.attemptedAt })
      .from(dispatches)
      .where(
        and(
          eq(dispatches.userId, row.userId),
          eq(dispatches.channel, "push"),
          isNotNull(dispatches.attemptedAt),
          gte(dispatches.attemptedAt, start),
        ),
      )
      .orderBy(desc(dispatches.attemptedAt));
    const data = row.data as Record<string, string>;
    const relevant = await notificationStillRelevant(
      tx,
      row.userId,
      row.category,
      data,
      now,
    );
    const decision = pushDeliveryDecision({
      prefs,
      category: row.category,
      timezone,
      now,
      expiresAt: row.expiresAt,
      lastAttemptAt: attempts[0]?.at,
      todayAttempts: attempts.length,
      relevant,
    });
    if (decision.status !== "eligible") {
      await tx
        .update(dispatches)
        .set({
          status: decision.status,
          reason: decision.reason,
          ...(decision.nextAttemptAt
            ? { nextAttemptAt: decision.nextAttemptAt }
            : {}),
        })
        .where(eq(dispatches.id, id));
      return {
        outcome: {
          ...empty(decision.status, decision.reason, id),
          ...(decision.nextAttemptAt
            ? { nextAttemptAt: decision.nextAttemptAt.toISOString() }
            : {}),
        },
      };
    }
    // One generic lock-screen update covers related pending tutor notices;
    // their private in-app records and canonical actions remain independent.
    await tx
      .update(dispatches)
      .set({ status: "suppressed", reason: "coalesced_related_updates" })
      .where(
        and(
          eq(dispatches.userId, row.userId),
          eq(dispatches.channel, "push"),
          eq(dispatches.category, row.category),
          ne(dispatches.id, id),
          inArray(dispatches.status, ["queued", "deferred"]),
          lte(dispatches.createdAt, now),
        ),
      );
    await tx
      .update(dispatches)
      .set({
        status: "sending",
        reason: "provider_attempt_started",
        attemptedAt: now,
      })
      .where(eq(dispatches.id, id));
    return { row };
  });
  if (claim.outcome) return claim.outcome;
  const row = claim.row!;
  try {
    const targets = await listDeviceTargets(db, row.userId);
    if (!targets.length) {
      await db
        .update(dispatches)
        .set({ status: "suppressed", reason: "no_devices" })
        .where(eq(dispatches.id, id));
      return empty("suppressed", "no_devices", id);
    }
    const provider =
      send ??
      (await import("../providers/push-router.js")).defaultPushRouter.send.bind(
        (await import("../providers/push-router.js")).defaultPushRouter,
      );
    const results = await provider(targets, {
      title: "Aivo",
      body: "There is an update for you in Aivo.",
      data: row.data as Record<string, string>,
    });
    const invalid = results.filter((r) => r.invalidToken).map((r) => r.token);
    if (invalid.length) await deleteInvalidTokens(db, invalid);
    const sent = results.filter((r) => r.ok).length;
    const status = sent > 0 ? "provider_accepted" : "failed";
    await db
      .update(dispatches)
      .set({
        status,
        reason: sent > 0 ? "provider_accepted_not_read" : "provider_rejected",
      })
      .where(eq(dispatches.id, id));
    return {
      status,
      reason: sent > 0 ? "provider_accepted_not_read" : "provider_rejected",
      sent,
      devices: targets.length,
      pruned: invalid.length,
      dispatchId: id,
    };
  } catch {
    // Timeout/crash can leave provider acceptance unknowable. Do not automatically
    // replay a possible delivery; its private in-app item remains available.
    await db
      .update(dispatches)
      .set({ status: "unknown", reason: "provider_outcome_unknown" })
      .where(eq(dispatches.id, id));
    return empty("unknown", "provider_outcome_unknown", id);
  }
}

export async function drainPushDeliveries(db: any, now = new Date()) {
  const rows = await db
    .select({ id: dispatches.id })
    .from(dispatches)
    .where(
      and(
        eq(dispatches.channel, "push"),
        inArray(dispatches.status, ["queued", "deferred"]),
        lte(dispatches.nextAttemptAt, now),
      ),
    )
    .orderBy(dispatches.nextAttemptAt)
    .limit(50);
  let sent = 0;
  let failed = 0;
  for (const row of rows) {
    try {
      const result = await dispatchPushRow(db, row.id, now);
      sent += result.sent;
      if (["failed", "unknown"].includes(result.status)) failed++;
    } catch {
      failed++;
    }
  }
  // A crashed sender is visibly unknown, not silently retried or reported delivered.
  await db
    .update(dispatches)
    .set({ status: "unknown", reason: "sender_interrupted" })
    .where(
      and(
        eq(dispatches.status, "sending"),
        lte(dispatches.attemptedAt, new Date(now.getTime() - 120_000)),
      ),
    );
  await db
    .delete(dispatches)
    .where(lte(dispatches.expiresAt, new Date(now.getTime() - 7 * 86_400_000)));
  return { status: "ok" as const, sent, failed };
}
