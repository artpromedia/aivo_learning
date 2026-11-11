-- Provider contributions to an IEP (client contract request C1).
--
-- A therapist or other service provider asked for input on a learner's IEP
-- had one way to answer: a legacy route that, sent an empty body, minted an
-- ACTIVE goal out of default text. The clients now refuse to call it.
--
-- A provider contribution is its own record, never plan content:
--   draft        the provider is still writing it (their own, editable)
--   submitted    handed to the team; the originating task request, when there
--                is one, is completed in the same transaction
--   incorporated the case manager took it into the plan through the normal
--                authoring / review workflow (a person's decision — nothing
--                is copied into a goal automatically)
--   declined     the case manager decided not to use it, with a note
-- Optimistic `version`; idempotent create on (tenant, contributor,
-- client_request_id); `evidence_refs` are ids of evidence the provider cites,
-- never the evidence itself.
CREATE TABLE IF NOT EXISTS "sped_provider_contributions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "district_id" uuid NOT NULL,
  "school_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "plan_id" uuid,
  "version_id" uuid,
  "task_request_id" uuid,
  "contributor_person_id" uuid NOT NULL,
  "contributor_relationship" varchar(30) NOT NULL,
  "kind" varchar(30) NOT NULL,
  "body" text NOT NULL,
  "evidence_refs" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "state" varchar(20) DEFAULT 'draft' NOT NULL,
  "version" integer DEFAULT 1 NOT NULL,
  "client_request_id" varchar(100) NOT NULL,
  "submit_client_request_id" varchar(100),
  "submitted_at" timestamp with time zone,
  "decided_by" uuid,
  "decided_at" timestamp with time zone,
  "decision_note" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "sped_provider_contributions_state_ck" CHECK ("state" IN ('draft','submitted','incorporated','declined')),
  CONSTRAINT "sped_provider_contributions_kind_ck" CHECK ("kind" IN ('present_levels','goal_input','service_recommendation','progress_note')),
  CONSTRAINT "sped_provider_contributions_body_ck" CHECK (char_length("body") BETWEEN 1 AND 8000)
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "sped_provider_contributions_client_uq" ON "sped_provider_contributions" USING btree ("tenant_id","contributor_person_id","client_request_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_provider_contributions_learner_idx" ON "sped_provider_contributions" USING btree ("tenant_id","learner_id","created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_provider_contributions_task_idx" ON "sped_provider_contributions" USING btree ("tenant_id","task_request_id");
--> statement-breakpoint
ALTER TABLE "sped_provider_contributions" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS sped_provider_contributions_tenant_isolation ON "sped_provider_contributions";
--> statement-breakpoint
CREATE POLICY sped_provider_contributions_tenant_isolation ON "sped_provider_contributions"
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
-- Learner-keyed: writes for a subject under erasure are refused here too.
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'aivo_check_privacy_fence')
    AND NOT EXISTS (SELECT 1 FROM pg_trigger g JOIN pg_class r ON r.oid = g.tgrelid JOIN pg_namespace n ON n.oid = r.relnamespace
      WHERE n.nspname = 'public' AND r.relname = 'sped_provider_contributions' AND g.tgname = 'aivo_privacy_erasure_fence') THEN
   CREATE TRIGGER aivo_privacy_erasure_fence BEFORE INSERT OR UPDATE ON public.sped_provider_contributions
     FOR EACH ROW EXECUTE FUNCTION public.aivo_check_privacy_fence();
 END IF;
END $$;
