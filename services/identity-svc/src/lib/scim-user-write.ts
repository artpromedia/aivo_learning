import { and, eq } from "drizzle-orm";
import { users, sessions } from "@aivo/db";
import { isPlatformRole } from "@aivo/security/platform";

export class ScimUserWriteError extends Error {
  constructor(public statusCode: number, message: string, public scimType: string) {
    super(message);
  }
}

/** Shared refusal for every IdP verb, not only role-changing operations. */
export function assertScimMutableUser(user: { role: string }): void {
  if (isPlatformRole(user.role)) {
    throw new ScimUserWriteError(403, "Internal staff must use managed operator lifecycle", "noTarget");
  }
  if (!["DISTRICT_ADMIN", "TEACHER", "CAREGIVER", "THERAPIST"].includes(user.role)) {
    throw new ScimUserWriteError(409, "This account cannot be modified via SCIM", "mutability");
  }
}

/**
 * Lock, compare, mutate, revoke and audit as one commit. The parsed command
 * must still match the row it was authorized against; a concurrent promotion,
 * rename or deactivation cannot be overwritten by an earlier IdP request.
 */
export async function commitScimUserPatch(
  db: any,
  original: { id: string; tenantId: string; updatedAt: Date },
  patch: Record<string, any>,
  audit: (tx: any, updated: any) => Promise<void>,
): Promise<any> {
  return db.transaction(async (tx: any) => {
    const [current] = await tx.select().from(users).where(and(
      eq(users.id, original.id), eq(users.tenantId, original.tenantId),
    )).for("update");
    if (!current) throw new ScimUserWriteError(404, "User not found", "noTarget");
    assertScimMutableUser(current);
    if (current.updatedAt.getTime() !== new Date(original.updatedAt).getTime()) {
      throw new ScimUserWriteError(409, "User changed; reload before retrying", "mutability");
    }
    const authorityChanged =
      ("role" in patch && patch.role !== current.role) ||
      ("email" in patch && patch.email !== current.email) ||
      ("deactivatedAt" in patch &&
        (patch.deactivatedAt?.getTime() ?? null) !== (current.deactivatedAt?.getTime() ?? null));
    const [updated] = await tx.update(users).set({
      ...patch,
      ...("email" in patch && patch.email !== current.email ? { emailVerified: false } : {}),
      updatedAt: new Date(),
    }).where(and(eq(users.id, current.id), eq(users.tenantId, original.tenantId))).returning();
    if (authorityChanged) await tx.delete(sessions).where(eq(sessions.userId, current.id));
    await audit(tx, updated);
    return updated;
  });
}
