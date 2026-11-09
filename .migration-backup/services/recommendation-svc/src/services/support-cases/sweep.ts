/**
 * F5 — scheduled case sweep (docs/product-success/feature-contracts.md#f5,
 * `POST /api/support-cases/internal/sweep`).
 *
 * Per pass, for every active case:
 *   1. owner on leave (support_reviewer_availability) or owner whose
 *      relationship was revoked ⇒ reassign to `backupUserId` IF that user
 *      already holds access, else step up the escalation route (route
 *      exhausted ⇒ reviewer_unavailable + safePolicyApplied recorded);
 *   2. acknowledgement overdue (reviewDeadlineAt passed, not acknowledged)
 *      ⇒ step up the escalation route (+ one deduped notification_tasks row
 *      `case:<caseId>:escalated:<level>`);
 *   3. outcome checks due ⇒ one deduped notification_tasks row to the owner.
 *
 * Idempotent / restart-safe: every job event carries an eventKey, every
 * notification a dedupe key, and each step moves the deadline or the
 * status so a second pass at the same `now` finds nothing to do. Nobody is
 * ever invented as a reviewer.
 */
import type { Database } from "@aivo/db";
import { resolveLearnerAccess } from "@aivo/db";
import { ACTIVE_STATUSES, SupportCaseService, type AccessProbe } from "./service.js";
import { DrizzleSupportCaseStore, type SupportCaseStore } from "./store.js";
import type { ReviewerAvailabilityRecord } from "./types.js";

export interface SweepResult {
  escalated: number;
  reviewerUnavailable: number;
  outcomeChecksDue: number;
  reassigned: number;
  scanned: number;
}

interface LogLike {
  info?: (obj: object, msg?: string) => void;
  warn?: (obj: object, msg?: string) => void;
}

const SWEEP_BATCH = 500;

export function isOnLeave(a: ReviewerAvailabilityRecord | null, now: Date): boolean {
  if (!a || a.status !== "on_leave") return false;
  if (a.from && a.from.getTime() > now.getTime()) return false;
  if (a.until && a.until.getTime() <= now.getTime()) return false;
  return true;
}

/** The canonical access probe: the user's OWN relationship/admin scope, never the assignment. */
export function makeDbAccessProbe(db: Database): (probe: AccessProbe) => Promise<boolean> {
  return async (probe) => {
    try {
      const decision = await resolveLearnerAccess(db, {
        actorId: probe.userId,
        actorRole: probe.role,
        actorTenantId: probe.tenantId,
        learnerId: probe.learnerId,
        supportReason: `support_case:${probe.caseId}`,
      });
      return decision.allow && !decision.relationships.every((r) => r === "self");
    } catch {
      return false; // fail closed
    }
  };
}

export async function runSupportCaseSweepWithService(
  service: SupportCaseService,
  now: Date = new Date(),
  log: LogLike = {},
): Promise<SweepResult> {
  const result: SweepResult = { escalated: 0, reviewerUnavailable: 0, outcomeChecksDue: 0, reassigned: 0, scanned: 0 };
  const store: SupportCaseStore = service.store;
  const active = await store.listCasesByStatus(ACTIVE_STATUSES, SWEEP_BATCH);
  result.scanned = active.length;

  for (const stale of active) {
    try {
      await store.transaction(async (tx) => {
        const c = await tx.getCase(stale.id);
        if (!c || !ACTIVE_STATUSES.includes(c.status)) return;

        // 1. Owner cannot act: on leave, or access revoked mid-case.
        if (c.ownerUserId && c.ownerRole) {
          const availability = await tx.getAvailability(c.tenantId, c.ownerUserId);
          const onLeave = isOnLeave(availability, now);
          const probe: AccessProbe = { userId: c.ownerUserId, role: c.ownerRole, tenantId: c.tenantId, learnerId: c.learnerId, caseId: c.id };
          const stillHoldsAccess = await service.hasAccess(probe);
          if (onLeave || !stillHoldsAccess) {
            const reason = !stillHoldsAccess ? "owner_access_revoked" : "owner_on_leave";
            const backup = onLeave ? availability?.backupUserId ?? null : null;
            if (backup && backup !== c.ownerUserId && (await service.reassignToBackup(tx, c, backup, reason, now))) {
              result.reassigned += 1;
              return;
            }
            const outcome = await service.escalate(tx, c, reason, now);
            if (outcome === "escalated") result.escalated += 1;
            if (outcome === "reviewer_unavailable") result.reviewerUnavailable += 1;
            return;
          }
        }

        // 2. Acknowledgement overdue (open / assigned / escalated, never acknowledged).
        if (
          (c.status === "open" || c.status === "assigned" || c.status === "escalated") &&
          !c.acknowledgedAt &&
          c.reviewDeadlineAt &&
          c.reviewDeadlineAt.getTime() <= now.getTime()
        ) {
          const outcome = await service.escalate(tx, c, "acknowledgement_overdue", now);
          if (outcome === "escalated") result.escalated += 1;
          if (outcome === "reviewer_unavailable") result.reviewerUnavailable += 1;
        }
      });
    } catch (err) {
      log.warn?.({ caseId: stale.id, err: err instanceof Error ? err.message : String(err) }, "[support-case-sweep] case step failed");
    }
  }

  // 3. Outcome checks due → one deduped task to the owner.
  const due = await store.listActionsAwaitingOutcome(now, SWEEP_BATCH);
  for (const action of due) {
    try {
      const c = await store.getCase(action.caseId);
      if (!c || !c.ownerUserId || !c.ownerRole || !ACTIVE_STATUSES.includes(c.status)) continue;
      const created = await store.createNotificationTask({
        tenantId: c.tenantId,
        schoolId: c.schoolId,
        learnerId: c.learnerId,
        audienceUserId: c.ownerUserId,
        audienceRole: c.ownerRole,
        kind: "support_case_outcome_check_due",
        title: `Outcome check due (${c.category})`,
        body: "An applied intervention on your support case is due for its outcome check.",
        deepLink: { caseId: c.id, actionId: action.id, learnerId: c.learnerId, path: `/support-cases/${c.id}` },
        priority: "normal",
        dedupeKey: `case:${c.id}:outcome_check_due:${c.ownerUserId}`,
      });
      if (created) result.outcomeChecksDue += 1;
    } catch (err) {
      log.warn?.({ caseId: action.caseId, err: err instanceof Error ? err.message : String(err) }, "[support-case-sweep] outcome-check notification failed");
    }
  }

  log.info?.({ event: "support_case.sweep", ...result }, "[support-case-sweep] pass complete");
  return result;
}

/** Production entry point: Drizzle store + canonical access resolver over the same db. */
export async function runSupportCaseSweepOnce(db: Database, now: Date = new Date(), log: LogLike = {}): Promise<SweepResult> {
  const service = new SupportCaseService({ store: new DrizzleSupportCaseStore(db), hasAccess: makeDbAccessProbe(db) });
  return runSupportCaseSweepWithService(service, now, log);
}
