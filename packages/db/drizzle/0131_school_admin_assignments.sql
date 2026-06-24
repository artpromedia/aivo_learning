-- School-scoped role assignments for SCHOOL_ADMIN / SPED_LEAD.
-- See packages/db/src/schema/school-admin-assignments.ts and
-- docs/admin-review/10-IMPLEMENTATION-STATUS.md Inc 23.
--
-- `users.school_id` is the single-school pin and remains the wire-compatible
-- "primary" school for SCHOOL_ADMIN JWTs. This table is the authoritative
-- store for the FULL set of school assignments a user may carry, so a SPED
-- lead who covers multiple schools, an admin temporarily covering an extra
-- school, or an admin whose school changed over time all have a real
-- representation. Soft-deletes (`removed_at`) keep history; the partial
-- unique index keeps active rows free of duplicates while allowing
-- removed-then-re-added cycles.

CREATE TABLE IF NOT EXISTS "school_admin_assignments" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "school_id" uuid NOT NULL REFERENCES "schools"("id") ON DELETE CASCADE,
  "role" varchar(40) NOT NULL,
  "assigned_at" timestamptz NOT NULL DEFAULT now(),
  "assigned_by" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "removed_at" timestamptz,
  "removed_by" uuid REFERENCES "users"("id") ON DELETE SET NULL
);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_school_admin_assignments_user_active"
  ON "school_admin_assignments" ("user_id", "removed_at");--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_school_admin_assignments_school_active"
  ON "school_admin_assignments" ("school_id", "role", "removed_at");--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_school_admin_assignments_tenant"
  ON "school_admin_assignments" ("tenant_id", "role");--> statement-breakpoint

-- Partial unique index: active assignments are unique on (user, school, role).
-- Soft-deleted rows are excluded so a re-add after removal does not collide.
CREATE UNIQUE INDEX IF NOT EXISTS "uq_school_admin_assignments_active"
  ON "school_admin_assignments" ("user_id", "school_id", "role")
  WHERE "removed_at" IS NULL;--> statement-breakpoint

-- One-time backfill: every existing user whose role is SCHOOL_ADMIN or
-- SPED_LEAD and whose users.school_id is set already has an implicit
-- assignment — materialize it here so the new table is the source of truth
-- from day one. `ON CONFLICT DO NOTHING` keeps the backfill idempotent if
-- the migration is re-applied.
INSERT INTO "school_admin_assignments" ("tenant_id", "user_id", "school_id", "role")
SELECT u."tenant_id", u."id", u."school_id", u."role"::text
FROM "users" u
WHERE u."school_id" IS NOT NULL
  AND u."tenant_id" IS NOT NULL
  AND u."role"::text IN ('SCHOOL_ADMIN', 'SPED_LEAD')
  AND u."deactivated_at" IS NULL
ON CONFLICT DO NOTHING;
