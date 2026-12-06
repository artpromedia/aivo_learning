-- DB-07 (CC9; audit RS1, RS3, SF2, SF4; decisions D7 and D14): an adult
-- alert raised for a learner, and every adult it went to.
--
-- The shape is the AdultAlert contract in
-- packages/aivo-intelligence-contracts/src/learner-support.ts (1.8.0). An
-- alert records a reason code and, for `safety_concern`, a safety category.
-- Neither table has a column for the child's words: a notification body never
-- contains them (D14), and the designated reporter reads an excerpt only
-- inside AIVO (DB-08).
--
-- Rules the database holds, so no writer can skip them:
--   * reason, urgency, context, role and status are the contract's closed lists;
--   * `safety_category` is set when, and only when, the reason is
--     `safety_concern`;
--   * an abuse disclosure never lists a parent or a co-learning adult as a
--     recipient (D14: the person the child named may be a family member);
--   * an alert is a record: its reason, category and learner never change
--     after it is written. A recipient's delivery status may move.
--
-- Both tables are tenant-scoped with FORCE ROW LEVEL SECURITY and the
-- privacy-erasure fence, like every other subject-keyed table. A learner
-- with alerts cannot be deleted until the alerts are dealt with: retention
-- for safety records is counsel's decision (D14), so nothing cascades.
CREATE TABLE IF NOT EXISTS "learner_adult_alerts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "learner_id" uuid NOT NULL REFERENCES "learners"("id"),
  "request_key" varchar(160) NOT NULL,
  "reason" varchar(40) NOT NULL,
  "urgency" varchar(12) NOT NULL,
  "context" varchar(20) NOT NULL,
  "safety_category" varchar(24),
  "source_service" varchar(40) NOT NULL,
  "raised_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "chk_learner_adult_alerts_reason" CHECK ("reason" IN (
    'get_my_adult', 'need_help', 'pin_help', 'break', 'too_hard', 'too_loud',
    'i_feel_bad', 'quiet', 'distress_detected', 'unresponsive', 'feel_sick',
    'safety_concern'
  )),
  CONSTRAINT "chk_learner_adult_alerts_urgency" CHECK ("urgency" IN ('immediate', 'soon', 'info')),
  CONSTRAINT "chk_learner_adult_alerts_context" CHECK ("context" IN ('school_session', 'home', 'unknown')),
  CONSTRAINT "chk_learner_adult_alerts_safety_category" CHECK (
    ("reason" = 'safety_concern') = ("safety_category" IS NOT NULL)
    AND ("safety_category" IS NULL OR "safety_category" IN ('suicide', 'self_harm', 'abuse_disclosure', 'distress'))
  ),
  CONSTRAINT "chk_learner_adult_alerts_request_key" CHECK (length(btrim("request_key")) > 0),
  CONSTRAINT "chk_learner_adult_alerts_source_service" CHECK (length(btrim("source_service")) > 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "learner_adult_alerts_request_key_uidx"
  ON "learner_adult_alerts" ("tenant_id", "learner_id", "request_key");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "learner_adult_alerts_scope_uidx"
  ON "learner_adult_alerts" ("id", "tenant_id", "learner_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "learner_adult_alerts_learner_idx"
  ON "learner_adult_alerts" ("tenant_id", "learner_id", "raised_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "learner_adult_alert_recipients" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "alert_id" uuid NOT NULL,
  "role" varchar(32) NOT NULL,
  "user_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "status" varchar(12) NOT NULL,
  "delivery_ref" varchar(200),
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "learner_adult_alert_recipients_alert_fk"
    FOREIGN KEY ("alert_id", "tenant_id", "learner_id")
    REFERENCES "learner_adult_alerts" ("id", "tenant_id", "learner_id") ON DELETE CASCADE,
  CONSTRAINT "chk_learner_adult_alert_recipients_role" CHECK ("role" IN (
    'supervising_teacher', 'case_manager', 'parent', 'co_learning_adult',
    'school_contact', 'designated_reporter', 'school_nurse', 'safety_moderator'
  )),
  CONSTRAINT "chk_learner_adult_alert_recipients_status" CHECK ("status" IN ('sent', 'queued', 'failed'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "learner_adult_alert_recipients_alert_user_uidx"
  ON "learner_adult_alert_recipients" ("alert_id", "role", COALESCE("user_id", '00000000-0000-0000-0000-000000000000'::uuid));
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "learner_adult_alert_recipients_user_idx"
  ON "learner_adult_alert_recipients" ("tenant_id", "user_id", "created_at");
--> statement-breakpoint
-- D14: an abuse disclosure is never sent to a parent or a co-learning adult.
-- The composite foreign key keeps the alert in the recipient's tenant, so the
-- lookup sees it under the same RLS context as the insert.
CREATE OR REPLACE FUNCTION public.aivo_adult_alert_recipient_d14()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."role" IN ('parent', 'co_learning_adult') AND EXISTS (
    SELECT 1 FROM public.learner_adult_alerts a
     WHERE a."id" = NEW."alert_id" AND a."safety_category" = 'abuse_disclosure'
  ) THEN
    RAISE EXCEPTION 'adult_alert_abuse_disclosure_family_recipient: an abuse disclosure is never sent to a parent or co-learning adult (D14)'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "learner_adult_alert_recipients_d14" ON "learner_adult_alert_recipients";
--> statement-breakpoint
CREATE TRIGGER "learner_adult_alert_recipients_d14"
  BEFORE INSERT OR UPDATE ON "learner_adult_alert_recipients"
  FOR EACH ROW EXECUTE FUNCTION public.aivo_adult_alert_recipient_d14();
--> statement-breakpoint
-- An alert is a record: who it was for, why and what category never change.
CREATE OR REPLACE FUNCTION public.aivo_adult_alert_immutable()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'adult_alert_immutable: an adult alert is not edited; raise a new one'
    USING ERRCODE = '23514';
END $$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "learner_adult_alerts_immutable" ON "learner_adult_alerts";
--> statement-breakpoint
CREATE TRIGGER "learner_adult_alerts_immutable"
  BEFORE UPDATE ON "learner_adult_alerts"
  FOR EACH ROW EXECUTE FUNCTION public.aivo_adult_alert_immutable();
--> statement-breakpoint
ALTER TABLE "learner_adult_alerts" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "learner_adult_alerts" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "learner_adult_alerts_tenant" ON "learner_adult_alerts";
--> statement-breakpoint
CREATE POLICY "learner_adult_alerts_tenant" ON "learner_adult_alerts"
  USING ("tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK ("tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE "learner_adult_alert_recipients" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "learner_adult_alert_recipients" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "learner_adult_alert_recipients_tenant" ON "learner_adult_alert_recipients";
--> statement-breakpoint
CREATE POLICY "learner_adult_alert_recipients_tenant" ON "learner_adult_alert_recipients"
  USING ("tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK ("tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
-- Privacy-erasure fence: writes for a subject under erasure are refused,
-- matching every other subject-keyed table (0353 / 0366 / 0425 / 0469).
DO $$
DECLARE t text;
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace pn ON pn.oid = p.pronamespace
     WHERE pn.nspname = 'public' AND p.proname = 'aivo_check_privacy_fence'
  ) THEN
    FOREACH t IN ARRAY ARRAY['learner_adult_alerts', 'learner_adult_alert_recipients'] LOOP
      IF NOT EXISTS (
        SELECT 1 FROM pg_trigger g
          JOIN pg_class r ON r.oid = g.tgrelid
          JOIN pg_namespace n ON n.oid = r.relnamespace
         WHERE n.nspname = 'public' AND r.relname = t AND g.tgname = 'aivo_privacy_erasure_fence'
      ) THEN
        EXECUTE format(
          'CREATE TRIGGER aivo_privacy_erasure_fence BEFORE INSERT OR UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.aivo_check_privacy_fence()',
          t
        );
      END IF;
    END LOOP;
  END IF;
END $$;
