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
 */
import { eq } from "drizzle-orm";
import { users } from "@aivo/db";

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
  const [target] = await db
    .select({ tenantId: users.tenantId })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (!target) return "unknown_user";
  if (typeof caller.tenantId !== "string" || caller.tenantId.length === 0) return "denied";
  if (target.tenantId !== caller.tenantId) return "denied";
  return "allowed";
}

/**
 * The tenant an audit row about `userId` belongs to (X28): the affected
 * user's own `users.tenant_id`, the rule the other services' admin audits
 * follow (tutor-svc, assessment-svc, engagement-svc and learning-svc file
 * their support-access rows under the learner's tenant read from the
 * database, never the caller's token). `null` when the user has no tenant,
 * does not exist, or the id is not a user id. A lookup failure propagates.
 */
export async function auditTenantOfUser(db: any, userId: unknown): Promise<string | null> {
  if (typeof userId !== "string" || !USER_ID_RE.test(userId)) return null;
  const [target] = await db
    .select({ tenantId: users.tenantId })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  return typeof target?.tenantId === "string" ? target.tenantId : null;
}
