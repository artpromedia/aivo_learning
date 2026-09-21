/**
 * C09 verifier probes — sharp refutation attempts against the lease/claim
 * drainer. Each case pins a property the C09 prompt requires; a failure here
 * is a defect in services/safety/delivery.ts, not in the test.
 *
 *  1. A lease must be LIVE at the moment the provider is called. The pass
 *     clock (`now`) is captured once per pass; a row claimed late in a long
 *     pass must still get lease_expires_at > the real claim time, otherwise a
 *     second process can take the row over as "abandoned" while the first
 *     worker is inside the provider call — a duplicate send, and the first
 *     worker's acceptance is then dropped as stale.
 *  2. A takeover of an UNRECORDED acceptance (provider has the message, DB
 *     write was lost) must record the provider fact even when the recipient
 *     has since lost authority: the message was sent, so "suppressed —
 *     cancelled before send" is not a truthful description of that row.
 *  3. A malformed SAFETY_DELIVERY_TIMEOUT_MS must not turn every pass into a
 *     thrown error (NaN lease); safety delivery must fall back to the default.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../../../db/client";
import * as s from "../../../db/schema";
import { DEFAULT_TENANT_ID as T } from "../../../core/rbac";
import { notifyCrisis } from "../notify";
import {
  claimAbandonedSafetyNotification,
  deliverDueSafetyNotifications,
  type ChannelOutcome,
  type SafetyChannelAdapter,
  type SafetyChannelMessage,
} from "../delivery";

const LEARNER = "liam";
const GUARDIAN = "guardian-1";
const COUNSELOR = "counselor-1";

let db: Db;

beforeEach(async () => {
  db = await createTestDb();
  await db.insert(s.learners).values({ id: LEARNER, tenantId: T, firstName: "Liam", lastName: "Hill", guardianIds: [GUARDIAN] });
  await db.insert(s.people).values([
    { id: GUARDIAN, tenantId: T, name: "Gaby Guardian", role: "guardian", email: "gaby@test.local" },
    { id: COUNSELOR, tenantId: T, name: "Casey Counselor", role: "therapist", email: "casey@test.local" },
  ]);
});

afterEach(() => {
  delete process.env.SAFETY_DELIVERY_TIMEOUT_MS;
  vi.restoreAllMocks();
});

const rowById = async (id: string) => (await db.select().from(s.safetyNotifications).where(eq(s.safetyNotifications.id, id)))[0];
const rowsFor = (reviewId: string) =>
  db.select().from(s.safetyNotifications).where(and(eq(s.safetyNotifications.tenantId, T), eq(s.safetyNotifications.reviewId, reviewId)));
const idFromKey = (key: string) => key.split(":")[1];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe("probe 1 — the lease is live when the provider is called", () => {
  it("a row claimed late in a long pass still holds an unexpired lease during its provider call, so no other worker can take it over mid-flight", async () => {
    // Eight due rows (one guardian recipient each), one runner, a provider that
    // takes ~200ms per call (inside the 300ms request timeout, so every call
    // completes rather than timing out): the eighth row is claimed ~1.5s after
    // the pass started. With leaseMs = 1300 the lease must be measured from
    // the CLAIM, not from the pass start, or rows 7–8 are born expired.
    // (Fix round 1: the original constants slept 300ms against a 300ms
    // timeout, so every call was a bounded timeout → requeued, never accepted;
    // that is contract 4, not a lease defect. The lease assertions below are
    // the probe's point and are unchanged.)
    const ROWS = 8;
    for (let i = 0; i < ROWS; i += 1) {
      await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: "x", reviewId: `rev-clock-${i}`, eventKey: `e${i}` });
    }
    const samples: Array<{ id: string; at: number; leaseExpiresAt: number; takenOverBy: string | null }> = [];
    const channel = async (msg: SafetyChannelMessage): Promise<ChannelOutcome> => {
      const id = idFromKey(msg.idempotencyKey);
      const row = await rowById(id);
      // A second process scanning for abandoned leases at this very moment:
      const takeover = await claimAbandonedSafetyNotification(db, { workerId: "w-other-process", now: new Date(), leaseMs: 1_300 });
      samples.push({ id, at: Date.now(), leaseExpiresAt: row.leaseExpiresAt!.getTime(), takenOverBy: takeover ? takeover.leaseOwner : null });
      await sleep(200);
      return { outcome: "accepted", providerMessageId: `pm-${msg.idempotencyKey}` };
    };
    const res = await deliverDueSafetyNotifications(db, { channel, workerId: "w-a", concurrency: 1, limit: ROWS, requestTimeoutMs: 300, leaseMs: 1_300 });
    expect(samples).toHaveLength(ROWS);
    // The pass genuinely outlived the lease length: the last claim happened
    // after pass start + leaseMs, so a pass-start lease would have been expired.
    expect(samples[ROWS - 1].at - samples[0].at).toBeGreaterThan(1_300);
    for (const sample of samples) {
      // The lease must outlive the moment we are inside the provider call.
      expect(sample.leaseExpiresAt, `row ${sample.id} lease expired ${sample.at - sample.leaseExpiresAt}ms before its provider call`).toBeGreaterThan(sample.at);
      // ...and therefore nobody could have taken the row over while in flight.
      expect(sample.takenOverBy, `row ${sample.id} was taken over by another worker while w-a was inside the provider call`).toBeNull();
    }
    // Every acceptance recorded by the worker that actually sent it: none dropped as stale.
    expect(res.stale).toBe(0);
    expect(res.requeued).toBe(0);
    expect(res.accepted).toBe(ROWS);
  });
});

describe("probe 2 — a takeover of an unrecorded acceptance stays truthful when authority was lost meanwhile", () => {
  it("records the provider fact (message id) instead of describing the sent message as 'suppressed: cancelled before send'", async () => {
    await db
      .insert(s.iepProfiles)
      .values({ tenantId: T, learnerId: LEARNER, status: "active", lifecycleState: "active", reviewDate: new Date() })
      .returning();
    await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: "x", reviewId: "rev-truth", eventKey: "e" });
    const calls: SafetyChannelMessage[] = [];
    const byKey = new Map<string, string>();
    const adapter: SafetyChannelAdapter = {
      send: async (msg) => {
        calls.push(msg);
        const id = byKey.get(msg.idempotencyKey) ?? `pm-${byKey.size + 1}`;
        byKey.set(msg.idempotencyKey, id);
        return { outcome: "accepted", providerMessageId: id };
      },
      lookup: async (key) => (byKey.has(key) ? { found: true, providerMessageId: byKey.get(key)! } : { found: false }),
    };
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const t0 = new Date();
    // Worker dies between provider acceptance and the DB commit.
    const first = await deliverDueSafetyNotifications(db, {
      channel: adapter,
      workerId: "w-dead",
      now: t0,
      limit: 1,
      concurrency: 1,
      faults: { beforeAcceptWrite: async () => { throw new Error("killed after provider acceptance"); } },
    });
    expect(first.unrecorded).toBe(1);
    const stuck = (await rowsFor("rev-truth")).find((r) => r.leaseOwner === "w-dead")!;
    expect(stuck.status).toBe("claimed");
    expect(byKey.has(stuck.providerIdempotencyKey)).toBe(true); // the provider HAS this message

    // Custody change after the (unrecorded) send: the guardian is out.
    await db.update(s.learners).set({ guardianIds: [] }).where(eq(s.learners.id, LEARNER));

    const later = await deliverDueSafetyNotifications(db, { channel: adapter, workerId: "w-next", now: new Date(t0.getTime() + 60 * 60_000), limit: 5 });
    expect(later.recovered).toBe(1);
    const after = await rowById(stuck.id);
    // The message was sent: the row must carry the provider fact and must not
    // be described as cancelled before send.
    expect(after.providerMessageId).toBe(byKey.get(stuck.providerIdempotencyKey));
    expect(after.status).not.toBe("suppressed");
    expect(after.sentAt).not.toBeNull();
    // And it was not sent a second time.
    expect(calls.filter((c) => c.idempotencyKey === stuck.providerIdempotencyKey)).toHaveLength(1);
  });
});

describe("probe 3 — a malformed timeout env value must not disable safety delivery", () => {
  it("SAFETY_DELIVERY_TIMEOUT_MS=abc falls back to the default timeout instead of a NaN lease that throws on every pass", async () => {
    await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: "x", reviewId: "rev-env", eventKey: "e" });
    process.env.SAFETY_DELIVERY_TIMEOUT_MS = "abc";
    const channel = async (msg: SafetyChannelMessage): Promise<ChannelOutcome> => ({ outcome: "accepted", providerMessageId: `pm-${msg.idempotencyKey}` });
    const res = await deliverDueSafetyNotifications(db, { channel });
    expect(res.accepted).toBe(1);
    const [row] = await rowsFor("rev-env");
    expect(row.status).toBe("accepted");
  });
});
