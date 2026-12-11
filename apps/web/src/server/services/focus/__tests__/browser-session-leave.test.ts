/**
 * A-2: lazy leave detection and guardian notification (`focus_learner_left`).
 *
 * Verifies:
 *  - one notification when a learner leaves past the grace period (strict & ordinary)
 *  - stale heartbeat (> 3 reconcile intervals) also notifies without a beacon
 *  - no notification on a reload/reconcile inside the grace period
 *  - no notification after the session is settled
 *  - at most one notification per leave episode; return + second leave throttled at 5 min,
 *    and notifies again once the 5-minute cooldown passes
 *  - notification copy mentions only that the tab was closed or left and links to /parent/focus?learner=<id>
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { DEFAULT_FOCUS_POLICY } from "@aivo/focus-contract";
import { createTestDb, type Db } from "../../../db/client";
import { seed } from "../../../db/seed";
import * as s from "../../../db/schema";
import { DEFAULT_TENANT_ID as T, type Actor } from "../../../core/rbac";
import { applyFocusAddonLifecycle } from "../../billing/focusAddons";
import { upsertParentFocusPolicy } from "../policy";
import { setFocusRolloutOverrideLoader } from "../sessions";
import * as browserSessions from "../browserSessions";

const learner: Actor = { id: "liam", role: "learner", tenantId: T };
const parent: Actor = { id: "ppl-sarah", role: "parent", tenantId: T };

let db: Db;

beforeEach(async () => {
  db = await createTestDb();
  await seed(db);
  setFocusRolloutOverrideLoader(async () => ({ focusSessions: true, focusSessionV2Protocol: true }));
  await applyFocusAddonLifecycle(db, T, {
    learnerId: "liam",
    addOnId: "focus",
    status: "active",
    origin: "stripe",
    externalRef: "sub_leave_notify",
    currentPeriodEnd: null,
    graceExpiresAt: null,
    cancelAtPeriodEnd: false,
    catalogVersion: "v",
    effectiveAt: new Date().toISOString(),
  });
});

afterEach(() => {
  setFocusRolloutOverrideLoader(null);
});

async function enablePolicy(lockMode: "strict" | "save_and_exit" = "strict") {
  await upsertParentFocusPolicy(db, parent, "liam", {
    ...DEFAULT_FOCUS_POLICY,
    enabled: true,
    protectedSessionTypes: ["tutor_lesson"],
    browserLessonLock: lockMode,
  });
}

async function start(ctx = "ctx-leave-0001") {
  const res = await browserSessions.startBrowserFocusSession(db, learner, {
    learnerId: "liam",
    operationId: `op-leave-${Math.random().toString(36).slice(2)}`,
    browserContextId: ctx,
    sessionType: "tutor_lesson",
    sessionRef: "opaque-lesson-leave",
  });
  if ("error" in res) throw new Error(res.error);
  return res.session;
}

async function leftNotificationsFor(sessionId: string) {
  const rows = await db
    .select()
    .from(s.iepNotificationOutbox)
    .where(and(eq(s.iepNotificationOutbox.tenantId, T), eq(s.iepNotificationOutbox.kind, "focus_learner_left")));
  return rows.filter((r) => r.dedupeKey.startsWith(`focus-learner-left:${sessionId}:`));
}

describe("browser Focus leave detection and guardian notifications (A-2)", () => {
  it("queues one focus_learner_left notification per leave past grace period with /parent/focus deep link", async () => {
    await enablePolicy("strict");
    const session = await start("ctx-leave-notify-1");
    const t0 = new Date(session.startedAt);
    const tLeft = new Date(t0.getTime() + 10_000);
    await browserSessions.recordBrowserFocusSessionLeft(db, learner, {
      learnerId: "liam",
      id: session.id,
      browserContextId: "ctx-leave-notify-1",
      now: tLeft,
    });

    // Inside the 60 s grace period -> no notification.
    await browserSessions.listBrowserFocusSessionsForGuardian(db, T, "liam", {
      now: new Date(tLeft.getTime() + 30_000),
    });
    expect(await leftNotificationsFor(session.id)).toHaveLength(0);

    // Past the 60 s grace period -> notifies once.
    await browserSessions.listBrowserFocusSessionsForGuardian(db, T, "liam", {
      now: new Date(tLeft.getTime() + 65_000),
    });
    const first = await leftNotificationsFor(session.id);
    expect(first.length).toBeGreaterThan(0);
    for (const row of first) {
      expect(row.deepLink).toBe("/parent/focus?learner=liam");
      expect(row.body.toLowerCase()).toMatch(/closed or left/);
    }

    // Repeated reads during the same leave do not duplicate notifications.
    await browserSessions.listBrowserFocusSessionsForGuardian(db, T, "liam", {
      now: new Date(tLeft.getTime() + 120_000),
    });
    expect(await leftNotificationsFor(session.id)).toHaveLength(first.length);
  });

  it("sends no notification when the learner reloads/reconciles inside the grace period", async () => {
    await enablePolicy("save_and_exit");
    const session = await start("ctx-leave-reload-1");
    const t0 = new Date(session.startedAt);
    const tLeft = new Date(t0.getTime() + 5_000);
    await browserSessions.recordBrowserFocusSessionLeft(db, learner, {
      learnerId: "liam",
      id: session.id,
      browserContextId: "ctx-leave-reload-1",
      now: tLeft,
    });

    // Reconcile 15 s later (within 60 s grace period) clears leftAt.
    await browserSessions.reconcileBrowserFocusSession(db, learner, {
      learnerId: "liam",
      id: session.id,
      browserContextId: "ctx-leave-reload-1",
      now: new Date(tLeft.getTime() + 15_000),
    });

    // Parent reads 70 s after original pagehide (only 55 s after reconcile): still active, no alert.
    await browserSessions.listBrowserFocusSessionsForGuardian(db, T, "liam", {
      now: new Date(tLeft.getTime() + 70_000),
    });
    expect(await leftNotificationsFor(session.id)).toHaveLength(0);
  });

  it("sends no notification after a session has settled", async () => {
    await enablePolicy("strict");
    const session = await start("ctx-leave-settled-1");
    const t0 = new Date(session.startedAt);
    await browserSessions.recordBrowserFocusSessionLeft(db, learner, {
      learnerId: "liam",
      id: session.id,
      browserContextId: "ctx-leave-settled-1",
      now: new Date(t0.getTime() + 5_000),
    });
    await browserSessions.releaseBrowserFocusSessionAsGuardian(db, parent, {
      learnerId: "liam",
      id: session.id,
    });

    await browserSessions.listBrowserFocusSessionsForGuardian(db, T, "liam", {
      now: new Date(t0.getTime() + 120_000),
    });
    expect(await leftNotificationsFor(session.id)).toHaveLength(0);
  });

  it("throttles a return and second leave for five minutes, then notifies again after cooldown", async () => {
    await enablePolicy("strict");
    const session = await start("ctx-leave-throttle-1");
    const t0 = new Date(session.startedAt);

    // First leave -> notified at t0 + 70s.
    const tLeave1 = new Date(t0.getTime() + 5_000);
    await browserSessions.recordBrowserFocusSessionLeft(db, learner, {
      learnerId: "liam",
      id: session.id,
      browserContextId: "ctx-leave-throttle-1",
      now: tLeave1,
    });
    const tNotify1 = new Date(tLeave1.getTime() + 65_000);
    await browserSessions.listBrowserFocusSessionsForGuardian(db, T, "liam", { now: tNotify1 });
    const countAfterFirst = (await leftNotificationsFor(session.id)).length;
    expect(countAfterFirst).toBeGreaterThan(0);

    // Learner returns at tNotify1 + 10s, then leaves again at tNotify1 + 20s.
    const tReturn1 = new Date(tNotify1.getTime() + 10_000);
    await browserSessions.reconcileBrowserFocusSession(db, learner, {
      learnerId: "liam",
      id: session.id,
      browserContextId: "ctx-leave-throttle-1",
      now: tReturn1,
    });
    const tLeave2 = new Date(tReturn1.getTime() + 10_000);
    await browserSessions.recordBrowserFocusSessionLeft(db, learner, {
      learnerId: "liam",
      id: session.id,
      browserContextId: "ctx-leave-throttle-1",
      now: tLeave2,
    });

    // Past 60 s grace for second leave, but still inside 5-minute cooldown -> throttled.
    await browserSessions.listBrowserFocusSessionsForGuardian(db, T, "liam", {
      now: new Date(tLeave2.getTime() + 65_000),
    });
    expect(await leftNotificationsFor(session.id)).toHaveLength(countAfterFirst);

    // Once 5 minutes have elapsed since first notification -> second leave notifies.
    await browserSessions.listBrowserFocusSessionsForGuardian(db, T, "liam", {
      now: new Date(tNotify1.getTime() + 5 * 60_000 + 1_000),
    });
    const countAfterSecond = (await leftNotificationsFor(session.id)).length;
    expect(countAfterSecond).toBe(countAfterFirst * 2);
  });

  it("also notifies when lastSeenAt is older than three reconcile intervals without a beacon", async () => {
    await enablePolicy("save_and_exit");
    const session = await start("ctx-leave-stale-1");
    const t0 = new Date(session.lastSeenAt);

    // 95 s (> 3 * 30 s) with no pagehide beacon and no reconcile.
    await browserSessions.listBrowserFocusSessionsForGuardian(db, T, "liam", {
      now: new Date(t0.getTime() + 95_000),
    });
    const rows = await leftNotificationsFor(session.id);
    expect(rows.length).toBeGreaterThan(0);
  });
});
