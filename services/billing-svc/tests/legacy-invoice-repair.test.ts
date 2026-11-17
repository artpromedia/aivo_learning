/**
 * D7 — repair of the billing rows the old webhook handler wrote
 * (`invoice.finalized` treated as a payment): subscriptions marked paid over
 * an unpaid latest invoice, and unpaid invoices carrying a receiver-clock
 * `paid_at`. Dry run by default, ids and counts only, explicit --apply,
 * idempotent.
 *
 * The pure plan and the CLI's usage guards run without a database; the
 * DB-backed cases skip when DATABASE_URL is unset. Every fixture is
 * synthetic (a tenant and a parent created per case), and the assertions
 * look only at this case's own rows, since the repair scans the table.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planLegacyInvoiceRepair } from "../src/lib/legacy-invoice-repair.js";

const SKIP = !process.env.DATABASE_URL;
const HERE = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT = path.resolve(HERE, "..", "scripts", "repair-legacy-invoice-rows.ts");

test("plan: a 'paid' subscription over an unpaid latest invoice takes the provider-derived status", () => {
  const plan = planLegacyInvoiceRepair({
    subscriptions: [
      { id: "s1", stripeSubscriptionId: "sub_1", stripeStatus: "past_due", latestInvoiceId: "in_1", latestInvoiceStatus: "open" },
      { id: "s2", stripeSubscriptionId: "sub_2", stripeStatus: "unpaid", latestInvoiceId: "in_2", latestInvoiceStatus: "uncollectible" },
      { id: "s3", stripeSubscriptionId: "sub_3", stripeStatus: "trialing", latestInvoiceId: "in_3", latestInvoiceStatus: "open" },
      // Active with an open invoice awaiting its charge: nothing local
      // proves the stored value wrong, so it is listed, never written.
      { id: "s4", stripeSubscriptionId: "sub_4", stripeStatus: "active", latestInvoiceId: "in_4", latestInvoiceStatus: "open" },
      // Defensive: a paid latest invoice is never a candidate.
      { id: "s5", stripeSubscriptionId: "sub_5", stripeStatus: "past_due", latestInvoiceId: "in_5", latestInvoiceStatus: "paid" },
    ],
    unpaidInvoicesWithPaidAt: [
      { id: "i1", stripeInvoiceId: "in_open", status: "open" },
      { id: "i2", stripeInvoiceId: "in_paid", status: "paid" },
    ],
    paidInvoicesWithoutPaidAt: [{ id: "i3", stripeInvoiceId: "in_nopaidat" }],
  });
  assert.deepEqual(
    plan.subscriptionRepairs.map((r) => [r.id, r.to]),
    [["s1", "failed"], ["s2", "failed"], ["s3", null]],
  );
  assert.deepEqual(plan.subscriptionsListedOnly.map((r) => r.id), ["s4"]);
  assert.deepEqual(plan.invoicePaidAtClears.map((r) => r.id), ["i1"]);
  assert.deepEqual(plan.paidInvoicesMissingPaidAt.map((r) => r.id), ["i3"]);
});

test("CLI: an unknown argument is a usage error that is never echoed; DATABASE_URL is required", () => {
  const tsx = path.resolve(HERE, "..", "node_modules", ".bin", "tsx");
  const pasted = ["sk", "live", "pastedBYmistake0001"].join("_");
  const bad = spawnSync(tsx, [SCRIPT, pasted], { encoding: "utf8", env: { PATH: process.env.PATH } });
  assert.equal(bad.status, 2, bad.stderr);
  assert.equal((bad.stdout + bad.stderr).includes(pasted), false);
  // A misspelt write flag must not silently run as a dry run either.
  assert.equal(spawnSync(tsx, [SCRIPT, "--aply"], { encoding: "utf8", env: { PATH: process.env.PATH } }).status, 2);
  const noDb = spawnSync(tsx, [SCRIPT], { encoding: "utf8", env: { PATH: process.env.PATH } });
  assert.equal(noDb.status, 1);
  assert.match(noDb.stderr, /DATABASE_URL is required/);
});

async function seed(db: any) {
  const { tenants, users, subscriptions, invoices } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
  const [t] = await db.insert(tenants).values({ name: `d7-repair-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [u] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Synthetic Parent", role: "PARENT", email: `d7-repair-${stamp}@test.local` } as any)
    .returning();
  const sub = (suffix: string, stripeStatus: string, paymentStatus: string) => ({
    tenantId: t.id,
    userId: u.id,
    plan: "pro",
    stripeSubscriptionId: `sub_d7_${suffix}_${stamp}`,
    stripeStatus,
    paymentStatus,
  });
  const rows = await db
    .insert(subscriptions)
    .values([
      sub("pastdue", "past_due", "paid"), // marked paid by a finalization → failed
      sub("active", "active", "paid"), // listed only
      sub("settled", "past_due", "paid"), // latest invoice IS paid → untouched
    ] as any)
    .returning();
  const [pastDue, active, settled] = rows;
  const receiverClock = new Date("2026-09-01T12:00:00Z");
  const inv = (s: any, suffix: string, status: string, paidAt: Date | null, periodStart: Date) => ({
    tenantId: t.id,
    stripeInvoiceId: `in_d7_${suffix}_${stamp}`,
    stripeCustomerId: "cus_d7",
    stripeSubscriptionId: s.stripeSubscriptionId,
    status,
    amountDue: 3999,
    amountPaid: status === "paid" ? 3999 : 0,
    currency: "usd",
    periodStart,
    paidAt,
  });
  const older = new Date("2026-08-01T00:00:00Z");
  const newer = new Date("2026-09-01T00:00:00Z");
  const invRows = await db
    .insert(invoices)
    .values([
      inv(pastDue, "pastdue_old", "paid", older, older),
      inv(pastDue, "pastdue_new", "open", receiverClock, newer), // receiver-clock stamp on an open invoice
      inv(active, "active_new", "open", null, newer),
      inv(settled, "settled_new", "paid", null, newer), // paid, no paid_at → listed only
    ] as any)
    .returning();
  return { tenantId: t.id as string, pastDue, active, settled, invRows, receiverClock };
}

test("dry run writes nothing; --apply repairs; a second --apply writes nothing", { skip: SKIP }, async () => {
  const { createDb, closeDb, subscriptions, invoices } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const { repairLegacyInvoiceRows } = await import("../src/lib/legacy-invoice-repair.js");
  const db = createDb(process.env.DATABASE_URL!);
  try {
    const { tenantId, pastDue, active, settled, invRows, receiverClock } = await seed(db);
    // Scoped to this case's tenant: an --apply run is a whole-table write,
    // and other suites seed rows in the same database concurrently.
    const scope = { tenantIds: [tenantId] };
    // A second tenant with the same kind of rows: the scoped run must not
    // see or write them.
    const other = await seed(db);
    const [, openStamped, , paidNoTime] = invRows;
    const subStatus = async (id: string) =>
      (await db.select({ p: subscriptions.paymentStatus }).from(subscriptions).where(eq(subscriptions.id, id)))[0].p;
    const invPaidAt = async (id: string) =>
      (await db.select({ p: invoices.paidAt }).from(invoices).where(eq(invoices.id, id)))[0].p as Date | null;

    const dry = await repairLegacyInvoiceRows(db, scope);
    assert.equal(dry.mode, "dry-run");
    assert.equal(dry.counts.subscriptionsRepaired, 0);
    assert.equal(dry.counts.invoicePaidAtCleared, 0);
    assert.ok(dry.plan.subscriptionRepairs.some((r) => r.id === pastDue.id && r.to === "failed"));
    assert.ok(dry.plan.subscriptionsListedOnly.some((r) => r.id === active.id));
    assert.equal(dry.plan.subscriptionRepairs.some((r) => r.id === settled.id), false);
    assert.ok(dry.plan.invoicePaidAtClears.some((r) => r.id === openStamped.id));
    assert.ok(dry.plan.paidInvoicesMissingPaidAt.some((r) => r.id === paidNoTime.id));
    // Ids and counts only: no amounts or customer ids in the report.
    const serialized = JSON.stringify(dry);
    assert.equal(serialized.includes("cus_d7"), false);
    // The fixture amount (3999) may only appear as a JSON number or as an
    // amount-named field. A bare substring test also matched the random hex
    // ids the report is made of (a row UUID containing "3999").
    assert.equal(/[:\[,]\s*3999(?![0-9.])/.test(serialized), false);
    assert.equal(/amount/i.test(serialized), false);
    // Nothing was written.
    assert.equal(await subStatus(pastDue.id), "paid");
    assert.equal((await invPaidAt(openStamped.id))?.toISOString(), receiverClock.toISOString());

    assert.deepEqual(dry.counts, {
      subscriptionsToRepair: 1,
      subscriptionsRepaired: 0,
      subscriptionsListedOnly: 1,
      invoicePaidAtToClear: 1,
      invoicePaidAtCleared: 0,
      paidInvoicesMissingPaidAt: 1,
    });

    const applied = await repairLegacyInvoiceRows(db, { apply: true, ...scope });
    assert.equal(applied.mode, "apply");
    assert.equal(applied.counts.subscriptionsRepaired, 1);
    assert.equal(applied.counts.invoicePaidAtCleared, 1);
    assert.equal(await subStatus(pastDue.id), "failed");
    assert.equal(await invPaidAt(openStamped.id), null);
    // Listed-only and settled rows are untouched.
    assert.equal(await subStatus(active.id), "paid");
    assert.equal(await subStatus(settled.id), "paid");
    assert.equal(await invPaidAt(paidNoTime.id), null);

    assert.equal(await subStatus(other.pastDue.id), "paid", "another tenant's row is outside the scope");
    assert.equal(
      (await invPaidAt(other.invRows[1].id))?.toISOString(),
      other.receiverClock.toISOString(),
      "another tenant's invoice is outside the scope",
    );
    assert.equal(
      applied.plan.subscriptionRepairs.some((r) => r.id === other.pastDue.id),
      false,
    );

    const again = await repairLegacyInvoiceRows(db, { apply: true, ...scope });
    assert.equal(again.counts.subscriptionsRepaired, 0);
    assert.equal(again.counts.invoicePaidAtCleared, 0);
    assert.equal(again.plan.subscriptionRepairs.some((r) => r.id === pastDue.id), false);
    assert.equal(again.plan.invoicePaidAtClears.some((r) => r.id === openStamped.id), false);
    assert.equal(await subStatus(pastDue.id), "failed");
  } finally {
    await closeDb(db);
  }
});
