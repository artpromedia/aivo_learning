/**
 * C06 — repair historical `sped_goal_observations` rows that were committed
 * without their `iep.goal_observation.recorded` outbox event (the pre-C06
 * split write in the direct human route).
 *
 * DRY RUN BY DEFAULT. Nothing is written unless `--apply` is passed.
 *
 *   pnpm --dir services/iep-svc exec tsx scripts/reconcile-observation-events.ts            # dry run, all tenants
 *   pnpm --dir services/iep-svc exec tsx scripts/reconcile-observation-events.ts --tenant <uuid> --limit 200
 *   pnpm --dir services/iep-svc exec tsx scripts/reconcile-observation-events.ts --apply    # writes, audited
 *   ... --json   # machine-readable report only (no table)
 *
 * Reads DATABASE_URL. See `src/lib/observation-event-reconciliation.ts` for
 * the contract (stored ids only, never a value; idempotent; excluded,
 * superseded and correction rows WITHOUT an announcing event are listed
 * under "needs decision" and never acted on; on apply, one hash-chained
 * audit row per repair, committed in the same transaction as the repair).
 *
 * Run id: `--run-id <id>` (e.g. the change ticket) or a uuid minted here.
 * An apply run prints `run <id>` BEFORE its first write, so a run that
 * fails part-way is always correlatable: every committed repair carries an
 * audit row with that run id, and the failure output lists the committed
 * subset, the failed candidate and the candidates not attempted (the
 * latter two are still candidates for the next run).
 * Exit code: 0 clean; 1 on any error (with `--json`, the failure report is
 * printed to stdout as JSON with a `failure` object and `applied` = the
 * committed subset).
 */
import { createDb } from "@aivo/db";
import {
  ReconciliationApplyError,
  reconcileObservationEvents,
  type ReconciliationPlan,
  type ReconciliationReport,
} from "../src/lib/observation-event-reconciliation.js";

interface CliArgs {
  apply: boolean;
  json: boolean;
  tenantId?: string;
  limit?: number;
  runId?: string;
}

function parseArgs(argv: string[]): CliArgs {
  const args: CliArgs = { apply: false, json: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a === "--apply") args.apply = true;
    else if (a === "--dry-run") args.apply = false;
    else if (a === "--json") args.json = true;
    else if (a === "--tenant") args.tenantId = argv[++i];
    else if (a === "--limit") args.limit = Number.parseInt(argv[++i] ?? "", 10);
    else if (a === "--run-id") args.runId = argv[++i];
    else if (a === "--help" || a === "-h") {
      console.log("usage: reconcile-observation-events.ts [--apply] [--tenant <uuid>] [--limit <n>] [--run-id <id>] [--json]");
      process.exit(0);
    } else {
      console.error(`unknown argument: ${a}`);
      process.exit(1);
    }
  }
  if (args.limit !== undefined && (!Number.isFinite(args.limit) || args.limit <= 0)) {
    console.error("--limit must be a positive integer");
    process.exit(1);
  }
  return args;
}

function printHuman(report: ReconciliationReport): void {
  const mode = report.mode === "dry_run" ? "DRY RUN (no writes)" : "APPLY";
  console.log(`[reconcile-observation-events] ${mode} run ${report.runId} at ${report.scannedAt}`);
  console.log(`  scope: tenant=${report.tenantId ?? "ALL"} limit=${report.limit}`);
  console.log(
    `  candidates=${report.candidates.length} (enqueue_missing_event=${report.summary.enqueue_missing_event}, bind_existing_event=${report.summary.bind_existing_event})`,
  );
  console.log(
    `  needs decision (never acted on)=${report.needsDecision.length} (excluded_without_event=${report.needsDecisionSummary.excluded_without_event}, superseded_without_event=${report.needsDecisionSummary.superseded_without_event}, correction_without_event=${report.needsDecisionSummary.correction_without_event})`,
  );
  console.log(
    `  live gaps beyond limit=${report.remainingBeyondLimit}; retired gaps beyond limit=${report.retiredBeyondLimit}; unlinked rows (not scanned)=${report.unlinkedRows}`,
  );
  if (report.candidates.length > 0) {
    console.table(
      report.candidates.map((c) => ({
        observationId: c.observationId,
        tenantId: c.tenantId,
        learnerId: c.learnerId,
        goalId: c.goalId,
        sourceEventId: c.sourceEventId,
        observedAt: c.observedAt,
        existingEventId: c.existingEventId ?? "",
        existingEventType: c.existingEventType ?? "",
        action: c.action,
      })),
    );
  }
  if (report.needsDecision.length > 0) {
    console.log("  needs decision:");
    console.table(
      report.needsDecision.map((c) => ({
        observationId: c.observationId,
        tenantId: c.tenantId,
        learnerId: c.learnerId,
        goalId: c.goalId,
        sourceEventId: c.sourceEventId,
        observedAt: c.observedAt,
        reason: c.reason,
      })),
    );
  }
  if (report.applied) {
    console.log(
      `  applied: enqueued=${report.applied.enqueued.length} bound=${report.applied.bound.length} alreadyRepaired=${report.applied.alreadyRepaired.length} needsDecision(untouched)=${report.needsDecision.length} auditRows=${report.applied.auditRowIds.length}`,
    );
  }
}

/** Printed before the first write of an apply run (stderr under `--json` so stdout stays one JSON document). */
function announceApply(plan: ReconciliationPlan, json: boolean): void {
  const line = `[reconcile-observation-events] APPLY run ${plan.runId} starting at ${new Date().toISOString()}: tenant=${plan.tenantId ?? "ALL"} candidates=${plan.candidates.length} (enqueue_missing_event=${plan.summary.enqueue_missing_event}, bind_existing_event=${plan.summary.bind_existing_event}) — every committed repair is audited under this run id`;
  if (json) console.error(line);
  else console.log(line);
}

function printFailure(err: ReconciliationApplyError, plan: ReconciliationPlan | null, json: boolean): void {
  const committed = [
    ...err.partial.enqueued.map((e) => ({ ...e, action: "enqueue_missing_event" as const })),
    ...err.partial.bound.map((b) => ({ ...b, action: "bind_existing_event" as const })),
  ];
  if (json) {
    const failureReport = {
      ...(plan ?? { runId: err.runId }),
      mode: "apply" as const,
      applied: err.partial,
      failure: {
        message: err.message,
        failedCandidate: err.failed,
        notAttempted: err.notAttempted,
        committedCount: committed.length,
        auditRowIds: err.partial.auditRowIds,
      },
    };
    console.log(JSON.stringify(failureReport, null, 2));
    return;
  }
  console.error(`[reconcile-observation-events] APPLY run ${err.runId} FAILED: ${err.message}`);
  console.error(
    `  committed and audited before the failure: ${committed.length} repair(s) (auditRows=${err.partial.auditRowIds.length}); alreadyRepaired=${err.partial.alreadyRepaired.length}`,
  );
  if (committed.length > 0) console.table(committed);
  console.error(`  failed candidate (rolled back, still a candidate): ${err.failed.observationId} (${err.failed.action}, tenant ${err.failed.tenantId})`);
  console.error(`  not attempted (still candidates): ${err.notAttempted.length}${err.notAttempted.length > 0 ? ` — ${err.notAttempted.join(", ")}` : ""}`);
  console.error(`  re-run with the same scope to repair the rest; audit rows for run ${err.runId} name every repair this run committed.`);
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("DATABASE_URL is required");
    process.exit(1);
  }
  const db = createDb(url, { max: 2 });
  // Minted here (not inside the plan) so the operator sees it before any
  // write and can correlate a partially applied run.
  const runId = args.runId ?? crypto.randomUUID();
  let plan: ReconciliationPlan | null = null;
  try {
    const report = await reconcileObservationEvents(db, {
      dryRun: !args.apply,
      tenantId: args.tenantId,
      limit: args.limit,
      runId,
      beforeApply: (p) => {
        plan = p;
        announceApply(p, args.json);
      },
    });
    if (args.json) console.log(JSON.stringify(report, null, 2));
    else printHuman(report);
  } catch (err) {
    if (err instanceof ReconciliationApplyError) {
      printFailure(err, plan, args.json);
      process.exitCode = 1;
    } else {
      throw err;
    }
  } finally {
    // postgres-js pool behind drizzle: end it so the process exits.
    const client = (db as unknown as { $client?: { end?: () => Promise<void> } }).$client;
    await client?.end?.();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
