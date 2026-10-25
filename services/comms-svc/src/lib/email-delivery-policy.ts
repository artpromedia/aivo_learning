/** N4 final email seam. The existing outbox remains the retry/digest owner. */
import { notificationStillRelevant } from "./notification-relevance.js";
import { and, eq, gte, isNotNull, sql } from "drizzle-orm";
import {
  notificationPushDispatches as dispatches,
  parentNotificationPreferences,
  users,
} from "@aivo/db";
import { civilDayWindow } from "@aivo/aivo-intelligence-contracts";
import { pushDeliveryDecision } from "./push-delivery-policy.js";
import { resolveNotificationTimezone } from "./notification-timezone.js";
import type { ReservedEmailRow } from "./email-outbox.js";
import { findSuppression, SUPPRESS_ALL } from "./email-suppression.js";

export async function deliverEmailWithPolicy<T>(
  db: any,
  row: ReservedEmailRow,
  send: () => Promise<T>,
  now = new Date(),
): Promise<
  | { status: "provider_accepted"; result: T }
  | { status: "suppressed" | "deferred"; reason: string; nextAttemptAt?: Date }
> {
  const createdAt = new Date(row.created_at ?? now);
  const declaredExpiry = row.metadata?.expiresAt
    ? Date.parse(row.metadata.expiresAt)
    : createdAt.getTime() + 24 * 3_600_000;
  if (!Number.isFinite(createdAt.getTime()) || !Number.isFinite(declaredExpiry))
    return { status: "suppressed", reason: "expiry_unavailable" };
  const expiresAt = new Date(
    Math.min(createdAt.getTime() + 24 * 3_600_000, declaredExpiry),
  );
  if (expiresAt <= now) return { status: "suppressed", reason: "expired" };
  const suppression = await findSuppression(db, row.to_email, row.template_alias ?? row.tag);
  if (suppression) {
    return {
      status: "suppressed",
      reason: suppression.category === SUPPRESS_ALL ? `recipient_suppressed:${suppression.reason}` : "recipient_unsubscribed",
    };
  }
  // Only a fixed server-rendered authentication template can be essential.
  // A raw message's tag, metadata or urgency never grants this exemption.
  const essential =
    row.send_kind === "template" &&
    ["verify_email", "password_reset", "mfa_code"].includes(
      row.template_alias ?? "",
    );
  const matches = await db
    .select({ id: users.id, timezone: users.timezone })
    .from(users)
    .where(sql`lower(${users.email}) = lower(${row.to_email})`)
    .limit(2);
  if (matches.length === 0) {
    // Invitations and other transactional messages legitimately precede an account.
    // The durable outbox still owns retries and expiry; no preferences are invented.
    return { status: "provider_accepted", result: await send() };
  }
  if (matches.length !== 1) {
    return {
      status: "suppressed",
      reason: "recipient_preferences_unavailable",
    };
  }
  const user = matches[0];
  const decision = await db.transaction(async (tx: any) => {
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtextextended(${user.id}, 4019))`,
    );
    const [prefsRow] = await tx
      .select()
      .from(parentNotificationPreferences)
      .where(eq(parentNotificationPreferences.parentId, user.id));
    const prefs = prefsRow?.prefs ?? {};
    const tz = await resolveNotificationTimezone(tx, user.id, prefs);
    const attempts = await tx
      .select({ at: dispatches.attemptedAt })
      .from(dispatches)
      .where(
        and(
          eq(dispatches.userId, user.id),
          eq(dispatches.channel, "email"),
          isNotNull(dispatches.attemptedAt),
          gte(dispatches.attemptedAt, civilDayWindow(now, tz).start),
        ),
      )
      .orderBy(sql`${dispatches.attemptedAt} DESC`);
    const category = (row.template_alias ?? row.tag ?? "other").slice(0, 60);
    const perCategory = prefs[category] ?? {};
    const email = prefs.email ?? {};

    const digestDaily = email.digest === "daily";
    const mapped = {
      ...prefs,
      push: {
        enabled: email.enabled,
        maxPerDay: digestDaily ? 1 : email.maxPerDay,
        minIntervalMinutes: digestDaily ? 1440 : email.minIntervalMinutes,
      },
      [category]: {
        ...perCategory,
        push: perCategory === false ? false : perCategory.email,
      },
    };
    const relevant = await notificationStillRelevant(
      tx,
      user.id,
      category,
      row.metadata ?? {},
      now,
    );
    let policy = pushDeliveryDecision({
      prefs: mapped,
      category,
      timezone: tz,
      now,
      expiresAt,
      lastAttemptAt: attempts[0]?.at,
      todayAttempts: attempts.length,
      relevant,
    });
    if (
      /marketing|newsletter|promotion/.test(category) &&
      email.marketing !== true
    )
      policy = {
        status: "suppressed",
        reason: "marketing_disabled",
        nextAttemptAt: null,
      };
    if (essential && relevant)
      policy = {
        status: "eligible",
        reason: "governed_authentication_template",
        nextAttemptAt: null,
      };
    if (policy.status !== "eligible")
      return {
        status: policy.status,
        reason: policy.reason.replace("push_disabled", "email_disabled"),
        ...(policy.nextAttemptAt
          ? { nextAttemptAt: policy.nextAttemptAt }
          : {}),
      };
    const dedupeKey = `email:${row.id}:${row.attempt}`;
    const [created] = await tx
      .insert(dispatches)
      .values({
        userId: user.id,
        channel: "email",
        category,
        dedupeKey,
        data: {},
        status: "sending",
        attemptedAt: now,
        expiresAt,
      })
      .onConflictDoNothing()
      .returning({ id: dispatches.id });
    if (!created)
      return {
        status: "suppressed" as const,
        reason: "attempt_already_claimed",
      };
    return { id: created.id };
  });
  if (!decision.id)
    return decision as {
      status: "suppressed" | "deferred";
      reason: string;
      nextAttemptAt?: Date;
    };
  try {
    const result = await send();
    await db
      .update(dispatches)
      .set({
        status: "provider_accepted",
        reason: "provider_accepted_not_read",
      })
      .where(eq(dispatches.id, decision.id));
    return { status: "provider_accepted", result };
  } catch (error) {
    await db
      .update(dispatches)
      .set({ status: "failed", reason: "provider_attempt_failed" })
      .where(eq(dispatches.id, decision.id));
    throw error;
  }
}
