/**
 * One-off re-drive for assessment syncs parked by the "I'm not sure" bug
 * (BD-1 item 1).
 *
 * Before the knowledge-state → "unknown" mapping landed in
 * `server/services/assessment/sync.ts`, a parent/caregiver submission whose
 * communication-mode / device-interaction / response-method answer carried
 * only a knowledge state ("I'm not sure", "Not yet observed", "Doesn't
 * apply") failed canonical delivery with the NON-RETRYABLE reason
 * `missing_access_profile_fields`. The outbox row parked as `failed`, the
 * assessment surfaced `sync_failed`, and readiness never flipped — for good.
 *
 * This script re-queues EXACTLY those rows (status `failed`, lastError
 * `missing_access_profile_fields`) so the fixed builder re-delivers them.
 * Idempotent:
 *   - re-queuing an already re-queued row is a no-op (status filter);
 *   - delivery itself dedupes on clientAssessmentId end-to-end, so a row that
 *     somehow synced through another path replays as an idempotent no-op.
 *
 * Usage (from apps/web — NEVER against a shared environment without the
 * operator runbook):
 *   pnpm tsx scripts/redrive-missing-access-syncs.ts            # dry-run
 *   pnpm tsx scripts/redrive-missing-access-syncs.ts --commit   # re-queue
 *   pnpm tsx scripts/redrive-missing-access-syncs.ts --commit --drain  # + drain now
 */
import { and, eq, inArray } from "drizzle-orm";
import { assessmentSyncOutbox, learnerAssessments } from "@/server/db/schema";

export const REDRIVE_REASON = "missing_access_profile_fields";

interface DbLike {
  select: (...args: unknown[]) => any;
  update: (table: unknown) => any;
}

export interface RedriveResult {
  scanned: number;
  requeued: number;
  rows: Array<{ id: string; assessmentId: string; learnerId: string }>;
}

/**
 * Core re-drive — injectable db so it unit-tests without a database. In
 * dry-run (`commit:false`) it reports what WOULD be re-queued and writes
 * nothing.
 */
export async function redriveMissingAccessSyncs(
  db: DbLike,
  opts: { commit: boolean; now?: Date },
): Promise<RedriveResult> {
  const now = opts.now ?? new Date();
  const parked = await db
    .select({
      id: assessmentSyncOutbox.id,
      assessmentId: assessmentSyncOutbox.assessmentId,
      learnerId: assessmentSyncOutbox.learnerId,
    })
    .from(assessmentSyncOutbox)
    .where(
      and(
        eq(assessmentSyncOutbox.status, "failed"),
        eq(assessmentSyncOutbox.lastError, REDRIVE_REASON),
      ),
    );

  if (!opts.commit || parked.length === 0) {
    return { scanned: parked.length, requeued: 0, rows: parked };
  }

  const requeued = await db
    .update(assessmentSyncOutbox)
    .set({ status: "pending", attempts: 0, nextAttemptAt: now, lastError: null, updatedAt: now })
    .where(
      and(
        eq(assessmentSyncOutbox.status, "failed"),
        eq(assessmentSyncOutbox.lastError, REDRIVE_REASON),
      ),
    )
    .returning({
      id: assessmentSyncOutbox.id,
      assessmentId: assessmentSyncOutbox.assessmentId,
      learnerId: assessmentSyncOutbox.learnerId,
    });

  if (requeued.length > 0) {
    await db
      .update(learnerAssessments)
      .set({ syncStatus: "sync_pending", syncError: null, updatedAt: now })
      .where(
        inArray(
          learnerAssessments.id,
          requeued.map((r: { assessmentId: string }) => r.assessmentId),
        ),
      );
  }

  return { scanned: parked.length, requeued: requeued.length, rows: requeued };
}

async function main() {
  const commit = process.argv.includes("--commit");
  const drain = process.argv.includes("--drain");
  const { getDb } = await import("@/server/db/client");
  const db = await getDb();
  const result = await redriveMissingAccessSyncs(db as unknown as DbLike, { commit });
  console.log(
    `[redrive-missing-access-syncs] ${commit ? "COMMIT" : "DRY-RUN"}: ` +
      `${result.scanned} parked row(s), ${result.requeued} re-queued.`,
  );
  for (const row of result.rows) {
    console.log(`  outbox=${row.id} assessment=${row.assessmentId} learner=${row.learnerId}`);
  }
  if (commit && drain && result.requeued > 0) {
    const { processAssessmentOutbox } = await import("@/server/services/assessment/outbox");
    const summary = await processAssessmentOutbox(db, { limit: result.requeued });
    console.log(
      `[redrive-missing-access-syncs] drained: delivered=${summary.delivered} ` +
        `retried=${summary.retried} failed=${summary.failed}`,
    );
  }
}

// Only run as a script — importing the module (tests) never touches a DB.
const invokedDirectly = process.argv[1]?.includes("redrive-missing-access-syncs");
if (invokedDirectly) {
  main().catch((err) => {
    console.error("[redrive-missing-access-syncs] failed:", err);
    process.exit(1);
  });
}
