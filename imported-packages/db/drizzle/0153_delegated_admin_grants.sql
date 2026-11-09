-- Delegated-admin capability grants (ADMIN_ENTERPRISE_DELEGATED_ADMIN_RBAC_V2).
-- See packages/db/src/schema/delegated-admin-grants.ts.
--
-- Normalized per-admin permission grants that identity-svc unions with the
-- static role→permission matrix when the delegated-admin RBAC v2 flag is ON.
-- One row per (tenant, user, permission, scope); revocation is a soft
-- tombstone (revoked_at/revoked_by/revoke_reason) so grant history stays
-- queryable for audit, and the partial unique index constrains ACTIVE rows
-- only so a revoke → re-grant cycle never collides. scope_type semantics:
--   'tenant'   → scope_id = tenants.id (whole tenant)
--   'district' → scope_id = the district's tenants.id
--   'school'   → scope_id = schools.id (single school)
-- The permission column carries canonical strings from the @aivo/security
-- Permission registry; identity-svc validates with isPermission() before
-- insert and the wildcard '*' is never grantable through delegation.

CREATE TABLE IF NOT EXISTS "delegated_admin_grants" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "user_id" uuid NOT NULL REFERENCES "users"("id"),
  "permission" varchar(64) NOT NULL,
  "scope_type" varchar(16) NOT NULL,
  "scope_id" uuid NOT NULL,
  "granted_by" uuid NOT NULL REFERENCES "users"("id"),
  "granted_at" timestamp with time zone NOT NULL DEFAULT now(),
  "expires_at" timestamp with time zone,
  "revoked_at" timestamp with time zone,
  "revoked_by" uuid REFERENCES "users"("id"),
  "revoke_reason" text,
  CONSTRAINT "delegated_admin_grants_scope_type_check"
    CHECK ("scope_type" IN ('tenant', 'district', 'school'))
);--> statement-breakpoint

-- Enforcement lookup: all active grants for a user within a tenant.
CREATE INDEX IF NOT EXISTS "idx_delegated_admin_grants_enforce"
  ON "delegated_admin_grants" ("user_id", "tenant_id", "revoked_at");--> statement-breakpoint

-- Audit/history listings: per-tenant (optionally per-user) timelines.
CREATE INDEX IF NOT EXISTS "idx_delegated_admin_grants_audit"
  ON "delegated_admin_grants" ("tenant_id", "user_id", "granted_at");--> statement-breakpoint

-- Audit by resource: "who holds what on school X / district Y".
CREATE INDEX IF NOT EXISTS "idx_delegated_admin_grants_scope"
  ON "delegated_admin_grants" ("tenant_id", "scope_type", "scope_id");--> statement-breakpoint

-- One ACTIVE grant per capability tuple; revoked history rows never collide.
CREATE UNIQUE INDEX IF NOT EXISTS "uniq_delegated_admin_grants_active"
  ON "delegated_admin_grants" ("tenant_id", "user_id", "permission", "scope_type", "scope_id")
  WHERE revoked_at IS NULL;
