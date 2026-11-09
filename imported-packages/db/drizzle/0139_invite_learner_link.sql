-- §24 / §12 — district/school learner provisioning with guardian onboarding.
-- A school or NGO can now provision a child and attach the guardian's email so
-- the guardian receives an onboarding invite that lands them on the parent
-- assessment + learner baseline for THAT learner. The single-use invite envelope
-- (district_admin_invites) carries the learner it grants so acceptance can link
-- the guardian to the specific child and route them into onboarding.
-- Additive + idempotent; FK uses ON DELETE SET NULL so deleting a learner never
-- orphans an invite row.
ALTER TABLE "district_admin_invites"
  ADD COLUMN IF NOT EXISTS "learner_id" uuid;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "district_admin_invites"
    ADD CONSTRAINT "district_admin_invites_learner_id_learners_id_fk"
    FOREIGN KEY ("learner_id") REFERENCES "learners"("id") ON DELETE SET NULL;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_district_admin_invites_learner"
  ON "district_admin_invites" ("learner_id");
