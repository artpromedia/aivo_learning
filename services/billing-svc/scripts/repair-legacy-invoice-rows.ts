/**
 * D7 — repair billing rows written by the old webhook behaviour
 * (`invoice.finalized` treated as a payment). Contract and rules:
 * `src/lib/legacy-invoice-repair.ts`.
 *
 * DRY RUN BY DEFAULT. Nothing is written unless `--apply` is passed.
 *
 *   pnpm --dir services/billing-svc exec tsx scripts/repair-legacy-invoice-rows.ts            # dry run
 *   pnpm --dir services/billing-svc exec tsx scripts/repair-legacy-invoice-rows.ts --apply    # write
 *   ... --json   # machine-readable report only
 *
 * Reads DATABASE_URL (its value is never printed). Prints counts and row ids
 * only — no amounts, no customer data. Idempotent: a second --apply run
 * writes nothing. Exit 0 on success, 1 on error, 2 on a usage error.
 */
import { createDb } from "@aivo/db";
import { repairLegacyInvoiceRows } from "../src/lib/legacy-invoice-repair.js";

const KNOWN = new Set(["--apply", "--json", "--help", "-h"]);
const argv = process.argv.slice(2);
const unknown = argv.filter((a) => !KNOWN.has(a));
if (unknown.length > 0) {
  // Never echo the argument: it could be a pasted credential.
  console.error(`unrecognized argument (${unknown.length}); usage: repair-legacy-invoice-rows.ts [--apply] [--json]`);
  process.exit(2);
}
if (argv.includes("--help") || argv.includes("-h")) {
  console.log("usage: repair-legacy-invoice-rows.ts [--apply] [--json]");
  process.exit(0);
}
const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is required");
  process.exit(1);
}

const ID_LIMIT = 200;

async function main(): Promise<void> {
  const db = createDb(url!);
  const report = await repairLegacyInvoiceRows(db, { apply: argv.includes("--apply") });
  if (argv.includes("--json")) {
    console.log(JSON.stringify(report, null, 2));
    return;
  }
  const c = report.counts;
  const ids = (label: string, list: string[]) => {
    console.log(`  ${label}: ${list.length}`);
    for (const id of list.slice(0, ID_LIMIT)) console.log(`    - ${id}`);
    if (list.length > ID_LIMIT) console.log(`    … ${list.length - ID_LIMIT} more (use --json)`);
  };
  console.log(`[repair-legacy-invoice-rows] ${report.mode === "apply" ? "APPLY" : "DRY RUN (no writes)"}`);
  ids(
    `subscriptions payment_status 'paid' over an unpaid latest invoice → provider-derived status (repaired=${c.subscriptionsRepaired})`,
    report.plan.subscriptionRepairs.map((r) => `${r.id} ${r.stripeSubscriptionId} latest=${r.latestInvoiceId} to=${r.to ?? "null"}`),
  );
  ids(
    "subscriptions listed only (provider status still derives 'paid'; check in Stripe)",
    report.plan.subscriptionsListedOnly.map((r) => `${r.id} ${r.stripeSubscriptionId} latest=${r.latestInvoiceId}`),
  );
  ids(
    `unpaid invoices with a receiver-clock paid_at → cleared (cleared=${c.invoicePaidAtCleared})`,
    report.plan.invoicePaidAtClears.map((r) => `${r.id} ${r.stripeInvoiceId}`),
  );
  ids(
    "paid invoices with no paid_at, listed only (needs Stripe status_transitions.paid_at)",
    report.plan.paidInvoicesMissingPaidAt.map((r) => `${r.id} ${r.stripeInvoiceId}`),
  );
}

main().then(
  () => process.exit(0),
  (err) => {
    console.error("[repair-legacy-invoice-rows] failed:", err instanceof Error ? err.message : String(err));
    process.exit(1);
  },
);
