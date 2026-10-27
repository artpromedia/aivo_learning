import { withIsolatedAdjustmentPolicy } from "./helpers/adjustment-policy-fixture.js";
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createDb, tenants, users, subscriptions } from "@aivo/db";
import { sql, eq } from "drizzle-orm";
import {
  decideAdjustment,
  PROPOSED_ADJUSTMENT_POLICY,
  reconcileBillingAdjustment,
} from "../src/lib/adjustment-policy.js";
const db = process.env.DATABASE_URL ? createDb(process.env.DATABASE_URL) : null;
if (!db && process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1")
  throw Error("DATABASE_URL required");
after(async () => {
  await (db as any)?.$client?.end?.();
});
test("policy distinguishes partial, full, historical and dispute outcomes without automatic restoration", () => {
  const s = {
    subscriptionId: "s",
    invoiceId: "in_current",
    latestInvoiceId: "in_current",
    amount: 1000,
    amountRefunded: 1000,
    disputeStatus: null,
  };
  assert.equal(
    decideAdjustment("charge.refunded", s, PROPOSED_ADJUSTMENT_POLICY),
    "revoke",
  );
  assert.equal(
    decideAdjustment(
      "charge.refunded",
      { ...s, amountRefunded: 500 },
      PROPOSED_ADJUSTMENT_POLICY,
    ),
    "retain",
  );
  assert.equal(
    decideAdjustment(
      "charge.refunded",
      { ...s, latestInvoiceId: "newer" },
      PROPOSED_ADJUSTMENT_POLICY,
    ),
    "review",
  );
  assert.equal(
    decideAdjustment(
      "charge.dispute.closed",
      { ...s, disputeStatus: "won" },
      PROPOSED_ADJUSTMENT_POLICY,
    ),
    "retain_without_restore",
  );
  assert.equal(
    decideAdjustment(
      "charge.dispute.created",
      { ...s, disputeStatus: "needs_response" },
      PROPOSED_ADJUSTMENT_POLICY,
    ),
    "review",
  );
});
test(
  "approved full-refund policy commits one scoped access recovery and stale/duplicate events cannot reverse it",
  { skip: !db },
  async () => {
    await withIsolatedAdjustmentPolicy(db, async (db) => {
      const [tenant] = await db!
        .insert(tenants)
        .values({ name: "Adjustment", type: "B2C_FAMILY" })
        .returning();
      const [a, b] = await db!
        .insert(users)
        .values([
          { tenantId: tenant.id, name: "Proposer", role: "PLATFORM_ADMIN" },
          { tenantId: tenant.id, name: "Reviewer", role: "PLATFORM_ADMIN" },
        ])
        .returning();
      const provider = "sub_" + randomUUID();
      const [sub] = await db!
        .insert(subscriptions)
        .values({
          tenantId: tenant.id,
          userId: a.id,
          plan: "pro",
          status: "ACTIVE",
          stripeStatus: "active",
          stripeSubscriptionId: provider,
        })
        .returning();
      const stamp = randomUUID();
      await db!.execute(
        sql`INSERT INTO billing_adjustment_policies(version,policy_json,status,proposed_by,approved_by,approved_at) VALUES(${stamp},${JSON.stringify(PROPOSED_ADJUSTMENT_POLICY)}::jsonb,'active',${a.id}::uuid,${b.id}::uuid,now())`,
      );
      const event = {
        id: "evt_" + randomUUID(),
        type: "charge.refunded",
        created: 100,
        data: { object: { id: "ch_" + randomUUID() } },
      };
      const snapshot = async () => ({
        subscriptionId: provider,
        invoiceId: "invoice",
        latestInvoiceId: "invoice",
        amount: 1000,
        amountRefunded: 1000,
        disputeStatus: null,
      });
      let calls = 0;
      const cancel = async () => {
        calls++;
        return { status: "canceled" };
      };
      const first = await reconcileBillingAdjustment(
        db,
        event,
        snapshot,
        cancel,
      );
      assert.equal(first.outcome, "access_revoked");
      assert.equal(
        (await reconcileBillingAdjustment(db, event, snapshot, cancel))
          .replayed,
        true,
      );
      assert.equal(calls, 1);
      assert.equal(
        (
          await db!
            .select()
            .from(subscriptions)
            .where(eq(subscriptions.id, sub.id))
        )[0].stripeStatus,
        "canceled",
      );
      const stale = await reconcileBillingAdjustment(
        db,
        { ...event, id: "evt_" + randomUUID(), created: 99 },
        snapshot,
        cancel,
      );
      assert.equal(stale.outcome, "ignored_stale");
      assert.equal(calls, 1);
    });
  },
);
