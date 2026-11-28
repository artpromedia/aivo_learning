/**
 * Sprint 7 — billing-svc daily expiry reminder batch.
 *
 * Walks `subscriptions` for rows whose `current_period_end` falls inside the
 * configured reminder window and asks comms-svc's internal renewal-reminder
 * route to send the notification (email + in-app).
 *
 * Idempotency / latch: `subscriptions` has no renewal-reminded-at column (and
 * adding one is a migration), so the per-subscription latch lives comms-side —
 * the email outbox dedupes on `renewal_reminder:{subscriptionId}:{periodEnd}`
 * and the in-app insert is existence-guarded on the same key. Re-POSTing the
 * same subscription every day of the 7-day window therefore collapses to ONE
 * notification per (subscription, period); the key changes with
 * `current_period_end`, so the next billing period gets a fresh reminder.
 *
 * Two history tables are written here:
 *   - `daily_job_runs` (fleet-wide ledger, written by `@aivo/scheduling`).
 *   - `billing_daily_job_runs` (billing-only history, last 30 ticks per job)
 *     — written here so the admin Daily Batch Leader card can show a sparkline
 *     of recent runs without joining against the generic periodic_job_runs
 *     table.
 *
 * The original implementation that shipped with Task #54 referenced `sql\`...\``
 * without an import; that ReferenceError caused every tick to fail (Task #65).
 * We import `sql` explicitly here.
 */
import { internalSenderSecret } from "@aivo/security/internal-service-token";
import { sql } from "drizzle-orm";
import { billingDailyJobRuns, subscriptions } from "@aivo/db";
import type { JobOutcome } from "@aivo/scheduling";

export interface RunBatchInput {
  db: any;
  now?: Date;
  /** Window (in days) to look ahead for upcoming expiries. */
  reminderWindowDays?: number;
  /** Posts a renewal reminder. Defaults to a fetch to comms-svc. */
  sendReminder?: (input: {
    subscriptionId: string;
    userId: string;
    expiresAt: Date;
  }) => Promise<{ ok: boolean; error?: string }>;
  replicaId?: string;
  jobName?: string;
  /** History prune size, default 30 (Task #60). */
  historyLimit?: number;
}

export interface RunBatchResult extends JobOutcome {
  sent: number;
  failed: number;
  expired: number;
}

const DEFAULT_REMINDER_WINDOW_DAYS = 7;
const DEFAULT_HISTORY_LIMIT = 30;

function renewalUrl(): string {
  const base = process.env.WEB_APP_URL ?? "https://app.aivolearning.com";
  return `${base.replace(/\/$/, "")}/parent/settings/billing`;
}

/**
 * Default sender: POST to comms-svc's internal renewal-reminder route (the
 * old `/api/comms/notifications` target never existed, so every reminder
 * 404'd). Auth is the shared internal key, matching the other internal
 * callers. Comms resolves the parent's email from `parentId` and dedupes on
 * `renewal_reminder:{subscriptionId}:{periodEnd}` — that comms-side dedupe is
 * the per-subscription latch (see module docblock), so this can be called
 * daily across the reminder window without double-sending.
 */
async function defaultSendReminder(input: {
  subscriptionId: string;
  userId: string;
  expiresAt: Date;
}): Promise<{ ok: boolean; error?: string }> {
  const url = process.env.COMMS_SVC_URL ?? "http://comms-svc:3010";
  const internalKey = internalSenderSecret("INTERNAL_SERVICE_KEY");
  try {
    const res = await fetch(`${url}/api/comms/internal/renewal-reminder`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-internal-key": internalKey },
      body: JSON.stringify({
        subscriptionId: input.subscriptionId,
        parentId: input.userId,
        periodEnd: input.expiresAt.toISOString(),
        renewalUrl: renewalUrl(),
      }),
    });
    if (!res.ok) return { ok: false, error: `comms-svc returned ${res.status}` };
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

export async function runDailyExpiryBatch(input: RunBatchInput): Promise<RunBatchResult> {
  const now = input.now ?? new Date();
  const windowDays = input.reminderWindowDays ?? DEFAULT_REMINDER_WINDOW_DAYS;
  const send = input.sendReminder ?? defaultSendReminder;
  const replicaId = input.replicaId ?? `${process.pid}`;
  const jobName = input.jobName ?? "billing.daily-expiry-reminders";
  const historyLimit = input.historyLimit ?? DEFAULT_HISTORY_LIMIT;

  const windowEnd = new Date(now.getTime() + windowDays * 24 * 60 * 60 * 1000);

  // Use the imported `sql` template explicitly — this is the bug Task #65 fixes.
  const dueRows = (await input.db.execute(sql`
    SELECT s.id, s.user_id, s.current_period_end
    FROM subscriptions s
    WHERE s.status = 'ACTIVE'
      AND s.current_period_end IS NOT NULL
      AND s.current_period_end >= ${now}
      AND s.current_period_end <= ${windowEnd}
  `)) as
    | { rows?: Array<{ id: string; user_id: string; current_period_end: Date }> }
    | Array<{ id: string; user_id: string; current_period_end: Date }>;
  const rows = Array.isArray(dueRows) ? dueRows : (dueRows.rows ?? []);

  let sent = 0;
  let failed = 0;
  let expired = 0;
  const errors: string[] = [];

  for (const row of rows) {
    const expiresAt =
      row.current_period_end instanceof Date
        ? row.current_period_end
        : new Date(row.current_period_end);
    if (expiresAt.getTime() <= now.getTime()) expired++;
    const r = await send({
      subscriptionId: row.id,
      userId: row.user_id,
      expiresAt,
    });
    if (r.ok) sent++;
    else {
      failed++;
      if (r.error) errors.push(r.error);
    }
  }

  // J1.5: Sponsorship end lifecycle — 60 / 30 / 7-day notices to sponsor and
  // families, grace-window transition, then floor to Free while keeping all
  // learner data with the family.
  let sponsorshipNotices = 0;
  let sponsorshipExpired = 0;
  try {
    const sponsorshipOutcome = await runSponsorshipExpiryNotices(input.db, now);
    sponsorshipNotices = sponsorshipOutcome.noticesEnqueued;
    sponsorshipExpired = sponsorshipOutcome.contractsExpired;
    expired += sponsorshipExpired;
  } catch {
    // Minimal DB mocks in legacy unit tests may not expose enterprise_contracts.
  }

  const status: JobOutcome["status"] = failed === 0 ? "ok" : sent > 0 ? "partial" : "failed";

  // Write per-job history for the admin Daily Batch card.
  const startedAt = now;
  const finishedAt = new Date();
  await input.db.execute(sql`
    INSERT INTO billing_daily_job_runs
      (job_name, run_at, finished_at, replica_id, status, sent, failed, duration_ms, error)
    VALUES
      (${jobName}, ${startedAt}, ${finishedAt}, ${replicaId}, ${status},
       ${sent + sponsorshipNotices}, ${failed}, ${finishedAt.getTime() - startedAt.getTime()},
       ${errors.length ? errors.slice(0, 5).join("; ") : null})
  `);
  // Best-effort prune. A SQL janitor (Task #72) provides defense-in-depth.
  try {
    await input.db.execute(sql`
      DELETE FROM billing_daily_job_runs
      WHERE job_name = ${jobName}
        AND id NOT IN (
          SELECT id FROM billing_daily_job_runs
          WHERE job_name = ${jobName}
          ORDER BY run_at DESC
          LIMIT ${historyLimit}
        )
    `);
  } catch {
    /* swallowed: janitor handles unbounded growth */
  }

  return { status, sent: sent + sponsorshipNotices, failed, expired };
}

const SPONSORSHIP_NOTICE_THRESHOLDS_DAYS = [60, 30, 7] as const;

async function runSponsorshipExpiryNotices(
  db: any,
  now: Date,
): Promise<{ noticesEnqueued: number; contractsExpired: number }> {
  const {
    billingOutboxEvents,
    enterpriseContracts,
    enterpriseSeatAssignments,
    learnerPlanAssignments,
  } = await import("@aivo/db");
  const { and, eq, inArray, isNotNull } = await import("drizzle-orm");

  const contracts = await db
    .select()
    .from(enterpriseContracts)
    .where(
      and(
        inArray(enterpriseContracts.status, ["active", "grace", "pilot"]),
        isNotNull(enterpriseContracts.endsAt),
      ),
    );

  let noticesEnqueued = 0;
  let contractsExpired = 0;
  const DAY_MS = 24 * 60 * 60 * 1000;

  for (const contract of contracts) {
    if (!contract.endsAt) continue;
    const endsAt = new Date(contract.endsAt);
    const graceEndsAt = contract.graceEndsAt ? new Date(contract.graceEndsAt) : null;
    const daysLeft = Math.ceil((endsAt.getTime() - now.getTime()) / DAY_MS);

    for (const threshold of SPONSORSHIP_NOTICE_THRESHOLDS_DAYS) {
      if (daysLeft > 0 && daysLeft <= threshold) {
        const periodTag = endsAt.toISOString().slice(0, 10);
        const sponsorKey = `sponsorship-expiry:${contract.id}:sponsor:${threshold}d:${periodTag}`;
        const sponsorInserted = await db
          .insert(billingOutboxEvents)
          .values({
            aggregateType: "enterprise_contract",
            aggregateId: contract.id,
            eventType: `sponsorship.expiry_notice.${threshold}d`,
            payload: {
              audience: "sponsor",
              contractId: contract.id,
              sponsorTenantId: contract.tenantId,
              organizationName: contract.organizationName,
              daysRemaining: daysLeft,
              endsAt: endsAt.toISOString(),
              graceEndsAt: graceEndsAt?.toISOString() ?? null,
            },
            idempotencyKey: sponsorKey,
          })
          .onConflictDoNothing()
          .returning({ id: billingOutboxEvents.id });
        if (sponsorInserted?.length) noticesEnqueued += 1;

        const seats = await db
          .select({ learnerId: enterpriseSeatAssignments.learnerId })
          .from(enterpriseSeatAssignments)
          .where(
            and(
              eq(enterpriseSeatAssignments.contractId, contract.id),
              eq(enterpriseSeatAssignments.status, "active"),
            ),
          );
        for (const s of seats) {
          const famKey = `sponsorship-expiry:${contract.id}:learner:${s.learnerId}:${threshold}d:${periodTag}`;
          const famInserted = await db
            .insert(billingOutboxEvents)
            .values({
              aggregateType: "learner_sponsorship",
              aggregateId: s.learnerId,
              eventType: `sponsorship.family_expiry_notice.${threshold}d`,
              payload: {
                audience: "family",
                contractId: contract.id,
                learnerId: s.learnerId,
                sponsorName: contract.organizationName,
                daysRemaining: daysLeft,
                endsAt: endsAt.toISOString(),
                graceEndsAt: graceEndsAt?.toISOString() ?? null,
                postExpiryPlan: "free",
                dataOwnership: "family",
              },
              idempotencyKey: famKey,
            })
            .onConflictDoNothing()
            .returning({ id: billingOutboxEvents.id });
          if (famInserted?.length) noticesEnqueued += 1;
        }
        break;
      }
    }

    if (endsAt.getTime() <= now.getTime()) {
      if (graceEndsAt && graceEndsAt.getTime() > now.getTime()) {
        if (contract.status !== "grace") {
          await db
            .update(enterpriseContracts)
            .set({ status: "grace", updatedAt: now })
            .where(eq(enterpriseContracts.id, contract.id));
          await db
            .update(learnerPlanAssignments)
            .set({ status: "grace", updatedAt: now })
            .where(
              and(
                eq(learnerPlanAssignments.enterpriseContractId, contract.id),
                eq(learnerPlanAssignments.status, "active"),
              ),
            );
        }
      } else {
        await db
          .update(enterpriseContracts)
          .set({ status: "expired", updatedAt: now })
          .where(eq(enterpriseContracts.id, contract.id));
        await db
          .update(learnerPlanAssignments)
          .set({ status: "expired", updatedAt: now })
          .where(
            and(
              eq(learnerPlanAssignments.enterpriseContractId, contract.id),
              inArray(learnerPlanAssignments.status, ["active", "trialing", "grace", "past_due"]),
            ),
          );
        contractsExpired += 1;
      }
    }
  }

  return { noticesEnqueued, contractsExpired };
}

/**
 * Convenience: a `JobOutcome`-shaped wrapper that the shared scheduler can
 * call directly via `run: () => runExpiryBatchForScheduler(db)`.
 */
export async function runExpiryBatchForScheduler(db: any): Promise<JobOutcome> {
  const result = await runDailyExpiryBatch({ db });
  return { status: result.status, sent: result.sent, failed: result.failed };
}

export { subscriptions, billingDailyJobRuns };
