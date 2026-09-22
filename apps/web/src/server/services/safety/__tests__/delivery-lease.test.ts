/**
 * C09 — safety delivery is claimed before I/O, monotonic, bounded and truthful.
 *
 * In-memory PGlite (createTestDb applies every migration, incl. 0064). One
 * connection, so the *cross-process* claim race is proven in
 * delivery-concurrency.pg.test.ts on a real Postgres; here the async
 * interleaving on one connection proves the conditional transitions:
 *   - the claim stamps a lease and a STABLE provider idempotency key
 *   - a provider 2xx with no verifiable message id is never "accepted"
 *   - a hung channel costs one timeout and does not starve the other rows
 *   - acknowledging during an in-flight send stays acknowledged
 *   - a stale worker's late failure cannot regress another worker's acceptance
 *   - a worker dying between provider acceptance and the DB commit is
 *     resolved by reconciliation (lookup) or by an idempotent re-send
 *   - an intent whose adult lost authority is suppressed, audited, and the
 *     current responsible adult receives exactly one replacement notice
 */
import { describe, it, expect, beforeEach, vi } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../../../db/client";
import * as s from "../../../db/schema";
import { DEFAULT_TENANT_ID as T } from "../../../core/rbac";
import { notifyCrisis } from "../notify";
import {
  MAX_SAFETY_ATTEMPTS,
  acknowledgeSafetyNotificationsForRecipient,
  claimDueSafetyNotification,
  deliverDueSafetyNotifications,
  isVerifiableReceipt,
  markSafetyDelivered,
  safetyDeliveryBacklog,
  type SafetyChannelAdapter,
  type SafetyChannelMessage,
  type ChannelOutcome,
} from "../delivery";

const LEARNER = "liam";
const GUARDIAN = "guardian-1";
const COUNSELOR = "counselor-1";

let db: Db;
let profileId: string;

beforeEach(async () => {
  db = await createTestDb();
  await db.insert(s.learners).values({ id: LEARNER, tenantId: T, firstName: "Liam", lastName: "Hill", guardianIds: [GUARDIAN] });
  await db.insert(s.people).values([
    { id: GUARDIAN, tenantId: T, name: "Gaby Guardian", role: "guardian", email: "gaby@test.local" },
    { id: COUNSELOR, tenantId: T, name: "Casey Counselor", role: "therapist", email: "casey@test.local" },
    { id: "guardian-2", tenantId: T, name: "Greg Guardian", role: "guardian", email: "greg@test.local" },
  ]);
  const [profile] = await db
    .insert(s.iepProfiles)
    .values({ tenantId: T, learnerId: LEARNER, status: "active", lifecycleState: "active", reviewDate: new Date() })
    .returning();
  profileId = profile.id;
  await db.insert(s.iepServices).values({ tenantId: T, profileId, name: "Counseling", providerId: COUNSELOR, providerName: "Casey Counselor" });
});

const rowsFor = (reviewId: string) =>
  db.select().from(s.safetyNotifications).where(and(eq(s.safetyNotifications.tenantId, T), eq(s.safetyNotifications.reviewId, reviewId)));
const audits = (action: string) =>
  db.select().from(s.auditEvents).where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, action)));

/** A provider that honours idempotency keys: one message id per key, however many sends. */
function idempotentProvider() {
  const calls: SafetyChannelMessage[] = [];
  const byKey = new Map<string, string>();
  const adapter: SafetyChannelAdapter = {
    send: async (msg) => {
      calls.push(msg);
      const id = byKey.get(msg.idempotencyKey) ?? `pm-${byKey.size + 1}`;
      byKey.set(msg.idempotencyKey, id);
      return { outcome: "accepted", providerMessageId: id };
    },
  };
  return { adapter, calls, byKey };
}

describe("claim + idempotency key", () => {
  it("claims one due row atomically: lease stamped, version bumped, key sn:<id>:1 fixed before any I/O", async () => {
    await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: "x", reviewId: "rev-claim", eventKey: "e" });
    const now = new Date();
    const claimed = await claimDueSafetyNotification(db, { workerId: "w-a", now, leaseMs: 30_000 });
    expect(claimed).not.toBeNull();
    expect(claimed!.status).toBe("claimed");
    expect(claimed!.leaseOwner).toBe("w-a");
    expect(claimed!.leaseExpiresAt!.getTime()).toBe(now.getTime() + 30_000);
    expect(claimed!.version).toBe(1);
    expect(claimed!.providerIdempotencyKey).toBe(`sn:${claimed!.id}:1`);
    // The other row is still free; the claimed one is not offered twice.
    const second = await claimDueSafetyNotification(db, { workerId: "w-b", now, leaseMs: 30_000 });
    expect(second!.id).not.toBe(claimed!.id);
    expect(await claimDueSafetyNotification(db, { workerId: "w-c", now, leaseMs: 30_000 })).toBeNull();
  });

  it("keeps the same idempotency key across transient retries and hands the provider an opaque key (no learner/recipient ids)", async () => {
    await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: "x", reviewId: "rev-key", eventKey: "e" });
    const keys: string[] = [];
    let fail = true;
    const channel = async (msg: SafetyChannelMessage): Promise<ChannelOutcome> => {
      keys.push(msg.idempotencyKey);
      return fail ? { outcome: "transient", error: "503" } : { outcome: "accepted", providerMessageId: `pm-${msg.idempotencyKey}` };
    };
    await deliverDueSafetyNotifications(db, { channel, now: new Date() });
    fail = false;
    await deliverDueSafetyNotifications(db, { channel, now: new Date(Date.now() + 60 * 60_000) });
    const rows = await rowsFor("rev-key");
    for (const r of rows) {
      const mine = keys.filter((k) => k === r.providerIdempotencyKey);
      expect(mine).toHaveLength(2); // first (transient) and second (accepted) send used the same key
      expect(r.providerIdempotencyKey).toBe(`sn:${r.id}:1`);
      expect(r.providerIdempotencyKey).not.toContain(LEARNER);
      expect(r.providerIdempotencyKey).not.toContain(r.recipientId);
      expect(r.status).toBe("accepted");
    }
  });

  it("an operator re-queue of a failed row is a NEW logical send: epoch 2, fresh key, version bumped", async () => {
    await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: "x", reviewId: "rev-epoch", eventKey: "e" });
    await deliverDueSafetyNotifications(db, { channel: async () => ({ outcome: "permanent", error: "422" }) });
    const failed = await rowsFor("rev-epoch");
    expect(failed.every((r) => r.status === "failed")).toBe(true);
    const requeued = await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: "x", reviewId: "rev-epoch", eventKey: "e" });
    expect(requeued).toHaveLength(2);
    for (const r of requeued) {
      expect(r.status).toBe("queued");
      expect(r.sendEpoch).toBe(2);
      expect(r.providerIdempotencyKey).toBe("");
      expect(r.version).toBeGreaterThan(failed.find((f) => f.id === r.id)!.version);
    }
    const { adapter, calls } = idempotentProvider();
    await deliverDueSafetyNotifications(db, { channel: adapter });
    expect(calls.map((c) => c.idempotencyKey).sort()).toEqual(requeued.map((r) => `sn:${r.id}:2`).sort());
  });
});

describe("receipt validation", () => {
  it("isVerifiableReceipt rejects empty ids and an echo of our own key", () => {
    expect(isVerifiableReceipt("pm-1", "sn:x:1")).toBe(true);
    expect(isVerifiableReceipt("", "sn:x:1")).toBe(false);
    expect(isVerifiableReceipt("   ", "sn:x:1")).toBe(false);
    expect(isVerifiableReceipt("sn:x:1", "sn:x:1")).toBe(false);
    expect(isVerifiableReceipt(undefined, "sn:x:1")).toBe(false);
    expect(isVerifiableReceipt(42, "sn:x:1")).toBe(false);
  });

  it("a provider 2xx with no verifiable message identity is never described as accepted", async () => {
    await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: "x", reviewId: "rev-unverified", eventKey: "e" });
    const echo = async (msg: SafetyChannelMessage): Promise<ChannelOutcome> => ({ outcome: "accepted", providerMessageId: msg.idempotencyKey });
    const res = await deliverDueSafetyNotifications(db, { channel: echo });
    expect(res.accepted).toBe(0);
    expect(res.unverified).toBe(2);
    const rows = await rowsFor("rev-unverified");
    for (const r of rows) {
      expect(r.status).toBe("queued");
      expect(r.providerMessageId).toBe("");
      expect(r.attempts).toBe(1);
      expect(r.lastError).toContain("verifiable");
      expect(r.leaseOwner).toBe("");
    }
    expect(await audits("safety_notification_accepted")).toHaveLength(0);
  });
});

describe("bounded I/O", () => {
  it("a hung channel costs one bounded timeout and does not starve the other due rows", async () => {
    await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: "x", reviewId: "rev-hang", eventKey: "e" });
    let aborted = false;
    const channel = async (msg: SafetyChannelMessage): Promise<ChannelOutcome> => {
      if (msg.toContact === "gaby@test.local") {
        return new Promise((resolve) => {
          msg.signal?.addEventListener("abort", () => {
            aborted = true;
            resolve({ outcome: "transient", error: "aborted late" });
          });
        });
      }
      return { outcome: "accepted", providerMessageId: `pm-${msg.idempotencyKey}` };
    };
    const started = Date.now();
    const res = await deliverDueSafetyNotifications(db, { channel, requestTimeoutMs: 300, concurrency: 2 });
    expect(Date.now() - started).toBeLessThan(5_000);
    expect(res.accepted).toBe(1);
    expect(res.requeued).toBe(1);
    expect(aborted).toBe(true);
    const rows = await rowsFor("rev-hang");
    const guardian = rows.find((r) => r.recipientId === GUARDIAN)!;
    const counselor = rows.find((r) => r.recipientId === COUNSELOR)!;
    expect(counselor.status).toBe("accepted");
    expect(guardian.status).toBe("queued");
    expect(guardian.lastError).toMatch(/timeout after 300ms/);
    expect(guardian.leaseOwner).toBe("");
    expect(guardian.leaseExpiresAt).toBeNull();
  });
});

describe("monotonic state", () => {
  it("an acknowledgement during an in-flight send remains acknowledged; the provider facts are still recorded", async () => {
    await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: "x", reviewId: "rev-ack", eventKey: "e" });
    let release: () => void = () => undefined;
    const gate = new Promise<void>((r) => (release = r));
    let inFlight: (() => void) | null = null;
    const reached = new Promise<void>((r) => (inFlight = r));
    const channel = async (msg: SafetyChannelMessage): Promise<ChannelOutcome> => {
      inFlight?.();
      await gate;
      return { outcome: "accepted", providerMessageId: `pm-${msg.idempotencyKey}` };
    };
    const pass = deliverDueSafetyNotifications(db, { channel, concurrency: 1, limit: 1 });
    await reached; // the worker holds the lease and is talking to the provider
    const claimed = (await rowsFor("rev-ack")).find((r) => r.status === "claimed")!;
    const own = await acknowledgeSafetyNotificationsForRecipient(db, { tenantId: T, reviewId: "rev-ack", recipientId: claimed.recipientId });
    expect(own.find((r) => r.id === claimed.id)!.status).toBe("acknowledged");
    release();
    const res = await pass;
    expect(res.accepted).toBe(1);
    expect(res.stale).toBe(0);
    const [after] = await db.select().from(s.safetyNotifications).where(eq(s.safetyNotifications.id, claimed.id));
    expect(after.status).toBe("acknowledged"); // never regressed to accepted
    expect(after.acknowledgedAt).not.toBeNull();
    expect(after.providerMessageId).toBe(`pm-${claimed.providerIdempotencyKey}`);
    expect(after.sentAt).not.toBeNull();
    expect(after.leaseOwner).toBe("");
    const accepted = await audits("safety_notification_accepted");
    expect(accepted).toHaveLength(1);
    expect(accepted[0].details).toMatchObject({ notificationId: claimed.id, statePreserved: true });
  });

  it("a stale worker whose lease was taken over cannot regress the taker's acceptance with its late failure", async () => {
    await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: "x", reviewId: "rev-stale", eventKey: "e" });
    const t0 = new Date();
    let releaseA: () => void = () => undefined;
    const gateA = new Promise<void>((r) => (releaseA = r));
    let aInFlight: (() => void) | null = null;
    const aReached = new Promise<void>((r) => (aInFlight = r));
    const slowFailing = async (): Promise<ChannelOutcome> => {
      aInFlight?.();
      await gateA;
      return { outcome: "permanent", error: "late 4xx from a dead worker" };
    };
    // Worker A claims with a 6s lease (timeout 5s) and hangs in the provider call.
    const passA = deliverDueSafetyNotifications(db, { channel: slowFailing, workerId: "w-a", now: t0, requestTimeoutMs: 5_000, leaseMs: 6_000, concurrency: 1, limit: 1 });
    await aReached;
    const claimedByA = (await rowsFor("rev-stale")).find((r) => r.leaseOwner === "w-a")!;

    // Worker B runs after the lease expired: takes the row over and gets it accepted.
    const { adapter, calls } = idempotentProvider();
    const resB = await deliverDueSafetyNotifications(db, { channel: adapter, workerId: "w-b", now: new Date(t0.getTime() + 7_000), limit: 1 });
    expect(resB.recovered).toBe(1);
    expect(resB.accepted).toBe(1);
    expect(calls).toHaveLength(1);
    expect(calls[0].idempotencyKey).toBe(claimedByA.providerIdempotencyKey); // same logical send

    // A's late failure arrives now.
    releaseA();
    const resA = await passA;
    expect(resA.failed).toBe(0);
    expect(resA.stale).toBe(1);
    const [after] = await db.select().from(s.safetyNotifications).where(eq(s.safetyNotifications.id, claimedByA.id));
    expect(after.status).toBe("accepted");
    expect(after.providerMessageId).toBe("pm-1");
    expect(after.leaseOwner).toBe("");
    expect(after.lastError).toBe("");
    expect(await audits("safety_notification_failed")).toHaveLength(0);
  });

  it("delivery callback and acknowledgement are facts: delivered_at lands on an acknowledged row without changing its status", async () => {
    await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: "x", reviewId: "rev-facts", eventKey: "e" });
    const { adapter } = idempotentProvider();
    await deliverDueSafetyNotifications(db, { channel: adapter });
    const [row] = (await rowsFor("rev-facts")).filter((r) => r.recipientId === GUARDIAN);
    await acknowledgeSafetyNotificationsForRecipient(db, { tenantId: T, reviewId: "rev-facts", recipientId: GUARDIAN });
    await markSafetyDelivered(db, T, row.providerMessageId);
    const [after] = await db.select().from(s.safetyNotifications).where(eq(s.safetyNotifications.id, row.id));
    expect(after.status).toBe("acknowledged");
    expect(after.deliveredAt).not.toBeNull();
    const [counselor] = (await rowsFor("rev-facts")).filter((r) => r.recipientId === COUNSELOR);
    await markSafetyDelivered(db, T, counselor.providerMessageId);
    const [c] = await db.select().from(s.safetyNotifications).where(eq(s.safetyNotifications.id, counselor.id));
    expect(c.status).toBe("delivered");
  });
});

describe("reconciliation after a kill between provider acceptance and the DB commit", () => {
  it("leaves the row claimed (unrecorded), then the next pass resolves it through the provider lookup with NO second send", async () => {
    await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: "x", reviewId: "rev-kill", eventKey: "e" });
    const { adapter, calls, byKey } = idempotentProvider();
    const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const t0 = new Date();
    const first = await deliverDueSafetyNotifications(db, {
      channel: adapter,
      workerId: "w-dead",
      now: t0,
      limit: 1,
      concurrency: 1,
      faults: { beforeAcceptWrite: async () => { throw new Error("process killed after provider acceptance"); } },
    });
    expect(first.unrecorded).toBe(1);
    expect(first.accepted).toBe(0);
    expect(calls).toHaveLength(1);
    expect(errors).toHaveBeenCalled();
    expect(String(errors.mock.calls[0][0])).toContain(calls[0].idempotencyKey); // the operator can reconcile by key
    const stuck = (await rowsFor("rev-kill")).find((r) => r.leaseOwner === "w-dead")!;
    expect(stuck.status).toBe("claimed");
    expect(stuck.providerMessageId).toBe("");

    // Not yet due for takeover: the lease is live.
    const early = await deliverDueSafetyNotifications(db, { channel: adapter, workerId: "w-next", now: new Date(t0.getTime() + 1_000), limit: 5 });
    expect(early.recovered).toBe(0);

    // Lease expired: the taker asks the provider first and records the fact, no re-send.
    const withLookup: SafetyChannelAdapter = {
      send: adapter.send,
      lookup: async (key) => (byKey.has(key) ? { found: true, providerMessageId: byKey.get(key)! } : { found: false }),
    };
    const later = await deliverDueSafetyNotifications(db, { channel: withLookup, workerId: "w-next", now: new Date(t0.getTime() + 60 * 60_000), limit: 5 });
    expect(later.recovered).toBe(1);
    expect(later.reconciled).toBe(1);
    expect(later.accepted).toBeGreaterThanOrEqual(1);
    expect(calls.filter((c) => c.idempotencyKey === stuck.providerIdempotencyKey)).toHaveLength(1); // still one provider call for it
    const [after] = await db.select().from(s.safetyNotifications).where(eq(s.safetyNotifications.id, stuck.id));
    expect(after.status).toBe("accepted");
    expect(after.providerMessageId).toBe(byKey.get(stuck.providerIdempotencyKey));
    expect(after.leaseOwner).toBe("");
    const reconciled = await audits("safety_notification_reconciled");
    expect(reconciled).toHaveLength(1);
    expect(reconciled[0].details).toMatchObject({ notificationId: stuck.id, idempotencyKey: stuck.providerIdempotencyKey });
    errors.mockRestore();
  });

  it("without a provider lookup the takeover re-sends under the SAME idempotency key, which the provider de-duplicates", async () => {
    await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: "x", reviewId: "rev-kill2", eventKey: "e" });
    const { adapter, calls, byKey } = idempotentProvider();
    const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const t0 = new Date();
    await deliverDueSafetyNotifications(db, {
      channel: adapter, workerId: "w-dead", now: t0, limit: 1, concurrency: 1,
      faults: { beforeAcceptWrite: async () => { throw new Error("killed"); } },
    });
    const stuck = (await rowsFor("rev-kill2")).find((r) => r.leaseOwner === "w-dead")!;
    const later = await deliverDueSafetyNotifications(db, { channel: adapter, workerId: "w-next", now: new Date(t0.getTime() + 60 * 60_000), limit: 5 });
    expect(later.recovered).toBe(1);
    expect(later.reconciled).toBe(0);
    const forRow = calls.filter((c) => c.idempotencyKey === stuck.providerIdempotencyKey);
    expect(forRow).toHaveLength(2); // two calls, ONE key → one message at the provider
    expect(byKey.size).toBe(2); // one message per row for the two recipients, not three
    const [after] = await db.select().from(s.safetyNotifications).where(eq(s.safetyNotifications.id, stuck.id));
    expect(after.status).toBe("accepted");
    expect(after.attempts).toBe(1); // the abandoned attempt counted
    errors.mockRestore();
  });

  it("a row abandoned past the attempt budget ends failed, honestly, instead of looping forever", async () => {
    await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: "x", reviewId: "rev-loop", eventKey: "e" });
    const [row] = await rowsFor("rev-loop");
    await db
      .update(s.safetyNotifications)
      .set({ status: "claimed", leaseOwner: "w-gone", leaseExpiresAt: new Date(Date.now() - 60_000), attempts: MAX_SAFETY_ATTEMPTS - 1, providerIdempotencyKey: `sn:${row.id}:1` })
      .where(eq(s.safetyNotifications.id, row.id));
    const { adapter, calls } = idempotentProvider();
    const res = await deliverDueSafetyNotifications(db, { channel: adapter, workerId: "w-next", limit: 5 });
    expect(res.failed).toBeGreaterThanOrEqual(1);
    expect(calls.find((c) => c.idempotencyKey === `sn:${row.id}:1`)).toBeUndefined();
    const [after] = await db.select().from(s.safetyNotifications).where(eq(s.safetyNotifications.id, row.id));
    expect(after.status).toBe("failed");
    expect(after.lastError).toMatch(/lease abandoned/);
  });
});

describe("current authority at send", () => {
  it("a guardian removed after enqueue is suppressed with a reason, the channel is never called for them, and the current guardian gets ONE notice", async () => {
    await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: "self-harm phrase", reviewId: "rev-revoke", eventKey: "e" });
    // Custody change while the intent is queued: guardian-1 out, guardian-2 in.
    await db.update(s.learners).set({ guardianIds: ["guardian-2"] }).where(eq(s.learners.id, LEARNER));
    const { adapter, calls } = idempotentProvider();
    const first = await deliverDueSafetyNotifications(db, { channel: adapter });
    expect(first.suppressed).toBe(1);
    expect(first.replacementsQueued).toBe(1);
    expect(calls.map((c) => c.toContact).sort()).toEqual(["casey@test.local", "greg@test.local"].sort());
    expect(calls.some((c) => c.toContact === "gaby@test.local")).toBe(false);

    const rows = await rowsFor("rev-revoke");
    const old = rows.find((r) => r.recipientId === GUARDIAN)!;
    expect(old.status).toBe("suppressed");
    expect(old.suppressedReason).toBe("guardian_removed");
    expect(old.suppressedAt).not.toBeNull();
    expect(old.leaseOwner).toBe("");
    expect(old.reason).toBe("self-harm phrase"); // original evidence preserved
    const replacement = rows.filter((r) => r.recipientId === "guardian-2");
    expect(replacement).toHaveLength(1);
    expect(replacement[0].status).toBe("accepted");

    const suppressed = await audits("safety_notification_suppressed");
    expect(suppressed).toHaveLength(1);
    expect(suppressed[0].details).toMatchObject({ notificationId: old.id, reason: "guardian_removed", recipientRole: "guardian" });
    expect(JSON.stringify(suppressed[0].details)).not.toContain("self-harm");
    const requeued = await audits("safety_notification_enqueued");
    expect(requeued.some((a) => (a.details as { replacing?: string }).replacing === old.id)).toBe(true);

    // Nothing more to do: no duplicate case, no second notice.
    const again = await deliverDueSafetyNotifications(db, { channel: adapter, now: new Date(Date.now() + 60 * 60_000) });
    expect(again.processed).toBe(0);
    expect((await rowsFor("rev-revoke")).length).toBe(3);
    const backlog = await safetyDeliveryBacklog(db, new Date(Date.now() + 60 * 60_000), T);
    // The suppressed intent — honestly not delivered to that adult, and (D01 §4)
    // counted as itself rather than as a channel failure.
    expect(backlog.suppressed).toBe(1);
    expect(backlog.failed).toBe(0);
    expect(backlog.overdue).toBe(2); // the two live intents, not the suppressed one
  });

  it("an archived service line cannot create a current safety duty; a revoked team relationship suppresses at send", async () => {
    // Archive the profile: the counselor's line is no longer live → not enqueued.
    await db.update(s.iepProfiles).set({ lifecycleState: "archived", status: "archived" }).where(eq(s.iepProfiles.id, profileId));
    const rows = await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: "x", reviewId: "rev-archived", eventKey: "e" });
    expect(rows.map((r) => r.recipientId)).toEqual([GUARDIAN]);

    // Live profile again, but the team relationship was revoked after enqueue.
    await db.update(s.iepProfiles).set({ lifecycleState: "active", status: "active" }).where(eq(s.iepProfiles.id, profileId));
    const queued = await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: "x", reviewId: "rev-revoked", eventKey: "e2" });
    expect(queued.map((r) => r.recipientId).sort()).toEqual([COUNSELOR, GUARDIAN].sort());
    await db.insert(s.iepTeamMembers).values({ tenantId: T, profileId, learnerId: LEARNER, personId: COUNSELOR, role: "therapist", active: false });
    const { adapter, calls } = idempotentProvider();
    const res = await deliverDueSafetyNotifications(db, { channel: adapter });
    expect(calls.some((c) => c.toContact === "casey@test.local")).toBe(false);
    const c = (await rowsFor("rev-revoked")).find((r) => r.recipientId === COUNSELOR)!;
    expect(c.status).toBe("suppressed");
    expect(c.suppressedReason).toBe("assignment_revoked");
    expect(res.suppressed).toBe(1);
  });

  it("an authorized adult whose intent was suppressed earlier is revived on replay, not duplicated", async () => {
    await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: "x", reviewId: "rev-revive", eventKey: "e" });
    await db.update(s.learners).set({ guardianIds: [] }).where(eq(s.learners.id, LEARNER));
    const { adapter } = idempotentProvider();
    await deliverDueSafetyNotifications(db, { channel: adapter });
    expect((await rowsFor("rev-revive")).find((r) => r.recipientId === GUARDIAN)!.status).toBe("suppressed");
    await db.update(s.learners).set({ guardianIds: [GUARDIAN] }).where(eq(s.learners.id, LEARNER));
    const revived = await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: "x", reviewId: "rev-revive", eventKey: "e" });
    expect(revived.map((r) => r.recipientId)).toEqual([GUARDIAN]);
    expect(revived[0].status).toBe("queued");
    expect(revived[0].sendEpoch).toBe(2);
    expect(revived[0].suppressedReason).toBe("");
    expect((await rowsFor("rev-revive")).filter((r) => r.recipientId === GUARDIAN)).toHaveLength(1);
  });
});
