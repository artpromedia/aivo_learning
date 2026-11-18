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
import { and, asc, eq, gt, inArray, isNull, lte, or, type SQL } from "drizzle-orm";
import { integrationConnections, lmsAssignments, lmsPassbackAttempts } from "@aivo/db";
import type { OutboundLookup } from "@aivo/security/outbound-url";
import type { EnterpriseFeatureFlags } from "@aivo/feature-flags";
import { isFeatureEnabled, isFeatureKilled, type GatedFeature } from "../lib/feature-gate.js";
import { createTenantFeatureGate } from "../lib/tenant-feature-gate.js";
import {
  LTI_1_3_CANONICAL_ID,
  apiSubmissionWriteAllowedByPolicy,
  ltiScoreWriteAllowedByPolicy,
  resolvePublishedProviderPolicy,
} from "../lib/provider-policy.js";
import { isResourceLinkDeploymentActive, isTenantActive } from "../lti/ags-token.js";
import { hasLiveStudentDataConsent } from "../lti/assignment-binding.js";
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
  /** Flag reader override (tests); defaults to the per-tenant resolver. */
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

export function isProviderKilled(provider: string): boolean {
  if (provider === "lti") return isFeatureKilled("lti13");
  return isFeatureKilled("classroomSync") || isFeatureKilled("classroomSyncSubmissions");
}

export function providerEnabled(provider: string, isEnabled: (f: GatedFeature) => boolean): boolean {
  if (isProviderKilled(provider)) return false;
  if (provider === "lti") return isEnabled("lti13");
  return isEnabled("classroomSync") && isEnabled("classroomSyncSubmissions");
}

const ALL_PROVIDERS = ["lti", "google_classroom", "canvas", "schoology"] as const;

/** The providers whose flag is on right now (the claim filters on these in SQL). */
export function enabledProviders(isEnabled: (f: GatedFeature) => boolean): string[] {
  return ALL_PROVIDERS.filter((p) => providerEnabled(p, isEnabled));
}

function connectorKeyForAssignment(assignment: { provider: string }, connectorId?: string | null): string {
  if (connectorId) return String(connectorId);
  return assignment.provider === "canvas" ? "canvas_lms" : String(assignment.provider);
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

  // 1. Resolve eligible targets in SQL before ORDER BY / LIMIT so disabled
  //    tenants or paused/retired providers never starve eligible pilot work.
  let targetCondition: SQL | undefined;
  let shouldClaim = true;

  if (opts.isEnabled) {
    const providers = enabledProviders(opts.isEnabled);
    if (providers.length === 0) {
      shouldClaim = false;
    } else {
      targetCondition = inArray(lmsAssignments.provider, providers as any);
    }
  } else {
    const candidates: Array<{
      tenantId: string;
      provider: string;
      connectionId: string | null;
      connectorId: string | null;
    }> = await db
      .selectDistinct({
        tenantId: lmsAssignments.tenantId,
        provider: lmsAssignments.provider,
        connectionId: lmsAssignments.connectionId,
        connectorId: integrationConnections.connectorId,
      })
      .from(lmsPassbackAttempts)
      .innerJoin(
        lmsAssignments,
        and(
          eq(lmsAssignments.id, lmsPassbackAttempts.assignmentId),
          eq(lmsAssignments.tenantId, lmsPassbackAttempts.tenantId),
        ),
      )
      .leftJoin(integrationConnections, eq(integrationConnections.id, lmsAssignments.connectionId))
      .where(
        and(
          inArray(lmsPassbackAttempts.status, ["pending", "failed"]),
          lte(lmsPassbackAttempts.nextAttemptAt, now),
          eq(lmsAssignments.status, "active"),
        ),
      );

    if (candidates.length === 0) {
      shouldClaim = false;
    } else {
      const gate = createTenantFeatureGate(db);
      const distinctTenantIds = [...new Set(candidates.map((c) => String(c.tenantId)))];
      const flagsByTenant = new Map<string, EnterpriseFeatureFlags>();
      await Promise.all(
        distinctTenantIds.map(async (tid) => {
          flagsByTenant.set(tid, await gate.flagsFor(tid));
        }),
      );

      const tuplePredicates: SQL[] = [];
      for (const c of candidates) {
        if (isProviderKilled(c.provider)) continue;
        const tid = String(c.tenantId);
        const flags = flagsByTenant.get(tid);
        if (!flags) continue;
        if (c.provider === "lti") {
          if (!flags.lti13) continue;
          const ltiPolicy = await resolvePublishedProviderPolicy(db, LTI_1_3_CANONICAL_ID, tid);
          if (ltiPolicy && (!ltiPolicy.allowed || !ltiScoreWriteAllowedByPolicy(ltiPolicy))) continue;
          tuplePredicates.push(
            and(eq(lmsAssignments.tenantId, c.tenantId), eq(lmsAssignments.provider, "lti"))!,
          );
          continue;
        }
        if (!flags.classroomSync || !flags.classroomSyncSubmissions) continue;
        const connectorKey = connectorKeyForAssignment(c, c.connectorId);
        const policy = await resolvePublishedProviderPolicy(db, connectorKey, tid);
        if (policy && (!policy.allowed || !apiSubmissionWriteAllowedByPolicy(policy))) continue;
        tuplePredicates.push(
          and(
            eq(lmsAssignments.tenantId, c.tenantId),
            eq(lmsAssignments.provider, c.provider as any),
            c.connectionId
              ? eq(lmsAssignments.connectionId, c.connectionId)
              : isNull(lmsAssignments.connectionId),
          )!,
        );
      }

      if (tuplePredicates.length === 0) {
        shouldClaim = false;
      } else {
        targetCondition = tuplePredicates.length === 1 ? tuplePredicates[0] : or(...tuplePredicates);
      }
    }
  }

  const claimed: Array<{ attempt: any; assignment: any }> = !shouldClaim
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
              targetCondition,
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
      // Re-evaluate live kill switches, tenant flags, tenant status, and
      // published provider policy at consume time so jobs queued before a
      // revocation, pause, or break-glass kill never post grades externally.
      let pausedCode: string | null = null;
      if (isProviderKilled(assignment.provider)) {
        pausedCode = "feature_disabled";
      } else if (!opts.isEnabled) {
        const tenantGate = createTenantFeatureGate(db);
        const tenantFlags = await tenantGate.flagsFor(attempt.tenantId);
        const allowedByFlags =
          assignment.provider === "lti"
            ? tenantFlags.lti13
            : tenantFlags.classroomSync && tenantFlags.classroomSyncSubmissions;
        if (!allowedByFlags) {
          pausedCode = "feature_disabled";
        }
      } else if (!providerEnabled(assignment.provider, isEnabled)) {
        pausedCode = "feature_disabled";
      } else {
        const tenantGate = createTenantFeatureGate(db);
        if (assignment.provider === "lti") {
          if ((await tenantGate.overrideFor(attempt.tenantId, "lti13")) === false) {
            pausedCode = "feature_disabled";
          }
        } else if (
          (await tenantGate.overrideFor(attempt.tenantId, "classroomSync")) === false ||
          (await tenantGate.overrideFor(attempt.tenantId, "classroomSyncSubmissions")) === false
        ) {
          pausedCode = "feature_disabled";
        }
      }

      if (!pausedCode && !(await isTenantActive(db, String(attempt.tenantId)))) {
        pausedCode = "tenant_inactive";
      }

      if (!pausedCode && assignment.provider === "lti") {
        const ltiPolicy = await resolvePublishedProviderPolicy(
          db,
          LTI_1_3_CANONICAL_ID,
          String(attempt.tenantId),
        );
        if (ltiPolicy && !ltiPolicy.allowed) {
          pausedCode = ltiPolicy.reason;
        } else if (ltiPolicy && !ltiScoreWriteAllowedByPolicy(ltiPolicy)) {
          pausedCode = "write_capability_disabled";
        }
      } else if (!pausedCode && assignment.provider !== "lti") {
        let connectorId: string | null = null;
        if (assignment.connectionId) {
          const [conn] = await db
            .select({ connectorId: integrationConnections.connectorId })
            .from(integrationConnections)
            .where(eq(integrationConnections.id, assignment.connectionId))
            .limit(1);
          connectorId = conn?.connectorId ? String(conn.connectorId) : null;
        }
        const policy = await resolvePublishedProviderPolicy(
          db,
          connectorKeyForAssignment(assignment, connectorId),
          String(attempt.tenantId),
        );
        if (policy && !policy.allowed) {
          pausedCode = policy.reason;
        } else if (policy && !apiSubmissionWriteAllowedByPolicy(policy)) {
          pausedCode = "write_capability_disabled";
        }
      }

      if (pausedCode) {
        await db
          .update(lmsPassbackAttempts)
          .set({
            status: "failed",
            lastError: pausedCode,
            nextAttemptAt: new Date(Date.now() + CLAIM_LEASE_MS),
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(lmsPassbackAttempts.id, attempt.id),
              inArray(lmsPassbackAttempts.status, ["pending", "failed"]),
            ),
          );
        log?.info(
          {
            job: LMS_PASSBACK_DRAIN_JOB,
            attemptId: attempt.id,
            provider: assignment.provider,
            outcome: "deferred",
            code: pausedCode,
            attempts,
          },
          "lms_passback.deferred",
        );
        continue;
      }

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
        } else if (!(await hasLiveStudentDataConsent(db, String(attempt.tenantId)))) {
          outcome = { kind: "skipped", code: "consent_basis_missing" };
        } else if (assignment.provider === "lti") {
          const depCheck = await isResourceLinkDeploymentActive(
            db,
            assignment.resourceLinkId,
            String(attempt.tenantId),
            assignment.platformId,
          );
          if (!depCheck.ok) {
            attempts += 1;
            outcome = { kind: "dead", code: depCheck.code };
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
