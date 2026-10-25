/**
 * IX04 — the passback drain (contract §F1). Run by the fleet-safe,
 * advisory-locked cron `integration.lms-passback-drain` (src/index.ts) and
 * directly by tests / the e2e drain hook.
 *
 * One pass:
 *   1. CLAIM (one short transaction): pending/failed rows whose
 *      next_attempt_at is due, oldest first, `FOR UPDATE SKIP LOCKED` (two
 *      replicas never take the same row). Rows whose provider flag is off
 *      (lti → lti13; API → classroomSync AND classroomSyncSubmissions) or
 *      whose assignment is no longer `active` are left untouched. Claimed rows
 *      get a 5-minute lease (next_attempt_at = now + 5 min) so a crash
 *      mid-write retries later instead of never.
 *   2. PROCESS each claimed row outside the claim transaction: resolve the
 *      learner's LMS identity (no link → skipped `learner_not_linked`),
 *      attempts += 1, write through the provider writer, apply the outcome
 *      (posted / failed-with-backoff / dead / skipped).
 *
 * Idempotent per attempt: a posted/dead/skipped row is never claimed again,
 * and every update is conditioned on the row still being in the state the
 * claim saw. Logs carry ids and machine codes only — never a body, a score
 * explanation, a name or an email.
 */
import { and, asc, eq, inArray, lte } from "drizzle-orm";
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
}

export function providerEnabled(provider: string, isEnabled: (f: GatedFeature) => boolean): boolean {
  if (provider === "lti") return isEnabled("lti13");
  return isEnabled("classroomSync") && isEnabled("classroomSyncSubmissions");
}

export async function drainLmsPassbackOnce(db: any, opts: DrainOptions = {}): Promise<DrainResult> {
  const now = opts.now ?? new Date();
  const limit = Math.max(1, Math.min(opts.limit ?? 50, 500));
  const isEnabled = opts.isEnabled ?? isFeatureEnabled;
  const log = opts.log;

  const claimed: Array<{ attempt: any; assignment: any }> = await db.transaction(async (tx: any) => {
    const rows = await tx
      .select({ attempt: lmsPassbackAttempts, assignment: lmsAssignments })
      .from(lmsPassbackAttempts)
      .innerJoin(lmsAssignments, eq(lmsAssignments.id, lmsPassbackAttempts.assignmentId))
      .where(
        and(
          inArray(lmsPassbackAttempts.status, ["pending", "failed"]),
          lte(lmsPassbackAttempts.nextAttemptAt, now),
        ),
      )
      .orderBy(asc(lmsPassbackAttempts.nextAttemptAt))
      .limit(limit)
      .for("update", { of: lmsPassbackAttempts, skipLocked: true });
    const eligible = (rows as any[]).filter(
      (r) =>
        r.assignment.tenantId === r.attempt.tenantId &&
        r.assignment.status === "active" &&
        providerEnabled(r.assignment.provider, isEnabled),
    );
    if (eligible.length > 0) {
      await tx
        .update(lmsPassbackAttempts)
        .set({ nextAttemptAt: new Date(now.getTime() + CLAIM_LEASE_MS), updatedAt: now })
        .where(
          inArray(
            lmsPassbackAttempts.id,
            eligible.map((r) => r.attempt.id),
          ),
        );
    }
    return eligible;
  });

  const result: DrainResult = { status: "ok", sent: 0, failed: 0, walked: claimed.length, errors: 0 };
  for (const { attempt, assignment } of claimed) {
    let outcome: WriteOutcome;
    let attempts = Number(attempt.attempts);
    try {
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
