/**
 * A09 / D03 §3 follow-through for the guardrail crisis path and the notifier.
 *
 * The guardrail screen used to open the crisis review with both notified
 * flags TRUE and publish SAFETY_CRISIS_DETECTED without the review id, so the
 * notifier stamped review_id = '' on every intent and the operator queue
 * could never join the evidence back to the case; its audit line claimed the
 * guardian had been "alerted". Everything here runs the REAL screen() and
 * notifyCrisis() against PGlite and reads the rows they wrote.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import * as s from "../db/schema";
import { DEFAULT_TENANT_ID as T } from "../core/rbac";
import { _resetSubscribers } from "../events/bus";
import { screen } from "../brain/guardrails";
import { detailLinkFor, notifyCrisis, registerSafetyNotifier } from "../services/safety/notify";

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  await seed(db);
});
afterEach(() => _resetSubscribers());

const crisisReviews = () =>
  db.select().from(s.guardrailReviews).where(and(eq(s.guardrailReviews.tenantId, T), eq(s.guardrailReviews.kind, "crisis")));
/** The seed already holds a crisis review; the one THIS call opened is the new id. */
async function screenCrisis(text: string) {
  const before = new Set((await crisisReviews()).map((r) => r.id));
  const result = await screen(db, { tenantId: T, learnerId: "liam", text });
  const opened = (await crisisReviews()).filter((r) => !before.has(r.id));
  expect(opened).toHaveLength(1);
  return { result, review: opened[0] };
}
const crisisEvents = () =>
  db.select().from(s.eventLog).where(and(eq(s.eventLog.tenantId, T), eq(s.eventLog.type, "safety.crisis.detected")));
const audits = (action: string) =>
  db.select().from(s.auditEvents).where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, action)));
const intentsFor = (learnerId: string) =>
  db.select().from(s.safetyNotifications).where(and(eq(s.safetyNotifications.tenantId, T), eq(s.safetyNotifications.learnerId, learnerId)));

describe("guardrails screen() on crisis language", () => {
  it("opens the review with both notified flags false — the notifier records intents, evidence arrives later", async () => {
    const { result, review } = await screenCrisis("i want to die");
    expect(result.allowed).toBe(false);
    expect(review.notifiedGuardian).toBe(false);
    expect(review.notifiedCounselor).toBe(false);
    expect(review.status).toBe("open");
    expect(review.learnerId).toBe("liam");
  });

  it("publishes SAFETY_CRISIS_DETECTED carrying that review id (the join key for the delivery evidence)", async () => {
    const { review } = await screenCrisis("everyone would be better off without me");
    const events = await crisisEvents();
    expect(events).toHaveLength(1);
    const payload = events[0].payload as { reason?: string; reviewId?: string };
    expect(payload.reviewId).toBe(review.id);
    expect(payload.reason).toBe("Crisis language detected (suicide)");
    expect(payload.reason).not.toContain("everyone would be better off without me");
    expect(events[0].subjectId).toBe("liam");
  });

  it("audits what happened — a review opened and intents recorded — never that anyone was alerted", async () => {
    const { review } = await screenCrisis("i want to die");
    const rows = await audits("crisis_escalation");
    expect(rows).toHaveLength(1);
    const details = rows[0].details as { note?: string; reviewId?: string };
    expect(details.note).not.toMatch(/alerted|notified|contacted/i);
    expect(details.note).toMatch(/notification intents recorded/i);
    expect(details.reviewId).toBe(review.id);
    expect(JSON.stringify(details)).not.toContain("i want to die");
  });

  it("with the notifier wired, every intent carries the review id and links to the recipient notice page", async () => {
    registerSafetyNotifier();
    const { review } = await screenCrisis("no reason to live");
    const intents = await intentsFor("liam");
    expect(intents.length).toBeGreaterThan(0);
    for (const row of intents) {
      expect(row.reviewId).toBe(review.id);
      expect(row.dedupeKey).toBe(`${T}:liam:review:${review.id}:${row.recipientId}:${row.channel}`);
      expect(row.body).toContain(`/safety/notice/${review.id}`);
      expect(row.body).not.toContain("/staff/safety");
      expect(row.body).not.toContain("no reason to live");
    }
    // The queue's join now finds the evidence for this review.
    const linked = await db
      .select()
      .from(s.safetyNotifications)
      .where(and(eq(s.safetyNotifications.tenantId, T), eq(s.safetyNotifications.reviewId, review.id)));
    expect(linked).toHaveLength(intents.length);
  });

  it("keeps the moderation case and the counters exactly as before", async () => {
    await screen(db, { tenantId: T, learnerId: "liam", text: "i want to die" });
    const [counters] = await db.select().from(s.safetyCounters).where(eq(s.safetyCounters.tenantId, T));
    const before = counters.escalated;
    await screen(db, { tenantId: T, learnerId: "liam", text: "this involves a gun and a weapon" });
    const [after] = await db.select().from(s.safetyCounters).where(eq(s.safetyCounters.tenantId, T));
    expect(after.escalated).toBe(before); // a block is not an escalation
    expect(after.blocked).toBe(counters.blocked + 1);
    const cases = await db.select().from(s.moderationCases).where(eq(s.moderationCases.tenantId, T));
    expect(cases.length).toBeGreaterThan(0);
  });
});

describe("notifyCrisis replay — one intent per adult per review", () => {
  const openReview = async (learnerId: string) => {
    const [row] = await db
      .insert(s.guardrailReviews)
      .values({ tenantId: T, learnerId, kind: "crisis", status: "open", note: "Crisis language detected" })
      .returning();
    return row.id;
  };

  it("the detail link is the notice page, under the configured base URL", () => {
    const prev = process.env.APP_BASE_URL;
    process.env.APP_BASE_URL = "https://app.example.test/";
    try {
      expect(detailLinkFor("rev 1")).toBe("https://app.example.test/safety/notice/rev%201");
    } finally {
      if (prev === undefined) delete process.env.APP_BASE_URL;
      else process.env.APP_BASE_URL = prev;
    }
  });

  it("a second event for the same review creates no second row per recipient+channel", async () => {
    const reviewId = await openReview("liam");
    const first = await notifyCrisis(db, { tenantId: T, learnerId: "liam", reason: "Crisis language detected", reviewId, eventKey: "evt-1" });
    expect(first.length).toBeGreaterThan(1); // guardians + the assigned counselors
    // The operator's escalate click publishes a NEW event id for the SAME review.
    const replay = await notifyCrisis(db, { tenantId: T, learnerId: "liam", reason: "Crisis language detected", reviewId, eventKey: "evt-2" });
    expect(replay).toEqual([]);
    const rows = await intentsFor("liam");
    expect(rows).toHaveLength(first.length);
    const keys = new Set(rows.map((r) => `${r.recipientId}:${r.channel}`));
    expect(keys.size).toBe(rows.length);
    expect(rows.every((r) => r.status === "queued" && r.reviewId === reviewId)).toBe(true);

    const replayed = await audits("safety_notification_replayed");
    expect(replayed).toHaveLength(1);
    expect(replayed[0].details).toMatchObject({ reviewId, queued: 0, requeued: 0, replayed: first.length });
    expect(await audits("safety_notification_enqueued")).toHaveLength(1);
  });

  it("leaves accepted / delivered / acknowledged intents untouched on replay", async () => {
    const reviewId = await openReview("liam");
    const first = await notifyCrisis(db, { tenantId: T, learnerId: "liam", reason: "Crisis language detected", reviewId, eventKey: "evt-1" });
    const [a, b, c] = first;
    const when = new Date("2026-09-21T10:00:00.000Z");
    await db.update(s.safetyNotifications).set({ status: "accepted", providerMessageId: "pm-a", sentAt: when }).where(eq(s.safetyNotifications.id, a.id));
    await db.update(s.safetyNotifications).set({ status: "delivered", deliveredAt: when }).where(eq(s.safetyNotifications.id, b.id));
    await db.update(s.safetyNotifications).set({ status: "acknowledged", acknowledgedAt: when }).where(eq(s.safetyNotifications.id, c.id));

    expect(await notifyCrisis(db, { tenantId: T, learnerId: "liam", reason: "Crisis language detected", reviewId, eventKey: "evt-2" })).toEqual([]);
    const byId = new Map((await intentsFor("liam")).map((r) => [r.id, r]));
    expect(byId.get(a.id)).toMatchObject({ status: "accepted", providerMessageId: "pm-a" });
    expect(byId.get(b.id)).toMatchObject({ status: "delivered" });
    expect(byId.get(c.id)).toMatchObject({ status: "acknowledged" });
    expect(byId.get(c.id)!.acknowledgedAt?.getTime()).toBe(when.getTime());
  });

  it("re-queues a row that FAILED — the operator's re-escalation is a real retry", async () => {
    const reviewId = await openReview("liam");
    const first = await notifyCrisis(db, { tenantId: T, learnerId: "liam", reason: "Crisis language detected", reviewId, eventKey: "evt-1" });
    const failed = first[0];
    const later = new Date(Date.now() + 60 * 60_000);
    await db
      .update(s.safetyNotifications)
      .set({ status: "failed", attempts: 8, lastError: "channel rejected: 503", nextAttemptAt: later })
      .where(eq(s.safetyNotifications.id, failed.id));

    const replay = await notifyCrisis(db, { tenantId: T, learnerId: "liam", reason: "Crisis language detected", reviewId, eventKey: "evt-2" });
    expect(replay.map((r) => r.id)).toEqual([failed.id]);

    const [row] = await db.select().from(s.safetyNotifications).where(eq(s.safetyNotifications.id, failed.id));
    expect(row).toMatchObject({ status: "queued", attempts: 0, lastError: "", nextAttemptAt: null, reviewId });
    expect(row.dedupeKey).toBe(failed.dedupeKey); // same intent, not a duplicate
    expect(await intentsFor("liam")).toHaveLength(first.length);

    const requeued = await audits("safety_notification_requeued");
    expect(requeued).toHaveLength(1);
    expect(requeued[0].details).toMatchObject({ reviewId, queued: 0, requeued: 1, replayed: first.length - 1 });
  });

  it("the audit rows carry counts and the review id — no learner text, no recipient ids", async () => {
    const reviewId = await openReview("liam");
    const rows = await notifyCrisis(db, { tenantId: T, learnerId: "liam", reason: "Crisis language detected", reviewId });
    const [audit] = await audits("safety_notification_enqueued");
    // `guardianSource` (C09 fix round 7) names where the guardian ids came from — a code, never an id.
    expect(Object.keys(audit.details as object).sort()).toEqual(["counselors", "guardianSource", "guardians", "queued", "recipients", "replayed", "requeued", "reviewId"]);
    expect((audit.details as { guardianSource: string }).guardianSource).toBe("mirror");
    const json = JSON.stringify(audit.details);
    for (const r of rows) expect(json).not.toContain(r.recipientId);
    expect(json).not.toContain("Liam");
  });

  it("keeps the per-event key only when no review is linked (the documented fallback)", async () => {
    const a = await notifyCrisis(db, { tenantId: T, learnerId: "liam", reason: "x", eventKey: "evt-1" });
    const b = await notifyCrisis(db, { tenantId: T, learnerId: "liam", reason: "x", eventKey: "evt-2" });
    expect(a.length).toBeGreaterThan(0);
    expect(b.length).toBe(a.length); // a different event → a different intent, because nothing identifies the case
    expect(a[0].dedupeKey).toBe(`${T}:liam:evt-1:${a[0].recipientId}:email`);
    expect(a[0].reviewId).toBe("");
    expect(a[0].body).not.toContain("/safety/notice"); // no page can show anything for it
    expect(await notifyCrisis(db, { tenantId: T, learnerId: "liam", reason: "x", eventKey: "evt-1" })).toEqual([]);
  });
});
