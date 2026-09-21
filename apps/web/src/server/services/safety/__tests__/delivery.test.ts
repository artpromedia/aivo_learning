/**
 * A09 — safety alerts are deliverable, private, recipient-correct and honest.
 *
 * In-memory pglite (createTestDb applies every migration, incl. 0062).
 * Proves recipient resolution (guardians + ASSIGNED counselor only, never an
 * unassigned tenant therapist), honest enqueue (queued, no raw crisis text,
 * no false "contacted"), idempotent replay, and the recoverable drainer's
 * accepted / requeue / no-channel states.
 */
import { describe, it, expect, beforeEach } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDb, type Db } from "../../../db/client";
import * as s from "../../../db/schema";
import { DEFAULT_TENANT_ID as T } from "../../../core/rbac";
import { notifyCrisis, resolveResponsibleAdults } from "../notify";
import {
  deliverDueSafetyNotifications,
  safetyDeliveryBacklog,
  type SafetyChannel,
} from "../delivery";

const LEARNER = "liam";
const GUARDIAN = "guardian-1";
const COUNSELOR = "counselor-1";
const UNASSIGNED = "unassigned-therapist";

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  await db.insert(s.learners).values({
    id: LEARNER,
    tenantId: T,
    firstName: "Liam",
    lastName: "Hill",
    guardianIds: [GUARDIAN],
  });
  await db.insert(s.people).values([
    { id: GUARDIAN, tenantId: T, name: "Gaby Guardian", role: "guardian", email: "gaby@test.local" },
    { id: COUNSELOR, tenantId: T, name: "Casey Counselor", role: "therapist", email: "casey@test.local" },
    { id: UNASSIGNED, tenantId: T, name: "Unrelated SLP", role: "therapist", email: "nope@test.local" },
  ]);
  const [profile] = await db
    .insert(s.iepProfiles)
    .values({ tenantId: T, learnerId: LEARNER, status: "active", reviewDate: new Date() })
    .returning();
  await db.insert(s.iepServices).values({
    tenantId: T,
    profileId: profile.id,
    name: "Counseling",
    providerId: COUNSELOR,
    providerName: "Casey Counselor",
  });
});

const acceptAll: SafetyChannel = async (msg) => ({ outcome: "accepted", providerMessageId: `pm-${msg.idempotencyKey}` });

describe("resolveResponsibleAdults (A09)", () => {
  it("returns guardians + the ASSIGNED counselor, never an unassigned therapist", async () => {
    const { recipients } = await resolveResponsibleAdults(db, T, LEARNER);
    const ids = recipients.map((r) => r.id).sort();
    expect(ids).toContain(GUARDIAN);
    expect(ids).toContain(COUNSELOR);
    expect(ids).not.toContain(UNASSIGNED);
  });
});

describe("notifyCrisis enqueue (A09)", () => {
  it("queues per-recipient rows with no raw crisis text and no false delivery", async () => {
    const rows = await notifyCrisis(db, {
      tenantId: T,
      learnerId: LEARNER,
      reason: "self-harm ideation phrase",
      reviewId: "rev-1",
      eventKey: "evt-1",
    });
    expect(rows.length).toBe(2);
    for (const r of rows) {
      expect(r.status).toBe("queued");
      expect(r.body).not.toContain("self-harm ideation phrase"); // no raw crisis text in the message
      expect(r.reason).toBe("self-harm ideation phrase"); // kept internal only
      expect(r.body.toLowerCase()).not.toContain("has been notified"); // no false "contacted" claim
    }
  });

  it("is idempotent on replay (same event key never double-notifies)", async () => {
    await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: "x", reviewId: "rev-2", eventKey: "evt-2" });
    const second = await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: "x", reviewId: "rev-2", eventKey: "evt-2" });
    expect(second.length).toBe(0);
    const all = await db.select().from(s.safetyNotifications).where(eq(s.safetyNotifications.reviewId, "rev-2"));
    expect(all.length).toBe(2); // one per recipient, not four
  });
});

describe("deliverDueSafetyNotifications (A09)", () => {
  it("advances queued → accepted through the channel and records the provider id", async () => {
    await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: "x", reviewId: "rev-3", eventKey: "evt-3" });
    const res = await deliverDueSafetyNotifications(db, { channel: acceptAll });
    expect(res.accepted).toBe(2);
    const rows = await db.select().from(s.safetyNotifications).where(eq(s.safetyNotifications.reviewId, "rev-3"));
    for (const r of rows) {
      expect(r.status).toBe("accepted");
      expect(r.providerMessageId).toBeTruthy();
    }
    // Second drain is a no-op (already accepted → never re-sent).
    const again = await deliverDueSafetyNotifications(db, { channel: acceptAll });
    expect(again.accepted).toBe(0);
  });

  it("requeues on transient failure (does not fabricate delivery)", async () => {
    await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: "x", reviewId: "rev-4", eventKey: "evt-4" });
    const transient: SafetyChannel = async () => ({ outcome: "transient", error: "provider 503" });
    const res = await deliverDueSafetyNotifications(db, { channel: transient });
    expect(res.requeued).toBe(2);
    expect(res.accepted).toBe(0);
    const rows = await db.select().from(s.safetyNotifications).where(eq(s.safetyNotifications.reviewId, "rev-4"));
    for (const r of rows) {
      expect(r.status).toBe("queued");
      expect(r.attempts).toBe(1);
      expect(r.lastError).toContain("503");
    }
  });

  it("with no channel configured stays queued and honest (never 'accepted')", async () => {
    await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: "x", reviewId: "rev-5", eventKey: "evt-5" });
    const noChannel: SafetyChannel = async () => ({ outcome: "no_channel", error: "no channel" });
    const res = await deliverDueSafetyNotifications(db, { channel: noChannel });
    expect(res.noChannel).toBe(2);
    expect(res.accepted).toBe(0);
    const rows = await db.select().from(s.safetyNotifications).where(eq(s.safetyNotifications.reviewId, "rev-5"));
    for (const r of rows) expect(r.status).toBe("queued");
  });

  it("backlog reports queued/accepted counts for operators", async () => {
    await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: "x", reviewId: "rev-6", eventKey: "evt-6" });
    await deliverDueSafetyNotifications(db, { channel: acceptAll });
    const backlog = await safetyDeliveryBacklog(db);
    expect(backlog.accepted).toBeGreaterThanOrEqual(2);
  });
});
