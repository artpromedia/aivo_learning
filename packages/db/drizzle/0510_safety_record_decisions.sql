-- ============================================================================
-- 0510 safety_record_decisions: an abuse disclosure's decision date, its
-- custodian's keep decisions, and the escalation when the date passes
-- (Codex's CX13 re-check of 2026-12-07, finding 4).
--
-- An abuse disclosure is never destroyed on a timer (D14, 0498): it carries
-- no `delete_due_at`, so until now it carried no date at all and nobody was
-- asked to decide. Now:
-- - `safety_record_decision_targets` holds, per abuse disclosure, the date by
--   which its custodian decides to destroy or keep it. The retention sweep
--   writes the rule's date (`rule_due_at`); the database sets
--   `decision_due_at` to the later of that and the latest keep decision's
--   review date. The sweep records each escalation here.
-- - `safety_record_keep_decisions` is the custodian's decision to keep it:
--   who, as which custodian, why, and when it is reviewed again, at most a
--   year later. It is written only through `aivo_keep_abuse_disclosure` and
--   never edited.
-- - `aivo_destroy_abuse_disclosure_at_decision` lets AIVO's safety moderator
--   destroy a family abuse disclosure once its decision date has come,
--   without a parent's request. A school record keeps its records officer's
--   existing path.
--
-- Both tables are keyed by the alert, not the learner, so they are written
-- for a learner under the privacy-erasure fence too: a kept record of an
-- erased child still needs its decision. They hold dates, rule ids and the
-- custodian's reason, never the child's words.
--
-- The safety moderator is a PLATFORM_ADMIN with an open grant in
-- `platform_safety_moderator_grants` (0509); a school record's custodian is
-- its school's records officer (0500).
-- ============================================================================
CREATE TABLE IF NOT EXISTS "safety_record_decision_targets" (
  "alert_id" uuid PRIMARY KEY REFERENCES "learner_adult_alerts" ("id") ON DELETE CASCADE,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE CASCADE,
  "service_context" varchar(20) NOT NULL,
  "retention_rule_ids" jsonb NOT NULL,
  "rule_due_at" timestamptz NOT NULL,
  "decision_due_at" timestamptz NOT NULL,
  "computed_at" timestamptz NOT NULL DEFAULT now(),
  "escalated_at" timestamptz,
  "escalation_count" integer NOT NULL DEFAULT 0,
  CONSTRAINT "chk_safety_record_decision_targets_context" CHECK ("service_context" IN ('school', 'family')),
  CONSTRAINT "chk_safety_record_decision_targets_rules"
    CHECK (jsonb_typeof("retention_rule_ids") = 'array' AND jsonb_array_length("retention_rule_ids") > 0),
  CONSTRAINT "chk_safety_record_decision_targets_dates" CHECK ("decision_due_at" >= "rule_due_at"),
  CONSTRAINT "chk_safety_record_decision_targets_escalation"
    CHECK ("escalation_count" >= 0 AND ("escalated_at" IS NULL) = ("escalation_count" = 0))
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_safety_record_decision_targets_due"
  ON "safety_record_decision_targets" ("tenant_id", "decision_due_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "safety_record_keep_decisions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE CASCADE,
  "alert_id" uuid NOT NULL REFERENCES "learner_adult_alerts" ("id") ON DELETE CASCADE,
  "decided_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "decider_role" varchar(32) NOT NULL,
  "reason" text NOT NULL,
  "decided_at" timestamptz NOT NULL DEFAULT now(),
  "review_at" timestamptz NOT NULL,
  CONSTRAINT "chk_safety_record_keep_decisions_role" CHECK ("decider_role" IN ('records_officer', 'safety_moderator')),
  CONSTRAINT "chk_safety_record_keep_decisions_reason" CHECK (length(btrim("reason")) BETWEEN 1 AND 500),
  CONSTRAINT "chk_safety_record_keep_decisions_review"
    CHECK ("review_at" > "decided_at" AND "review_at" <= "decided_at" + interval '1 year')
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_safety_record_keep_decisions_alert"
  ON "safety_record_keep_decisions" ("alert_id", "decided_at");
--> statement-breakpoint
-- The target follows its alert and the keep decisions. Runs as its owner so
-- it reads the alert whatever the caller can see; the tenant still has to
-- match the alert's.
CREATE OR REPLACE FUNCTION public.aivo_safety_record_decision_target_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  a public.learner_adult_alerts%ROWTYPE;
  kept_until timestamptz;
BEGIN
  IF TG_OP = 'UPDATE' AND (NEW."alert_id" <> OLD."alert_id" OR NEW."tenant_id" <> OLD."tenant_id") THEN
    RAISE EXCEPTION 'safety_decision_target_rebound: a decision date stays with its record'
      USING ERRCODE = '23514';
  END IF;
  SELECT * INTO a FROM public.learner_adult_alerts x WHERE x."id" = NEW."alert_id";
  IF FOUND AND a."tenant_id" <> NEW."tenant_id" THEN
    RAISE EXCEPTION 'safety_decision_target_tenant: a decision date is in its record''s tenant'
      USING ERRCODE = '23514';
  END IF;
  IF NOT FOUND OR a."reason" <> 'safety_concern' OR a."safety_category" IS DISTINCT FROM 'abuse_disclosure' THEN
    RAISE EXCEPTION 'safety_decision_target_not_abuse_disclosure: only an abuse disclosure has a decision date; other records carry delete_due_at'
      USING ERRCODE = '23514';
  END IF;
  IF a."service_context" IS DISTINCT FROM NEW."service_context" THEN
    RAISE EXCEPTION 'safety_decision_target_context: the decision date names the record''s own service context'
      USING ERRCODE = '23514';
  END IF;
  SELECT max(k."review_at") INTO kept_until
    FROM public.safety_record_keep_decisions k
   WHERE k."alert_id" = NEW."alert_id" AND k."tenant_id" = NEW."tenant_id";
  NEW."decision_due_at" := greatest(NEW."rule_due_at", kept_until);
  IF TG_OP = 'INSERT' THEN
    NEW."computed_at" := now();
    NEW."escalated_at" := NULL;
    NEW."escalation_count" := 0;
    RETURN NEW;
  END IF;
  IF NEW."decision_due_at" > now() OR NEW."decision_due_at" > OLD."decision_due_at" THEN
    -- Not due, or due again on a later date: the next escalation starts over.
    NEW."escalated_at" := NULL;
    NEW."escalation_count" := 0;
  ELSIF NEW."escalation_count" <> OLD."escalation_count" OR NEW."escalated_at" IS DISTINCT FROM OLD."escalated_at" THEN
    -- An escalation is recorded once at a time, on the database's clock.
    IF NEW."escalation_count" <> OLD."escalation_count" + 1 THEN
      RAISE EXCEPTION 'safety_decision_target_escalation: escalations are counted one at a time'
        USING ERRCODE = '23514';
    END IF;
    NEW."escalated_at" := now();
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "safety_record_decision_targets_guard" ON "safety_record_decision_targets";
--> statement-breakpoint
CREATE TRIGGER "safety_record_decision_targets_guard"
  BEFORE INSERT OR UPDATE ON "safety_record_decision_targets"
  FOR EACH ROW EXECUTE FUNCTION public.aivo_safety_record_decision_target_guard();
--> statement-breakpoint
-- A keep decision is never edited. Deleting the deciding user clears that
-- reference only; the record's destruction or the tenant's removal takes its
-- decisions with it.
CREATE OR REPLACE FUNCTION public.aivo_safety_record_keep_decision_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF EXISTS (SELECT 1 FROM public.learner_adult_alerts a WHERE a."id" = OLD."alert_id")
       AND EXISTS (SELECT 1 FROM public.tenants t WHERE t."id" = OLD."tenant_id") THEN
      RAISE EXCEPTION 'safety_keep_decision_append_only: a keep decision is not deleted'
        USING ERRCODE = '23514';
    END IF;
    RETURN OLD;
  END IF;
  IF OLD."decided_by" IS NOT NULL AND NEW."decided_by" IS NULL
     AND (to_jsonb(NEW) - 'decided_by') = (to_jsonb(OLD) - 'decided_by') THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'safety_keep_decision_append_only: a keep decision is not edited; record a new one'
    USING ERRCODE = '23514';
END $$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "safety_record_keep_decisions_guard" ON "safety_record_keep_decisions";
--> statement-breakpoint
CREATE TRIGGER "safety_record_keep_decisions_guard"
  BEFORE UPDATE OR DELETE ON "safety_record_keep_decisions"
  FOR EACH ROW EXECUTE FUNCTION public.aivo_safety_record_keep_decision_guard();
--> statement-breakpoint
ALTER TABLE "safety_record_decision_targets" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "safety_record_decision_targets" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "safety_record_decision_targets_tenant" ON "safety_record_decision_targets";
--> statement-breakpoint
CREATE POLICY "safety_record_decision_targets_tenant" ON "safety_record_decision_targets"
  USING ("tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK ("tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE "safety_record_keep_decisions" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "safety_record_keep_decisions" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "safety_record_keep_decisions_tenant" ON "safety_record_keep_decisions";
--> statement-breakpoint
CREATE POLICY "safety_record_keep_decisions_tenant" ON "safety_record_keep_decisions"
  USING ("tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK ("tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
-- The person is this record's custodian: its school's records officer for a
-- school record, a granted safety moderator for a family record.
CREATE OR REPLACE FUNCTION public.aivo_safety_record_custodian(
  p_alert public.learner_adult_alerts,
  p_user_id uuid,
  p_role text
) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
  SELECT CASE
    WHEN p_user_id IS NULL THEN false
    WHEN p_alert."service_context" = 'school' THEN p_role = 'records_officer' AND p_alert."school_id" IS NOT NULL AND EXISTS (
      SELECT 1 FROM public.school_safeguarding_contacts c
        JOIN public.users u ON u."id" = c."user_id" AND u."tenant_id" = c."tenant_id" AND u."deactivated_at" IS NULL
       WHERE c."tenant_id" = p_alert."tenant_id" AND c."school_id" = p_alert."school_id" AND c."user_id" = p_user_id
         AND c."role" = 'records_officer' AND c."revoked_at" IS NULL)
    WHEN p_alert."service_context" = 'family' THEN p_role = 'safety_moderator'
      AND public.aivo_active_platform_admin(p_user_id) AND EXISTS (
      SELECT 1 FROM public.platform_safety_moderator_grants g
       WHERE g."user_id" = p_user_id AND g."revoked_at" IS NULL)
    ELSE false
  END
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.aivo_safety_record_custodian(public.learner_adult_alerts, uuid, text) FROM PUBLIC;
--> statement-breakpoint
-- The custodian keeps an abuse disclosure until a review date at most a year
-- away. The decision date moves to that review date.
CREATE OR REPLACE FUNCTION public.aivo_keep_abuse_disclosure(
  p_alert_id uuid,
  p_decided_by uuid,
  p_role text,
  p_reason text,
  p_review_at timestamptz
) RETURNS uuid
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  ctx uuid := nullif(current_setting('app.tenant_id', true), '')::uuid;
  a public.learner_adult_alerts%ROWTYPE;
  t public.safety_record_decision_targets%ROWTYPE;
  decision_id uuid;
BEGIN
  IF ctx IS NULL THEN
    RAISE EXCEPTION 'safety_keep_no_tenant: set app.tenant_id to the alert''s tenant' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO a FROM public.learner_adult_alerts x
   WHERE x."id" = p_alert_id AND x."tenant_id" = ctx AND x."reason" = 'safety_concern'
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'safety_keep_not_found' USING ERRCODE = 'P0002';
  END IF;
  IF a."safety_category" IS DISTINCT FROM 'abuse_disclosure' THEN
    RAISE EXCEPTION 'safety_keep_not_abuse_disclosure: other records follow their rule''s delete_due_at'
      USING ERRCODE = '23514';
  END IF;
  IF NOT public.aivo_safety_record_custodian(a, p_decided_by, p_role) THEN
    RAISE EXCEPTION 'safety_keep_not_custodian: the school''s records officer keeps a school record, a granted safety moderator a family record'
      USING ERRCODE = '42501';
  END IF;
  SELECT * INTO t FROM public.safety_record_decision_targets d
   WHERE d."alert_id" = a."id" AND d."tenant_id" = ctx
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'safety_keep_no_decision_date: no checked rule has set this record''s decision date yet'
      USING ERRCODE = '23514';
  END IF;
  IF p_review_at IS NULL OR p_review_at <= now() OR p_review_at > now() + interval '1 year' THEN
    RAISE EXCEPTION 'safety_keep_review_date: the next review is after today and at most a year away'
      USING ERRCODE = '22023';
  END IF;
  INSERT INTO public.safety_record_keep_decisions
    ("tenant_id", "alert_id", "decided_by", "decider_role", "reason", "decided_at", "review_at")
  VALUES (ctx, a."id", p_decided_by, p_role, btrim(coalesce(p_reason, '')), now(), p_review_at)
  RETURNING "id" INTO decision_id;
  -- The target's trigger moves the decision date and clears the escalation.
  UPDATE public.safety_record_decision_targets d SET "computed_at" = d."computed_at"
   WHERE d."alert_id" = a."id" AND d."tenant_id" = ctx;
  RETURN decision_id;
END $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.aivo_keep_abuse_disclosure(uuid, uuid, text, text, timestamptz) FROM PUBLIC;
--> statement-breakpoint
-- AIVO's safety moderator destroys a family abuse disclosure once its
-- decision date has come. Before then only a verified parent's erasure
-- request opens that path (DV19). Every other check stays with
-- `aivo_destroy_safety_alert`: keep-until, legal holds, custody.
CREATE OR REPLACE FUNCTION public.aivo_destroy_abuse_disclosure_at_decision(
  p_alert_id uuid,
  p_moderator_id uuid
) RETURNS uuid
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  ctx uuid := nullif(current_setting('app.tenant_id', true), '')::uuid;
  a public.learner_adult_alerts%ROWTYPE;
  due timestamptz;
BEGIN
  IF ctx IS NULL THEN
    RAISE EXCEPTION 'safety_destruction_no_tenant: set app.tenant_id to the alert''s tenant' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO a FROM public.learner_adult_alerts x
   WHERE x."id" = p_alert_id AND x."tenant_id" = ctx AND x."reason" = 'safety_concern'
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'safety_destruction_not_found' USING ERRCODE = 'P0002';
  END IF;
  IF a."safety_category" IS DISTINCT FROM 'abuse_disclosure' OR a."service_context" IS DISTINCT FROM 'family' THEN
    RAISE EXCEPTION 'safety_destruction_not_family_abuse_disclosure: this path is for a family abuse disclosure; a school record has its records officer''s path'
      USING ERRCODE = '23514';
  END IF;
  IF NOT public.aivo_safety_record_custodian(a, p_moderator_id, 'safety_moderator') THEN
    RAISE EXCEPTION 'safety_destruction_not_custodian: a family record is destroyed on the instruction of a granted safety moderator'
      USING ERRCODE = '42501';
  END IF;
  SELECT d."decision_due_at" INTO due FROM public.safety_record_decision_targets d
   WHERE d."alert_id" = a."id" AND d."tenant_id" = ctx;
  IF due IS NULL OR due > now() THEN
    RAISE EXCEPTION 'safety_destruction_decision_not_due: this record''s decision date has not come'
      USING ERRCODE = '23514';
  END IF;
  RETURN public.aivo_destroy_safety_alert(a."id", 'custodian_instruction', p_moderator_id, 'safety_moderator');
END $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.aivo_destroy_abuse_disclosure_at_decision(uuid, uuid) FROM PUBLIC;
--> statement-breakpoint
REVOKE ALL ON "safety_record_decision_targets" FROM PUBLIC;
--> statement-breakpoint
REVOKE ALL ON "safety_record_keep_decisions" FROM PUBLIC;
--> statement-breakpoint
DO $$
DECLARE r text;
BEGIN
  FOREACH r IN ARRAY ARRAY['app_runtime', 'aivo_app'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
      EXECUTE format('REVOKE ALL ON public.safety_record_decision_targets FROM %I', r);
      EXECUTE format('GRANT SELECT, INSERT, DELETE ON public.safety_record_decision_targets TO %I', r);
      EXECUTE format('GRANT UPDATE ("service_context", "retention_rule_ids", "rule_due_at", "computed_at", "escalated_at", "escalation_count") ON public.safety_record_decision_targets TO %I', r);
      EXECUTE format('REVOKE ALL ON public.safety_record_keep_decisions FROM %I', r);
      EXECUTE format('GRANT SELECT ON public.safety_record_keep_decisions TO %I', r);
      EXECUTE format('GRANT EXECUTE ON FUNCTION public.aivo_keep_abuse_disclosure(uuid, uuid, text, text, timestamptz) TO %I', r);
      EXECUTE format('GRANT EXECUTE ON FUNCTION public.aivo_destroy_abuse_disclosure_at_decision(uuid, uuid) TO %I', r);
    END IF;
  END LOOP;
END $$;
