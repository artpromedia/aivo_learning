/**
 * Audit — and, for the one unambiguous class, repair — IEP plan heads left
 * inconsistent by the pre-unification activation paths.
 *
 * DRY RUN BY DEFAULT. Nothing is written unless `--apply` is passed.
 *
 *   pnpm --dir services/iep-svc exec tsx scripts/reconcile-plan-heads.ts                     # dry run, all tenants
 *   pnpm --dir services/iep-svc exec tsx scripts/reconcile-plan-heads.ts --tenant <uuid> --limit 200
 *   pnpm --dir services/iep-svc exec tsx scripts/reconcile-plan-heads.ts --apply --run-id CHG-123
 *   pnpm --dir services/iep-svc exec tsx scripts/reconcile-plan-heads.ts --revert CHG-123    # undo that run
 *   ... --json   # machine-readable report only
 *
 * Reads DATABASE_URL. Contract: `src/lib/plan-head-audit.ts`. Only
 * `pointer_mismatch` (exactly one active version; the plan's pointer is empty
 * or names another row) is ever repaired. Every other finding is listed under
 * "needs decision" with ids and states only, and is never acted on.
 * An apply run prints `run <id>` before its first write. Exit code 0 clean,
 * 1 on error.
 */
import { createDb } from "@aivo/db";
import { reconcilePlanHeads, revertPlanHeadRun } from "../src/lib/plan-head-audit.js";

const argv = process.argv.slice(2);
const flag = (name: string) => argv.includes(name);
const value = (name: string) => (argv.includes(name) ? argv[argv.indexOf(name) + 1] : undefined);
if (flag("--help") || flag("-h")) {
  console.log("usage: reconcile-plan-heads.ts [--apply] [--tenant <uuid>] [--limit <n>] [--run-id <id>] [--revert <run-id>] [--json]");
  process.exit(0);
}
const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is required");
  process.exit(1);
}
const limit = value("--limit") ? Number.parseInt(value("--limit")!, 10) : undefined;
if (limit !== undefined && (!Number.isFinite(limit) || limit <= 0)) {
  console.error("--limit must be a positive integer");
  process.exit(1);
}

async function main(): Promise<void> {
  const db = createDb(url!);
  const revert = value("--revert");
  if (revert) {
    const result = await revertPlanHeadRun(db, revert);
    if (flag("--json")) console.log(JSON.stringify(result, null, 2));
    else console.log(`[reconcile-plan-heads] REVERT run ${revert}: reverted=${result.reverted.length} skipped=${result.skipped.length}`);
    return;
  }
  const runId = value("--run-id") ?? crypto.randomUUID();
  if (flag("--apply")) console.log(`run ${runId}`);
  const report = await reconcilePlanHeads(db, { apply: flag("--apply"), tenantId: value("--tenant"), limit, runId });
  if (flag("--json")) {
    console.log(JSON.stringify(report, null, 2));
    return;
  }
  console.log(`[reconcile-plan-heads] ${report.mode === "apply" ? "APPLY" : "DRY RUN (no writes)"} run ${report.runId} at ${report.scannedAt}`);
  console.log(`  scope: tenant=${report.tenantId ?? "ALL"} limit=${report.limit} plans scanned=${report.plansScanned}`);
  console.log(`  repairable (pointer_mismatch)=${report.candidates.length} applied=${report.applied.length}`);
  console.log(`  needs decision (never acted on)=${report.needsDecision.length}`);
  for (const [kind, count] of Object.entries(report.summary)) if (count > 0) console.log(`    ${kind}: ${count}`);
  for (const f of report.needsDecision.slice(0, 50)) console.log(`    - ${f.kind} plan=${f.planId} lifecycle=${f.lifecycleState} activeVersions=${f.activeVersionIds.length}`);
}

main().then(
  () => process.exit(0),
  (err) => {
    console.error("[reconcile-plan-heads] failed:", err instanceof Error ? err.message : String(err));
    process.exit(1);
  },
);
