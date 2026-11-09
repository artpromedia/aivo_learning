/**
 * C09 verifier probe (round 2) — an acknowledgement survives a late FAILURE.
 *
 * "A late failure response may not erase accepted/delivered/acknowledged" is
 * proven elsewhere for a stale worker vs a takeover's acceptance. Here the
 * recipient acknowledges while the send is in flight and the provider then
 * answers permanent / transient: the row must stay acknowledged, nothing may
 * be written as failed or re-queued, no failure audit may appear, and a much
 * later recovery pass must not take the acknowledged row over.
 */
import { describe, it, expect, beforeEach, vi } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../../../db/client";
import * as s from "../../../db/schema";
import { DEFAULT_TENANT_ID as T } from "../../../core/rbac";
import { notifyCrisis } from "../notify";
import { acknowledgeSafetyNotificationsForRecipient, deliverDueSafetyNotifications, type ChannelOutcome } from "../delivery";

const LEARNER = "liam";
const COUNSELOR = "counselor-1";

let db: Db;

const rowsFor = (reviewId: string) =>
  db.select().from(s.safetyNotifications).where(and(eq(s.safetyNotifications.tenantId, T), eq(s.safetyNotifications.reviewId, reviewId)));
const audits = (action: string) =>
  db.select().from(s.auditEvents).where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, action)));

beforeEach(async () => {
  db = await createTestDb();
  await db.insert(s.learners).values({ id: LEARNER, tenantId: T, firstName: "Liam", lastName: "Hill", guardianIds: [] });
  await db.insert(s.people).values([{ id: COUNSELOR, tenantId: T, name: "Casey Counselor", role: "therapist", email: "casey@test.local" }]);
  const [profile] = await db
    .insert(s.iepProfiles)
    .values({ tenantId: T, learnerId: LEARNER, status: "active", lifecycleState: "active", reviewDate: new Date() })
    .returning();
  await db.insert(s.iepServices).values({ tenantId: T, profileId: profile.id, name: "Counseling", providerId: COUNSELOR, providerName: "Casey Counselor" });
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("an acknowledgement during an in-flight send survives a LATE FAILURE", () => {
  it.each([
    ["permanent", { outcome: "permanent", error: "late 422" } as ChannelOutcome],
    ["transient", { outcome: "transient", error: "late 503" } as ChannelOutcome],
  ])("provider answers %s after the recipient acknowledged: row stays acknowledged, nothing written as failed", async (_label, late) => {
    await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: "x", reviewId: "rev-late", eventKey: "e" });
    let release: () => void = () => undefined;
    const gate = new Promise<void>((r) => (release = r));
    let reached: () => void = () => undefined;
    const inFlight = new Promise<void>((r) => (reached = r));
    const channel = async (): Promise<ChannelOutcome> => {
      reached();
      await gate;
      return late;
    };
    const pass = deliverDueSafetyNotifications(db, { channel, concurrency: 1, limit: 1 });
    await inFlight;
    const claimed = (await rowsFor("rev-late")).find((r) => r.status === "claimed")!;
    expect(claimed.leaseOwner).not.toBe("");
    const own = await acknowledgeSafetyNotificationsForRecipient(db, { tenantId: T, reviewId: "rev-late", recipientId: COUNSELOR });
    expect(own[0].status).toBe("acknowledged");
    release();
    const res = await pass;

    expect(res.failed).toBe(0);
    expect(res.requeued).toBe(0);
    expect(res.stale).toBe(1);
    const [after] = await rowsFor("rev-late");
    expect(after.status).toBe("acknowledged");
    expect(after.acknowledgedAt).not.toBeNull();
    expect(after.attempts).toBe(0);
    expect(after.lastError).toBe("");
    expect(after.nextAttemptAt).toBeNull();
    expect(await audits("safety_notification_failed")).toHaveLength(0);
    // A recovery pass much later must not "take over" an acknowledged row either.
    const later = await deliverDueSafetyNotifications(db, { channel, now: new Date(Date.now() + 24 * 60 * 60_000), limit: 5 });
    expect(later.recovered).toBe(0);
    expect((await rowsFor("rev-late"))[0].status).toBe("acknowledged");
  });
});
