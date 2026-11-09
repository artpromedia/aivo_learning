/**
 * D01 §4 — the operator wire (GET /api/trust → getTrustSafety) carries every
 * safety_notifications state the queue renders, as itself, from real rows on
 * PGlite: `claimed` (lease held) and `suppressed` (cancelled before send,
 * with its authority reason code) are no longer folded into queued/failed;
 * each row names the responsible adult from the tenant's own people row and
 * carries next_attempt_at; the crisis text still never crosses. Verify-2: a
 * `claimed` row with NO lease deadline is `leaseExpired` (the drainer's own
 * abandonment rule, F-3), and a queued row the drainer DEFERRED carries its
 * hold reason as `deferredReason` (F-2) instead of a string the UI parses.
 */
import { describe, it, expect, beforeEach } from "vitest";
import { createTestDb, type Db } from "../db/client";
import * as s from "../db/schema";
import type { Actor } from "../core/rbac";
import { getTrustSafety } from "../services/trust/service";
import { SAFETY_AUTHORITY_DEFERRED_PREFIX, SAFETY_NO_CHANNEL_ERROR, SAFETY_REQUEUED_ERROR } from "../services/safety/delivery";
import { TrustSafetyDataSchema } from "@/lib/contracts/schemas";
import type { SafetyDelivery } from "@/lib/contracts/types";

const T = "tenant-d01-safety";
const admin: Actor = { id: "ppl-ops", role: "district_admin", tenantId: T };
const MINUTE = 60_000;
const SECRET_SUBJECT = "Safety check-in needed for Ada Nwosu";
const SECRET_BODY = "A safety review is open for a learner in your care.";
const SECRET_REASON = "crisis language detected";

let db: Db;
let reviewId: string;

beforeEach(async () => {
  db = await createTestDb();
  const now = Date.now();
  await db.insert(s.tenants).values({ id: T, name: "D01 District", type: "district" });
  await db.insert(s.learners).values([{ id: "lrn-1", tenantId: T, firstName: "Ada", lastName: "Nwosu", guardianIds: ["ppl-g1"] }]);
  await db.insert(s.people).values([
    { id: "ppl-g1", tenantId: T, name: "Grace Nwosu", email: "grace@example.com", role: "parent" },
    { id: "ppl-c1", tenantId: T, name: "Counselor Cole", email: "cole@school.example", role: "therapist" },
    { id: "ppl-c2", tenantId: T, name: "Former Counselor", email: "former@school.example", role: "therapist" },
  ]);
  const [rv] = await db
    .insert(s.guardrailReviews)
    .values({ tenantId: T, learnerId: "lrn-1", kind: "crisis", status: "open", note: "Crisis language detected" })
    .returning();
  reviewId = rv.id;
  const intent = (recipientId: string, role: string, channel: string, status: string, extra: Partial<typeof s.safetyNotifications.$inferInsert> = {}) => ({
    tenantId: T,
    reviewId,
    learnerId: "lrn-1",
    recipientId,
    recipientRole: role,
    channel,
    status,
    subject: SECRET_SUBJECT,
    body: SECRET_BODY,
    reason: SECRET_REASON,
    dedupeKey: `${T}:lrn-1:review:${reviewId}:${recipientId}:${channel}`,
    escalationDueAt: new Date(now + 20 * MINUTE),
    ...extra,
  });
  await db.insert(s.safetyNotifications).values([
    // Claimed: a worker holds the lease and is talking to the provider.
    intent("ppl-c1", "counselor", "push", "claimed", {
      attempts: 1,
      leaseOwner: "worker-a",
      leaseExpiresAt: new Date(now + MINUTE),
      lastError: "channel timeout",
    }),
    // Queued retry: attempt 1 failed transiently, next attempt scheduled.
    intent("ppl-g1", "guardian", "email", "queued", { attempts: 1, nextAttemptAt: new Date(now + 5 * MINUTE), lastError: "channel timeout" }),
    // Suppressed: cancelled before send after the adult lost access — past its
    // deadline, which must NOT make it overdue.
    intent("ppl-c2", "counselor", "email", "suppressed", {
      suppressedAt: new Date(now - MINUTE),
      suppressedReason: "assignment_revoked",
      lastError: "suppressed: assignment_revoked",
      escalationDueAt: new Date(now - 30 * MINUTE),
    }),
    // A recipient whose person row is gone: named by role only.
    intent("ppl-ghost", "guardian", "sms", "failed", { attempts: 3, lastError: "carrier rejected" }),
    // Claimed, but the lease lapsed: the worker died mid-send and the recovery
    // pass has not taken it over yet — an abandoned send, not "being sent now".
    intent("ppl-c1", "counselor", "sms", "claimed", {
      attempts: 0,
      leaseOwner: "worker-dead",
      leaseExpiresAt: new Date(now - 2 * MINUTE),
    }),
    // Claimed with NO lease deadline (the 0064 rollback → roll-forward shape):
    // claimAbandonedSafetyNotification takes it over as abandoned, so the wire
    // must not call it "being sent now" (verify-2 F-3).
    intent("ppl-c1", "counselor", "email", "claimed", { attempts: 1, leaseOwner: "", leaseExpiresAt: null }),
    // Deferred: the send gate could not read the canonical guardian roster, so
    // deferClaimedRow put the row back to queued, budget uncharged, with a
    // backoff and the prefixed lastError (verify-2 F-2).
    intent("ppl-g1", "guardian", "push", "queued", {
      attempts: 0,
      nextAttemptAt: new Date(now + MINUTE),
      lastError: `${SAFETY_AUTHORITY_DEFERRED_PREFIX}canonical_unavailable`,
    }),
    // Claimed again after a deferral: the drainer is deciding it afresh — the
    // stale prefix on lastError is not a hold any more.
    intent("ppl-g1", "guardian", "sms", "claimed", {
      attempts: 0,
      leaseOwner: "worker-b",
      leaseExpiresAt: new Date(now + MINUTE),
      lastError: `${SAFETY_AUTHORITY_DEFERRED_PREFIX}canonical_unavailable`,
    }),
    // Bounced, no channel configured (finalizeNonAccepted `no_channel`): back
    // to queued, attempts uncharged, the drainer's own text, backoff (verify-3 F-1).
    intent("ppl-c2", "counselor", "push", "queued", { attempts: 0, nextAttemptAt: new Date(now + MINUTE), lastError: SAFETY_NO_CHANNEL_ERROR }),
    // Released by the intra-pass loop guard (releaseReclaimedRow): same shape, its own text.
    intent("ppl-c2", "counselor", "sms", "queued", { attempts: 0, nextAttemptAt: new Date(now + MINUTE), lastError: SAFETY_REQUEUED_ERROR }),
    // Bounced with a text the wire does not recognise (a channel adapter's
    // own no-channel wording): never attempted, retry scheduled → unknown hold.
    intent("ppl-ghost", "guardian", "email", "queued", { attempts: 0, nextAttemptAt: new Date(now + MINUTE), lastError: "no channel" }),
    // Claimed again with the no-channel text still on it: being decided afresh, not held.
    intent("ppl-ghost", "guardian", "push", "claimed", { attempts: 0, leaseOwner: "worker-c", leaseExpiresAt: new Date(now + MINUTE), lastError: SAFETY_NO_CHANNEL_ERROR }),
  ]);
});

// A batch insert shares one created_at, so rows of the same adult are picked by channel, never by position.
const byRecipient = (rows: SafetyDelivery[], name: string, channel: string) => rows.find((d) => d.recipientName === name && d.channel === channel)!;

describe("getTrustSafety — D01 §4 delivery states cross the wire as themselves", () => {
  it("carries claimed, queued-retrying, suppressed(+reason) and failed rows with the responsible adult's name", async () => {
    const out = await getTrustSafety(db, admin);
    expect(() => TrustSafetyDataSchema.parse(out)).not.toThrow();
    const rv = out.reviewQueue.find((r) => r.id === reviewId)!;
    expect(rv.deliveries).toHaveLength(12);

    const claimed = rv.deliveries.find((d) => d.recipientName === "Counselor Cole" && d.channel === "push")!;
    expect(claimed).toMatchObject({ recipientRole: "counselor", channel: "push", status: "claimed", attempts: 1, suppressedReason: "", overdue: false, leaseExpired: false });

    const retrying = rv.deliveries.find((d) => d.recipientName === "Grace Nwosu" && d.channel === "email")!;
    expect(retrying).toMatchObject({ recipientRole: "guardian", status: "queued", attempts: 1, leaseExpired: false, deferredReason: "" });
    expect(retrying.nextAttemptAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);

    const suppressed = byRecipient(rv.deliveries, "Former Counselor", "email");
    expect(suppressed).toMatchObject({ status: "suppressed", suppressedReason: "assignment_revoked", overdue: false, leaseExpired: false });

    const ghost = rv.deliveries.find((d) => d.channel === "sms" && d.recipientName === "")!;
    expect(ghost).toMatchObject({ status: "failed", recipientName: "", attempts: 3, leaseExpired: false, holdReason: "" });

    // Server-clock verdict on lease_expires_at: the abandoned claimed rows carry it —
    // the lapsed lease AND the NULL-deadline lease (verify-2 F-3), nothing else.
    const stalled = rv.deliveries.find((d) => d.recipientName === "Counselor Cole" && d.channel === "sms")!;
    expect(stalled).toMatchObject({ status: "claimed", attempts: 0, leaseExpired: true, overdue: false });
    const noDeadline = rv.deliveries.find((d) => d.recipientName === "Counselor Cole" && d.channel === "email")!;
    expect(noDeadline).toMatchObject({ status: "claimed", attempts: 1, leaseExpired: true, overdue: false });
    expect(rv.deliveries.filter((d) => d.leaseExpired)).toHaveLength(2);
    // Every non-held row carries an empty deferredReason.
    expect(rv.deliveries.filter((d) => d.deferredReason !== "")).toHaveLength(1);
  });

  it("puts a bounced-without-charge queued row on the wire as a hold code (no_channel / requeued / unknown), only while queued (verify-3 F-1)", async () => {
    const out = await getTrustSafety(db, admin);
    expect(() => TrustSafetyDataSchema.parse(out)).not.toThrow();
    const rv = out.reviewQueue.find((r) => r.id === reviewId)!;
    const noChannel = rv.deliveries.find((d) => d.recipientName === "Former Counselor" && d.channel === "push")!;
    expect(noChannel).toMatchObject({ status: "queued", attempts: 0, holdReason: "no_channel", deferredReason: "", suppressedReason: "", overdue: false });
    expect(noChannel.nextAttemptAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    // The text the wire maps is the one the default channel returns (single source).
    expect(noChannel.lastError).toBe(SAFETY_NO_CHANNEL_ERROR);
    const requeued = rv.deliveries.find((d) => d.recipientName === "Former Counselor" && d.channel === "sms")!;
    expect(requeued).toMatchObject({ status: "queued", attempts: 0, holdReason: "requeued", deferredReason: "" });
    const unknown = rv.deliveries.find((d) => d.recipientName === "" && d.channel === "email")!;
    expect(unknown).toMatchObject({ status: "queued", attempts: 0, holdReason: "unknown", lastError: "no channel" });
    // Claimed again: the drainer is deciding it afresh — no hold, whatever lastError still says.
    const reclaimed = rv.deliveries.find((d) => d.recipientName === "" && d.channel === "push")!;
    expect(reclaimed).toMatchObject({ status: "claimed", holdReason: "", leaseExpired: false });
    // The authority hold carries the same code on both fields; the ordinary
    // retry (attempts > 0, transient error) is not a hold.
    const held = rv.deliveries.find((d) => d.recipientName === "Grace Nwosu" && d.channel === "push")!;
    expect(held).toMatchObject({ holdReason: "canonical_unavailable", deferredReason: "canonical_unavailable" });
    const retrying = rv.deliveries.find((d) => d.recipientName === "Grace Nwosu" && d.channel === "email")!;
    expect(retrying).toMatchObject({ status: "queued", attempts: 1, holdReason: "" });
    expect(rv.deliveries.filter((d) => d.holdReason !== "")).toHaveLength(4);
  });

  it("puts a deferred (held) guardian send on the wire as a server fact: deferredReason = the authority reason code, only while queued", async () => {
    const out = await getTrustSafety(db, admin);
    const rv = out.reviewQueue.find((r) => r.id === reviewId)!;
    const held = rv.deliveries.find((d) => d.recipientName === "Grace Nwosu" && d.channel === "push")!;
    expect(held).toMatchObject({ status: "queued", attempts: 0, deferredReason: "canonical_unavailable", suppressedReason: "", leaseExpired: false, overdue: false });
    expect(held.nextAttemptAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    // The prefix the wire strips is the one deferClaimedRow writes (single source).
    expect(held.lastError.startsWith(SAFETY_AUTHORITY_DEFERRED_PREFIX)).toBe(true);
    // Re-claimed after the deferral: the drainer is deciding it afresh, so no hold is claimed.
    const reclaimed = rv.deliveries.find((d) => d.recipientName === "Grace Nwosu" && d.channel === "sms")!;
    expect(reclaimed).toMatchObject({ status: "claimed", deferredReason: "", leaseExpired: false });
  });

  it("counts claimed and suppressed intents as themselves in the tenant backlog, never as queued or failed", async () => {
    const { safetyDelivery } = await getTrustSafety(db, admin);
    expect(safetyDelivery).toEqual({ queued: 5, claimed: 5, accepted: 0, delivered: 0, failed: 1, suppressed: 1, acknowledged: 0, overdue: 0 });
  });

  it("keeps the review's overdue verdict and 'notified' evidence unchanged by the new states", async () => {
    const { reviewQueue } = await getTrustSafety(db, admin);
    const rv = reviewQueue.find((r) => r.id === reviewId)!;
    // The only past-deadline row is suppressed (never sent): no escalation duty.
    expect(rv.overdue).toBe(false);
    // Claimed/queued/suppressed/failed are not contact: nobody is "notified".
    expect(rv.notifiedGuardian).toBe(false);
    expect(rv.notifiedCounselor).toBe(false);
    expect(rv.deliveryEvidence).toBe("recorded");
  });

  it("still never carries the notification's subject, body or reason, nor the lease owner", async () => {
    const out = await getTrustSafety(db, admin);
    const json = JSON.stringify(out.reviewQueue);
    expect(json).not.toContain(SECRET_SUBJECT);
    expect(json).not.toContain(SECRET_BODY);
    expect(json).not.toContain(SECRET_REASON);
    expect(json).not.toContain("worker-a");
    expect(json).not.toContain("worker-dead");
    expect(json).not.toContain("worker-b");
    expect(json).not.toContain("worker-c");
    expect(json).not.toContain("grace@example.com");
  });
});
