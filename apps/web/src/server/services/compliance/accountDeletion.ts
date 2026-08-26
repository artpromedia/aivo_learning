/**
 * Self-serve account deletion REQUESTS (store compliance — Apple App Review
 * guideline 5.1.1(v) + Google Play account-deletion policy). A signed-in
 * account OWNER (parent / teacher / therapist / caregiver — never a learner
 * session, who acts through their parent) queues, reads, and cancels a
 * deletion request for their OWN account.
 *
 * NO deletion is executed here. The request row is a durable work item for the
 * existing admin-gated erasure workflow (per-learner FERPA erasure in
 * dataRights.eraseLearnerData + the data-governance-svc deletion pipeline):
 * school-linked learner records carry their own governance (FERPA / district
 * DPAs), so an end-user write must never hard-delete them. The published SLA
 * is completion within 30 days of a verified request
 * (src/content/legal/delete-account.md §4).
 *
 * Every mutation lands on the tamper-evident audit chain; the create call is
 * idempotent (an existing open request is returned with alreadyRequested:true,
 * backed by the partial unique index on open requests per user).
 */
import { and, desc, eq, inArray } from "drizzle-orm";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import { type Actor, isReadScopedRole } from "../../core/rbac";
import { appendAudit } from "../../core/audit";
import { purgeUserLinkage } from "../analytics/productAnalytics";

const OPEN_STATUSES = ["pending", "processing"] as const;

export interface AccountDeletionRequestView {
  id: string;
  status: string;
  scope: string;
  requestedAt: string;
  reason: string | null;
  cancelledAt: string | null;
  /** True when create found an existing open request instead of inserting. */
  alreadyRequested?: boolean;
}

function toView(row: s.AccountDeletionRequestRow, alreadyRequested?: boolean): AccountDeletionRequestView {
  return {
    id: row.id,
    status: row.status,
    scope: row.scope,
    requestedAt: row.requestedAt.toISOString(),
    reason: row.reason ?? null,
    cancelledAt: row.cancelledAt ? row.cancelledAt.toISOString() : null,
    ...(alreadyRequested !== undefined ? { alreadyRequested } : {}),
  };
}

/** Learner sessions never own an account — they act through their parent. */
function assertAccountOwner(actor: Actor): void {
  if (actor.role === "learner") throw new Error("learner_accounts_delete_via_parent");
}

async function findOpenRequest(db: Db, actor: Actor): Promise<s.AccountDeletionRequestRow | undefined> {
  const [row] = await db
    .select()
    .from(s.accountDeletionRequests)
    .where(
      and(
        eq(s.accountDeletionRequests.tenantId, actor.tenantId),
        eq(s.accountDeletionRequests.userId, actor.id),
        inArray(s.accountDeletionRequests.status, [...OPEN_STATUSES]),
      ),
    )
    .orderBy(desc(s.accountDeletionRequests.requestedAt))
    .limit(1);
  return row;
}

/**
 * The requester's learner enumeration at request time — recorded in `notes` so
 * operators process the FULL account (guardian-scoped learners for parent /
 * caregiver; staff accounts own no learner records — their caseload learners
 * belong to families/schools and are explicitly out of scope).
 */
async function enumerateOwnedLearners(db: Db, actor: Actor): Promise<Array<{ id: string; name: string }>> {
  if (!isReadScopedRole(actor.role)) return [];
  const rows = await db
    .select({ id: s.learners.id, firstName: s.learners.firstName, lastName: s.learners.lastName, guardianIds: s.learners.guardianIds })
    .from(s.learners)
    .where(eq(s.learners.tenantId, actor.tenantId));
  return rows
    .filter((r) => (r.guardianIds ?? []).includes(actor.id))
    .map((r) => ({ id: r.id, name: `${r.firstName} ${r.lastName}`.trim() }));
}

/**
 * Queue an account deletion request for the signed-in owner. Idempotent: an
 * existing open (pending|processing) request is returned with
 * alreadyRequested:true and nothing is inserted or audited (no state changed).
 */
export async function createDeletionRequest(
  db: Db,
  actor: Actor,
  input: { reason?: string } = {},
): Promise<AccountDeletionRequestView> {
  assertAccountOwner(actor);
  const existing = await findOpenRequest(db, actor);
  if (existing) return toView(existing, true);

  const learners = await enumerateOwnedLearners(db, actor);
  const notes = JSON.stringify({
    requestedRole: actor.role,
    // Operators erase these learner records as part of processing the account.
    learners,
    learnerScopeNote: isReadScopedRole(actor.role)
      ? "guardian-scoped learners enumerated at request time"
      : "professional account — no owned learner records; caseload learners are out of scope",
  });
  const reason = input.reason?.trim() ? input.reason.trim().slice(0, 500) : null;
  const [row] = await db
    .insert(s.accountDeletionRequests)
    .values({ tenantId: actor.tenantId, userId: actor.id, scope: "account", reason, notes })
    .returning();
  // PRODUCT ANALYTICS: de-link IMMEDIATELY at request time — not at the
  // 30-day execution. Unlike education records (which carry FERPA/tenant
  // governance and wait for the admin-gated erasure), funnel telemetry has no
  // retention obligation, so the privacy-maximizing move is available now:
  // every event row tied to this account has its user linkage NULLed
  // irreversibly (the session id was random; nothing can re-associate it).
  // Cancelling the request does not restore the linkage — by design.
  const analytics = await purgeUserLinkage(db, actor.id);
  await appendAudit(db, {
    tenantId: actor.tenantId,
    actorId: actor.id,
    actorRole: actor.role,
    action: "account_deletion_requested",
    resource: "account/deletion-request",
    subjectId: actor.id,
    details: {
      requestId: row.id,
      scope: "account",
      learnerCount: learners.length,
      analyticsDeLinked: analytics.deLinked,
    },
  });
  return toView(row, false);
}

/** The owner's current OPEN request (pending|processing), or null. */
export async function getDeletionRequest(db: Db, actor: Actor): Promise<AccountDeletionRequestView | null> {
  assertAccountOwner(actor);
  const row = await findOpenRequest(db, actor);
  return row ? toView(row) : null;
}

/**
 * Cancel the owner's OWN request — only while still `pending` (once an
 * operator picks it up it is `processing` and can no longer be self-cancelled).
 * Returns null when there is nothing pending to cancel.
 */
export async function cancelDeletionRequest(db: Db, actor: Actor): Promise<AccountDeletionRequestView | null> {
  assertAccountOwner(actor);
  const [row] = await db
    .update(s.accountDeletionRequests)
    .set({ status: "cancelled", cancelledAt: new Date() })
    .where(
      and(
        eq(s.accountDeletionRequests.tenantId, actor.tenantId),
        eq(s.accountDeletionRequests.userId, actor.id),
        eq(s.accountDeletionRequests.status, "pending"),
      ),
    )
    .returning();
  if (!row) return null;
  await appendAudit(db, {
    tenantId: actor.tenantId,
    actorId: actor.id,
    actorRole: actor.role,
    action: "account_deletion_cancelled",
    resource: "account/deletion-request",
    subjectId: actor.id,
    details: { requestId: row.id },
  });
  return toView(row);
}
