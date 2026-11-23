-- Private plan-less family IEP drafts (ownership, retention, deletion, explicit separate sharing).
-- Strictly private to the authoring family member (`owner_person_id`); school users cannot read
-- these rows. Sharing explicitly creates a separate `sped_family_requests` row once an eligible
-- school IEP plan and authorization exist.

CREATE TABLE IF NOT EXISTS "sped_family_drafts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL REFERENCES "learners"("id") ON DELETE CASCADE,
  "owner_person_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "owner_relationship" varchar(20) NOT NULL DEFAULT 'guardian',
  "kind" varchar(30) NOT NULL DEFAULT 'meeting_note',
  "topic" varchar(20) NOT NULL DEFAULT 'child',
  "title" varchar(200) NOT NULL DEFAULT '',
  "body" text NOT NULL,
  "version" integer NOT NULL DEFAULT 1,
  "client_draft_id" varchar(100) NOT NULL,
  "shared_request_id" uuid REFERENCES "sped_family_requests"("id") ON DELETE SET NULL,
  "shared_at" timestamp with time zone,
  "retention_until" timestamp with time zone NOT NULL DEFAULT (now() + interval '365 days'),
  "deleted_at" timestamp with time zone,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "sped_family_drafts_kind_chk"
    CHECK ("kind" IN ('strength', 'concern', 'question', 'meeting_note')),
  CONSTRAINT "sped_family_drafts_topic_chk"
    CHECK ("topic" IN ('goal', 'support', 'service', 'child', 'meeting', 'other')),
  CONSTRAINT "sped_family_drafts_version_chk"
    CHECK ("version" >= 1)
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "sped_family_drafts_client_uq"
  ON "sped_family_drafts" ("tenant_id", "owner_person_id", "client_draft_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_family_drafts_owner_learner_idx"
  ON "sped_family_drafts" ("tenant_id", "owner_person_id", "learner_id", "updated_at");
--> statement-breakpoint
DO $$ BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace pn ON pn.oid = p.pronamespace
     WHERE pn.nspname = 'public' AND p.proname = 'aivo_check_privacy_fence'
  ) AND NOT EXISTS (
    SELECT 1 FROM pg_trigger g
      JOIN pg_class r ON r.oid = g.tgrelid
      JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'sped_family_drafts'
       AND g.tgname = 'aivo_privacy_erasure_fence'
  ) THEN
    CREATE TRIGGER aivo_privacy_erasure_fence
      BEFORE INSERT OR UPDATE ON public.sped_family_drafts
      FOR EACH ROW EXECUTE FUNCTION public.aivo_check_privacy_fence();
  END IF;
END $$;
