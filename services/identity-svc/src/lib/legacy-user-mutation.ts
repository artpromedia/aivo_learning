/**
 * Legacy `/api/admin/users/:id` mutation aliases (PUT, DELETE, reactivate,
 * reset-password) — one transactional write path.
 *
 * These aliases predate the governed lifecycles and used to be a generic row
 * PATCH: they copied `role` and `tenantId` straight into `users`, accepted any
 * target (platform staff included), left refresh sessions alive after a
 * deactivation or an admin password reset, and appended the audit row after
 * the mutation had already committed. They are now a CUSTOMER-account alias
 * only:
 *
 *   - platform-staff targets are refused (409
 *     `managed_operator_lifecycle_required`) — staff lifecycle is owned by
 *     /api/admin/staff/* (invite, MFA policy, suspend, session revocation);
 *   - a role or tenant move is refused (409
 *     `governed_identity_change_required`) — it needs membership, assignment
 *     and invitation reconciliation, not a column write;
 *   - the user row is locked, and the mutation, the session revocation and the
 *     hash-chained audit row commit together or not at all;
 *   - sessions are deleted on deactivate, reactivate, admin password reset and
 *     an email change (which also clears `emailVerified`);
 *   - an admin password reset forces a change at next sign-in;
 *   - the caller gets a safe projection, never the row (no `passwordHash`).
 */
import { eq } from "drizzle-orm";
import { users, sessions } from "@aivo/db";
import { isPlatformRole } from "@aivo/security";

export type LegacyUserMutationAction = "update" | "deactivate" | "reactivate" | "reset-password";

/** A refusal the route maps to `{ error, code }` with this status. */
export class LegacyUserMutationError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "LegacyUserMutationError";
  }
}

function refuse(statusCode: number, code: string, message: string): never {
  throw new LegacyUserMutationError(statusCode, code, message);
}

export interface LegacyUserMutationInput {
  id: string;
  actor: { sub: string; role: string; email?: string };
  action: LegacyUserMutationAction;
  /** `update`: the request body. `reset-password`: `{ passwordHash }`. */
  patch?: Record<string, unknown>;
  ipAddress?: string | null;
  userAgent?: string | null;
}

/** The admin_audit_log row this module hands to the caller's appender. */
export interface LegacyUserAuditRow {
  action: string;
  actorId: string;
  actorEmail: string;
  actorRole: string;
  onBehalfOfId: null;
  resourceType: "user";
  resourceId: string;
  details: Record<string, unknown>;
  ipAddress: string | null;
  userAgent: string | null;
  tenantId: string | null;
}

/**
 * Appends the audit row using the TRANSACTION handle it is given. The route
 * supplies it (so the audit emit stays visible where the route is declared);
 * this module calls it inside the mutation's transaction and does not catch:
 * a failed append rolls the mutation and the session revocation back.
 */
export type LegacyUserAuditAppender = (tx: any, row: LegacyUserAuditRow) => Promise<unknown>;

/** The only shape these aliases return — never the full `users` row. */
export interface LegacyUserDto {
  id: string;
  name: string;
  email: string | null;
  role: string;
  tenantId: string | null;
  avatarUrl: string | null;
  deactivatedAt: Date | null;
  emailVerified: boolean | null;
  updatedAt: Date;
}

const UPDATABLE_FIELDS = ["name", "email", "avatarUrl"] as const;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const AUDIT_ACTION: Record<LegacyUserMutationAction, string> = {
  update: "user.updated",
  deactivate: "user.deactivated",
  reactivate: "user.reactivated",
  "reset-password": "user.password_reset_by_admin",
};

/** Compile the PUT body into a column patch; refuses before anything is written. */
function compileUpdate(
  body: Record<string, unknown>,
  current: { email: string | null },
): { patch: Record<string, unknown>; emailChanged: boolean } {
  if ("role" in body || "tenantId" in body) {
    refuse(
      409,
      "governed_identity_change_required",
      "Role and tenant changes go through the governed identity lifecycle",
    );
  }
  const keys = Object.keys(body);
  if (keys.some((key) => !(UPDATABLE_FIELDS as readonly string[]).includes(key))) {
    refuse(400, "unsupported_user_field", "Only name, email and avatarUrl can be updated");
  }
  if (keys.length === 0) refuse(400, "empty_user_patch", "No valid fields to update");

  const patch: Record<string, unknown> = {};
  let emailChanged = false;
  if ("name" in body) {
    if (typeof body.name !== "string" || !body.name.trim()) {
      refuse(400, "invalid_name", "name must be a non-empty string");
    }
    patch.name = body.name.trim();
  }
  if ("email" in body) {
    if (typeof body.email !== "string" || !EMAIL_RE.test(body.email.trim())) {
      refuse(400, "invalid_email", "email must be a valid address");
    }
    const email = body.email.trim().toLowerCase();
    patch.email = email;
    // Case-insensitive: re-submitting an address stored in mixed case is
    // normalization, not a new sign-in address.
    if (email !== (current.email ?? "").toLowerCase()) {
      // The new address has not been proven; nothing signed in under the old
      // one keeps a session.
      patch.emailVerified = false;
      emailChanged = true;
    }
  }
  if ("avatarUrl" in body) {
    if (body.avatarUrl !== null && typeof body.avatarUrl !== "string") {
      refuse(400, "invalid_avatar_url", "avatarUrl must be a string or null");
    }
    patch.avatarUrl = body.avatarUrl;
  }
  return { patch, emailChanged };
}

export async function mutateLegacyCustomerUser(
  db: any,
  input: LegacyUserMutationInput,
  appendAuditRow: LegacyUserAuditAppender,
): Promise<LegacyUserDto> {
  // Decided on the token alone, so an operator targeting their own account
  // gets the same answer whatever that account's role is.
  if (input.action === "deactivate" && input.id === input.actor.sub) {
    refuse(400, "cannot_deactivate_self", "Cannot deactivate yourself");
  }
  return db.transaction(async (tx: any) => {
    // Serialize with every other writer of this account (role grants, SCIM,
    // rostering): the decision below is made against the locked row.
    const [current] = await tx.select().from(users).where(eq(users.id, input.id)).for("update");
    if (!current) refuse(404, "user_not_found", "User not found");
    if (isPlatformRole(current.role)) {
      refuse(
        409,
        "managed_operator_lifecycle_required",
        "Platform staff accounts are managed through the staff lifecycle",
      );
    }

    const patch: Record<string, unknown> = {};
    const details: Record<string, unknown> = {};
    let revokeSessions = false;

    switch (input.action) {
      case "update": {
        const compiled = compileUpdate(input.patch ?? {}, current);
        Object.assign(patch, compiled.patch);
        revokeSessions = compiled.emailChanged;
        details.changed = Object.keys(compiled.patch);
        break;
      }
      case "deactivate":
        if (current.deactivatedAt) {
          refuse(400, "user_already_deactivated", "User is already deactivated");
        }
        patch.deactivatedAt = new Date();
        revokeSessions = true;
        details.deactivatedAt = patch.deactivatedAt;
        break;
      case "reactivate":
        if (!current.deactivatedAt) refuse(400, "user_not_deactivated", "User is not deactivated");
        patch.deactivatedAt = null;
        // Nothing minted before the deactivation survives the reactivation.
        revokeSessions = true;
        break;
      case "reset-password": {
        const passwordHash = input.patch?.passwordHash;
        if (typeof passwordHash !== "string" || !passwordHash) {
          refuse(400, "password_hash_required", "A password hash is required");
        }
        patch.passwordHash = passwordHash;
        patch.passwordChangedAt = new Date();
        // The operator has seen the temporary password: it is single-purpose.
        patch.mustChangePassword = true;
        revokeSessions = true;
        details.email = current.email;
        break;
      }
    }
    patch.updatedAt = new Date();

    const [updated] = await tx.update(users).set(patch).where(eq(users.id, current.id)).returning({
      id: users.id,
      name: users.name,
      email: users.email,
      role: users.role,
      tenantId: users.tenantId,
      avatarUrl: users.avatarUrl,
      deactivatedAt: users.deactivatedAt,
      emailVerified: users.emailVerified,
      updatedAt: users.updatedAt,
    });

    let sessionsRevoked = 0;
    if (revokeSessions) {
      const removed = await tx
        .delete(sessions)
        .where(eq(sessions.userId, current.id))
        .returning({ id: sessions.id });
      sessionsRevoked = removed.length;
    }

    // Inside the transaction and not wrapped: an audit-append failure rolls
    // back the mutation and the session revocation with it.
    await appendAuditRow(tx, {
      action: AUDIT_ACTION[input.action],
      actorId: input.actor.sub,
      actorEmail: input.actor.email || "",
      actorRole: input.actor.role,
      onBehalfOfId: null,
      resourceType: "user",
      resourceId: current.id,
      details: { ...details, sessionsRevoked },
      ipAddress: input.ipAddress ?? null,
      userAgent: input.userAgent ?? null,
      tenantId: current.tenantId || null,
    });

    return updated as LegacyUserDto;
  });
}
