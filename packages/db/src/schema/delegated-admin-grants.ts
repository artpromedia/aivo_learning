/**
 * Delegated-admin capability grants (ADMIN_ENTERPRISE_DELEGATED_ADMIN_RBAC_V2).
 *
 * Normalized, per-admin permission grants that identity-svc unions with the
 * static role→permission matrix (`@aivo/security` `permissionsForRole`) when
 * the delegated-admin RBAC v2 flag is ON. One row per
 * (tenant, user, permission, scope) — the row IS the capability:
 *
 *   - `permission` is a canonical string from the `Permission` registry
 *     (validated with `isPermission` before insert; the `*` wildcard is
 *     never grantable through delegation).
 *   - `scopeType`/`scopeId` pin the capability to a resource boundary:
 *       'tenant'   → scope_id = tenants.id (whole tenant)
 *       'district' → scope_id = the district's tenants.id (district console
 *                    breadth — equivalent to tenant in the current org model,
 *                    kept distinct so future sub-district orgs stay expressible)
 *       'school'   → scope_id = schools.id (single school)
 *     A grant scoped to school X never authorizes school Y, and a
 *     school-scoped grant never satisfies a district/tenant-wide check.
 *   - Revocation is a soft tombstone (`revokedAt`/`revokedBy`/`revokeReason`)
 *     so the full grant history stays queryable for audit; the partial
 *     unique index only constrains ACTIVE (un-revoked) rows, allowing
 *     revoke → re-grant cycles.
 *   - `expiresAt` (nullable) bounds time-limited delegation; enforcement
 *     treats an expired row exactly like a revoked one.
 *
 * Like its siblings `user_roles` / `school_admin_assignments`, this table is
 * queried through tenant-scoped admin routes (no RLS policy — consistent
 * with those tables; the RLS backstop rollout covers core learner tables).
 */
import { pgTable, uuid, varchar, text, timestamp, index, uniqueIndex } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { tenants } from "./tenants.js";
import { users } from "./users.js";

export const DELEGATED_GRANT_SCOPE_TYPES = ["tenant", "district", "school"] as const;
export type DelegatedGrantScopeType = (typeof DELEGATED_GRANT_SCOPE_TYPES)[number];

export const delegatedAdminGrants = pgTable(
  "delegated_admin_grants",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id)
      .notNull(),
    /** The admin the capability is delegated TO. */
    userId: uuid("user_id")
      .references(() => users.id)
      .notNull(),
    /** Canonical permission string from @aivo/security's Permission registry. */
    permission: varchar("permission", { length: 64 }).notNull(),
    /** 'tenant' | 'district' | 'school' (CHECK-constrained in the migration). */
    scopeType: varchar("scope_type", { length: 16 }).notNull(),
    /** tenants.id for tenant/district scope; schools.id for school scope. */
    scopeId: uuid("scope_id").notNull(),
    /** The admin who issued the grant (must hold the permission at >= scope). */
    grantedBy: uuid("granted_by")
      .references(() => users.id)
      .notNull(),
    grantedAt: timestamp("granted_at", { withTimezone: true }).defaultNow().notNull(),
    /** Optional expiry; an expired grant no longer authorizes anything. */
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    /** Soft-revocation tombstone — row is retained as audit history. */
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    revokedBy: uuid("revoked_by").references(() => users.id),
    revokeReason: text("revoke_reason"),
  },
  (t) => [
    // Enforcement lookup: all active grants for a user within a tenant.
    index("idx_delegated_admin_grants_enforce").on(t.userId, t.tenantId, t.revokedAt),
    // Audit/history listings: per-tenant (optionally per-user) timelines.
    index("idx_delegated_admin_grants_audit").on(t.tenantId, t.userId, t.grantedAt),
    // Audit by resource: "who holds what on school X / district Y".
    index("idx_delegated_admin_grants_scope").on(t.tenantId, t.scopeType, t.scopeId),
    // One ACTIVE grant per capability tuple; revoked history rows never collide.
    uniqueIndex("uniq_delegated_admin_grants_active")
      .on(t.tenantId, t.userId, t.permission, t.scopeType, t.scopeId)
      .where(sql`revoked_at IS NULL`),
  ],
);

export type DelegatedAdminGrant = typeof delegatedAdminGrants.$inferSelect;
export type DelegatedAdminGrantInsert = typeof delegatedAdminGrants.$inferInsert;
