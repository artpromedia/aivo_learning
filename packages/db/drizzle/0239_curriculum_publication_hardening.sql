-- 0239_curriculum_publication_hardening — syllabus-sync WS5.
--
-- Transactional, idempotent, concurrency-safe curriculum publication needs
-- three things the 0180 domain did not carry:
--
--   1. Explicit authority identity on assignments (teacher | district |
--      platform) so the supersede policy operates WITHIN one authority
--      level and never destroys legitimate cross-scope precedence.
--   2. A publication idempotency key: replayed publish requests return the
--      assignment they already created instead of duplicating it.
--   3. DB-level duplicate guards: nothing previously prevented two
--      concurrent publishes from racing two live rows for the same
--      (tenant, scope, subject, version, effective_from).
--
-- The advisory-lock + single-transaction publication operation itself lives
-- in packages/db/src/curriculum-publication.ts; these constraints are the
-- backstop that makes a race a constraint violation instead of silent
-- duplicate state.

ALTER TABLE "curriculum_assignments"
  ADD COLUMN IF NOT EXISTS "authority_level" varchar(16);
--> statement-breakpoint

ALTER TABLE "curriculum_assignments"
  ADD COLUMN IF NOT EXISTS "idempotency_key" varchar(160);
--> statement-breakpoint

-- Backfill authority identity for existing rows from the publish reason the
-- two legacy flows stamped ("teacher_publish" / "district_publish").
UPDATE "curriculum_assignments"
   SET "authority_level" = CASE
     WHEN "reason" = 'teacher_publish' THEN 'teacher'
     WHEN "reason" = 'district_publish' THEN 'district'
     ELSE NULL
   END
 WHERE "authority_level" IS NULL
   AND "reason" IN ('teacher_publish', 'district_publish');
--> statement-breakpoint

-- Exact-duplicate guard for LIVE rows only: the same version may not be
-- assigned twice to one (tenant, scope, subject) window start while either
-- row is active/scheduled. Deliberately narrow — different versions at the
-- same scope, or the same version at different scopes/levels, remain legal
-- (cross-scope precedence is resolved read-side by the resolver tiers).
CREATE UNIQUE INDEX IF NOT EXISTS "curriculum_assignments_live_exact_uq"
  ON "curriculum_assignments" (
    COALESCE("tenant_id"::text, 'platform'),
    "scope_type",
    "scope_id",
    "subject",
    "curriculum_version_id",
    "effective_from"
  )
  WHERE "status" IN ('active', 'scheduled');
--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "curriculum_assignments_idem_uq"
  ON "curriculum_assignments" ("idempotency_key")
  WHERE "idempotency_key" IS NOT NULL;
