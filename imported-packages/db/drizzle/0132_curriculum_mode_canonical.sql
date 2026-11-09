-- Curriculum-Mode E2E — one canonical, persisted education-context source of
-- truth on the learner, plus curriculum provenance on every lesson run.
--
-- Before this migration "schooling mode" did not exist anywhere; education
-- context was inferred indirectly from a ZIP→district→framework lookup, so a
-- homeschooler still got a district + state framework and an in-school learner
-- had no explicit enrollment marker. Lesson runs recorded zero curriculum
-- provenance. This adds the canonical discriminator + the fields the shared
-- resolver (brain-svc curriculum_resolver) reads, and the provenance columns
-- the lesson generators write.
--
-- All ADDs are IF NOT EXISTS so the migration is idempotent and safe to re-run.

-- ---------------------------------------------------------------------------
-- Canonical education context on the learner
-- ---------------------------------------------------------------------------
ALTER TABLE "learners" ADD COLUMN IF NOT EXISTS "schooling_mode" varchar(20);
ALTER TABLE "learners" ADD COLUMN IF NOT EXISTS "upcoming_grade" varchar(20);
ALTER TABLE "learners" ADD COLUMN IF NOT EXISTS "academic_year" varchar(20);
ALTER TABLE "learners" ADD COLUMN IF NOT EXISTS "curriculum_source" varchar(40);
ALTER TABLE "learners" ADD COLUMN IF NOT EXISTS "jurisdiction" varchar(120);
-- Hybrid per-subject source policy: { "<subject>": "school" | "home" }. A single
-- global hybrid flag is insufficient when different subjects come from different
-- programs (math at school, reading at home).
ALTER TABLE "learners" ADD COLUMN IF NOT EXISTS "subject_source_policies" jsonb DEFAULT '{}'::jsonb;
-- Summer-bridge participation preference. Default 'optional' = enrichment
-- offered but not required (no existing policy mandates opt-in).
ALTER TABLE "learners" ADD COLUMN IF NOT EXISTS "summer_bridge_preference" varchar(20) DEFAULT 'optional';

-- Index the discriminator so the "learners with incomplete configuration"
-- report (schooling_mode IS NULL = needs review) is cheap.
CREATE INDEX IF NOT EXISTS "learners_schooling_mode_idx" ON "learners" ("schooling_mode");

-- ---------------------------------------------------------------------------
-- Safe backfill of schooling_mode for existing learners
-- ---------------------------------------------------------------------------
-- Rules (conservative — never silently classify, never cross tenants):
--   * A learner with a populated school_id is initialised to 'in_school'. This
--     reads the learner's OWN school_id only, so it can never assign one
--     learner to another tenant's school.
--   * Learners with no school assignment and no explicit mode are LEFT NULL
--     ("needs review") rather than guessed — the resolver routes NULL to the
--     independent adaptive path with a 'schooling_mode_unclassified' reason and
--     the incomplete-config report surfaces them for a human decision.
-- An explicit homeschool/hybrid value (none exist pre-migration) would take
-- precedence over this inference; the WHERE ... IS NULL guard preserves it.
UPDATE "learners"
   SET "schooling_mode" = 'in_school'
 WHERE "school_id" IS NOT NULL
   AND "schooling_mode" IS NULL;

-- ---------------------------------------------------------------------------
-- Curriculum provenance on the lesson run (the record created when a learner
-- actually runs a lesson). Makes "why was this lesson selected / which
-- curriculum / grade+term / mode / profile inputs" answerable from stored data.
-- ---------------------------------------------------------------------------
ALTER TABLE "lesson_sessions" ADD COLUMN IF NOT EXISTS "schooling_mode" varchar(20);
ALTER TABLE "lesson_sessions" ADD COLUMN IF NOT EXISTS "delivery_mode" varchar(30);
ALTER TABLE "lesson_sessions" ADD COLUMN IF NOT EXISTS "curriculum_source" varchar(40);
-- Full resolved-context provenance (framework, jurisdiction, gradeLevel,
-- upcomingGradeLevel, academicYear, termNumber, unit, standardCodes,
-- pacingPlanId, pacingWeekId, effectiveDate, personalizationSnapshotVersion,
-- degradationReason). Stored as a versioned blob alongside the typed columns
-- above so the field set can evolve without a migration.
ALTER TABLE "lesson_sessions" ADD COLUMN IF NOT EXISTS "curriculum_provenance" jsonb DEFAULT '{}'::jsonb;
ALTER TABLE "lesson_sessions" ADD COLUMN IF NOT EXISTS "pacing_plan_id" uuid;
ALTER TABLE "lesson_sessions" ADD COLUMN IF NOT EXISTS "pacing_week_id" uuid;
ALTER TABLE "lesson_sessions" ADD COLUMN IF NOT EXISTS "effective_date" date;

-- Audit/answerability query support: "show me every lesson served in a given
-- delivery mode" and provenance reconstruction by plan.
CREATE INDEX IF NOT EXISTS "lesson_sessions_delivery_mode_idx" ON "lesson_sessions" ("delivery_mode");
CREATE INDEX IF NOT EXISTS "lesson_sessions_pacing_plan_idx" ON "lesson_sessions" ("pacing_plan_id");
