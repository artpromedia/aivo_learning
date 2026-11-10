/**
 * Co-parent workspace membership (cross-tenant family seats).
 *
 * A co-parent who signs up from an invite gets their OWN B2C home tenant
 * (`users.tenant_id`), while the learner_parents seat they accepted lives in
 * the inviting family's tenant. The canonical learner-access resolver denies a
 * token scoped to a different tenant before it ever looks at the seat, so the
 * co-parent could not see the learner they were invited to.
 *
 * The fix is a `tenant_memberships` row: an ACTIVE `PARENT` membership in the
 * family tenant lets identity-svc list, switch into, and default-land the
 * co-parent in that tenant, where the ACCEPTED/ACTIVE seat grants guardian
 * access through the normal path.
 *
 * `reconcileCoParentMembership` derives that row from the seats so every seat
 * transition can simply call it:
 *   - >= 1 ACCEPTED/ACTIVE seat in the tenant -> membership active
 *   - no live seat left                       -> membership revoked
 *
 * It only ever manages rows it owns (role `PARENT`): a membership holding any
 * other role (e.g. a DISTRICT_ADMIN grant) is never modified, an operator's
 * `suspended` hold is not lifted, and the home tenant (implicit membership)
 * never gets a row.
 */
import { and, eq, inArray } from "drizzle-orm";
import {
  learnerParents,
  tenantMemberships,
  users,
  type TenantTransaction,
} from "@aivo/db";

/** Identity role baked into the re-scoped token (users.role enum spelling). */
export const CO_PARENT_MEMBERSHIP_ROLE = "PARENT";

const LIVE_SEAT_STATUSES = ["ACCEPTED", "ACTIVE"];

type Executor = Pick<TenantTransaction, "select" | "insert" | "update">;

export type CoParentMembershipOutcome =
  /** Membership inserted or re-activated. */
  | "granted"
  /** Already active — nothing written. */
  | "unchanged"
  /** Last live seat left the tenant — membership revoked. */
  | "revoked"
  /** Seat is in the user's home tenant — implicit membership, no row. */
  | "skipped_home_tenant"
  /** users row not visible — cannot prove the tenant is foreign. */
  | "skipped_unknown_user"
  /** An existing membership with a different role — never touched. */
  | "skipped_foreign_role"
  /** An operator-suspended PARENT membership — not lifted automatically. */
  | "held_suspended"
  /** No live seat and no active PARENT membership. */
  | "noop";

export async function reconcileCoParentMembership(
  tx: Executor,
  input: { userId: string | null | undefined; tenantId: string; actorId?: string | null },
): Promise<CoParentMembershipOutcome> {
  const { userId, tenantId } = input;
  if (!userId) return "noop";

  const [liveSeat] = await tx
    .select({ id: learnerParents.id })
    .from(learnerParents)
    .where(
      and(
        eq(learnerParents.userId, userId),
        eq(learnerParents.tenantId, tenantId),
        inArray(learnerParents.status, LIVE_SEAT_STATUSES),
      ),
    )
    .limit(1);

  const [existing] = await tx
    .select({
      id: tenantMemberships.id,
      role: tenantMemberships.role,
      status: tenantMemberships.status,
    })
    .from(tenantMemberships)
    .where(and(eq(tenantMemberships.userId, userId), eq(tenantMemberships.tenantId, tenantId)))
    .limit(1);
  if (existing && existing.role !== CO_PARENT_MEMBERSHIP_ROLE) return "skipped_foreign_role";

  const now = new Date();
  if (!liveSeat) {
    if (!existing || existing.status === "revoked") return "noop";
    await tx
      .update(tenantMemberships)
      .set({ status: "revoked", updatedAt: now })
      .where(
        and(
          eq(tenantMemberships.id, existing.id),
          eq(tenantMemberships.role, CO_PARENT_MEMBERSHIP_ROLE),
        ),
      );
    return "revoked";
  }

  const [user] = await tx
    .select({ tenantId: users.tenantId })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (!user) return "skipped_unknown_user";
  if (user.tenantId === tenantId) return "skipped_home_tenant";

  if (existing) {
    if (existing.status === "active") return "unchanged";
    if (existing.status === "suspended") return "held_suspended";
    await tx
      .update(tenantMemberships)
      .set({ status: "active", grantedBy: input.actorId ?? null, updatedAt: now })
      .where(
        and(
          eq(tenantMemberships.id, existing.id),
          eq(tenantMemberships.role, CO_PARENT_MEMBERSHIP_ROLE),
        ),
      );
    return "granted";
  }

  const inserted = await tx
    .insert(tenantMemberships)
    .values({
      userId,
      tenantId,
      role: CO_PARENT_MEMBERSHIP_ROLE,
      status: "active",
      grantedBy: input.actorId ?? null,
    })
    .onConflictDoNothing({ target: [tenantMemberships.userId, tenantMemberships.tenantId] })
    .returning({ id: tenantMemberships.id });
  if (inserted.length === 0) {
    // A concurrent writer created the row between the read and the insert;
    // only re-activate it if it is ours and was revoked.
    await tx
      .update(tenantMemberships)
      .set({ status: "active", grantedBy: input.actorId ?? null, updatedAt: now })
      .where(
        and(
          eq(tenantMemberships.userId, userId),
          eq(tenantMemberships.tenantId, tenantId),
          eq(tenantMemberships.role, CO_PARENT_MEMBERSHIP_ROLE),
          eq(tenantMemberships.status, "revoked"),
        ),
      );
  }
  return "granted";
}
