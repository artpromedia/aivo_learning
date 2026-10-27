/**
 * IX04 — the passback drain (contract §F1). Run by the fleet-safe,
 * advisory-locked cron `integration.lms-passback-drain` (src/index.ts) and
 * directly by tests / the e2e drain hook.
 *
 * One pass:
 *   0. SETTLE: pending/failed rows whose assignment the teacher archived are
 *      marked `skipped` / `assignment_inactive` (archived work posts nothing,
 *      and those rows must not sit at the head of the queue forever).
 *   1. CLAIM (one short transaction): pending/failed rows whose
 *      next_attempt_at is due, oldest first, `FOR UPDATE SKIP LOCKED` (two
 *      replicas never take the same row). Eligibility is part of the SQL —
 *      the assignment must be `active` (same tenant) and its provider's flag
 *      on (lti → lti13; API → classroomSync AND classroomSyncSubmissions) —
 *      so ineligible rows are never counted against LIMIT and can never
 *      starve eligible ones. Rows of a provider whose flag is off wait
 *      untouched. Claimed rows get a 5-minute lease (next_attempt_at = now +
 *      5 min) so a crash mid-write retries later instead of never.
 *   2. PROCESS each claimed row outside the claim transaction, oldest
 *      occurred_at first: a row with a NEWER (occurred_at) posted, pending or
 *      failed row for the same assignment + learner is `skipped` /
 *      `superseded` (Classroom / Canvas / Schoology grades are plain "set
 *      grade" calls with no timestamp, so a delayed retry must never
 *      overwrite a newer grade); otherwise resolve the learner's LMS identity
 *      (no link → skipped `learner_not_linked`), attempts += 1, write through
 *      the provider writer, apply the outcome (posted / failed-with-backoff /
 *      dead / skipped).
 *
 * Idempotent per attempt: a posted/dead/skipped row is never claimed again,
 * and every update is conditioned on the row still being in the state the
 * claim saw. Logs carry ids and machine codes only — never a body, a score
 * explanation, a name or an email.
 */
import { and, asc, eq, gt, inArray, lte } from "drizzle-orm";
import { lmsAssignments, lmsPassbackAttempts } from "@aivo/db";
import type { OutboundLookup } from "@aivo/security/outbound-url";
import { isFeatureEnabled, type GatedFeature } from "../lib/feature-gate.js";
import { attemptPatchFor, type WriteOutcome } from "./outcome.js";
import { findLearnerExternalUserId } from "./links.js";
import { writerFor, type PassbackAssignmentRow, type PassbackAttemptRow } from "./writers.js";

export const LMS_PASSBACK_DRAIN_JOB = "integration.lms-passback-drain";
export const CLAIM_LEASE_MS = 5 * 60 * 1000;

export interface DrainLog {
  info: (data: Record<string, unknown>, msg?: string) => void;
  warn?: (data: Record<string, unknown>, msg?: string) => void;
}

export interface DrainOptions {
  now?: Date;
  fetchImpl?: typeof fetch;
  limit?: number;
  log?: DrainLog;
  lookup?: OutboundLookup;
  /** Flag reader override (tests); defaults to the env-backed gate. */
  isEnabled?: (feature: GatedFeature) => boolean;
  random?: () => number;
}

export interface DrainResult {
  status: "ok" | "partial";
  sent: number;
  failed: number;
  walked: number;
  errors: number;
  /** Rows settled as skipped/assignment_inactive this pass. */
  settled: number;
}

export function providerEnabled(provider: string, isEnabled: (f: GatedFeature) => boolean): boolean {
  if (provider === "lti") return isEnabled("lti13");
  return isEnabled("classroomSync") && isEnabled("classroomSyncSubmissions");
}

const ALL_PROVIDERS = ["lti", "google_classroom", "canvas", "schoology"] as const;

/** The providers whose flag is on right now (the claim filters on these in SQL). */
export function enabledProviders(isEnabled: (f: GatedFeature) => boolean): string[] {
  return ALL_PROVIDERS.filter((p) => providerEnabled(p, isEnabled));
}

/**
 * Is there a newer (occurred_at) row for the same assignment + learner that
 * has posted or may still post? Then this row's grade is stale.
 */
async function isSuperseded(db: any, attempt: any): Promise<boolean> {
  const [newer] = await db
    .select({ id: lmsPassbackAttempts.id })
    .from(lmsPassbackAttempts)
    .where(
      and(
        eq(lmsPassbackAttempts.tenantId, attempt.tenantId),
        eq(lmsPassbackAttempts.assignmentId, attempt.assignmentId),
        eq(lmsPassbackAttempts.learnerId, attempt.learnerId),
        gt(lmsPassbackAttempts.occurredAt, new Date(attempt.occurredAt)),
        inArray(lmsPassbackAttempts.status, ["posted", "pending", "failed"]),
      ),
    )
    .limit(1);
  return !!newer;
}

export async function drainLmsPassbackOnce(db: any, opts: DrainOptions = {}): Promise<DrainResult> {
  const now = opts.now ?? new Date();
  const limit = Math.max(1, Math.min(opts.limit ?? 50, 500));
  const isEnabled = opts.isEnabled ?? isFeatureEnabled;
  const log = opts.log;

  // 0. Settle rows of archived assignments (they post nothing, ever).
  const settledRows: Array<{ id: string }> = await db
    .update(lmsPassbackAttempts)
    .set({ status: "skipped", lastError: "assignment_inactive", updatedAt: now })
    .where(
      and(
        inArray(lmsPassbackAttempts.status, ["pending", "failed"]),
        inArray(
          lmsPassbackAttempts.assignmentId,
          db.select({ id: lmsAssignments.id }).from(lmsAssignments).where(eq(lmsAssignments.status, "archived")),
        ),
      ),
    )
    .returning({ id: lmsPassbackAttempts.id });
  if (settledRows.length > 0) {
    log?.info(
      { job: LMS_PASSBACK_DRAIN_JOB, settled: settledRows.length, code: "assignment_inactive" },
      "lms_passback.settled",
    );
  }

  // 1. Claim — eligibility in SQL, before ORDER BY / LIMIT.
  const providers = enabledProviders(isEnabled);
  const claimed: Array<{ attempt: any; assignment: any }> =
    providers.length === 0
      ? []
      : await db.transaction(async (tx: any) => {
          const rows = await tx
            .select({ attempt: lmsPassbackAttempts, assignment: lmsAssignments })
            .from(lmsPassbackAttempts)
            .innerJoin(
              lmsAssignments,
              and(
                eq(lmsAssignments.id, lmsPassbackAttempts.assignmentId),
                eq(lmsAssignments.tenantId, lmsPassbackAttempts.tenantId),
              ),
            )
            .where(
              and(
                inArray(lmsPassbackAttempts.status, ["pending", "failed"]),
                lte(lmsPassbackAttempts.nextAttemptAt, now),
                eq(lmsAssignments.status, "active"),
                inArray(lmsAssignments.provider, providers as any),
              ),
            )
            .orderBy(asc(lmsPassbackAttempts.nextAttemptAt))
            .limit(limit)
            .for("update", { of: lmsPassbackAttempts, skipLocked: true });
          if (rows.length > 0) {
            await tx
              .update(lmsPassbackAttempts)
              .set({ nextAttemptAt: new Date(now.getTime() + CLAIM_LEASE_MS), updatedAt: now })
              .where(
                inArray(
                  lmsPassbackAttempts.id,
                  (rows as any[]).map((r) => r.attempt.id),
                ),
              );
          }
          return rows;
        });
  // Oldest completion first, so within one pass an older row sees the newer
  // one still pending and stands down instead of writing after it.
  claimed.sort((a, b) => new Date(a.attempt.occurredAt).getTime() - new Date(b.attempt.occurredAt).getTime());

  const result: DrainResult = {
    status: "ok",
    sent: 0,
    failed: 0,
    walked: claimed.length,
    errors: 0,
    settled: settledRows.length,
  };
  for (const { attempt, assignment } of claimed) {
    let outcome: WriteOutcome;
    let attempts = Number(attempt.attempts);
    try {
      if (await isSuperseded(db, attempt)) {
        outcome = { kind: "skipped", code: "superseded" };
      } else {
        const externalUserId = await findLearnerExternalUserId(db, {
          tenantId: attempt.tenantId,
          provider: assignment.provider,
          issuer: assignment.issuer ?? "",
          learnerId: attempt.learnerId,
          connectionId: assignment.connectionId,
        });
        if (!externalUserId) {
          outcome = { kind: "skipped", code: "learner_not_linked" };
        } else {
          attempts += 1;
          const writer = writerFor(assignment.provider);
          outcome = await writer(
            { db, fetchImpl: opts.fetchImpl, lookup: opts.lookup },
            {
              attempt: attempt as PassbackAttemptRow,
              assignment: assignment as PassbackAssignmentRow,
              externalUserId,
            },
          );
        }
      }
    } catch {
      // An unexpected local failure (DB hiccup, credential decrypt) is
      // transient by default — the row retries with backoff, never vanishes.
      attempts = Math.max(attempts, Number(attempt.attempts) + 1);
      outcome = { kind: "retry", code: "internal_error" };
      result.errors += 1;
    }

    const patch = attemptPatchFor(outcome, {
      attempts,
      maxAttempts: Number(attempt.maxAttempts),
      now: new Date(),
      random: opts.random,
    });
    await db
      .update(lmsPassbackAttempts)
      .set({
        status: patch.status,
        attempts: patch.attempts,
        lastStatusCode: patch.lastStatusCode,
        lastError: patch.lastError,
        ...(patch.nextAttemptAt ? { nextAttemptAt: patch.nextAttemptAt } : {}),
        ...(patch.postedAt ? { postedAt: patch.postedAt } : {}),
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(lmsPassbackAttempts.id, attempt.id),
          inArray(lmsPassbackAttempts.status, ["pending", "failed"]),
        ),
      );
    if (patch.status === "posted") result.sent += 1;
    else if (patch.status === "dead" || patch.status === "failed") result.failed += 1;
    log?.info(
      {
        job: LMS_PASSBACK_DRAIN_JOB,
        attemptId: attempt.id,
        provider: assignment.provider,
        outcome: patch.status,
        code: patch.lastError ?? "ok",
        statusCode: patch.lastStatusCode,
        attempts: patch.attempts,
      },
      "lms_passback.attempt",
    );
  }
  if (result.failed > 0 || result.errors > 0) result.status = "partial";
  return result;
}
