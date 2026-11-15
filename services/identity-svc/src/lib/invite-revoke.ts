/**
 * One rule for every district_admin_invites revoke (parents.ts,
 * district-admins.ts, district-invitations.ts, school.ts, district.ts; the
 * platform revoke in admin.ts keeps its 409 answer to a repeat, and uses
 * markInviteRevoked so the loser of a race answers that 409 too):
 * the first revoke sets revoked_at and writes the audit row; a repeat revoke
 * is a no-op that answers 200 { success: true, alreadyRevoked: true } and
 * writes nothing. The first revocation time is evidence, so it is never
 * overwritten, and a second audit row would record a revoke that did not
 * happen (the consent revoke follows the same rule, c3c984e58).
 *
 * The update matches only a pending invite (not revoked, not accepted), so
 * two concurrent revokes cannot both write: the loser matches no row. Inside
 * runAdminOperation the loser throws InviteNotPending, which rolls its
 * transaction back before the audit row and receipt are written; the route
 * then re-reads the invite to answer truthfully (revoked, or accepted in the
 * meantime).
 */
import { and, eq, isNull } from "drizzle-orm";
import { districtAdminInvites } from "@aivo/db";

/** The answer to a revoke of an invite that is already revoked. */
export const ALREADY_REVOKED = Object.freeze({ success: true as const, alreadyRevoked: true as const });

/** Thrown inside a revoke transaction when the invite was no longer pending. */
export class InviteNotPending extends Error {
  constructor(readonly inviteId: string) {
    super("invite is no longer pending");
    this.name = "InviteNotPending";
  }
}

/**
 * Set revoked_at on a pending invite. Resolves true when this call revoked
 * it, false when the invite was already revoked or accepted (nothing
 * written).
 */
export async function markInviteRevoked(db: any, inviteId: string): Promise<boolean> {
  const rows = await db
    .update(districtAdminInvites)
    .set({ revokedAt: new Date() })
    .where(
      and(
        eq(districtAdminInvites.id, inviteId),
        isNull(districtAdminInvites.revokedAt),
        isNull(districtAdminInvites.acceptedAt),
      ),
    )
    .returning({ id: districtAdminInvites.id });
  return rows.length > 0;
}

/** markInviteRevoked for a transaction that must roll back when it wrote nothing. */
export async function markInviteRevokedOrThrow(tx: any, inviteId: string): Promise<void> {
  if (!(await markInviteRevoked(tx, inviteId))) throw new InviteNotPending(inviteId);
}

/**
 * After a revoke matched no pending row: what the invite is now. "revoked"
 * answers ALREADY_REVOKED; "accepted" answers the route's accepted refusal.
 */
export async function inviteStateAfterMiss(db: any, inviteId: string): Promise<"revoked" | "accepted" | "missing"> {
  const [row] = await db
    .select({ revokedAt: districtAdminInvites.revokedAt, acceptedAt: districtAdminInvites.acceptedAt })
    .from(districtAdminInvites)
    .where(eq(districtAdminInvites.id, inviteId))
    .limit(1);
  if (!row) return "missing";
  if (row.acceptedAt) return "accepted";
  return "revoked";
}

/**
 * Run a revoke operation whose mutate calls markInviteRevokedOrThrow. A miss
 * (the invite stopped being pending) comes back as { missed: true } with the
 * transaction rolled back; any other error is rethrown.
 */
export async function runInviteRevoke<T>(run: () => Promise<T>): Promise<{ missed: true } | { missed: false; value: T }> {
  try {
    return { missed: false, value: await run() };
  } catch (err) {
    if (err instanceof InviteNotPending) return { missed: true };
    throw err;
  }
}
