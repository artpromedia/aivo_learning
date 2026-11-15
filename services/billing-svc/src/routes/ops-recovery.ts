/**
 * Provider recovery + reconciliation read model (D06/R15).
 *
 * GET /api/billing/ops/recovery — per-rail inbox truth straight from the
 * durable inbox tables: exact status counts (received/processing/applied/
 * retryable/dead_letter), stale leases (processing past lease expiry),
 * backlog age, and each rail's ACTUAL replay capability (a rail without a
 * wired replay path says so — reconciliation owns those rows). The global
 * `ok` is true ONLY when every rail is clean; unrecoverable work is never
 * hidden behind a green banner. Plus the persisted reconciliation cursor
 * (sweep epoch, resume point, tail-reached).
 *
 * POST /api/billing/ops/recovery/replay — runs the SAME provider-inbox
 * replay pass the scheduler runs (stable per-row operation identity: the
 * inbox row key), returning per-rail effects. No optimistic clearing: the
 * response is what actually replayed / failed / stayed unrecoverable.
 */
import type { FastifyInstance } from "fastify";
import { sql } from "drizzle-orm";
import { billingJobCursors } from "@aivo/db";
import { eq } from "drizzle-orm";
import { createLogger } from "@aivo/observability";
import { Permission, requirePlatformPermission } from "../lib/platform-authz.js";
import { emitBillingAudit } from "../lib/audit.js";
import { APPLE_INBOX, GOOGLE_INBOX, STRIPE_INBOX } from "../lib/provider-inbox-rails.js";
import type { InboxTable } from "../lib/provider-inbox.js";
import { runProviderInboxReplay } from "../jobs/provider-inbox-replay.js";
import { getAppleReplayHook, getGoogleReplayHook } from "../lib/replay-hooks.js";
import { getStripe, StripeNotConfiguredError } from "../lib/stripe.js";
import { billingRouteLog } from "../lib/route-log.js";

const LOOSE = { type: "object", additionalProperties: true } as const;
const RECONCILIATION_JOB = "billing.daily-stripe-reconciliation";

async function railStats(db: any, spec: InboxTable) {
  const rows: Array<{ status: string; n: number; oldest: string | null; staleLeases: number }> = await db
    .select({
      status: spec.columns.status,
      n: sql<number>`count(*)`,
      oldest: sql<string | null>`min(${(spec.table as any).createdAt ?? (spec.table as any).receivedAt ?? spec.columns.nextAttemptAt})`,
      staleLeases: sql<number>`count(*) filter (where ${spec.columns.status} = 'processing' and ${spec.columns.leaseExpiresAt} < now())`,
    })
    .from(spec.table)
    .groupBy(spec.columns.status);
  const counts: Record<string, number> = {};
  let oldestUnapplied: string | null = null;
  let staleLeases = 0;
  for (const row of rows) {
    counts[String(row.status)] = Number(row.n);
    staleLeases += Number(row.staleLeases ?? 0);
    if (row.status !== "applied" && row.oldest) {
      if (!oldestUnapplied || row.oldest < oldestUnapplied) oldestUnapplied = row.oldest;
    }
  }
  return { counts, oldestUnapplied, staleLeases };
}

function stripeReplayCapable(): boolean {
  try {
    getStripe();
    return true;
  } catch (err) {
    if (err instanceof StripeNotConfiguredError) return false;
    throw err;
  }
}

const log = createLogger("billing-svc.ops-recovery");

export function registerOpsRecoveryRoutes(app: FastifyInstance, db: any): void {
  app.get(
    "/api/billing/ops/recovery",
    { schema: { response: { 200: LOOSE } } },
    async (req: any, reply: any) => {
      const me = await requirePlatformPermission(req, reply, Permission.BillingRead);
      if (!me) return;
      if (!db) return reply.code(503).send({ error: "database unavailable" });

      const capability: Record<string, { canReplay: boolean; note: string }> = {
        stripe: {
          canReplay: stripeReplayCapable(),
          note: stripeReplayCapable()
            ? "re-fetches the event from Stripe's API (30-day retention)"
            : "Stripe is not configured in this environment",
        },
        apple: {
          canReplay: getAppleReplayHook() !== null,
          note:
            getAppleReplayHook() !== null
              ? "re-verifies the stored signed payload through the cert chain"
              : "no replay hook registered — reconciliation owns Apple rows",
        },
        google: {
          canReplay: getGoogleReplayHook() !== null,
          note:
            getGoogleReplayHook() !== null
              ? "re-runs verify-then-write from the stored purchase token"
              : "no replay hook registered — reconciliation owns Google rows",
        },
      };

      const rails = [] as Array<Record<string, unknown>>;
      try {
        for (const spec of [STRIPE_INBOX, APPLE_INBOX, GOOGLE_INBOX]) {
          const stats = await railStats(db, spec);
          rails.push({
            rail: spec.rail,
            counts: stats.counts,
            staleLeases: stats.staleLeases,
            oldestUnappliedAt: stats.oldestUnapplied,
            replay: capability[spec.rail],
          });
        }
      } catch (err) {
        // A source that cannot be read is an outage view — never an empty
        // healthy queue.
        billingRouteLog.logger.error({ err }, "ops recovery read failed");
        return reply.code(503).send({ error: "recovery_read_unavailable" });
      }

      let cursorRow: any = null;
      try {
        [cursorRow] = await db
          .select()
          .from(billingJobCursors)
          .where(eq(billingJobCursors.jobName, RECONCILIATION_JOB))
          .limit(1);
      } catch {
        cursorRow = undefined; // table unreadable → unknown, stated below
      }

      // Global ok ONLY when every rail is clean — unrecoverable or
      // dead-letter work is never rolled up into a green banner.
      const railsOk = rails.every(
        (r: any) =>
          (r.counts.retryable ?? 0) === 0 &&
          (r.counts.dead_letter ?? 0) === 0 &&
          r.staleLeases === 0,
      );
      const reconciliation =
        cursorRow === undefined
          ? // B15: an unreadable cursor is DEGRADED durability — the sweep
            // may not be able to resume where it left off. Never green.
            { state: "unknown" as const, degraded: true }
          : cursorRow === null || !cursorRow
            ? { state: "never_ran" as const }
            : {
                state: cursorRow.cursor ? ("mid_sweep" as const) : ("tail_reached" as const),
                sweepEpoch: cursorRow.sweepEpoch,
                resumeCursorPresent: Boolean(cursorRow.cursor),
                updatedAt: cursorRow.updatedAt,
              };
      // B15: top-level ok requires the cursor state to be KNOWN — a green
      // banner over unknown reconciliation durability was the audited defect.
      const ok = railsOk && reconciliation.state !== "unknown";

      return {
        ok,
        railsOk,
        rails,
        reconciliation,
        generatedAt: new Date().toISOString(),
      };
    },
  );

  app.post(
    "/api/billing/ops/recovery/replay",
    { schema: { body: LOOSE, response: { 200: LOOSE } } },
    async (req: any, reply: any) => {
      const me = await requirePlatformPermission(req, reply, Permission.BillingManage);
      if (!me) return;
      if (!db) return reply.code(503).send({ error: "database unavailable" });
      const limit = Math.min(Math.max(Number((req.body as any)?.limit ?? 50), 1), 200);
      const result = await runProviderInboxReplay({ db, limit });
      // Operator-initiated replay is a sensitive billing mutation: record
      // who dispatched it and its honest per-rail effect in the audit trail.
      await emitBillingAudit(db, log, {
        eventType: "billing.recovery.replay_dispatched",
        userId: me.sub ?? null,
        details: {
          limit,
          replayed: result.replayed,
          failed: result.failed,
          unrecoverable: result.unrecoverable,
          leaseLost: result.leaseLost,
        },
      });
      // Honest per-rail effects — nothing is optimistically cleared, and a
      // lost lease (durable transition not committed here) is not clean.
      return {
        ok: result.failed === 0 && result.unrecoverable === 0 && result.leaseLost === 0,
        rails: result.rails,
        replayed: result.replayed,
        failed: result.failed,
        unrecoverable: result.unrecoverable,
        leaseLost: result.leaseLost,
      };
    },
  );
}
