-- DB-19 part 1 and DB-22 (DV7, DV11; audit TM3, TM5, TM9; decision D5 as
-- amended 2026-12-06): accommodation mapping rules and discipline data
-- templates can be released on an agent review, recorded honestly.
--
-- Under amended D5 these are released once their automated checks pass and
-- a separate agent run reviews them, with no person signing first.
-- Specialists audit a random sample of each batch after release, and a
-- failed batch is withdrawn at once. A person's sign-off (`reviewed_by`,
-- `reviewed_at`) keeps its meaning: it is never filled in for an agent
-- review, so a reader can always tell the two apart and must never present
-- an agent-checked row as specialist-reviewed.
--
-- `agent_review_batches` is one row per batch:
--   * `scope` names the table the batch's rows live in;
--   * the after-release audit is recorded once: sample size, unfit count,
--     the date and the auditor's role (no name: the owner names auditors).
--     The sample is at least min(50, rows in the batch) and at most the
--     batch. More than 2 unfit fails the audit, and a failed audit must
--     withdraw the batch in the same statement;
--   * withdrawal is recorded once, with a reason. Withdrawing a batch
--     deactivates its mapping rules and retires its published templates in
--     the same statement, and none of its rows can be activated or
--     published again: rewrite them as new rows in a new batch.
--   The numbers 50 and 2 are AGENT_BATCH_SAMPLE_SIZE and
--   AGENT_BATCH_MAX_UNFIT in packages/content-pack/src/validate-floor.ts.
--
-- On `accommodation_token_mappings` and `discipline_data_templates`:
--   * `agent_writer`, `agent_reviewer`, `agent_reviewed_at` and
--     `agent_batch` are set together; the writer and the reviewer are
--     different agent runs (compared trimmed and case-insensitive); the
--     batch's scope is the row's table;
--   * a rule can be active, and a template published, once a person signed
--     it or an agent review is recorded (a template's publication is not
--     earlier than that review);
--   * once an agent review is recorded, the row's content and its review
--     are fixed and the row is never deleted (deactivate or retire it);
--     a person may still sign it later.
-- Per-learner confirmation of a mapping by the case manager is DB-19
-- part 2 (0495).
CREATE TABLE IF NOT EXISTS "agent_review_batches" (
  "batch" varchar(120) PRIMARY KEY,
  "scope" varchar(60) NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "audit_sample_size" integer,
  "audit_unfit" integer,
  "audited_on" date,
  "auditor_role" varchar(80),
  "withdrawn_at" timestamptz,
  "withdrawn_reason" text,
  CONSTRAINT "chk_agent_review_batches_batch" CHECK ("batch" ~ '^[A-Za-z0-9][A-Za-z0-9._:-]*$'),
  CONSTRAINT "chk_agent_review_batches_scope" CHECK ("scope" IN ('accommodation_token_mappings', 'discipline_data_templates')),
  CONSTRAINT "chk_agent_review_batches_audit_set_together" CHECK (
    ("audit_sample_size" IS NULL) = ("audit_unfit" IS NULL)
    AND ("audit_sample_size" IS NULL) = ("audited_on" IS NULL)
    AND ("audit_sample_size" IS NULL) = ("auditor_role" IS NULL)
  ),
  CONSTRAINT "chk_agent_review_batches_audit_counts" CHECK (
    "audit_sample_size" IS NULL OR ("audit_sample_size" >= 1 AND "audit_unfit" >= 0 AND "audit_unfit" <= "audit_sample_size")
  ),
  CONSTRAINT "chk_agent_review_batches_auditor_role" CHECK ("auditor_role" IS NULL OR length(btrim("auditor_role")) > 0),
  CONSTRAINT "chk_agent_review_batches_failed_withdrawn" CHECK (
    "audit_unfit" IS NULL OR "audit_unfit" <= 2 OR "withdrawn_at" IS NOT NULL
  ),
  CONSTRAINT "chk_agent_review_batches_withdrawn_reason" CHECK (
    ("withdrawn_at" IS NULL) = ("withdrawn_reason" IS NULL)
    AND ("withdrawn_reason" IS NULL OR length(btrim("withdrawn_reason")) > 0)
  )
);
--> statement-breakpoint
ALTER TABLE "accommodation_token_mappings" ADD COLUMN IF NOT EXISTS "agent_writer" varchar(120);
--> statement-breakpoint
ALTER TABLE "accommodation_token_mappings" ADD COLUMN IF NOT EXISTS "agent_reviewer" varchar(120);
--> statement-breakpoint
ALTER TABLE "accommodation_token_mappings" ADD COLUMN IF NOT EXISTS "agent_reviewed_at" timestamptz;
--> statement-breakpoint
ALTER TABLE "accommodation_token_mappings" ADD COLUMN IF NOT EXISTS "agent_batch" varchar(120) REFERENCES "agent_review_batches"("batch");
--> statement-breakpoint
ALTER TABLE "accommodation_token_mappings" DROP CONSTRAINT IF EXISTS "chk_accommodation_token_mappings_agent_review";
--> statement-breakpoint
ALTER TABLE "accommodation_token_mappings" ADD CONSTRAINT "chk_accommodation_token_mappings_agent_review" CHECK (
  (
    "agent_writer" IS NULL AND "agent_reviewer" IS NULL AND "agent_reviewed_at" IS NULL AND "agent_batch" IS NULL
  ) OR (
    "agent_writer" IS NOT NULL AND "agent_reviewer" IS NOT NULL AND "agent_reviewed_at" IS NOT NULL AND "agent_batch" IS NOT NULL
    AND length(btrim("agent_writer")) > 0 AND length(btrim("agent_reviewer")) > 0
    AND lower(btrim("agent_writer")) <> lower(btrim("agent_reviewer"))
  )
);
--> statement-breakpoint
ALTER TABLE "accommodation_token_mappings" DROP CONSTRAINT IF EXISTS "chk_accommodation_token_mappings_active_signed";
--> statement-breakpoint
ALTER TABLE "accommodation_token_mappings" ADD CONSTRAINT "chk_accommodation_token_mappings_active_signed" CHECK (
  NOT "active" OR "reviewed_at" IS NOT NULL OR "agent_reviewed_at" IS NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "accommodation_token_mappings_agent_batch_idx"
  ON "accommodation_token_mappings" ("agent_batch") WHERE "agent_batch" IS NOT NULL;
--> statement-breakpoint
ALTER TABLE "discipline_data_templates" ADD COLUMN IF NOT EXISTS "agent_writer" varchar(120);
--> statement-breakpoint
ALTER TABLE "discipline_data_templates" ADD COLUMN IF NOT EXISTS "agent_reviewer" varchar(120);
--> statement-breakpoint
ALTER TABLE "discipline_data_templates" ADD COLUMN IF NOT EXISTS "agent_reviewed_at" timestamptz;
--> statement-breakpoint
ALTER TABLE "discipline_data_templates" ADD COLUMN IF NOT EXISTS "agent_batch" varchar(120) REFERENCES "agent_review_batches"("batch");
--> statement-breakpoint
ALTER TABLE "discipline_data_templates" DROP CONSTRAINT IF EXISTS "chk_discipline_data_templates_agent_review";
--> statement-breakpoint
ALTER TABLE "discipline_data_templates" ADD CONSTRAINT "chk_discipline_data_templates_agent_review" CHECK (
  (
    "agent_writer" IS NULL AND "agent_reviewer" IS NULL AND "agent_reviewed_at" IS NULL AND "agent_batch" IS NULL
  ) OR (
    "agent_writer" IS NOT NULL AND "agent_reviewer" IS NOT NULL AND "agent_reviewed_at" IS NOT NULL AND "agent_batch" IS NOT NULL
    AND length(btrim("agent_writer")) > 0 AND length(btrim("agent_reviewer")) > 0
    AND lower(btrim("agent_writer")) <> lower(btrim("agent_reviewer"))
  )
);
--> statement-breakpoint
ALTER TABLE "discipline_data_templates" DROP CONSTRAINT IF EXISTS "chk_discipline_data_templates_published_reviewed";
--> statement-breakpoint
ALTER TABLE "discipline_data_templates" ADD CONSTRAINT "chk_discipline_data_templates_published_reviewed" CHECK (
  "published_at" IS NULL
  OR ("reviewed_at" IS NOT NULL AND "published_at" >= "reviewed_at")
  OR ("agent_reviewed_at" IS NOT NULL AND "published_at" >= "agent_reviewed_at")
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "discipline_data_templates_agent_batch_idx"
  ON "discipline_data_templates" ("agent_batch") WHERE "agent_batch" IS NOT NULL;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.aivo_agent_reviewed_row_guard()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  content_cols text[];
  b record;
  has_batch boolean;
  released boolean;
  was_released boolean;
BEGIN
  IF TG_TABLE_NAME = 'accommodation_token_mappings' THEN
    content_cols := ARRAY['pattern', 'match', 'support_token', 'params', 'locale'];
  ELSE
    content_cols := ARRAY['discipline', 'version', 'fields'];
  END IF;
  IF TG_OP = 'DELETE' THEN
    IF OLD."agent_reviewed_at" IS NOT NULL THEN
      RAISE EXCEPTION 'agent_reviewed_row_kept: an agent-checked % row is kept; deactivate or retire it instead', TG_TABLE_NAME
        USING ERRCODE = '23514';
    END IF;
    RETURN OLD;
  END IF;
  IF TG_OP = 'UPDATE' AND OLD."agent_reviewed_at" IS NOT NULL THEN
    IF (SELECT bool_or((to_jsonb(NEW) -> c) IS DISTINCT FROM (to_jsonb(OLD) -> c))
          FROM unnest(content_cols || ARRAY['agent_writer', 'agent_reviewer', 'agent_reviewed_at', 'agent_batch']) AS c) THEN
      RAISE EXCEPTION 'agent_reviewed_row_fixed: an agent-checked % row and its review are not edited; add a new row to a new batch', TG_TABLE_NAME
        USING ERRCODE = '23514';
    END IF;
  END IF;
  IF NEW."agent_batch" IS NOT NULL THEN
    SELECT r."scope", r."withdrawn_at" INTO b FROM public.agent_review_batches r WHERE r."batch" = NEW."agent_batch";
    has_batch := FOUND;
    IF has_batch AND b."scope" <> TG_TABLE_NAME THEN
      RAISE EXCEPTION 'agent_review_batch_scope: batch % holds % rows, not %', NEW."agent_batch", b."scope", TG_TABLE_NAME
        USING ERRCODE = '23514';
    END IF;
    IF TG_TABLE_NAME = 'accommodation_token_mappings' THEN
      released := (to_jsonb(NEW) ->> 'active')::boolean;
      was_released := TG_OP = 'UPDATE' AND (to_jsonb(OLD) ->> 'active')::boolean;
    ELSE
      released := (to_jsonb(NEW) ->> 'published_at') IS NOT NULL AND (to_jsonb(NEW) ->> 'retired_at') IS NULL;
      was_released := TG_OP = 'UPDATE' AND (to_jsonb(OLD) ->> 'published_at') IS NOT NULL AND (to_jsonb(OLD) ->> 'retired_at') IS NULL;
    END IF;
    IF has_batch AND b."withdrawn_at" IS NOT NULL AND released AND NOT was_released THEN
      RAISE EXCEPTION 'agent_review_batch_withdrawn: batch % was withdrawn; rewrite its rows in a new batch', NEW."agent_batch"
        USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "accommodation_token_mappings_agent_review_guard" ON "accommodation_token_mappings";
--> statement-breakpoint
CREATE TRIGGER "accommodation_token_mappings_agent_review_guard"
  BEFORE INSERT OR UPDATE OR DELETE ON "accommodation_token_mappings"
  FOR EACH ROW EXECUTE FUNCTION public.aivo_agent_reviewed_row_guard();
--> statement-breakpoint
DROP TRIGGER IF EXISTS "discipline_data_templates_agent_review_guard" ON "discipline_data_templates";
--> statement-breakpoint
CREATE TRIGGER "discipline_data_templates_agent_review_guard"
  BEFORE INSERT OR UPDATE OR DELETE ON "discipline_data_templates"
  FOR EACH ROW EXECUTE FUNCTION public.aivo_agent_reviewed_row_guard();
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.aivo_agent_review_batch_guard()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  members bigint;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW."batch" IS DISTINCT FROM OLD."batch" OR NEW."scope" IS DISTINCT FROM OLD."scope"
       OR NEW."created_at" IS DISTINCT FROM OLD."created_at" THEN
      RAISE EXCEPTION 'agent_review_batch_identity: a batch''s name, scope and creation are fixed'
        USING ERRCODE = '23514';
    END IF;
    IF OLD."audited_on" IS NOT NULL AND (
         NEW."audit_sample_size" IS DISTINCT FROM OLD."audit_sample_size" OR NEW."audit_unfit" IS DISTINCT FROM OLD."audit_unfit"
         OR NEW."audited_on" IS DISTINCT FROM OLD."audited_on" OR NEW."auditor_role" IS DISTINCT FROM OLD."auditor_role") THEN
      RAISE EXCEPTION 'agent_review_batch_audited: a batch''s audit is recorded once'
        USING ERRCODE = '23514';
    END IF;
    IF OLD."withdrawn_at" IS NOT NULL AND (
         NEW."withdrawn_at" IS DISTINCT FROM OLD."withdrawn_at" OR NEW."withdrawn_reason" IS DISTINCT FROM OLD."withdrawn_reason") THEN
      RAISE EXCEPTION 'agent_review_batch_withdrawn: a withdrawal is recorded once and not undone'
        USING ERRCODE = '23514';
    END IF;
  END IF;
  IF NEW."audited_on" IS NOT NULL AND (TG_OP = 'INSERT' OR OLD."audited_on" IS NULL) THEN
    IF NEW."scope" = 'accommodation_token_mappings' THEN
      SELECT count(*) INTO members FROM public.accommodation_token_mappings m WHERE m."agent_batch" = NEW."batch";
    ELSE
      SELECT count(*) INTO members FROM public.discipline_data_templates t WHERE t."agent_batch" = NEW."batch";
    END IF;
    IF NEW."audit_sample_size" < LEAST(50, members) OR NEW."audit_sample_size" > members THEN
      RAISE EXCEPTION 'agent_review_batch_sample: batch % has % rows, so its audit samples between % and % of them, not %',
        NEW."batch", members, LEAST(50, members), members, NEW."audit_sample_size"
        USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "agent_review_batches_guard" ON "agent_review_batches";
--> statement-breakpoint
CREATE TRIGGER "agent_review_batches_guard"
  BEFORE INSERT OR UPDATE ON "agent_review_batches"
  FOR EACH ROW EXECUTE FUNCTION public.aivo_agent_review_batch_guard();
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.aivo_agent_review_batch_withdraw()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."withdrawn_at" IS NOT NULL AND (TG_OP = 'INSERT' OR OLD."withdrawn_at" IS NULL) THEN
    UPDATE public.accommodation_token_mappings SET "active" = false
     WHERE "agent_batch" = NEW."batch" AND "active";
    UPDATE public.discipline_data_templates SET "retired_at" = GREATEST(NEW."withdrawn_at", "published_at")
     WHERE "agent_batch" = NEW."batch" AND "published_at" IS NOT NULL AND "retired_at" IS NULL;
  END IF;
  RETURN NULL;
END $$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "agent_review_batches_withdraw" ON "agent_review_batches";
--> statement-breakpoint
CREATE TRIGGER "agent_review_batches_withdraw"
  AFTER INSERT OR UPDATE OF "withdrawn_at" ON "agent_review_batches"
  FOR EACH ROW EXECUTE FUNCTION public.aivo_agent_review_batch_withdraw();
