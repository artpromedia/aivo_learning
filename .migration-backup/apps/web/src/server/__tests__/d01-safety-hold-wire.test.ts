/**
 * D01 §4 / verify-3 F-1 — end to end on PGlite: the REAL drainer
 * (deliverDueSafetyNotifications) with NO delivery channel configured (the
 * default adapter, `SAFETY_DELIVERY_WEBHOOK_URL` unset — the C09 class-B
 * prerequisite every crisis row in a tenant sits behind until it is set)
 * bounces each intent back to `queued` without charging an attempt, and
 * the operator wire (getTrustSafety) then carries that bounce as the server
 * fact `holdReason: "no_channel"` — never a row the queue would read as
 * "waiting for a sender, nothing to do yet" beside its own diagnostic.
 * A channel adapter with its own no-channel wording crosses as `unknown`
 * with the diagnostic still on the wire for the row to quote verbatim.
 */
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { createTestDb, type Db } from "../db/client";
import * as s from "../db/schema";
import { DEFAULT_TENANT_ID as T } from "../core/rbac";
import type { Actor } from "../core/rbac";
import { notifyCrisis } from "../services/safety/notify";
import { deliverDueSafetyNotifications, SAFETY_NO_CHANNEL_ERROR, type SafetyChannel } from "../services/safety/delivery";
import { getTrustSafety } from "../services/trust/service";
import { TrustSafetyDataSchema } from "@/lib/contracts/schemas";

const LEARNER = "lrn-hold";
const GUARDIAN = "ppl-hold-g1";
const COUNSELOR = "ppl-hold-c1";
const admin: Actor = { id: "ppl-hold-ops", role: "district_admin", tenantId: T };

let db: Db;
let reviewId: string;
let savedUrl: string | undefined;

beforeEach(async () => {
  savedUrl = process.env.SAFETY_DELIVERY_WEBHOOK_URL;
  delete process.env.SAFETY_DELIVERY_WEBHOOK_URL;
  db = await createTestDb();
  await db.insert(s.learners).values({ id: LEARNER, tenantId: T, firstName: "Cam", lastName: "Adeyemi", guardianIds: [GUARDIAN] });
  await db.insert(s.people).values([
    { id: GUARDIAN, tenantId: T, name: "Ngozi Adeyemi", role: "guardian", email: "ngozi@test.local" },
    { id: COUNSELOR, tenantId: T, name: "Counselor Cole", role: "therapist", email: "cole@test.local" },
  ]);
  const [profile] = await db
    .insert(s.iepProfiles)
    .values({ tenantId: T, learnerId: LEARNER, status: "active", reviewDate: new Date() })
    .returning();
  await db.insert(s.iepServices).values({ tenantId: T, profileId: profile.id, name: "Counseling", providerId: COUNSELOR, providerName: "Counselor Cole" });
  const [rv] = await db
    .insert(s.guardrailReviews)
    .values({ tenantId: T, learnerId: LEARNER, kind: "crisis", status: "open", note: "Crisis language detected" })
    .returning();
  reviewId = rv.id;
});

afterEach(() => {
  if (savedUrl === undefined) delete process.env.SAFETY_DELIVERY_WEBHOOK_URL;
  else process.env.SAFETY_DELIVERY_WEBHOOK_URL = savedUrl;
});

describe("getTrustSafety after a real no-channel drain (D01 verify-3 F-1)", () => {
  it("the default channel with SAFETY_DELIVERY_WEBHOOK_URL unset bounces every intent and the wire says holdReason 'no_channel'", async () => {
    const rows = await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: "x", reviewId, eventKey: "evt-hold-1" });
    expect(rows.length).toBe(2);
    const res = await deliverDueSafetyNotifications(db, { workerId: "worker-hold" });
    expect(res.noChannel).toBe(2);
    expect(res.accepted).toBe(0);
    expect(res.failed).toBe(0);

    const out = await getTrustSafety(db, admin);
    expect(() => TrustSafetyDataSchema.parse(out)).not.toThrow();
    const rv = out.reviewQueue.find((r) => r.id === reviewId)!;
    expect(rv).toBeTruthy();
    expect(rv.deliveries).toHaveLength(2);
    for (const d of rv.deliveries) {
      // The drainer's own shape: queued, budget uncharged, its text, a backoff.
      expect(d).toMatchObject({ status: "queued", attempts: 0, lastError: SAFETY_NO_CHANNEL_ERROR, holdReason: "no_channel", deferredReason: "", overdue: false, leaseExpired: false });
      expect(d.nextAttemptAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
      expect(["Ngozi Adeyemi", "Counselor Cole"]).toContain(d.recipientName);
    }
    // Nobody was reached: no "notified" evidence, and the backlog counts them as queued.
    expect(rv.notifiedGuardian).toBe(false);
    expect(rv.notifiedCounselor).toBe(false);
    expect(out.safetyDelivery.queued).toBe(2);
    expect(out.safetyDelivery.failed).toBe(0);
  });

  it("an adapter's own no-channel wording crosses as holdReason 'unknown' with the diagnostic left on the wire", async () => {
    await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: "x", reviewId, eventKey: "evt-hold-2" });
    const noChannel: SafetyChannel = async () => ({ outcome: "no_channel", error: "no channel" });
    const res = await deliverDueSafetyNotifications(db, { channel: noChannel, workerId: "worker-hold" });
    expect(res.noChannel).toBe(2);

    const out = await getTrustSafety(db, admin);
    const rv = out.reviewQueue.find((r) => r.id === reviewId)!;
    expect(rv.deliveries).toHaveLength(2);
    for (const d of rv.deliveries) {
      expect(d).toMatchObject({ status: "queued", attempts: 0, lastError: "no channel", holdReason: "unknown" });
      expect(d.nextAttemptAt).not.toBeNull();
    }
  });

  it("once a channel accepts the send, the hold is gone from the wire", async () => {
    await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: "x", reviewId, eventKey: "evt-hold-3" });
    const first = await deliverDueSafetyNotifications(db, { workerId: "worker-hold" });
    expect(first.noChannel).toBe(2);
    // The backoff makes the rows due later; pin the clock past it.
    const acceptAll: SafetyChannel = async (msg) => ({ outcome: "accepted", providerMessageId: `pm-${msg.idempotencyKey}` });
    const later = new Date(Date.now() + 20 * 60_000);
    const second = await deliverDueSafetyNotifications(db, { channel: acceptAll, workerId: "worker-hold", now: later });
    expect(second.accepted).toBe(2);

    const out = await getTrustSafety(db, admin);
    const rv = out.reviewQueue.find((r) => r.id === reviewId)!;
    for (const d of rv.deliveries) {
      expect(d).toMatchObject({ status: "accepted", holdReason: "", lastError: "" });
    }
  });
});
