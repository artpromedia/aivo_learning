import { eq } from "drizzle-orm";
import { users, sessions, adminAuditLog, appendAudit } from "@aivo/db";
import { isPlatformRole } from "@aivo/security/platform";

function refuse(statusCode: number, code: string): never {
  throw Object.assign(new Error(code), { statusCode, code });
}

/** Customer alias only. Internal staff lifecycle is owned by managed operators. */
export async function mutateLegacyCustomerUser(
  db: any,
  input: {
    id: string;
    actor: { sub: string; role: string; email?: string };
    action: "update" | "deactivate" | "reactivate" | "reset-password";
    patch?: Record<string, any>;
    ipAddress?: string | null;
    userAgent?: string | null;
  },
): Promise<any> {
  return db.transaction(async (tx: any) => {
    const [current] = await tx.select().from(users).where(eq(users.id, input.id)).for("update");
    if (!current) refuse(404, "user_not_found");
    if (isPlatformRole(current.role)) refuse(409, "managed_operator_lifecycle_required");
    const patch: Record<string, any> = { updatedAt: new Date() };
    let revoke = false;
    switch (input.action) {
      case "update": {
        const body = input.patch ?? {};
        // Moving an identity or changing its role requires membership,
        // assignment and invitation reconciliation, not a generic row PATCH.
        if ("role" in body || "tenantId" in body) refuse(409, "governed_identity_change_required");
        if (Object.keys(body).some(key => !["name", "email", "avatarUrl"].includes(key))) {
          refuse(400, "unsupported_user_field");
        }
        if (!Object.keys(body).length) refuse(400, "empty_user_patch");
        if ("name" in body && (typeof body.name !== "string" || !body.name.trim())) {
          refuse(400, "invalid_name");
        }
        if ("email" in body) {
          if (typeof body.email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email.trim())) {
            refuse(400, "invalid_email");
          }
          patch.email = body.email.trim().toLowerCase();
          if (patch.email !== current.email) {
            patch.emailVerified = false;
            revoke = true;
          }
        }
        if ("name" in body) patch.name = body.name.trim();
        if ("avatarUrl" in body) patch.avatarUrl = body.avatarUrl;
        break;
      }
      case "deactivate":
        if (input.id === input.actor.sub) refuse(400, "cannot_deactivate_self");
        if (current.deactivatedAt) refuse(409, "user_already_deactivated");
        patch.deactivatedAt = new Date();
        revoke = true;
        break;
      case "reactivate":
        if (!current.deactivatedAt) refuse(409, "user_not_deactivated");
        patch.deactivatedAt = null;
        revoke = true;
        break;
      case "reset-password":
        if (!input.patch?.passwordHash) refuse(400, "password_hash_required");
        patch.passwordHash = input.patch.passwordHash;
        patch.passwordChangedAt = new Date();
        patch.mustChangePassword = true;
        revoke = true;
        break;
    }
    const [updated] = await tx.update(users).set(patch).where(eq(users.id, current.id)).returning({
      id: users.id, name: users.name, email: users.email, role: users.role,
      tenantId: users.tenantId, avatarUrl: users.avatarUrl, deactivatedAt: users.deactivatedAt,
      emailVerified: users.emailVerified, updatedAt: users.updatedAt,
    });
    if (revoke) await tx.delete(sessions).where(eq(sessions.userId, current.id));
    const action = {
      update: "user.updated", deactivate: "user.deactivated",
      reactivate: "user.reactivated", "reset-password": "user.password_reset_by_admin",
    }[input.action];
    await appendAudit(tx, "admin_audit_log", adminAuditLog, {
      action,
      actorId: input.actor.sub, actorEmail: input.actor.email ?? "", actorRole: input.actor.role,
      onBehalfOfId: null, resourceType: "user", resourceId: current.id,
      details: { changed: Object.keys(patch).filter(key => key !== "passwordHash"), sessionsRevoked: revoke },
      ipAddress: input.ipAddress ?? null, userAgent: input.userAgent ?? null, tenantId: current.tenantId,
    });
    return updated;
  });
}
