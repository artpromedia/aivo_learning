/**
 * D03 §3 / A09 — safety-case operations over REAL delivery evidence.
 *
 * "No screen claims an adult was contacted before delivery evidence exists."
 * These run against PGlite with hand-inserted safety_notifications rows, so
 * every assertion is about what getTrustSafety actually reads out of the
 * database — not about a fixture the operator view was handed.
 */
import { describe, it, expect, beforeEach } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import * as s from "../db/schema";
import type { Actor } from "../core/rbac";
import { getTrustSafety, resolveReview } from "../services/trust/service";
import { notifyCrisis } from "../services/safety/notify";
import { takeTurn, screenLearnerMessage } from "../services/brain/turn";
import type { SafetyReview } from "@/lib/contracts/types";

const T = "tenant-d03";
const OTHER = "tenant-d03-other";
const admin: Actor = { id: "ppl-ops", role: "district_admin", tenantId: T };

const MINUTE = 60_000;
/** The notification content that must never cross the operator wire. */
const SECRET_SUBJECT = "Safety check-in needed for Ada Nwosu";
const SECRET_BODY = "A safety review is open for a learner in your care. Open the secure link.";

let db: Db;
let ids: Record<"delivered" | "failed" | "none" | "overdue" | "legacy" | "unlinked", string>;

async function review(tenantId: string, learnerId: string, kind: "crisis" | "escalation", flags: { g: boolean; c: boolean }) {
  const [row] = await db
    .insert(s.guardrailReviews)
    .values({ tenantId, learnerId, kind, status: "open", notifiedGuardian: flags.g, notifiedCounselor: flags.c, note: "Crisis language detected" })
    .returning();
  return row.id;
}

async function intent(
  tenantId: string,
  reviewId: string,
  learnerId: string,
  role: "guardian" | "counselor",
  channel: string,
  status: string,
  extra: Partial<typeof s.safetyNotifications.$inferInsert> = {},
) {
  await db.insert(s.safetyNotifications).values({
    tenantId,
    reviewId,
    learnerId,
    recipientId: `ppl-${role}`,
    recipientRole: role,
    channel,
    status,
    subject: SECRET_SUBJECT,
    body: SECRET_BODY,
    reason: "crisis language detected",
    dedupeKey: `${tenantId}:${reviewId}:${role}:${channel}`,
    ...extra,
  });
}

beforeEach(async () => {
  db = await createTestDb();
  const now = Date.now();
  const soon = new Date(now + 20 * MINUTE);
  const past = new Date(now - 20 * MINUTE);

  await db.insert(s.tenants).values({ id: T, name: "D03 District", type: "district" });
  await db.insert(s.learners).values([
    { id: "lrn-1", tenantId: T, firstName: "Ada", lastName: "Nwosu" },
    { id: "lrn-2", tenantId: T, firstName: "Ben", lastName: "Okafor" },
    // No guardian and no IEP service line: notifyCrisis genuinely finds nobody.
    { id: "lrn-3", tenantId: T, firstName: "Cleo", lastName: "Marsh" },
    // HAS a guardian — so an unstamped notify really does create an intent.
    { id: "lrn-4", tenantId: T, firstName: "Dara", lastName: "Vance", guardianIds: ["ppl-g4"] },
  ]);

  ids = {
    // Stored flags say BOTH adults were notified; only the guardian row is real evidence.
    delivered: await review(T, "lrn-1", "crisis", { g: true, c: true }),
    failed: await review(T, "lrn-2", "crisis", { g: false, c: false }),
    // Stored flag lies with nothing behind it at all.
    none: await review(T, "lrn-3", "crisis", { g: true, c: false }),
    overdue: await review(T, "lrn-1", "crisis", { g: false, c: false }),
    legacy: await review(T, "lrn-2", "escalation", { g: false, c: false }),
    // An intent recorded without a review id (the notifier's no-review
    // fallback, or a pre-A09 row) lands with review_id = '' and can never
    // join back to the review.
    unlinked: await review(T, "lrn-4", "crisis", { g: false, c: false }),
  };

  await intent(T, ids.delivered, "lrn-1", "guardian", "email", "delivered", { escalationDueAt: soon, deliveredAt: new Date(now - MINUTE) });
  await intent(T, ids.delivered, "lrn-1", "counselor", "push", "queued", { escalationDueAt: soon });
  await intent(T, ids.failed, "lrn-2", "guardian", "email", "failed", { escalationDueAt: soon, attempts: 3, lastError: "channel rejected: 422" });
  await intent(T, ids.failed, "lrn-2", "counselor", "sms", "acknowledged", { escalationDueAt: past, acknowledgedAt: new Date(now - 2 * MINUTE) });
  await intent(T, ids.overdue, "lrn-1", "guardian", "email", "accepted", { escalationDueAt: past });
  // Pre-A09 "sent" — a claim with no provider receipt behind it.
  await intent(T, ids.legacy, "lrn-2", "counselor", "email", "sent");
  // Another tenant's row on the SAME review id must never be read.
  await intent(OTHER, ids.delivered, "lrn-1", "counselor", "email", "delivered", { deliveredAt: new Date(now) });

  // The two zero-row cases go through the REAL notifier, because what tells
  // them apart is the audit row it writes — not a hand-made fixture.
  //   lrn-3: stamped with its review id, no assigned adult  → proven "noRecipients"
  //   lrn-4: unstamped, one real queued intent at review_id = '' → "unknown"
  await notifyCrisis(db, { tenantId: T, learnerId: "lrn-3", reason: "crisis language detected", reviewId: ids.none });
  await notifyCrisis(db, { tenantId: T, learnerId: "lrn-4", reason: "crisis language detected" });
});

const find = (queue: SafetyReview[], id: string) => queue.find((r) => r.id === id)!;
const row = (r: SafetyReview, role: "guardian" | "counselor") => r.deliveries.find((d) => d.recipientRole === role)!;

describe("getTrustSafety — per-recipient delivery evidence on the wire", () => {
  it("carries one row per recipient with its real lifecycle state", async () => {
    const { reviewQueue } = await getTrustSafety(db, admin);
    const delivered = find(reviewQueue, ids.delivered);
    expect(delivered.deliveries).toHaveLength(2); // the other tenant's row is not one of them
    expect(row(delivered, "guardian")).toMatchObject({ channel: "email", status: "delivered", attempts: 0 });
    expect(row(delivered, "counselor")).toMatchObject({ channel: "push", status: "queued" });
    expect(row(delivered, "guardian").deliveredAt).not.toBeNull();

    const failed = find(reviewQueue, ids.failed);
    expect(row(failed, "guardian")).toMatchObject({ status: "failed", attempts: 3, lastError: "channel rejected: 422" });
    expect(row(failed, "counselor")).toMatchObject({ status: "acknowledged" });
    expect(row(failed, "counselor").acknowledgedAt).not.toBeNull();
  });

  it("never rounds the legacy 'sent' status up into a delivery claim", async () => {
    const { reviewQueue } = await getTrustSafety(db, admin);
    expect(row(find(reviewQueue, ids.legacy), "counselor").status).toBe("queued");
  });

  it("derives notified flags from evidence ALONE — a stored true with no delivered row reports false", async () => {
    const { reviewQueue } = await getTrustSafety(db, admin);
    const delivered = find(reviewQueue, ids.delivered);
    const [stored] = await db.select().from(s.guardrailReviews).where(eq(s.guardrailReviews.id, ids.delivered));
    expect(stored.notifiedCounselor).toBe(true); // the DB still carries the old claim
    expect(delivered.notifiedGuardian).toBe(true); // delivered row = evidence
    expect(delivered.notifiedCounselor).toBe(false); // queued row ≠ contact

    // An acknowledged row is evidence; a merely provider-accepted one is not.
    expect(find(reviewQueue, ids.failed).notifiedCounselor).toBe(true);
    expect(find(reviewQueue, ids.failed).notifiedGuardian).toBe(false);
    expect(find(reviewQueue, ids.overdue).notifiedGuardian).toBe(false);

    const none = find(reviewQueue, ids.none);
    expect(none.notifiedGuardian).toBe(false);
    expect(none.notifiedCounselor).toBe(false);
  });

  it("claims 'no responsible adult' only where the notifier audited that FOR THIS review", async () => {
    const { reviewQueue } = await getTrustSafety(db, admin);
    expect(find(reviewQueue, ids.none)).toMatchObject({ deliveryEvidence: "noRecipients", deliveries: [] });
    expect(find(reviewQueue, ids.delivered).deliveryEvidence).toBe("recorded");
    expect(find(reviewQueue, ids.legacy).deliveryEvidence).toBe("recorded");
  });

  it("says 'unknown', not 'nobody is assigned', when intents exist but are not linked to the case", async () => {
    const { reviewQueue } = await getTrustSafety(db, admin);
    const unlinked = find(reviewQueue, ids.unlinked);
    expect(unlinked.deliveries).toEqual([]);
    expect(unlinked.deliveryEvidence).toBe("unknown");

    // The intent really exists — it just carries review_id = '' and cannot join,
    // which is exactly why zero rows must not be read as "nobody is assigned".
    const orphans = await db
      .select()
      .from(s.safetyNotifications)
      .where(and(eq(s.safetyNotifications.tenantId, T), eq(s.safetyNotifications.reviewId, "")));
    expect(orphans).toHaveLength(1);
    expect(orphans[0].learnerId).toBe("lrn-4");
  });

  it("marks a review overdue only while an intent is unacknowledged past its deadline", async () => {
    const { reviewQueue } = await getTrustSafety(db, admin);
    expect(find(reviewQueue, ids.overdue).overdue).toBe(true);
    // past deadline, but acknowledged — and the second row's deadline is still ahead
    expect(find(reviewQueue, ids.failed).overdue).toBe(false);
    expect(find(reviewQueue, ids.delivered).overdue).toBe(false);
    expect(find(reviewQueue, ids.legacy).overdue).toBe(false); // no deadline recorded
  });

  it("decides overdue per ROW on the server clock, so the browser cannot hide one", async () => {
    const { reviewQueue } = await getTrustSafety(db, admin);
    expect(row(find(reviewQueue, ids.overdue), "guardian").overdue).toBe(true);
    // Past its deadline, but acknowledged — settled, not overdue.
    expect(row(find(reviewQueue, ids.failed), "counselor").overdue).toBe(false);
    expect(row(find(reviewQueue, ids.delivered), "guardian").overdue).toBe(false);
  });

  it("reports a tenant-scoped backlog matching the rows", async () => {
    const { safetyDelivery } = await getTrustSafety(db, admin);
    // queued: the counselor push, the legacy "sent", and the UNLINKED intent —
    // the strip counts every intent in the tenant, which is why it is labelled
    // as district-wide rather than as this queue's totals.
    // No claimed or suppressed intent in this fixture — since D01 §4 each is
    // its own count (d01-safety-delivery-wire.test.ts covers those rows).
    expect(safetyDelivery).toEqual({ queued: 3, claimed: 0, accepted: 1, delivered: 1, failed: 1, suppressed: 0, acknowledged: 1, overdue: 1 });
  });

  it("never lets the notification subject/body/recipient reach the operator", async () => {
    const wire = await getTrustSafety(db, admin);
    const json = JSON.stringify(wire);
    expect(json).not.toContain(SECRET_SUBJECT);
    expect(json).not.toContain(SECRET_BODY);
    expect(json).not.toContain("ppl-guardian");
    for (const r of wire.reviewQueue) {
      for (const d of r.deliveries) {
        // Lifecycle columns plus, since D01 §4, the responsible adult's display
        // name (people.name — never the learner), the scheduled retry time,
        // the authority reason code of a suppressed row, the hold reason of a
        // queued row the drainer deferred, the generic hold code of a queued
        // row the drainer bounced without charging an attempt, and the server's lease-expired
        // verdict on a claimed row (never the lease owner). Nothing else.
        expect(Object.keys(d).sort()).toEqual(
          [
            "acknowledgedAt",
            "attempts",
            "channel",
            "deferredReason",
            "deliveredAt",
            "escalationDueAt",
            "holdReason",
            "lastError",
            "leaseExpired",
            "nextAttemptAt",
            "overdue",
            "recipientName",
            "recipientRole",
            "status",
            "suppressedReason",
          ],
        );
      }
    }
  });
});

describe("resolveReview('escalate') — raises the signal, claims no contact", () => {
  it("leaves notifiedCounselor false and publishes SAFETY_CRISIS_DETECTED with the review id", async () => {
    expect(await resolveReview(db, admin, ids.none, "escalate")).toEqual({ resolved: true });

    const [stored] = await db.select().from(s.guardrailReviews).where(eq(s.guardrailReviews.id, ids.none));
    expect(stored.notifiedCounselor).toBe(false); // the click is not evidence
    expect(stored.status).toBe("open");

    const events = await db.select().from(s.eventLog).where(eq(s.eventLog.type, "safety.crisis.detected"));
    expect(events).toHaveLength(1);
    expect((events[0].payload as { reviewId?: string }).reviewId).toBe(ids.none);

    const audits = await db
      .select()
      .from(s.auditEvents)
      .where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, "escalate_review")));
    expect(audits).toHaveLength(1);

    // And the queue still reports nobody notified, because nothing was delivered.
    const { reviewQueue } = await getTrustSafety(db, admin);
    expect(find(reviewQueue, ids.none)).toMatchObject({ notifiedCounselor: false, deliveryEvidence: "noRecipients" });
  });
});

describe("chat safety route — the reply promises only what has happened", () => {
  it("opens the crisis review with both notified flags false and stamps the review id on the event", async () => {
    const learner: Actor = { id: "lrn-1", role: "learner", tenantId: T };
    const d = await takeTurn(db, learner, "lrn-1", { subject: "math", signal: "unsure", context: { message: "I feel so alone" } });
    expect(d.action).toBe("safety_route");

    const opened = await db
      .select()
      .from(s.guardrailReviews)
      .where(and(eq(s.guardrailReviews.tenantId, T), eq(s.guardrailReviews.note, "Safety language in learner chat — deterministic safe line served")));
    expect(opened).toHaveLength(1);
    expect(opened[0].notifiedGuardian).toBe(false);
    expect(opened[0].notifiedCounselor).toBe(false);

    // The notifier needs the review id to stamp its intents — that id is the
    // key the operator queue joins the delivery evidence on.
    const events = await db.select().from(s.eventLog).where(eq(s.eventLog.type, "safety.crisis.detected"));
    expect((events[0].payload as { reviewId?: string }).reviewId).toBe(opened[0].id);
  });

  it("serves the safe line without claiming an adult was told, is being told, is present, or is monitoring", async () => {
    const learner: Actor = { id: "lrn-1", role: "learner", tenantId: T };
    const distress = await takeTurn(db, learner, "lrn-1", { subject: "math", signal: "unsure", context: { message: "I feel so alone" } });
    const expectedDistress = screenLearnerMessage("I feel so alone");
    expect(distress.utterance).toBe(expectedDistress.route === "safety_route" ? expectedDistress.reply : "");
    expect(distress.utterance).not.toMatch(/has been told|is being told|been notified|is present|is here with you|monitoring|watching over/i);
    expect(distress.utterance).toMatch(/calm break/i);

    const suicide = await takeTurn(db, learner, "lrn-1", { subject: "math", signal: "unsure", context: { message: "I want to disappear" } });
    const expectedSuicide = screenLearnerMessage("I want to disappear");
    expect(suicide.utterance).toBe(expectedSuicide.route === "safety_route" ? expectedSuicide.reply : "");
    expect(suicide.utterance).not.toMatch(/has been told|is being told|been notified|is present|is here with you|monitoring|watching over/i);

    const events = await db.select().from(s.eventLog).where(eq(s.eventLog.type, "safety.crisis.detected"));
    expect(events.map((e) => (e.payload as { safetyCategory?: string }).safetyCategory)).toContain("suicide");
  });
});
