/**
 * C09 fix round 1 — the two remaining truthfulness gaps and the env parsing.
 *
 *  - A `suppressed` row was never sent to that adult: an acknowledgement
 *    (route-level helper and system-side by id) may not flip it to
 *    `acknowledged`, even once the adult has regained authority. A replay
 *    (notify.ts) revives it as `queued` first; only then can it be acked.
 *  - Malformed SAFETY_DELIVERY_* / IEP_WORKER_INTERVAL_MS values fall back to
 *    their defaults instead of becoming NaN (a NaN lease threw on every
 *    claim; a NaN interval ticks every ~1ms).
 *  - Lease stamps come from the wall clock at the claim, and sent_at /
 *    suppressed_at / authority_checked_at from the wall clock at the write.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../../../db/client";
import * as s from "../../../db/schema";
import { DEFAULT_TENANT_ID as T } from "../../../core/rbac";
import { notifyCrisis } from "../notify";
import {
  DEFAULT_REQUEST_TIMEOUT_MS,
  acknowledgeSafetyNotification,
  acknowledgeSafetyNotificationsForRecipient,
  claimDueSafetyNotification,
  deliverDueSafetyNotifications,
  positiveIntEnv,
  type ChannelOutcome,
  type SafetyChannelMessage,
} from "../delivery";

const LEARNER = "liam";
const GUARDIAN = "guardian-1";

let db: Db;

beforeEach(async () => {
  db = await createTestDb();
  await db.insert(s.learners).values({ id: LEARNER, tenantId: T, firstName: "Liam", lastName: "Hill", guardianIds: [GUARDIAN] });
  await db.insert(s.people).values({ id: GUARDIAN, tenantId: T, name: "Gaby Guardian", role: "guardian", email: "gaby@test.local" });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

const rowsFor = (reviewId: string) =>
  db.select().from(s.safetyNotifications).where(and(eq(s.safetyNotifications.tenantId, T), eq(s.safetyNotifications.reviewId, reviewId)));
const audits = (action: string) =>
  db.select().from(s.auditEvents).where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, action)));
const accepting = async (msg: SafetyChannelMessage): Promise<ChannelOutcome> => ({ outcome: "accepted", providerMessageId: `pm-${msg.idempotencyKey}` });

describe("a suppressed (never sent) row cannot be acknowledged", () => {
  async function suppressedRow() {
    await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: "x", reviewId: "rev-sup", eventKey: "e" });
    await db.update(s.learners).set({ guardianIds: [] }).where(eq(s.learners.id, LEARNER));
    const res = await deliverDueSafetyNotifications(db, { channel: accepting });
    expect(res.suppressed).toBe(1);
    // The adult regains authority (custody restored) before any replay revived the row.
    await db.update(s.learners).set({ guardianIds: [GUARDIAN] }).where(eq(s.learners.id, LEARNER));
    const [row] = await rowsFor("rev-sup");
    expect(row.status).toBe("suppressed");
    return row;
  }

  it("the recipient ack leaves the row suppressed, records no acknowledgement and audits nothing", async () => {
    const row = await suppressedRow();
    const after = await acknowledgeSafetyNotificationsForRecipient(db, { tenantId: T, reviewId: "rev-sup", recipientId: GUARDIAN });
    // Authorized again, so the caller sees their own row — but it is what it is.
    expect(after).toHaveLength(1);
    expect(after[0]).toMatchObject({ id: row.id, status: "suppressed", acknowledgedAt: null, suppressedReason: "guardian_removed" });
    expect(await audits("safety_notification_acknowledged")).toHaveLength(0);
  });

  it("the system-side ack by id is a no-op on a suppressed row", async () => {
    const row = await suppressedRow();
    await acknowledgeSafetyNotification(db, T, row.id);
    expect((await rowsFor("rev-sup"))[0]).toMatchObject({ status: "suppressed", acknowledgedAt: null });
  });

  it("a replay revives the row as queued (new logical send); after a real send it can be acknowledged", async () => {
    await suppressedRow();
    const revived = await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: "x", reviewId: "rev-sup", eventKey: "e" });
    expect(revived).toHaveLength(1);
    expect(revived[0]).toMatchObject({ status: "queued", sendEpoch: 2, suppressedReason: "" });
    expect((await deliverDueSafetyNotifications(db, { channel: accepting })).accepted).toBe(1);
    const acked = await acknowledgeSafetyNotificationsForRecipient(db, { tenantId: T, reviewId: "rev-sup", recipientId: GUARDIAN });
    expect(acked[0].status).toBe("acknowledged");
    expect(acked[0].acknowledgedAt).not.toBeNull();
  });
});

describe("positiveIntEnv — malformed environment values fall back", () => {
  it.each([
    ["abc", DEFAULT_REQUEST_TIMEOUT_MS],
    ["", DEFAULT_REQUEST_TIMEOUT_MS],
    ["   ", DEFAULT_REQUEST_TIMEOUT_MS],
    ["-5", DEFAULT_REQUEST_TIMEOUT_MS],
    ["0", DEFAULT_REQUEST_TIMEOUT_MS],
    ["NaN", DEFAULT_REQUEST_TIMEOUT_MS],
    ["Infinity", DEFAULT_REQUEST_TIMEOUT_MS],
    ["2500", 2500],
    ["2500.9", 2500],
  ])("SAFETY_DELIVERY_TIMEOUT_MS=%j → %d", (raw, expected) => {
    vi.stubEnv("SAFETY_DELIVERY_TIMEOUT_MS", raw);
    expect(positiveIntEnv("SAFETY_DELIVERY_TIMEOUT_MS", DEFAULT_REQUEST_TIMEOUT_MS)).toBe(expected);
  });

  it("an unset variable is the default", () => {
    delete process.env.SAFETY_DELIVERY_INTERVAL_MS;
    expect(positiveIntEnv("SAFETY_DELIVERY_INTERVAL_MS", 15_000)).toBe(15_000);
  });

  it("SAFETY_DELIVERY_INTERVAL_MS=abc and IEP_WORKER_INTERVAL_MS=abc resolve to finite intervals (no ~1ms ticking)", () => {
    vi.stubEnv("SAFETY_DELIVERY_INTERVAL_MS", "abc");
    vi.stubEnv("IEP_WORKER_INTERVAL_MS", "abc");
    const safety = Math.max(5_000, positiveIntEnv("SAFETY_DELIVERY_INTERVAL_MS", 15_000));
    const iep = Math.max(10_000, positiveIntEnv("IEP_WORKER_INTERVAL_MS", 60_000));
    expect(safety).toBe(15_000);
    expect(iep).toBe(60_000);
  });

  it("a malformed timeout still delivers (the lease is finite) and a malformed leaseMs option falls back too", async () => {
    vi.stubEnv("SAFETY_DELIVERY_TIMEOUT_MS", "not-a-number");
    await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: "x", reviewId: "rev-env", eventKey: "e" });
    const res = await deliverDueSafetyNotifications(db, { channel: accepting, leaseMs: Number.NaN, requestTimeoutMs: Number.NaN });
    expect(res.accepted).toBe(1);
    expect((await rowsFor("rev-env"))[0].status).toBe("accepted");
  });
});

describe("lease and fact timestamps come from the clock at the moment of the write", () => {
  it("claims made later carry later lease_expires_at; an explicit opts.now pins every stamp", async () => {
    for (let i = 0; i < 2; i += 1) {
      await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: "x", reviewId: `rev-clock-${i}`, eventKey: `e${i}` });
    }
    const first = await claimDueSafetyNotification(db, { workerId: "w", now: new Date(), leaseMs: 30_000 });
    await new Promise((r) => setTimeout(r, 20));
    const second = await claimDueSafetyNotification(db, { workerId: "w", now: new Date(), leaseMs: 30_000 });
    expect(first && second).toBeTruthy();
    expect(second!.leaseExpiresAt!.getTime()).toBeGreaterThan(first!.leaseExpiresAt!.getTime());

    // Pinned clock: sent_at and authority_checked_at equal the pinned instant, not "now".
    await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: "x", reviewId: "rev-pinned", eventKey: "e9" });
    const pinned = new Date("2026-09-21T12:00:00.000Z");
    await deliverDueSafetyNotifications(db, { channel: accepting, now: pinned, workerId: "w2", recoverAbandoned: false });
    const row = (await rowsFor("rev-pinned"))[0];
    expect(row.status).toBe("accepted");
    expect(row.sentAt?.toISOString()).toBe(pinned.toISOString());
    expect(row.authorityCheckedAt?.toISOString()).toBe(pinned.toISOString());
  });
});
