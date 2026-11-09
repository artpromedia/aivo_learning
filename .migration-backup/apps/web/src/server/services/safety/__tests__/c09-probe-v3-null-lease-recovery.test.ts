/**
 * C09 verify round 3 — probe: a `claimed` row with NO lease deadline is
 * still an abandoned send and must be recoverable.
 *
 * The shape is what a rollback leaves behind: migration 0064's down file
 * drops `lease_expires_at` (and the rest of the lease bookkeeping) but keeps
 * every row's status, so an in-flight `claimed` row survives the rollback as
 * `claimed`; rolling forward re-adds the column as NULL. Nothing can then
 * touch that row: the due claim needs `status = 'queued'`, the takeover
 * needs `lease_expires_at IS NOT NULL AND < now`, and a replay revives only
 * `failed | suppressed`. The backlog counts it as queued forever and it goes
 * overdue with no operator action that can unstick it.
 *
 * Expected after the fix: the next pass treats a NULL lease on a `claimed`
 * row as expired, takes it over (lookup first, then re-send under the same
 * key) and the alert leaves.
 */
import { describe, it, expect, beforeEach, vi } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../../../db/client";
import * as s from "../../../db/schema";
import { DEFAULT_TENANT_ID as T } from "../../../core/rbac";
import { notifyCrisis } from "../notify";
import { deliverDueSafetyNotifications, type SafetyChannelAdapter, type SafetyChannelMessage } from "../delivery";

const LEARNER = "liam";
const COUNSELOR = "counselor-1";

let db: Db;

const rowsFor = (reviewId: string) =>
  db.select().from(s.safetyNotifications).where(and(eq(s.safetyNotifications.tenantId, T), eq(s.safetyNotifications.reviewId, reviewId)));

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

describe("abandoned-lease recovery — a claimed row whose lease deadline is NULL (rollback / roll-forward shape)", () => {
  it("is taken over by the next pass and sent under its key, not left claimed forever", async () => {
    await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: "x", reviewId: "rev-null-lease", eventKey: "e" });
    const [row] = await rowsFor("rev-null-lease");
    // What 0064 down → up leaves: status claimed, owner and deadline gone,
    // key and epoch back to their defaults.
    await db
      .update(s.safetyNotifications)
      .set({ status: "claimed", leaseOwner: "", leaseExpiresAt: null, providerIdempotencyKey: "", sendEpoch: 1, version: 0 })
      .where(eq(s.safetyNotifications.id, row.id));

    const sends: SafetyChannelMessage[] = [];
    const adapter: SafetyChannelAdapter = {
      send: async (m) => {
        sends.push(m);
        return { outcome: "accepted", providerMessageId: "pm-after-rollforward" };
      },
      lookup: async () => ({ found: false }),
    };

    // A day later (well past any lease that could have existed).
    const later = new Date(Date.now() + 86_400_000);
    const res = await deliverDueSafetyNotifications(db, { channel: adapter, workerId: "w-next", limit: 5, concurrency: 1, now: later });

    expect(res.recovered).toBe(1);
    expect(sends).toHaveLength(1);
    expect(sends[0].idempotencyKey).toBe(`sn:${row.id}:1`);
    const [after] = await rowsFor("rev-null-lease");
    expect(after.status).toBe("accepted");
    expect(after.providerMessageId).toBe("pm-after-rollforward");
    expect(after.leaseOwner).toBe("");
  });

  it("control: a claimed row with a LIVE lease is still left alone", async () => {
    await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: "x", reviewId: "rev-live-lease", eventKey: "e2" });
    const [row] = await rowsFor("rev-live-lease");
    await db
      .update(s.safetyNotifications)
      .set({ status: "claimed", leaseOwner: "w-busy", leaseExpiresAt: new Date(Date.now() + 60_000), providerIdempotencyKey: `sn:${row.id}:1` })
      .where(eq(s.safetyNotifications.id, row.id));
    const sends: SafetyChannelMessage[] = [];
    const adapter: SafetyChannelAdapter = {
      send: async (m) => {
        sends.push(m);
        return { outcome: "accepted", providerMessageId: "pm-x" };
      },
    };
    const res = await deliverDueSafetyNotifications(db, { channel: adapter, workerId: "w-next", limit: 5, concurrency: 1 });
    expect(res.recovered).toBe(0);
    expect(sends).toHaveLength(0);
    const [after] = await rowsFor("rev-live-lease");
    expect(after.status).toBe("claimed");
    expect(after.leaseOwner).toBe("w-busy");
  });
});
