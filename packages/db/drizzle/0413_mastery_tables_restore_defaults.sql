-- The mastery tables' column defaults, stated again on every environment.
--
-- What failed. On staging, finalizing a learner's baseline failed every time
-- at the mastery seed: assessment-svc's insert into learner_skill_mastery
-- leaves created_at to its database default, the staging column has none, and
-- Postgres refused the row (SQL state 23502). A finished baseline could never
-- be finalized there: the run stayed "awaiting finalization", the
-- reconciliation job failed on it every five minutes, and Deploy — Staging
-- run 43752834961 could not certify.
--
-- Why the default was missing. mastery-svc runs SQLAlchemy's create_all at
-- startup for the tables it maps. Against the platform database that is meant
-- to be a no-op, because the migrations own the tables. Where the service
-- started before migration 0123 had run, it created learner_skill_mastery and
-- mastery_observations itself, with the ORM's column types and without the
-- migrations' database defaults (its defaults live in Python). 0123's
-- CREATE TABLE IF NOT EXISTS then found the tables and did nothing. Read from
-- staging on 2026-11-15: learner_skill_mastery.created_at and .updated_at,
-- and mastery_observations.created_at and .id, have no default. The four
-- later mastery tables match the migrations there. Production was not read.
--
-- What this does. It sets, on all six tables create_all can reach, every
-- default the migrations declare. On a database built by the migrations each
-- statement restates what is already there; on a drifted one it restores what
-- is missing, whichever columns those are. SET DEFAULT changes the catalog
-- only: no row is read or rewritten, and each table is locked for an instant.
--
-- What it does not do. A table the service created also has varchar columns
-- where the migrations say text or uuid (on staging, mastery_observations.id,
-- .learner_id and .tenant_id are varchar). Changing a column's type rewrites
-- the table and its indexes, so that repair is left to its own migration.
-- gen_random_uuid() is assigned to a varchar id as its text form.
ALTER TABLE "learner_skill_mastery"
  ALTER COLUMN "id" SET DEFAULT gen_random_uuid(),
  ALTER COLUMN "p_mastery" SET DEFAULT 0,
  ALTER COLUMN "theta" SET DEFAULT 0,
  ALTER COLUMN "p_init" SET DEFAULT 0,
  ALTER COLUMN "n_obs" SET DEFAULT 0,
  ALTER COLUMN "independent_obs" SET DEFAULT 0,
  ALTER COLUMN "supported_obs" SET DEFAULT 0,
  ALTER COLUMN "access_barrier_count" SET DEFAULT 0,
  ALTER COLUMN "mastered_independently" SET DEFAULT false,
  ALTER COLUMN "mastered_with_support" SET DEFAULT false,
  ALTER COLUMN "last_trend" SET DEFAULT 'stable',
  ALTER COLUMN "recent_p" SET DEFAULT '[]'::jsonb,
  ALTER COLUMN "model_version" SET DEFAULT 'bkt-v1',
  ALTER COLUMN "created_at" SET DEFAULT now(),
  ALTER COLUMN "updated_at" SET DEFAULT now();
--> statement-breakpoint
ALTER TABLE "mastery_observations"
  ALTER COLUMN "id" SET DEFAULT gen_random_uuid(),
  ALTER COLUMN "supported" SET DEFAULT false,
  ALTER COLUMN "access_barrier" SET DEFAULT false,
  ALTER COLUMN "created_at" SET DEFAULT now();
--> statement-breakpoint
ALTER TABLE "learner_skill_memory"
  ALTER COLUMN "id" SET DEFAULT gen_random_uuid(),
  ALTER COLUMN "retention_status" SET DEFAULT 'unverified',
  ALTER COLUMN "probe_verified_count" SET DEFAULT 0,
  ALTER COLUMN "probe_lapse_count" SET DEFAULT 0,
  ALTER COLUMN "verified_since_lapse" SET DEFAULT 0,
  ALTER COLUMN "observed_state_version" SET DEFAULT 0,
  ALTER COLUMN "model_version" SET DEFAULT 'deterministic-curve-v1',
  ALTER COLUMN "policy_version" SET DEFAULT 'mastery-retention-v1',
  ALTER COLUMN "created_at" SET DEFAULT now(),
  ALTER COLUMN "updated_at" SET DEFAULT now();
--> statement-breakpoint
ALTER TABLE "mastery_observation_intake"
  ALTER COLUMN "id" SET DEFAULT gen_random_uuid(),
  ALTER COLUMN "item_count" SET DEFAULT 0,
  ALTER COLUMN "result" SET DEFAULT '{}'::jsonb,
  ALTER COLUMN "received_at" SET DEFAULT now();
--> statement-breakpoint
ALTER TABLE "mastery_observation_adjudications"
  ALTER COLUMN "id" SET DEFAULT gen_random_uuid(),
  ALTER COLUMN "created_at" SET DEFAULT now();
--> statement-breakpoint
ALTER TABLE "learner_skill_mastery_recomputes"
  ALTER COLUMN "id" SET DEFAULT gen_random_uuid(),
  ALTER COLUMN "before" SET DEFAULT '{}'::jsonb,
  ALTER COLUMN "after" SET DEFAULT '{}'::jsonb,
  ALTER COLUMN "observations_replayed" SET DEFAULT 0,
  ALTER COLUMN "corrected" SET DEFAULT 0,
  ALTER COLUMN "retracted" SET DEFAULT 0,
  ALTER COLUMN "created_at" SET DEFAULT now();
