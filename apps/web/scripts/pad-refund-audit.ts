/**
 * AIVO Pad historical refund audit (B05).
 *
 * Before B05 the platform-admin refund handler set reservations to `refunded`
 * without calling the payment provider. Migration 0067 records every such row
 * as an `unverified` legacy refund operation. This script checks each one
 * against provider evidence and prints a discrepancy report with a proposed
 * repair per row.
 *
 * It NEVER sends a refund. With --apply it records provider evidence on rows
 * the provider confirms (operation → succeeded with the provider refund id),
 * and nothing else; discrepancies stay unverified for a person to resolve.
 *
 * Usage (from apps/web):
 *   pnpm tsx scripts/pad-refund-audit.ts                 # report only (JSON)
 *   pnpm tsx scripts/pad-refund-audit.ts --apply         # + record confirmed evidence
 *
 * DATABASE_URL selects the web Postgres; STRIPE_SECRET_KEY enables Stripe
 * lookups (read-only `refunds.list`). See docs/runbooks/pad-deposit-refunds.md.
 */
async function main() {
  const apply = process.argv.includes("--apply");
  const { getDb } = await import("@/server/db/client");
  const { auditHistoricalPadRefunds } = await import("@/server/services/marketing/pad-deposit-refunds");
  const db = await getDb();
  const rows = await auditHistoricalPadRefunds(db, { apply, actor: { id: "pad-refund-audit-script", role: "system" } });
  const summary: Record<string, number> = {};
  for (const r of rows) summary[r.finding] = (summary[r.finding] ?? 0) + 1;
  console.log(JSON.stringify({ mode: apply ? "apply" : "report", total: rows.length, summary, rows }, null, 2));
}

const invokedDirectly = typeof process !== "undefined" && process.argv[1]?.includes("pad-refund-audit");
if (invokedDirectly) {
  main().catch((err) => {
    console.error("[pad-refund-audit] failed:", err);
    process.exit(1);
  });
}
