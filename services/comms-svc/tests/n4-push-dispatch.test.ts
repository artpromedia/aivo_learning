import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  createDb,
  tenants,
  users,
  deviceTokens,
  notificationTasks,
  parentNotificationPreferences,
  notificationPushDispatches as dispatches,
} from "@aivo/db";
import { eq } from "drizzle-orm";
import { dispatchPushRow } from "../src/lib/push-delivery.js";
const skip = !process.env.DATABASE_URL;
if (skip && process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1")
  throw new Error("N4 requires DATABASE_URL");
test(
  "T10–T12 latest preferences win at actual provider seam; persisted quiet/frequency deferral survives restart",
  { skip },
  async () => {
    const db = createDb(process.env.DATABASE_URL!);
    const [tenant] = await db
      .insert(tenants)
      .values({ name: "N4 synthetic", type: "B2C_FAMILY" } as any)
      .returning();
    const [user] = await db
      .insert(users)
      .values({
        tenantId: tenant.id,
        name: "Synthetic",
        role: "PARENT",
        email: `${randomUUID()}@test.local`,
        timezone: "America/Chicago",
      } as any)
      .returning();
    await db
      .insert(deviceTokens)
      .values({ userId: user.id, token: randomUUID(), kind: "fcm" });
    await db
      .insert(parentNotificationPreferences)
      .values({ parentId: user.id, prefs: { push: { enabled: false } } });
    const now = new Date("2026-10-20T17:00:00Z");
    const [task] = await db
      .insert(notificationTasks)
      .values({
        tenantId: tenant.id,
        audienceUserId: user.id,
        audienceRole: "PARENT",
        kind: "session_reminder",
        title: "Synthetic",
        body: "Synthetic",
      })
      .returning();
    const add = async () =>
      (
        await db
          .insert(dispatches)
          .values({
            userId: user.id,
            category: "session_reminder",
            data: { notificationTaskId: task.id },
            dedupeKey: randomUUID(),
            nextAttemptAt: now,
            expiresAt: new Date(now.getTime() + 86_400_000),
          })
          .returning()
      )[0];
    let calls = 0;
    const spy = async (targets: any[]) => {
      calls++;
      return targets.map((t) => ({ ok: true, token: t.token }));
    };
    const first = await add();
    assert.equal(
      (await dispatchPushRow(db, first.id, now, spy)).reason,
      "push_disabled",
    );
    assert.equal(calls, 0);
    const second = await add(); // opt-out after enqueue, before worker dispatch
    await db
      .update(parentNotificationPreferences)
      .set({ prefs: { push: { enabled: true, sessionReminders: false } } })
      .where(eq(parentNotificationPreferences.parentId, user.id));
    assert.equal(
      (await dispatchPushRow(db, second.id, now, spy)).reason,
      "session_reminders_disabled",
    );
    assert.equal(calls, 0);
    await db
      .update(parentNotificationPreferences)
      .set({ prefs: { push: { enabled: true } } })
      .where(eq(parentNotificationPreferences.parentId, user.id));
    const third = await add();
    assert.equal(
      (await dispatchPushRow(db, third.id, now, spy)).status,
      "provider_accepted",
    );
    const fourth = await add();
    assert.equal(
      (
        await dispatchPushRow(
          createDb(process.env.DATABASE_URL!),
          fourth.id,
          now,
          spy,
        )
      ).reason,
      "recipient_cooldown",
    );
    assert.equal(calls, 1);
    await db
      .update(parentNotificationPreferences)
      .set({ prefs: { push: { enabled: false } } })
      .where(eq(parentNotificationPreferences.parentId, user.id));
    assert.equal(
      (
        await dispatchPushRow(
          db,
          fourth.id,
          new Date(now.getTime() + 16 * 60_000),
          spy,
        )
      ).reason,
      "push_disabled",
    );
    assert.equal(calls, 1);
    await db
      .update(notificationTasks)
      .set({ completedAt: now })
      .where(eq(notificationTasks.id, task.id));
    const obsolete = await add();
    assert.equal(
      (
        await dispatchPushRow(
          db,
          obsolete.id,
          new Date(now.getTime() + 17 * 60_000),
          spy,
        )
      ).reason,
      "no_longer_relevant",
    );
    assert.equal(calls, 1);
    await (db as any).$client?.end?.();
  },
);

test(
  "N4 email final seam suppresses after opt-out and raw urgency cannot bypass it",
  { skip },
  async () => {
    const { deliverEmailWithPolicy } =
      await import("../src/lib/email-delivery-policy.js");
    const db = createDb(process.env.DATABASE_URL!);
    const [tenant] = await db
      .insert(tenants)
      .values({ name: "N4 email synthetic", type: "B2C_FAMILY" } as any)
      .returning();
    const [user] = await db
      .insert(users)
      .values({
        tenantId: tenant.id,
        name: "Synthetic",
        role: "PARENT",
        email: `${randomUUID()}@test.local`,
        timezone: "Africa/Lagos",
      } as any)
      .returning();
    await db
      .insert(parentNotificationPreferences)
      .values({ parentId: user.id, prefs: { email: { enabled: false } } });
    const row = {
      id: randomUUID(),
      send_kind: "raw",
      to_email: user.email,
      tag: "verify_email",
      attempt: 0,
      metadata: { urgent: "true" },
      created_at: new Date(),
    } as any;
    let calls = 0;
    const spy = async () => {
      calls++;
      return { messageId: "controlled-provider" };
    };
    assert.equal(
      (await deliverEmailWithPolicy(db, row, spy)).status,
      "suppressed",
    );
    assert.equal(calls, 0);
    assert.equal(
      (
        await deliverEmailWithPolicy(
          db,
          { ...row, send_kind: "template", template_alias: "verify_email" },
          spy,
        )
      ).status,
      "provider_accepted",
    );
    assert.equal(calls, 1);
    const expired = await deliverEmailWithPolicy(
      db,
      {
        ...row,
        send_kind: "template",
        template_alias: "mfa_code",
        created_at: new Date(Date.now() - 2 * 86_400_000),
      },
      spy,
    );
    assert.equal(expired.status, "suppressed");
    assert.equal(calls, 1);
    await (db as any).$client?.end?.();
  },
);
