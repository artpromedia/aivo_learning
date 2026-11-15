/**
 * O21 — give legacy tutor add-on `grace_period` rows with a NULL
 * `grace_ends_at` an end date (`deactivated_at + 7 days`), so the
 * `billing.addon-grace-expiry` job ends them. Contract and rules:
 * `src/lib/legacy-grace-backfill.ts`.
 *
 * DRY RUN BY DEFAULT. Nothing is written unless `--apply` is passed.
 *
 *   pnpm --dir services/billing-svc exec tsx scripts/backfill-legacy-grace-ends-at.ts            # dry run: count + tenant ids
 *   pnpm --dir services/billing-svc exec tsx scripts/backfill-legacy-grace-ends-at.ts --apply    # write
 *   ... --json   # machine-readable report only
 *
 * Running it against production, and telling the affected customers before
 * --apply, are operator steps (decision sheet O21; operator checklist
 * step 23 counts the grace rows and notifies customers).
 *
 * Reads DATABASE_URL (its value is never printed). Prints counts, tenant ids
 * and row ids only — never a customer name, email or other contact detail.
 * Idempotent: a second --apply run writes nothing. Exit 0 on success, 1 on
 * error (a tenant whose write failed included), 2 on a usage error.
 */
import { createDb } from "@aivo/db";
import { backfillLegacyGraceEndsAt } from "../src/lib/legacy-grace-backfill.js";

const KNOWN = new Set(["--apply", "--json", "--help", "-h"]);
const argv = process.argv.slice(2);
const unknown = argv.filter((a) => !KNOWN.has(a));
if (unknown.length > 0) {
  // Never echo the argument: it could be a pasted credential.
  console.error(`unrecognized argument (${unknown.length}); usage: backfill-legacy-grace-ends-at.ts [--apply] [--json]`);
  process.exit(2);
}
if (argv.includes("--help") || argv.includes("-h")) {
  console.log("usage: backfill-legacy-grace-ends-at.ts [--apply] [--json]");
  process.exit(0);
}
const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is required");
  process.exit(1);
}

const ID_LIMIT = 200;

async function main(): Promise<number> {
  const db = createDb(url!);
  const report = await backfillLegacyGraceEndsAt(db, { apply: argv.includes("--apply") });
  if (argv.includes("--json")) {
    console.log(JSON.stringify(report, null, 2));
    return report.counts.failedTenants > 0 ? 1 : 0;
  }
  const c = report.counts;
  console.log(`[backfill-legacy-grace-ends-at] ${report.mode === "apply" ? "APPLY" : "DRY RUN (no writes)"}`);
  console.log(`  grace_period rows with NULL grace_ends_at: ${c.nullEndRows}`);
  console.log(
    `  backfillable (deactivated_at + 7 days): ${c.backfillable}, of which already past their end and ended by the next job run: ${c.endedOnBackfill}`,
  );
  console.log(`  affected tenants: ${report.tenants.length}`);
  for (const t of report.tenants.slice(0, ID_LIMIT)) {
    console.log(`    - ${t.tenantId} rows=${t.rows} ended=${t.endedOnBackfill}`);
  }
  if (report.tenants.length > ID_LIMIT) console.log(`    … ${report.tenants.length - ID_LIMIT} more (use --json)`);
  console.log(`  listed only (no deactivated_at, never written): ${c.listedOnly}`);
  for (const r of report.listedOnly.slice(0, ID_LIMIT)) console.log(`    - ${r.id} tenant=${r.tenantId}`);
  if (report.listedOnly.length > ID_LIMIT) console.log(`    … ${report.listedOnly.length - ID_LIMIT} more (use --json)`);
  if (report.mode === "apply") {
    console.log(`  backfilled: ${c.backfilled}; tenants failed (untouched, re-run to retry): ${c.failedTenants}`);
  }
  return c.failedTenants > 0 ? 1 : 0;
}

main().then(
  (code) => process.exit(code),
  (err) => {
    console.error("[backfill-legacy-grace-ends-at] failed:", err instanceof Error ? err.message : String(err));
    process.exit(1);
  },
);
