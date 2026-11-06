-- Whole-learner (health & SEL) district policy — jurisdiction-aware legal
-- packs, versioned district policy, IEP/504 exclusions (identity-svc owns the
-- district tables; learning-svc reads them in the BH-09 resolver).
-- docs/redesign/whole-learner-district-policy.md §3–§5.
--
-- 1. whole_learner_policy_packs — PLATFORM-scoped (no tenant) reviewed legal
--    packs, one row per (domain, jurisdiction, layer, version), with the §3
--    topic rules as data. The platform never ships a pack active; a named
--    reviewer moves it through
--
--      draft → legal_review → approved → scheduled → active
--                                                  → rolled_back
--                                                  → retired
--
--    and at most ONE row per (domain, jurisdiction, layer) is active.
--
-- 2. district_whole_learner_policies — one IMMUTABLE row per district policy
--    version. A district admin proposes; a DIFFERENT user holding
--    whole_learner_policy:approve approves (two-person rule, step-up); one
--    person may revoke because turning off is always allowed:
--
--      proposed → active → superseded   (a newer version was approved)
--                        → revoked
--      proposed → rejected
--
--    At most one proposed and one active row per tenant. The row snapshots
--    the floors (with citations) and pack ids it was proposed under, so the
--    audit export can name every citation. `notice_dispatched_at` stays NULL
--    until the parent-notice pipeline ships: opt-out topics are withheld
--    until then (fail closed).
--
-- 3. district_settings gains the district's jurisdiction (ISO 3166-1 country,
--    ISO 3166-2 subdivision, the NCES district that verifies the state for US
--    districts). NULL country = unknown = nothing sensitive is served.
--
-- 4. learner_whole_learner_exclusions — IEP/504-team decisions excluding a
--    topic for one learner (design §4.6). Read by the resolver; no writer in
--    this wave. One open row per (learner, topic).
--
-- The release flag AIVO_FEATURE_WHOLE_LEARNER_HEALTH_SEL stays OFF; nothing
-- here enables it.
CREATE TABLE IF NOT EXISTS "whole_learner_policy_packs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "domain" varchar(32) DEFAULT 'whole_learner' NOT NULL,
  "jurisdiction" varchar(16) NOT NULL,
  "layer" varchar(30) NOT NULL,
  "version" varchar(40) NOT NULL,
  "state" varchar(20) DEFAULT 'draft' NOT NULL,
  "source_authority" text NOT NULL,
  "rules" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "legal_review" jsonb,
  "effective_start" date,
  "effective_end" date,
  "imported_by" uuid,
  "reviewed_by" uuid,
  "reviewed_at" timestamp with time zone,
  "activated_by" uuid,
  "activated_at" timestamp with time zone,
  "rollback_reason" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "whole_learner_policy_packs_layer_check"
    CHECK ("layer" IN ('federal_baseline', 'state_required')),
  CONSTRAINT "whole_learner_policy_packs_state_check"
    CHECK ("state" IN ('draft', 'legal_review', 'approved', 'scheduled', 'active', 'rolled_back', 'retired'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uniq_whole_learner_policy_packs_version"
  ON "whole_learner_policy_packs" ("domain", "jurisdiction", "layer", "version");
--> statement-breakpoint
-- One active pack per (domain, jurisdiction, layer): activating a newer version retires the old one first.
CREATE UNIQUE INDEX IF NOT EXISTS "uniq_whole_learner_policy_packs_active"
  ON "whole_learner_policy_packs" ("domain", "jurisdiction", "layer") WHERE "state" = 'active';
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_whole_learner_policy_packs_jurisdiction"
  ON "whole_learner_policy_packs" ("jurisdiction", "state");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "district_whole_learner_policies" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "version" integer NOT NULL,
  "state" varchar(16) NOT NULL,
  "jurisdiction_country" varchar(2) NOT NULL,
  "jurisdiction_subdivision" varchar(8),
  "pack_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "floor_snapshot" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "topics" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "crisis_protocol" jsonb,
  "board_policy_ref" text NOT NULL,
  "title_iv_funded" boolean DEFAULT false NOT NULL,
  "dpia_on_file" boolean DEFAULT false NOT NULL,
  "attestation" jsonb NOT NULL,
  "proposed_by" uuid NOT NULL,
  "proposed_by_name" varchar(255),
  "proposed_at" timestamp with time zone DEFAULT now() NOT NULL,
  "decided_by" uuid,
  "decided_by_name" varchar(255),
  "decided_at" timestamp with time zone,
  "decision" varchar(8),
  "rejection_reason" text,
  "effective_from" timestamp with time zone,
  "superseded_at" timestamp with time zone,
  "revoked_at" timestamp with time zone,
  "revoked_by" uuid,
  "notice_dispatched_at" timestamp with time zone,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "district_whole_learner_policies_state_check"
    CHECK ("state" IN ('proposed', 'active', 'superseded', 'revoked', 'rejected')),
  CONSTRAINT "district_whole_learner_policies_decision_check"
    CHECK ("decision" IS NULL OR "decision" IN ('approve', 'reject')),
  CONSTRAINT "district_whole_learner_policies_version_check"
    CHECK ("version" >= 1)
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uniq_district_whole_learner_policies_version"
  ON "district_whole_learner_policies" ("tenant_id", "version");
--> statement-breakpoint
-- The web client sends no Idempotency-Key: these partial uniques make propose and approve state-idempotent.
CREATE UNIQUE INDEX IF NOT EXISTS "uniq_district_whole_learner_policies_proposed"
  ON "district_whole_learner_policies" ("tenant_id") WHERE "state" = 'proposed';
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uniq_district_whole_learner_policies_active"
  ON "district_whole_learner_policies" ("tenant_id") WHERE "state" = 'active';
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_district_whole_learner_policies_tenant_state"
  ON "district_whole_learner_policies" ("tenant_id", "state");
--> statement-breakpoint
ALTER TABLE "district_whole_learner_policies" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "district_whole_learner_policies_tenant" ON "district_whole_learner_policies";
--> statement-breakpoint
CREATE POLICY "district_whole_learner_policies_tenant" ON "district_whole_learner_policies"
  USING ("tenant_id"::text = current_setting('app.tenant_id', true))
  WITH CHECK ("tenant_id"::text = current_setting('app.tenant_id', true));
--> statement-breakpoint
ALTER TABLE "district_settings"
  ADD COLUMN IF NOT EXISTS "jurisdiction_country" varchar(2),
  ADD COLUMN IF NOT EXISTS "jurisdiction_subdivision" varchar(8),
  ADD COLUMN IF NOT EXISTS "jurisdiction_nces_id" varchar(16) REFERENCES "nces_districts"("nces_id"),
  ADD COLUMN IF NOT EXISTS "jurisdiction_verified_at" timestamp with time zone,
  ADD COLUMN IF NOT EXISTS "jurisdiction_set_by" uuid,
  ADD COLUMN IF NOT EXISTS "jurisdiction_set_at" timestamp with time zone;
--> statement-breakpoint
-- ISO 3166-1 alpha-2 / ISO 3166-2 code part, upper-case; a subdivision needs a country.
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'district_settings_jurisdiction_check'
  ) THEN
    ALTER TABLE "district_settings" ADD CONSTRAINT "district_settings_jurisdiction_check" CHECK (
      ("jurisdiction_country" IS NULL OR "jurisdiction_country" ~ '^[A-Z]{2}$')
      AND ("jurisdiction_subdivision" IS NULL OR ("jurisdiction_country" IS NOT NULL AND "jurisdiction_subdivision" ~ '^[A-Z0-9]{1,3}$'))
    );
  END IF;
END $$;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "learner_whole_learner_exclusions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "learner_id" uuid NOT NULL REFERENCES "learners"("id"),
  "topic" varchar(48) NOT NULL,
  "source" varchar(16) NOT NULL,
  "plan_ref" text,
  "set_by" uuid,
  "set_at" timestamp with time zone DEFAULT now() NOT NULL,
  "cleared_at" timestamp with time zone,
  "cleared_by" uuid,
  CONSTRAINT "learner_whole_learner_exclusions_source_check"
    CHECK ("source" IN ('iep_team', '504_team'))
);
--> statement-breakpoint
-- One OPEN exclusion per (learner, topic); clearing one lets a new decision be recorded.
CREATE UNIQUE INDEX IF NOT EXISTS "uniq_learner_whole_learner_exclusions_open"
  ON "learner_whole_learner_exclusions" ("learner_id", "topic") WHERE "cleared_at" IS NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_learner_whole_learner_exclusions_learner"
  ON "learner_whole_learner_exclusions" ("tenant_id", "learner_id");
--> statement-breakpoint
ALTER TABLE "learner_whole_learner_exclusions" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "learner_whole_learner_exclusions_tenant" ON "learner_whole_learner_exclusions";
--> statement-breakpoint
CREATE POLICY "learner_whole_learner_exclusions_tenant" ON "learner_whole_learner_exclusions"
  USING ("tenant_id"::text = current_setting('app.tenant_id', true))
  WITH CHECK ("tenant_id"::text = current_setting('app.tenant_id', true));
--> statement-breakpoint
-- Learner-keyed: writes for a subject under erasure are refused, like every
-- other subject table (0353/0366/0373/0379/0381).
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger g JOIN pg_class r ON r.oid = g.tgrelid
     WHERE r.relname = 'learner_whole_learner_exclusions' AND g.tgname = 'aivo_privacy_erasure_fence'
  ) THEN
    CREATE TRIGGER aivo_privacy_erasure_fence BEFORE INSERT OR UPDATE ON public.learner_whole_learner_exclusions
      FOR EACH ROW EXECUTE FUNCTION public.aivo_check_privacy_fence();
  END IF;
END $$;
