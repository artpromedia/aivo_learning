-- School-scope canonicalization (docs/school-scope-canonicalization.md).
--
-- Legacy single-school ("the school IS a tenant") deployments had no
-- schools row: the B2B_SCHOOL tenant id doubled as the school id, and the
-- admin-svc campus tables (admin_classrooms, learner_import_jobs, …) stored
-- that tenant id in their school_id columns. Authorization compared
-- payload.tenantId === :schoolId. That equality is eliminated; this
-- migration replaces it with data:
--
--   1. school_tenant_aliases — the EXPLICIT mapping table. One row per
--      legacy school-tenant: legacy_tenant_id (the id that doubled as a
--      school id) → school_id (the canonical schools row) + tenant_id
--      (owning tenant, stored as a column so no consumer re-derives the
--      equality). created_school records whether step 2 created the
--      schools row, making the down migration exact.
--   2. Every B2B_SCHOOL tenant gets a canonical schools row (created with
--      a FRESH uuid — deliberately different from the tenant id — when
--      none exists; the oldest existing row is adopted otherwise).
--   3. users.school_id / learners.school_id are backfilled to the canonical
--      school for tenants whose schools row was CREATED here (for those,
--      no pre-existing row can reference the new school, so the down path
--      is exact). Backfill covers school staff roles + learners — the
--      users.school_id pin is what mints the JWT schoolId claim, so after
--      this backfill legacy admins' tokens carry a REAL schools.id.
--   4. Campus-keyed admin-svc tables are rewritten from the legacy tenant
--      id to the canonical school id (via the alias mapping, reversible).
--
-- Safe on populated databases: the only rewrites are the school_id varchar
-- columns of the admin-svc campus tables (bounded by the number of legacy
-- school-tenants), keyed through the alias table. Runs inside the drizzle
-- migrator's transaction (repo convention).
CREATE TABLE IF NOT EXISTS "school_tenant_aliases" (
  "legacy_tenant_id" uuid PRIMARY KEY NOT NULL REFERENCES "tenants"("id") ON DELETE cascade,
  "school_id" uuid NOT NULL REFERENCES "schools"("id") ON DELETE cascade,
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id") ON DELETE cascade,
  "created_school" boolean NOT NULL DEFAULT false,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_school_tenant_aliases_school" ON "school_tenant_aliases" ("school_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_school_tenant_aliases_tenant" ON "school_tenant_aliases" ("tenant_id");
--> statement-breakpoint
-- 2a. Create a canonical schools row for every B2B_SCHOOL tenant that has
-- none, and record the alias with created_school = true. The fresh
-- gen_random_uuid() id is deliberately DISTINCT from the tenant id: no new
-- record may re-encode the equality this work removes.
WITH created AS (
  INSERT INTO "schools" ("tenant_id", "name", "status")
  SELECT t."id", t."name", 'active'
  FROM "tenants" t
  WHERE t."type"::text = 'B2B_SCHOOL'
    AND NOT EXISTS (SELECT 1 FROM "schools" s WHERE s."tenant_id" = t."id")
    AND NOT EXISTS (SELECT 1 FROM "school_tenant_aliases" a WHERE a."legacy_tenant_id" = t."id")
  RETURNING "id", "tenant_id"
)
INSERT INTO "school_tenant_aliases" ("legacy_tenant_id", "school_id", "tenant_id", "created_school")
SELECT c."tenant_id", c."id", c."tenant_id", true
FROM created c
ON CONFLICT ("legacy_tenant_id") DO NOTHING;
--> statement-breakpoint
-- 2b. Adopt the oldest existing schools row for B2B_SCHOOL tenants that
-- already have one (created_school = false: the down path must not drop a
-- row this migration did not create).
INSERT INTO "school_tenant_aliases" ("legacy_tenant_id", "school_id", "tenant_id", "created_school")
SELECT t."id",
       (
         SELECT s."id" FROM "schools" s
         WHERE s."tenant_id" = t."id"
         ORDER BY s."created_at" ASC, s."id" ASC
         LIMIT 1
       ),
       t."id",
       false
FROM "tenants" t
WHERE t."type"::text = 'B2B_SCHOOL'
  AND EXISTS (SELECT 1 FROM "schools" s WHERE s."tenant_id" = t."id")
  AND NOT EXISTS (SELECT 1 FROM "school_tenant_aliases" a WHERE a."legacy_tenant_id" = t."id")
ON CONFLICT ("legacy_tenant_id") DO NOTHING;
--> statement-breakpoint
-- 3a. Pin school staff of created-school tenants to the canonical campus.
-- Restricted to created_school = true aliases: for those, NOTHING could
-- reference the new school before this migration, so the down path (NULL
-- every school_id pointing at a created school) restores the exact
-- pre-migration state.
-- role compared as TEXT: on a fresh database the whole migration chain runs
-- in one transaction, and an enum VALUE added earlier in that chain cannot
-- be referenced as an enum literal yet (PG 55P04). The column cast reads
-- committed row values only, which is exactly what a backfill wants.
UPDATE "users" u
SET "school_id" = a."school_id"
FROM "school_tenant_aliases" a
WHERE a."created_school" = true
  AND u."tenant_id" = a."tenant_id"
  AND u."school_id" IS NULL
  AND u."role"::text IN ('SCHOOL_ADMIN', 'SPED_LEAD', 'TEACHER');
--> statement-breakpoint
-- 3b. Pin learners of created-school tenants to the canonical campus.
UPDATE "learners" l
SET "school_id" = a."school_id"
FROM "school_tenant_aliases" a
WHERE a."created_school" = true
  AND l."tenant_id" = a."tenant_id"
  AND l."school_id" IS NULL;
--> statement-breakpoint
-- 4. Rewrite the campus-keyed admin-svc tables from the legacy tenant id
-- to the canonical school id. school_id is varchar in these tables, so the
-- join casts the alias uuid to text. Reversible: the down migration maps
-- canonical ids back through the same alias rows.
UPDATE "admin_classrooms" c
SET "school_id" = a."school_id"::text
FROM "school_tenant_aliases" a
WHERE c."school_id" = a."legacy_tenant_id"::text;
--> statement-breakpoint
UPDATE "admin_notification_prefs" p
SET "school_id" = a."school_id"::text
FROM "school_tenant_aliases" a
WHERE p."school_id" = a."legacy_tenant_id"::text;
--> statement-breakpoint
UPDATE "learner_import_jobs" j
SET "school_id" = a."school_id"::text
FROM "school_tenant_aliases" a
WHERE j."school_id" = a."legacy_tenant_id"::text;
--> statement-breakpoint
UPDATE "learner_import_records" r
SET "school_id" = a."school_id"::text
FROM "school_tenant_aliases" a
WHERE r."school_id" = a."legacy_tenant_id"::text;
--> statement-breakpoint
UPDATE "school_learners" sl
SET "school_id" = a."school_id"::text
FROM "school_tenant_aliases" a
WHERE sl."school_id" = a."legacy_tenant_id"::text;
