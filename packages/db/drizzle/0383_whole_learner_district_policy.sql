-- SEC-4 — district policy for sensitive whole-learner (P8 health & SEL)
-- content, with a two-person rule (identity-svc).
--
-- `district_settings.feature_overrides.wholeLearnerSensitiveContent` used to
-- be writable by any district admin through the generic settings endpoint.
-- It is now a governed key: the generic endpoint refuses it, and only the
-- dedicated /api/district/whole-learner/policy routes write it, after a
-- step-up AND a second district admin's approval.
--
--   whole_learner_policy_packs        platform-reviewed legal floors per
--                                     jurisdiction. A district policy may
--                                     only tighten an ACTIVE pack.
--   district_whole_learner_policies   one immutable row per district policy
--                                     version. state = 'proposed' is the
--                                     pending change request (proposer,
--                                     value, reason); at most one per
--                                     district, and at most one 'active'.
--   tenants.jurisdiction_*            the district's jurisdiction, set by the
--                                     platform (never the district). NULL =
--                                     unknown ⇒ nothing sensitive is served.
--
-- Additive only: no existing row changes meaning. Existing tenants have no
-- jurisdiction, so nothing sensitive is newly served by this migration.
ALTER TABLE "tenants" ADD COLUMN IF NOT EXISTS "jurisdiction_country" varchar(2);
--> statement-breakpoint
ALTER TABLE "tenants" ADD COLUMN IF NOT EXISTS "jurisdiction_subdivision" varchar(6);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "whole_learner_policy_packs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "country" varchar(2) NOT NULL,
  "subdivision" varchar(6),
  "label" varchar(120) NOT NULL,
  "version" varchar(40) NOT NULL,
  "state" varchar(20) DEFAULT 'draft' NOT NULL,
  "floors" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "reviewed_by" varchar(255),
  "reviewed_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "whole_learner_policy_packs_state_check"
    CHECK ("state" IN ('draft', 'legal_review', 'approved', 'scheduled', 'active', 'rolled_back', 'retired'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uniq_whole_learner_policy_packs_version"
  ON "whole_learner_policy_packs" ("country", "subdivision", "version");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_whole_learner_policy_packs_jurisdiction"
  ON "whole_learner_policy_packs" ("country", "subdivision", "state");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "district_whole_learner_policies" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "version" integer NOT NULL,
  "state" varchar(16) DEFAULT 'proposed' NOT NULL,
  "pack_id" uuid REFERENCES "whole_learner_policy_packs"("id"),
  "topics" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "crisis_protocol" jsonb,
  "board_policy_ref" text,
  "title_iv_funded" boolean DEFAULT false NOT NULL,
  "dpia_on_file" boolean DEFAULT false NOT NULL,
  "attested" boolean DEFAULT false NOT NULL,
  "reason" text,
  "topic_bindings" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "proposed_by" uuid NOT NULL REFERENCES "users"("id"),
  "proposed_by_name" varchar(255),
  "proposed_at" timestamp with time zone DEFAULT now() NOT NULL,
  "decided_by" uuid REFERENCES "users"("id"),
  "decided_by_name" varchar(255),
  "decided_at" timestamp with time zone,
  "decision_reason" text,
  "effective_from" timestamp with time zone,
  "ended_at" timestamp with time zone,
  "ended_by" uuid REFERENCES "users"("id"),
  CONSTRAINT "district_whole_learner_policies_state_check"
    CHECK ("state" IN ('proposed', 'active', 'superseded', 'revoked', 'rejected')),
  CONSTRAINT "district_whole_learner_policies_version_check" CHECK ("version" >= 1),
  -- The two-person rule, in the store too: whoever decides a proposal is
  -- never the person who proposed it.
  CONSTRAINT "district_whole_learner_policies_two_person_check"
    CHECK ("decided_by" IS NULL OR "decided_by" <> "proposed_by")
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uniq_district_whole_learner_policies_version"
  ON "district_whole_learner_policies" ("tenant_id", "version");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uniq_district_whole_learner_policies_proposed"
  ON "district_whole_learner_policies" ("tenant_id") WHERE "state" = 'proposed';
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uniq_district_whole_learner_policies_active"
  ON "district_whole_learner_policies" ("tenant_id") WHERE "state" = 'active';
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_district_whole_learner_policies_tenant"
  ON "district_whole_learner_policies" ("tenant_id", "version");
--> statement-breakpoint
ALTER TABLE "district_whole_learner_policies" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "district_whole_learner_policies_tenant" ON "district_whole_learner_policies";
--> statement-breakpoint
CREATE POLICY "district_whole_learner_policies_tenant" ON "district_whole_learner_policies"
  USING ("tenant_id"::text = current_setting('app.tenant_id', true))
  WITH CHECK ("tenant_id"::text = current_setting('app.tenant_id', true));
