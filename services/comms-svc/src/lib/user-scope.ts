/**
 * Tenant scope for the comms routes that act on ANOTHER user's notification
 * data (preferences, in-app inbox, direct push).
 *
 * One rule, decided here and nowhere else:
 *
 *   - the user themself, on routes that serve the caller's own data
 *     (`allowSelf`);
 *   - PLATFORM_ADMIN, in any tenant;
 *   - DISTRICT_ADMIN, only for a user whose `users.tenant_id` equals the
 *     tenant in the admin's own token. DISTRICT_ADMIN is a customer-org
 *     role: a bare role claim is never authority over another tenant's
 *     users, and a tenantless admin matches nobody (null === null is not
 *     scope);
 *   - nobody else.
 *
 * The target's tenant is read from `users`, never taken from the request.
 * Any lookup failure propagates (the route answers 5xx and serves nothing);
 * it is never treated as "allowed".
 *
 * X29: a DISTRICT_ADMIN's `users` lookup runs inside the admin's own tenant
 * context (@aivo/db withTenantContext). `users` carries row-level security
 * (0106); under the non-bypassing app_runtime role a lookup outside a tenant
 * context reads nothing, so every same-tenant user resolved as unknown. In
 * the admin's context a same-tenant user is visible and another tenant's is
 * not — which the rule below already answers the same way ("unknown_user"
 * and "denied" are one 403 at every route). A tenantless admin, or one whose
 * tenant claim is not a tenant id, matches nobody and never reaches the
 * database. The comparison against the admin's tenant stays as the check for
 * the owner role, which RLS does not bind.
 */
import { eq } from "drizzle-orm";
import { isTenantContextId, users, withTenantContext } from "@aivo/db";

const USER_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type UserScope =
  /** The caller may act on this user's notification data. */
  | "allowed"
  /** The caller has no authority over this user (wrong role, no tenant, or another tenant). */
  | "denied"
  /** A district admin named a user that does not exist (or is not a user id at all). */
  | "unknown_user";

export interface UserScopeCaller {
  sub?: unknown;
  role?: unknown;
  tenantId?: unknown;
}

export async function resolveUserScope(
  db: any,
  caller: UserScopeCaller | null | undefined,
  userId: unknown,
  opts: { allowSelf: boolean },
): Promise<UserScope> {
  if (
    opts.allowSelf &&
    typeof caller?.sub === "string" &&
    caller.sub.length > 0 &&
    caller.sub === userId
  ) {
    return "allowed";
  }
  if (caller?.role === "PLATFORM_ADMIN") return "allowed";
  if (caller?.role !== "DISTRICT_ADMIN") return "denied";

  // A non-UUID id can never name a users row; answer it as unknown instead
  // of sending it to a uuid column (which would be a 500, not a decision).
  if (typeof userId !== "string" || !USER_ID_RE.test(userId)) return "unknown_user";
  if (!isTenantContextId(caller.tenantId)) return "denied";
  const target = await userTenantInContext(db, caller.tenantId, userId);
  if (!target) return "unknown_user";
  if (target.tenantId !== caller.tenantId) return "denied";
  return "allowed";
}

/** The `users` row's tenant, read inside `tenantId`'s RLS context. */
async function userTenantInContext(
  db: any,
  tenantId: string,
  userId: string,
): Promise<{ tenantId: string | null } | undefined> {
  return withTenantContext(db, tenantId, async (tx: any) => {
    const [row] = await tx
      .select({ tenantId: users.tenantId })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    return row;
  });
}

/**
 * O27 (owner accepted the recommended default on 2026-11-15): a same-tenant
 * DISTRICT_ADMIN may not read a parent's inbox or read or change a parent's
 * notification preferences. True when `userId` is a user whose role is
 * PARENT, read inside the admin's own tenant context (X29), so it resolves
 * under app_runtime. Only a caller resolveUserScope already admitted asks;
 * a tenantless admin or a malformed id answers false and never reaches the
 * database. A lookup failure propagates (the route answers 5xx).
 */
export async function isParentInAdminTenant(
  db: any,
  caller: UserScopeCaller | null | undefined,
  userId: unknown,
): Promise<boolean> {
  if (typeof userId !== "string" || !USER_ID_RE.test(userId)) return false;
  if (!isTenantContextId(caller?.tenantId)) return false;
  const row = await withTenantContext(db, caller!.tenantId as string, async (tx: any) => {
    const [r] = await tx
      .select({ role: users.role })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    return r as { role: string } | undefined;
  });
  return row?.role === "PARENT";
}

/**
 * The tenant an audit row about `userId` belongs to (X28): the affected
 * user's own `users.tenant_id`, the rule the other services' admin audits
 * follow (tutor-svc, assessment-svc, engagement-svc and learning-svc file
 * their support-access rows under the learner's tenant read from the
 * database, never the caller's token). `null` when the user has no tenant,
 * does not exist, or the id is not a user id. A lookup failure propagates.
 *
 * X29: for a DISTRICT_ADMIN caller (whom resolveUserScope only admits for a
 * user of their own tenant) the read runs in that tenant's context, so it
 * resolves under app_runtime too. A PLATFORM_ADMIN's read is platform-scoped
 * and has no tenant to enter; it stays as it was (an owner-role read).
 */
export async function auditTenantOfUser(
  db: any,
  userId: unknown,
  caller?: UserScopeCaller | null,
): Promise<string | null> {
  if (typeof userId !== "string" || !USER_ID_RE.test(userId)) return null;
  if (caller?.role === "DISTRICT_ADMIN") {
    if (!isTenantContextId(caller.tenantId)) return null;
    const row = await userTenantInContext(db, caller.tenantId, userId);
    return typeof row?.tenantId === "string" ? row.tenantId : null;
  }
  const [target] = await db
    .select({ tenantId: users.tenantId })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  return typeof target?.tenantId === "string" ? target.tenantId : null;
}
