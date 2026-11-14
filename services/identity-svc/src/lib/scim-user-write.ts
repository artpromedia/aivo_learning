/**
 * The one commit path for SCIM PUT / PATCH on a user.
 *
 * The route parses the IdP's request into a column patch; this module
 * applies it. It locks the row, re-decides every refusal against the locked
 * row (a concurrent promotion to platform staff, or a re-role into a child
 * account, cannot slip between the route's read and the write), writes,
 * revokes the account's sessions when its authority changed, and appends the
 * audit row — all in one transaction, so an audit failure leaves nothing
 * behind.
 */
import { and, eq } from "drizzle-orm";
import { users, sessions } from "@aivo/db";
import { isPlatformRole } from "@aivo/security";
import { CHILD_ACCOUNT_ROLES } from "../services/roster-core.js";

/** A refusal the SCIM route answers with a SCIM error body. */
export class ScimUserWriteRefusal extends Error {
  constructor(
    public readonly status: number,
    detail: string,
    public readonly scimType?: string,
  ) {
    super(detail);
    this.name = "ScimUserWriteRefusal";
  }
}

export interface ScimUserPatch {
  email?: string;
  name?: string;
  role?: string;
  deactivatedAt?: Date | null;
}

export async function commitScimUserPatch(
  db: any,
  target: { id: string; tenantId: string },
  patch: ScimUserPatch,
  audit: (tx: any, updated: any) => Promise<void>,
): Promise<any> {
  return db.transaction(async (tx: any) => {
    const [current] = await tx
      .select()
      .from(users)
      .where(and(eq(users.id, target.id), eq(users.tenantId, target.tenantId)))
      .for("update");
    if (!current) throw new ScimUserWriteRefusal(404, "User not found");
    // Every platform role, whatever the patch says: staff lifecycle is never
    // an IdP's to drive.
    if (isPlatformRole(current.role)) {
      throw new ScimUserWriteRefusal(403, "Platform staff cannot be modified via SCIM", "noTarget");
    }

    const roleChanged = patch.role !== undefined && patch.role !== current.role;
    // IX04: never re-role a child's / family's account into staff.
    if (roleChanged && CHILD_ACCOUNT_ROLES.has(current.role)) {
      throw new ScimUserWriteRefusal(400, "This account's role cannot be changed via SCIM", "mutability");
    }
    // Case-insensitive: the routes lowercase the IdP's value, and an address
    // stored in mixed case being normalized is not a new sign-in address.
    const emailChanged =
      patch.email !== undefined && patch.email.toLowerCase() !== (current.email ?? "").toLowerCase();
    const activeChanged =
      patch.deactivatedAt !== undefined && (patch.deactivatedAt === null) !== (current.deactivatedAt === null);

    const [updated] = await tx
      .update(users)
      .set({
        ...patch,
        // The new address has not been proven to AIVO.
        ...(emailChanged ? { emailVerified: false } : {}),
        updatedAt: new Date(),
      })
      .where(and(eq(users.id, current.id), eq(users.tenantId, target.tenantId)))
      .returning();

    // Authority changed (role, sign-in address, activation either way), or
    // the account is deactivated after this write: no session survives.
    if (roleChanged || emailChanged || activeChanged || updated.deactivatedAt) {
      await tx.delete(sessions).where(eq(sessions.userId, current.id));
    }
    await audit(tx, updated);
    return updated;
  });
}
