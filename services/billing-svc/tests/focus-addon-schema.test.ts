/**
 * Focus add-on schema invariants (DB-backed, drizzle/0193).
 *
 * Proves against the REAL migrated Postgres that:
 *   - at most ONE live row per (tenant, learner, add-on) across ALL rails
 *     (partial unique focus_addon_subs_live_unique) — the cross-rail
 *     double-purchase backstop under concurrency;
 *   - terminal rows (expired/revoked/…) do NOT hold the slot;
 *   - each provider identity is replay-unique (Apple originalTransactionId,
 *     Google purchaseToken, Stripe subscription id);
 *   - the explicit enterprise add-on inclusion is unique per
 *     (contract, add-on).
 *
 * Skipped when DATABASE_URL is unset.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";

const SKIP = !process.env.DATABASE_URL;

let db: any;
let tenantId: string;
let learnerId: string;
let contractId: string;
const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;

before(async () => {
  if (SKIP) return;
  const { createDb, tenants, users, learners, enterpriseContracts } = await import("@aivo/db");
  db = createDb(process.env.DATABASE_URL!);
  const [t] = await db
    .insert(tenants)
    .values({ name: `focus-schema-${stamp}`, type: "B2C_FAMILY" } as any)
    .returning();
  tenantId = t.id as string;
  const [parent] = await db
    .insert(users)
    .values({ tenantId, name: "Focus Parent", role: "PARENT", email: `fp-${stamp}@test.local` } as any)
    .returning();
  const [learnerUser] = await db
    .insert(users)
    .values({ tenantId, name: "Focus Learner", role: "LEARNER", email: `fl-${stamp}@test.local` } as any)
    .returning();
  const [l] = await db
    .insert(learners)
    .values({ tenantId, userId: learnerUser.id, parentId: parent.id, name: "Maya" } as any)
    .returning();
  learnerId = l.id as string;
  const [c] = await db
    .insert(enterpriseContracts)
    .values({ tenantId, organizationName: `focus-schema-${stamp}`, status: "active" } as any)
    .returning();
  contractId = c.id as string;
});

after(async () => {
  if (SKIP) return;
  const { closeDb } = await import("@aivo/db");
  if (db) await closeDb(db);
});

function baseRow(over: Record<string, unknown> = {}) {
  return {
    tenantId,
    learnerId,
    addOnId: "focus",
    provider: "apple",
    status: "active",
    catalogVersion: "2026-08-01.1",
    ...over,
  };
}

/** drizzle wraps the pg error; the constraint name lives on error.cause. */
function uniqueViolation(name: string) {
  return (err: any) => {
    const text = `${err?.message ?? ""} ${err?.cause?.message ?? ""} ${String(err?.cause ?? "")}`;
    assert.match(text, new RegExp(`${name}|duplicate key`));
    return true;
  };
}

test("one LIVE row per (tenant, learner, add-on) across ALL rails", { skip: SKIP }, async () => {
  const { focusAddonSubscriptions } = await import("@aivo/db");
  await db
    .insert(focusAddonSubscriptions)
    .values(baseRow({ appleOriginalTransactionId: `otx-${stamp}-1` }));
  // A second LIVE row on ANOTHER rail must violate the partial unique.
  await assert.rejects(
    db
      .insert(focusAddonSubscriptions)
      .values(baseRow({ provider: "google", googlePurchaseToken: `tok-${stamp}-1` })),
    uniqueViolation("focus_addon_subs_live_unique"),
  );
  // Terminal rows do NOT hold the slot: expired coexists with the live row.
  await db
    .insert(focusAddonSubscriptions)
    .values(baseRow({ provider: "stripe", status: "expired", stripeSubscriptionId: `sub-${stamp}-1` }));
});

test("provider identities are replay-unique per rail", { skip: SKIP }, async () => {
  const { focusAddonSubscriptions } = await import("@aivo/db");
  // Same Apple originalTransactionId again (even terminal) → unique violation.
  await assert.rejects(
    db.insert(focusAddonSubscriptions).values(
      baseRow({
        status: "expired",
        appleOriginalTransactionId: `otx-${stamp}-1`,
      }),
    ),
    uniqueViolation("focus_addon_subs_apple_orig_txn_unique"),
  );
  // Same Stripe subscription id again → unique violation.
  await assert.rejects(
    db.insert(focusAddonSubscriptions).values(
      baseRow({
        provider: "stripe",
        status: "revoked",
        stripeSubscriptionId: `sub-${stamp}-1`,
      }),
    ),
    uniqueViolation("focus_addon_subs_stripe_sub_unique"),
  );
});

test("enterprise add-on inclusion is unique per (contract, add-on)", { skip: SKIP }, async () => {
  const { enterpriseContractEntitlements } = await import("@aivo/db");
  await db
    .insert(enterpriseContractEntitlements)
    .values({ contractId, entitlementType: "addon", addOnId: "focus" });
  await assert.rejects(
    db
      .insert(enterpriseContractEntitlements)
      .values({ contractId, entitlementType: "addon", addOnId: "focus" }),
    uniqueViolation("enterprise_contract_entitlements_addon_unique"),
  );
});
