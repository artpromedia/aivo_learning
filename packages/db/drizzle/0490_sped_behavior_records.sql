-- DB-06 (DV9; audit RS2; decision D6): behavior support records for the IEP
-- team.
--
--   sped_behavior_plans      a structured behavior plan: target behaviors,
--                            replacement behaviors, antecedent strategies,
--                            reinforcement, and a reference to the team's own
--                            crisis plan. Owned by the team (`owned_by_team`
--                            is always true).
--   sped_behavior_events     ABC records: antecedent, behavior, consequence,
--                            setting, when it was observed and who recorded it.
--   sped_behavior_sessions   frequency, duration and interval recording.
--   sped_behavior_incidents  incident records, entered by school or clinical
--                            staff only.
--
-- D6: no table has a column for restraint, seclusion, aversives or an
-- inferred behavior function, and the crisis plan is the team's document,
-- held here only as a reference. AI may summarize recorded data and never
-- adds to these tables' meaning.
--
-- The database holds:
--   * every row's learner is in its tenant; a record that names a behavior
--     plan names one for the same tenant and learner (composite foreign key);
--   * a plan's content is fixed once written: a change is a new plan, and
--     the old one is retired (once). One unretired plan per learner;
--   * events, sessions and incidents are append-only. A correction is a new
--     row whose `corrects_id` names the row it replaces, for the same
--     learner, at most once. Current records are the rows no other row
--     corrects;
--   * a session's measure matches its kind: a count for frequency, seconds
--     for duration, a non-empty interval array for interval; it ends no
--     earlier than it starts;
--   * an incident's recorder is a staff user of the tenant (TEACHER,
--     THERAPIST, SPED_LEAD, SCHOOL_ADMIN, DISTRICT_ADMIN, COUNSELOR,
--     PARAPROFESSIONAL or CASE_MANAGER). Which staff may enter incidents for
--     which learner is iep-svc's check; this is the floor;
--   * a new row names who wrote it. When that user is deleted the reference
--     becomes NULL (ON DELETE SET NULL) and nothing else changes.
--
-- The learner foreign keys have no ON DELETE action, like
-- learner_trial_records: what happens to IEP records after a deletion
-- request is a records decision. FORCE ROW LEVEL SECURITY and the
-- privacy-erasure fence on all four.
CREATE TABLE IF NOT EXISTS "sped_behavior_plans" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "learner_id" uuid NOT NULL REFERENCES "learners"("id"),
  "plan_id" uuid,
  "target_behaviors" jsonb NOT NULL,
  "replacement_behaviors" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "antecedent_strategies" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "reinforcement" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "crisis_plan_ref" text,
  "owned_by_team" boolean NOT NULL DEFAULT true,
  "created_by" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "retired_at" timestamptz,
  CONSTRAINT "chk_sped_behavior_plans_targets" CHECK (
    CASE WHEN jsonb_typeof("target_behaviors") = 'array' THEN jsonb_array_length("target_behaviors") > 0 ELSE false END
  ),
  CONSTRAINT "chk_sped_behavior_plans_lists" CHECK (COALESCE(
    jsonb_typeof("replacement_behaviors") = 'array'
    AND jsonb_typeof("antecedent_strategies") = 'array'
    AND jsonb_typeof("reinforcement") = 'array', false)),
  CONSTRAINT "chk_sped_behavior_plans_crisis_ref" CHECK ("crisis_plan_ref" IS NULL OR length(btrim("crisis_plan_ref")) > 0),
  CONSTRAINT "chk_sped_behavior_plans_team_owned" CHECK ("owned_by_team")
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "sped_behavior_plans_scope_uidx"
  ON "sped_behavior_plans" ("id", "tenant_id", "learner_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "sped_behavior_plans_active_uidx"
  ON "sped_behavior_plans" ("learner_id") WHERE "retired_at" IS NULL;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sped_behavior_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "learner_id" uuid NOT NULL REFERENCES "learners"("id"),
  "behavior_plan_id" uuid,
  "target_behavior_ref" varchar(160),
  "antecedent" text NOT NULL,
  "behavior" text NOT NULL,
  "consequence" text NOT NULL,
  "setting" varchar(12) NOT NULL,
  "observed_at" timestamptz NOT NULL,
  "recorder_role" varchar(40) NOT NULL,
  "recorded_by" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "corrects_id" uuid,
  CONSTRAINT "sped_behavior_events_plan_fk" FOREIGN KEY ("behavior_plan_id", "tenant_id", "learner_id")
    REFERENCES "sped_behavior_plans" ("id", "tenant_id", "learner_id"),
  CONSTRAINT "chk_sped_behavior_events_abc" CHECK (
    length(btrim("antecedent")) > 0 AND length(btrim("behavior")) > 0 AND length(btrim("consequence")) > 0
  ),
  CONSTRAINT "chk_sped_behavior_events_setting" CHECK ("setting" IN ('school', 'home', 'clinic', 'community', 'virtual')),
  CONSTRAINT "chk_sped_behavior_events_recorder_role" CHECK (length(btrim("recorder_role")) > 0),
  CONSTRAINT "chk_sped_behavior_events_not_self" CHECK ("corrects_id" IS NULL OR "corrects_id" <> "id")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sped_behavior_sessions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "learner_id" uuid NOT NULL REFERENCES "learners"("id"),
  "behavior_plan_id" uuid,
  "kind" varchar(10) NOT NULL,
  "target_behavior_ref" varchar(160) NOT NULL,
  "started_at" timestamptz NOT NULL,
  "ended_at" timestamptz NOT NULL,
  "count" integer,
  "duration_seconds" integer,
  "intervals" jsonb,
  "recorder_role" varchar(40) NOT NULL,
  "recorded_by" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "corrects_id" uuid,
  CONSTRAINT "sped_behavior_sessions_plan_fk" FOREIGN KEY ("behavior_plan_id", "tenant_id", "learner_id")
    REFERENCES "sped_behavior_plans" ("id", "tenant_id", "learner_id"),
  CONSTRAINT "chk_sped_behavior_sessions_kind" CHECK ("kind" IN ('frequency', 'duration', 'interval')),
  CONSTRAINT "chk_sped_behavior_sessions_target" CHECK (length(btrim("target_behavior_ref")) > 0),
  CONSTRAINT "chk_sped_behavior_sessions_window" CHECK ("ended_at" >= "started_at"),
  CONSTRAINT "chk_sped_behavior_sessions_measure" CHECK (CASE "kind"
    WHEN 'frequency' THEN "count" IS NOT NULL AND "count" >= 0 AND "duration_seconds" IS NULL AND "intervals" IS NULL
    WHEN 'duration' THEN "duration_seconds" IS NOT NULL AND "duration_seconds" >= 0 AND "count" IS NULL AND "intervals" IS NULL
    WHEN 'interval' THEN "count" IS NULL AND "duration_seconds" IS NULL
      AND COALESCE(jsonb_typeof("intervals") = 'array', false)
      AND CASE WHEN jsonb_typeof("intervals") = 'array' THEN jsonb_array_length("intervals") > 0 ELSE false END
    ELSE false END),
  CONSTRAINT "chk_sped_behavior_sessions_recorder_role" CHECK (length(btrim("recorder_role")) > 0),
  CONSTRAINT "chk_sped_behavior_sessions_not_self" CHECK ("corrects_id" IS NULL OR "corrects_id" <> "id")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sped_behavior_incidents" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "learner_id" uuid NOT NULL REFERENCES "learners"("id"),
  "occurred_at" timestamptz NOT NULL,
  "description" text NOT NULL,
  "recorder_role" varchar(40) NOT NULL,
  "recorded_by" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "corrects_id" uuid,
  CONSTRAINT "chk_sped_behavior_incidents_description" CHECK (length(btrim("description")) > 0),
  CONSTRAINT "chk_sped_behavior_incidents_recorder_role" CHECK (length(btrim("recorder_role")) > 0),
  CONSTRAINT "chk_sped_behavior_incidents_not_self" CHECK ("corrects_id" IS NULL OR "corrects_id" <> "id")
);
--> statement-breakpoint
-- Scope indexes, correction foreign keys (same tenant and learner), one
-- correction per row, and read indexes, for the three record tables.
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['sped_behavior_events', 'sped_behavior_sessions', 'sped_behavior_incidents'] LOOP
    EXECUTE format('CREATE UNIQUE INDEX IF NOT EXISTS %I ON %I ("id", "tenant_id", "learner_id")', t || '_scope_uidx', t);
    EXECUTE format('ALTER TABLE %I DROP CONSTRAINT IF EXISTS %I', t, t || '_corrects_fk');
    EXECUTE format(
      'ALTER TABLE %I ADD CONSTRAINT %I FOREIGN KEY ("corrects_id", "tenant_id", "learner_id") REFERENCES %I ("id", "tenant_id", "learner_id")',
      t, t || '_corrects_fk', t);
    EXECUTE format('CREATE UNIQUE INDEX IF NOT EXISTS %I ON %I ("corrects_id") WHERE "corrects_id" IS NOT NULL', t || '_corrects_uidx', t);
  END LOOP;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_behavior_events_learner_idx"
  ON "sped_behavior_events" ("tenant_id", "learner_id", "observed_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_behavior_sessions_learner_idx"
  ON "sped_behavior_sessions" ("tenant_id", "learner_id", "started_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_behavior_incidents_learner_idx"
  ON "sped_behavior_incidents" ("tenant_id", "learner_id", "occurred_at");
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.aivo_sped_behavior_plan_guard()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.learners l WHERE l."id" = NEW."learner_id" AND l."tenant_id" = NEW."tenant_id"
    ) THEN
      RAISE EXCEPTION 'sped_behavior_scope: the learner is not in this tenant'
        USING ERRCODE = '23503';
    END IF;
    IF NEW."created_by" IS NULL THEN
      RAISE EXCEPTION 'sped_behavior_author: a new behavior plan names who wrote it'
        USING ERRCODE = '23502';
    END IF;
    RETURN NEW;
  END IF;
  -- Allowed: retiring an active plan once, and clearing created_by when that
  -- user is deleted. Nothing else.
  IF (to_jsonb(NEW) - 'retired_at' - 'created_by') <> (to_jsonb(OLD) - 'retired_at' - 'created_by')
     OR (NEW."created_by" IS DISTINCT FROM OLD."created_by" AND NEW."created_by" IS NOT NULL)
     OR (OLD."retired_at" IS NOT NULL AND NEW."retired_at" IS DISTINCT FROM OLD."retired_at") THEN
    RAISE EXCEPTION 'sped_behavior_plan_fixed: a behavior plan is not edited; write a new plan and retire this one'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "sped_behavior_plans_guard" ON "sped_behavior_plans";
--> statement-breakpoint
CREATE TRIGGER "sped_behavior_plans_guard"
  BEFORE INSERT OR UPDATE ON "sped_behavior_plans"
  FOR EACH ROW EXECUTE FUNCTION public.aivo_sped_behavior_plan_guard();
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.aivo_sped_behavior_record_insert()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.learners l WHERE l."id" = NEW."learner_id" AND l."tenant_id" = NEW."tenant_id"
  ) THEN
    RAISE EXCEPTION 'sped_behavior_scope: the learner is not in this tenant'
      USING ERRCODE = '23503';
  END IF;
  IF NEW."recorded_by" IS NULL THEN
    RAISE EXCEPTION 'sped_behavior_author: a new % row names who recorded it', TG_TABLE_NAME
      USING ERRCODE = '23502';
  END IF;
  IF TG_TABLE_NAME = 'sped_behavior_incidents' AND NOT EXISTS (
    SELECT 1 FROM public.users u
     WHERE u."id" = NEW."recorded_by" AND u."tenant_id" = NEW."tenant_id"
       AND u."role"::text IN ('TEACHER', 'THERAPIST', 'SPED_LEAD', 'SCHOOL_ADMIN', 'DISTRICT_ADMIN',
                              'COUNSELOR', 'PARAPROFESSIONAL', 'CASE_MANAGER')
  ) THEN
    RAISE EXCEPTION 'sped_behavior_incident_staff_only: incident records are entered by staff of this tenant (D6)'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.aivo_sped_behavior_record_append_only()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  -- The one UPDATE allowed: ON DELETE SET NULL clearing the recorder.
  IF OLD."recorded_by" IS NOT NULL AND NEW."recorded_by" IS NULL
     AND (to_jsonb(NEW) - 'recorded_by') = (to_jsonb(OLD) - 'recorded_by') THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'sped_behavior_record_append_only: % rows are not edited; record a correction with corrects_id', TG_TABLE_NAME
    USING ERRCODE = '23514';
END $$;
--> statement-breakpoint
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['sped_behavior_events', 'sped_behavior_sessions', 'sped_behavior_incidents'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON %I', t || '_insert', t);
    EXECUTE format(
      'CREATE TRIGGER %I BEFORE INSERT ON %I FOR EACH ROW EXECUTE FUNCTION public.aivo_sped_behavior_record_insert()',
      t || '_insert', t);
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON %I', t || '_append_only', t);
    EXECUTE format(
      'CREATE TRIGGER %I BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION public.aivo_sped_behavior_record_append_only()',
      t || '_append_only', t);
  END LOOP;
END $$;
--> statement-breakpoint
-- Tenant isolation and the privacy-erasure fence on all four tables.
DO $$
DECLARE
  t text;
  fence boolean := EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace pn ON pn.oid = p.pronamespace
     WHERE pn.nspname = 'public' AND p.proname = 'aivo_check_privacy_fence');
BEGIN
  FOREACH t IN ARRAY ARRAY['sped_behavior_plans', 'sped_behavior_events', 'sped_behavior_sessions', 'sped_behavior_incidents'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I', t || '_tenant', t);
    EXECUTE format(
      'CREATE POLICY %I ON %I USING ("tenant_id" = nullif(current_setting(''app.tenant_id'', true), '''')::uuid) '
      'WITH CHECK ("tenant_id" = nullif(current_setting(''app.tenant_id'', true), '''')::uuid)',
      t || '_tenant', t);
    IF fence AND NOT EXISTS (
      SELECT 1 FROM pg_trigger g
        JOIN pg_class r ON r.oid = g.tgrelid
        JOIN pg_namespace n ON n.oid = r.relnamespace
       WHERE n.nspname = 'public' AND r.relname = t AND g.tgname = 'aivo_privacy_erasure_fence'
    ) THEN
      EXECUTE format(
        'CREATE TRIGGER aivo_privacy_erasure_fence BEFORE INSERT OR UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.aivo_check_privacy_fence()',
        t);
    END IF;
  END LOOP;
END $$;
