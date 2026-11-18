/**
 * E4 grant standing — ONE server-side answer to "may this offline package
 * still be used / may its work still count?", shared by the contact route,
 * reconciliation and the existing completion route's offline hook.
 *
 * Revocation of a disconnected device cannot be immediate: the device learns
 * of it here, on its next contact. What the server CAN guarantee is that a
 * revoked / recalled / quarantined / relationship-ended / expired-beyond-
 * policy grant never yields accepted scoring evidence after reconnection —
 * the work is kept, the score is not (saved_not_scored).
 */
import { and, eq, inArray } from "drizzle-orm";
import { learnerPlanTaskOccurrences, offlinePackageGrants, offlinePackages, resolveLearnerAccess, users } from "@aivo/db";
import type { OfflineGrantStatus } from "@aivo/aivo-intelligence-contracts";
import { activeQuarantinesFor } from "../corrections/quarantine.js";

export type GrantIneligibleReason =
  | "grant_revoked"
  | "grant_removed"
  | "package_recalled"
  | "content_quarantined"
  | "account_relationship_ended"
  | "expired"
  | "expired_beyond_policy"
  | "completed_after_validity"
  | "update_required"
  | "incompatible_content_version"
  | "occurrence_already_settled"
  | "grant_not_found";

export interface GrantStanding {
  /** Status after the server-side rechecks (what the grant row should now say). */
  status: OfflineGrantStatus;
  /** True while the package may still be used and its work may still count. */
  usable: boolean;
  reasons: GrantIneligibleReason[];
  quarantineIncidentId: string | null;
}

const LIVE = new Set(["issued", "ready"]);

/**
 * Recheck a grant against current server truth. Pure over its reads; the
 * caller persists `status` when it changed.
 */
export async function evaluateGrantStanding(db: any, grant: any, pkg: any, now: Date = new Date()): Promise<GrantStanding> {
  const reasons: GrantIneligibleReason[] = [];
  let status: OfflineGrantStatus = grant.status;
  let quarantineIncidentId: string | null = null;
  const SPECIFIC_REVOKE_REASONS = new Set<GrantIneligibleReason>([
    "occurrence_already_settled",
    "account_relationship_ended",
  ]);
  if (grant.status === "revoked") {
    if (typeof grant.revokeReason === "string" && SPECIFIC_REVOKE_REASONS.has(grant.revokeReason as GrantIneligibleReason)) {
      reasons.push(grant.revokeReason as GrantIneligibleReason);
    } else {
      reasons.push("grant_revoked");
    }
  }
  if (grant.status === "removed") reasons.push("grant_removed");
  if (grant.status === "recalled" || pkg?.status === "recalled") {
    reasons.push("package_recalled");
    if (LIVE.has(status)) status = "recalled";
  }
  if (!pkg) reasons.push("package_recalled");
  if (pkg?.contentVersion && pkg.contentVersion !== grant.contentVersion) {
    reasons.push("incompatible_content_version");
    if (LIVE.has(status)) status = "update_required";
  }
  const quarantines = await activeQuarantinesFor(db, { contentVersion: grant.contentVersion });
  if (quarantines.length) {
    reasons.push("content_quarantined");
    quarantineIncidentId = quarantines[0]!.incidentId;
    if (LIVE.has(status)) status = "recalled";
  }
  if (!(await accountStillAuthorized(db, grant))) {
    reasons.push("account_relationship_ended");
    if (LIVE.has(status)) status = "revoked";
  }
  if (grant.taskOccurrenceId) {
    const [occ] = await db
      .select({
        state: learnerPlanTaskOccurrences.state,
        launchedSessionId: learnerPlanTaskOccurrences.launchedSessionId,
        contentVersion: learnerPlanTaskOccurrences.contentVersion,
      })
      .from(learnerPlanTaskOccurrences)
      .where(
        and(
          eq(learnerPlanTaskOccurrences.id, grant.taskOccurrenceId),
          eq(learnerPlanTaskOccurrences.tenantId, grant.tenantId),
          eq(learnerPlanTaskOccurrences.learnerId, grant.learnerId),
        ),
      )
      .limit(1);
    if (occ) {
      if (occ.state === "completed" && occ.launchedSessionId && occ.launchedSessionId !== grant.lessonSessionId) {
        reasons.push("occurrence_already_settled");
        if (LIVE.has(status)) status = "revoked";
      }
      if (occ.contentVersion && occ.contentVersion !== grant.contentVersion) {
        reasons.push("incompatible_content_version");
        if (LIVE.has(status)) status = "update_required";
      }
    }
  }
  if (pkg?.status === "retired" && LIVE.has(status)) {
    reasons.push("update_required");
    status = "update_required";
  }
  if (grant.status === "update_required") reasons.push("update_required");
  if (now.getTime() > new Date(grant.notAfter).getTime()) {
    reasons.push("expired");
    if (LIVE.has(status)) status = "expired";
  }
  if (grant.status === "expired" && !reasons.includes("expired")) reasons.push("expired");
  return { status, usable: LIVE.has(status) && reasons.length === 0, reasons: [...new Set(reasons)], quarantineIncidentId };
}

/** The grant's ACCOUNT must still hold a self/guardian relationship with its learner. */
export async function accountStillAuthorized(db: any, grant: { accountUserId: string; learnerId: string; tenantId: string }): Promise<boolean> {
  const [account] = await db
    .select({ id: users.id, role: users.role, tenantId: users.tenantId })
    .from(users)
    .where(eq(users.id, grant.accountUserId))
    .limit(1);
  if (!account) return false;
  const decision = await resolveLearnerAccess(db, {
    actorId: account.id,
    actorRole: String(account.role ?? "").toLowerCase(),
    actorTenantId: account.tenantId ?? undefined,
    learnerId: grant.learnerId,
  });
  return decision.allow && decision.relationships.some((r) => r === "self" || r === "guardian");
}

/** Persist a status the standing check moved (live → recalled/revoked/expired/update_required). */
export async function applyStanding(db: any, grant: any, standing: GrantStanding, now: Date = new Date()): Promise<void> {
  if (standing.status === grant.status) {
    await db.update(offlinePackageGrants).set({ lastContactAt: now, updatedAt: now }).where(eq(offlinePackageGrants.id, grant.id));
    return;
  }
  await db
    .update(offlinePackageGrants)
    .set({
      status: standing.status,
      lastContactAt: now,
      updatedAt: now,
      version: (grant.version ?? 1) + 1,
      ...(standing.status === "revoked" || standing.status === "recalled"
        ? { revokedAt: grant.revokedAt ?? now, revokeReason: grant.revokeReason ?? standing.reasons[0] ?? null }
        : {}),
    })
    .where(and(eq(offlinePackageGrants.id, grant.id), inArray(offlinePackageGrants.status, ["issued", "ready"])));
}

export interface OfflineCompletionStanding {
  eligible: boolean;
  reason: GrantIneligibleReason | null;
  grantId: string | null;
}

/**
 * Completion hook (routes/sessions.ts): may this offline-package session's
 * server-graded evidence be forwarded as scoring evidence?
 *
 * Expiry is judged against when the work was DONE (the observation's
 * completedAt, already bounded by the validator to ≤ now + skew and ≥ the
 * session start) and when it ARRIVED: work completed inside the validity
 * window counts if it reaches the server within the continuous offline
 * allowance after `not_after`. Offline timestamps remain device-asserted —
 * the grant window bounds how far a rolled-back clock can stretch them.
 */
export async function offlineCompletionStanding(
  db: any,
  session: { id: string; sessionData: unknown },
  completedAtIso: string | null,
  now: Date = new Date(),
): Promise<OfflineCompletionStanding> {
  const ref = ((session.sessionData ?? {}) as { offlinePackage?: { grantId?: string } }).offlinePackage;
  const grantId = typeof ref?.grantId === "string" ? ref.grantId : null;
  const [grant] = grantId
    ? await db.select().from(offlinePackageGrants).where(eq(offlinePackageGrants.id, grantId)).limit(1)
    : await db.select().from(offlinePackageGrants).where(eq(offlinePackageGrants.lessonSessionId, session.id)).limit(1);
  if (!grant) return { eligible: false, reason: "grant_not_found", grantId };
  const [pkg] = await db.select().from(offlinePackages).where(eq(offlinePackages.id, grant.packageId)).limit(1);
  const standing = await evaluateGrantStanding(db, grant, pkg, now);
  const blocking = standing.reasons.filter((r) => r !== "expired");
  if (blocking.length) return { eligible: false, reason: blocking[0]!, grantId: grant.id };
  const notAfter = new Date(grant.notAfter).getTime();
  const maxOfflineMs = Number((grant.policy as { maxOfflineHours?: number })?.maxOfflineHours ?? 0) * 3_600_000;
  const completedAt = completedAtIso ? Date.parse(completedAtIso) : NaN;
  if (Number.isFinite(completedAt) && completedAt > notAfter) return { eligible: false, reason: "completed_after_validity", grantId: grant.id };
  if (now.getTime() > notAfter + maxOfflineMs) return { eligible: false, reason: "expired_beyond_policy", grantId: grant.id };
  return { eligible: true, reason: null, grantId: grant.id };
}
