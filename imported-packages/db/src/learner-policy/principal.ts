/**
 * The principal the canonical learner policy engine decides for, and the two
 * DB-only primitives the engine shares with its callers (parent ownership,
 * principal-scoped transactions).
 *
 * Moved verbatim from family-svc `src/auth.ts` together with the engine
 * (./action-policy.ts, ./read-policy.ts) so the engine carries no
 * framework dependency: family-svc's `AuthUser` (a verified JWT payload) is
 * structurally a `PolicyPrincipal`, and family-svc `auth.ts` re-exports
 * `verifyParentOwnership` / `runPrincipalScoped` (as `runScoped`) from here so
 * the owner fast-path and every family route decide ownership with ONE
 * implementation.
 */
import { and, eq } from "drizzle-orm";
import type { Database } from "../index.js";
import { learners } from "../schema/index.js";
import { withTenantContext, withoutTenantContext, type TenantTransaction } from "../tenant-context.js";

/**
 * The verified caller a policy decision is made for — the fields of a
 * verified access token the engine reads. Never client-body supplied.
 */
export interface PolicyPrincipal {
  sub: string;
  tenantId: string;
  role: string;
  /** LEARNER tokens: the learners-ROW id (sub is the learner's users.id). */
  learnerId?: string;
  name?: string;
  email?: string;
  availableRoles?: string[];
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * The engine's id predicate (RFC 4122 v1–v5, variant 1) — the one family-svc
 * has always applied to token subjects, tenant claims and learner ids before
 * any policy read. Internal to the engine; not part of the package surface.
 */
export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_RE.test(value);
}

/**
 * Sprint 14 (RLS reference adoption): ownership checks self-scope via
 * withTenantContext — on the app_runtime role the learners table is
 * row-level-secured, so the read below returns rows ONLY inside a tenant
 * context matching the row. A token whose tenantId doesn't own the
 * learner therefore fails ownership by RLS even before the WHERE clause.
 */
export async function verifyParentOwnership(
  db: Database,
  tenantId: string,
  userSub: string,
  learnerId: string,
): Promise<boolean> {
  // The parent FK (learners.parent_id) IS the authorization for this read, so we
  // require a real parent + learner. The tenant claim is best-effort scoping:
  // when it is a UUID we run the check inside that tenant context; when it is
  // NOT a UUID (e.g. the web BFF's "tenant-demo" default for sessions whose
  // identity-svc tenant didn't resolve), ownership by parent_id is still
  // authoritative — so we fall back to an unscoped parent_id match rather than
  // 403'ing the parent out of their own learner's dashboard.
  if (!isUuid(userSub) || !isUuid(learnerId)) {
    return false;
  }
  // Project the id only — authorization keys on (id, parent_id) alone. A
  // bare select() maps EVERY column the Drizzle schema knows about, which
  // couples this check (and therefore every learner-scoped endpoint) to the
  // newest migration: code deployed ahead of the migration throws 42703 here
  // before authorization even runs. Fail-closed: a lookup error denies
  // rather than escaping as a 500.
  const checkOwnership = async (tx: TenantTransaction) => {
    const result = await tx
      .select({ id: learners.id })
      .from(learners)
      .where(and(eq(learners.id, learnerId), eq(learners.parentId, userSub)))
      .limit(1);
    return result.length > 0;
  };
  try {
    if (isUuid(tenantId)) {
      return await withTenantContext(db, tenantId, checkOwnership);
    }
    return await withoutTenantContext(db, "non-uuid tenant claim: parent-ownership check", checkOwnership);
  } catch {
    return false;
  }
}

/**
 * Sprint 14 (RLS): run a DB batch in the caller's tenant context with
 * app.user_id set (the learners_collaboration_read policy keys on it for
 * cross-tenant ACCEPTED team links). Platform-staff tokens carry no
 * tenant uuid — their access runs explicitly unscoped, which on the
 * app_runtime role yields zero RLS rows (and is unchanged on owner-role
 * deployments). One shared seam so every caller scopes identically
 * (family-svc re-exports it as `runScoped`).
 */
export function runPrincipalScoped<T>(
  db: Database,
  claims: Pick<PolicyPrincipal, "tenantId" | "sub" | "role">,
  fn: (tx: TenantTransaction) => Promise<T>,
): Promise<T> {
  return isUuid(claims.tenantId)
    ? withTenantContext(db, claims.tenantId, fn, {
        userId: isUuid(claims.sub) ? claims.sub : undefined,
      })
    : withoutTenantContext(db, `platform-scoped caller (${claims.role})`, fn);
}
