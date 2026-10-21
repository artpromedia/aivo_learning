import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  createDb,
  tenants,
  users,
  parentNotificationPreferences,
  notificationTasks,
} from "@aivo/db";
import { eq } from "drizzle-orm";
import { deliverEmailWithPolicy } from "../src/lib/email-delivery-policy.js";
import { resolveNotificationTimezone } from "../src/lib/notification-timezone.js";
import { notificationStillRelevant } from "../src/lib/notification-relevance.js";
import { pushDeliveryDecision } from "../src/lib/push-delivery-policy.js";
const skip = !process.env.DATABASE_URL;
if (skip && process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1")
  throw new Error("N4 requires DATABASE_URL");
const now = new Date("2026-10-20T17:00:00Z");
const row = (email: string, at = now) =>
  ({
    id: randomUUID(),
    to_email: email,
    send_kind: "raw",
    tag: "collaboration_invite",
    metadata: {},
    attempt: 1,
    created_at: at,
  }) as any;
async function recipient(db: any) {
  const [tenant] = await db
    .insert(tenants)
    .values({
      name: "Synthetic review",
      settings: { timezone: "America/Chicago" },
    })
    .returning();
  const [user] = await db
    .insert(users)
    .values({
      tenantId: tenant.id,
      role: "PARENT",
      name: "Synthetic",
      email: `${randomUUID()}@test.local`,
    })
    .returning();
  return { tenant, user };
}
test(
  "N4 a fresh invitation to an address without an account sends; expiry still wins",
  { skip },
  async () => {
    const db = createDb(process.env.DATABASE_URL!);
    try {
      let calls = 0;
      const send = async () => {
        calls++;
        return "controlled";
      };
      const invite = row(`${randomUUID()}@test.local`);
      assert.equal(
        (await deliverEmailWithPolicy(db, invite, send, now)).status,
        "provider_accepted",
      );
      assert.equal(
        (
          await deliverEmailWithPolicy(
            db,
            { ...invite, created_at: new Date(now.getTime() - 2 * 86_400_000) },
            send,
            now,
          )
        ).reason,
        "expired",
      );
      assert.equal(calls, 1);
    } finally {
      await (db as any).$client?.end?.();
    }
  },
);
test(
  "N4 an unset digest does not impose one email a day; an explicit daily digest does",
  { skip },
  async () => {
    const db = createDb(process.env.DATABASE_URL!);
    try {
      const { user } = await recipient(db);
      await db
        .insert(parentNotificationPreferences)
        .values({ parentId: user.id, prefs: { email: { enabled: true } } });
      let calls = 0;
      const send = async () => {
        calls++;
        return "controlled";
      };
      for (const minutes of [0, 17]) {
        const at = new Date(now.getTime() + minutes * 60_000);
        assert.equal(
          (await deliverEmailWithPolicy(db, row(user.email, at), send, at))
            .status,
          "provider_accepted",
        );
      }
      await db
        .update(parentNotificationPreferences)
        .set({ prefs: { email: { enabled: true, digest: "daily" } } })
        .where(eq(parentNotificationPreferences.parentId, user.id));
      const at = new Date(now.getTime() + 34 * 60_000);
      const capped = await deliverEmailWithPolicy(
        db,
        row(user.email, at),
        send,
        at,
      );
      assert.equal(capped.status, "deferred");
      assert.equal(capped.reason, "daily_frequency_cap");
      assert.equal(calls, 2);
    } finally {
      await (db as any).$client?.end?.();
    }
  },
);
test(
  "N4 tenant and UTC fallbacks preserve quiet hours; reference-free legacy reminders remain eligible",
  { skip },
  async () => {
    const db = createDb(process.env.DATABASE_URL!);
    try {
      const { tenant, user } = await recipient(db);
      assert.equal(
        await resolveNotificationTimezone(db, user.id, {}),
        "America/Chicago",
      );
      const decision = {
        prefs: { quietHours: { enabled: true, start: "22:00", end: "07:00" } },
        category: "session_reminder",
        now: new Date("2026-10-21T03:00Z"),
        expiresAt: new Date("2026-10-22T03:00Z"),
        todayAttempts: 0,
        relevant: true,
      };
      assert.equal(
        pushDeliveryDecision({
          ...decision,
          timezone: await resolveNotificationTimezone(db, user.id, {}),
        }).reason,
        "quiet_hours",
      );
      await db
        .update(tenants)
        .set({ settings: {} })
        .where(eq(tenants.id, tenant.id));
      assert.equal(await resolveNotificationTimezone(db, user.id, {}), "UTC");
      assert.equal(
        pushDeliveryDecision({ ...decision, prefs: {}, timezone: null }).status,
        "eligible",
      );
      assert.equal(
        await notificationStillRelevant(
          db,
          user.id,
          "session_reminder",
          {},
          now,
        ),
        true,
      );
      const [task] = await db
        .insert(notificationTasks)
        .values({
          tenantId: tenant.id,
          audienceUserId: user.id,
          audienceRole: "PARENT",
          kind: "session_reminder",
          title: "Synthetic",
          body: "Synthetic",
          completedAt: now,
        })
        .returning();
      assert.equal(
        await notificationStillRelevant(
          db,
          user.id,
          "session_reminder",
          { notificationTaskId: task.id },
          now,
        ),
        false,
      );
      assert.equal(
        await notificationStillRelevant(
          db,
          randomUUID(),
          "session_reminder",
          { notificationTaskId: task.id },
          now,
        ),
        false,
      );
    } finally {
      await (db as any).$client?.end?.();
    }
  },
);
