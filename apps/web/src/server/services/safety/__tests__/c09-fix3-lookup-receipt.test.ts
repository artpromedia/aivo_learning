/**
 * C09 fix round 3 — a takeover's provider `lookup` answer is held to the
 * same receipt rule as a send (verify-2 F-1).
 *
 * An abandoned lease is taken over and the channel's `lookup` answers
 * `{ found: true, providerMessageId: "" }` (or an echo of our own idempotency
 * key). Before this round the drainer recorded the row `accepted` with no
 * provider identity (and `safety_notification_reconciled` was written).
 * Now such an answer proves nothing: it is treated as unknown, the row falls
 * through to the normal takeover path and is re-sent under the SAME key, and
 * the acceptance recorded is the send's own verifiable receipt.
 *
 * Fixture as in c09-probe-v2-late-failure.test.ts (a live counselor line; the
 * learner has no guardian).
 */
import { describe, it, expect, beforeEach, vi } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../../../db/client";
import * as s from "../../../db/schema";
import { DEFAULT_TENANT_ID as T } from "../../../core/rbac";
import { notifyCrisis } from "../notify";
import {
  deliverDueSafetyNotifications,
  isVerifiableReceipt,
  type SafetyChannelAdapter,
  type SafetyChannelMessage,
} from "../delivery";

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

describe("takeover lookup receipt validation", () => {
  it.each([["an empty message id", () => ""], ["an echo of our own idempotency key", (key: string) => key]])(
    "lookup found:true with %s is never recorded as accepted",
    async (_label, idFor) => {
      await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: "x", reviewId: "rev-lookup", eventKey: "e" });
      const [row] = await rowsFor("rev-lookup");
      const key = `sn:${row.id}:1`;
      await db
        .update(s.safetyNotifications)
        .set({ status: "claimed", leaseOwner: "w-dead", leaseExpiresAt: new Date(Date.now() - 60_000), providerIdempotencyKey: key })
        .where(eq(s.safetyNotifications.id, row.id));
      const sends: SafetyChannelMessage[] = [];
      let lookups = 0;
      const adapter: SafetyChannelAdapter = {
        send: async (m) => {
          sends.push(m);
          return { outcome: "accepted", providerMessageId: "pm-real" };
        },
        lookup: async (k) => {
          lookups += 1;
          return { found: true, providerMessageId: idFor(k) };
        },
      };
      const res = await deliverDueSafetyNotifications(db, { channel: adapter, workerId: "w-next", limit: 5, concurrency: 1 });
      expect(res.recovered).toBe(1);
      expect(lookups).toBe(1);
      const [after] = await rowsFor("rev-lookup");
      if (after.status === "accepted" || after.status === "delivered") expect(isVerifiableReceipt(after.providerMessageId, key)).toBe(true);
      expect(res.reconciled).toBe(0);
      expect(await audits("safety_notification_reconciled")).toHaveLength(0);
      for (const m of sends) expect(m.idempotencyKey).toBe(key);

      // The unverifiable answer was treated as unknown: the normal takeover
      // path re-sent ONCE under the same key and recorded the send's own
      // verifiable receipt — an acceptance with a provider identity.
      expect(sends).toHaveLength(1);
      expect(after.status).toBe("accepted");
      expect(after.providerMessageId).toBe("pm-real");
      expect(after.providerIdempotencyKey).toBe(key);
      expect(after.sendEpoch).toBe(1);
      expect(res.accepted).toBe(1);
      const accepted = await audits("safety_notification_accepted");
      expect(accepted).toHaveLength(1);
      expect((accepted[0].details as { providerMessageId?: string }).providerMessageId).toBe("pm-real");
    },
  );

  it("a lookup with a verifiable id is still reconciled without a second send", async () => {
    await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: "x", reviewId: "rev-lookup-ok", eventKey: "e" });
    const [row] = await rowsFor("rev-lookup-ok");
    const key = `sn:${row.id}:1`;
    await db
      .update(s.safetyNotifications)
      .set({ status: "claimed", leaseOwner: "w-dead", leaseExpiresAt: new Date(Date.now() - 60_000), providerIdempotencyKey: key })
      .where(eq(s.safetyNotifications.id, row.id));
    const sends: SafetyChannelMessage[] = [];
    const adapter: SafetyChannelAdapter = {
      send: async (m) => {
        sends.push(m);
        return { outcome: "accepted", providerMessageId: "pm-should-not-send" };
      },
      lookup: async () => ({ found: true, providerMessageId: "pm-known" }),
    };
    const res = await deliverDueSafetyNotifications(db, { channel: adapter, workerId: "w-next", limit: 5, concurrency: 1 });
    expect(res.recovered).toBe(1);
    expect(res.reconciled).toBe(1);
    expect(sends).toHaveLength(0);
    const [after] = await rowsFor("rev-lookup-ok");
    expect(after.status).toBe("accepted");
    expect(after.providerMessageId).toBe("pm-known");
    expect(await audits("safety_notification_reconciled")).toHaveLength(1);
  });
});
