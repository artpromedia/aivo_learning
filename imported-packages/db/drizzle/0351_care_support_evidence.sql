-- Family-owned, supports-only care contributions. No profile/mastery consumer.
CREATE TABLE "care_support_evidence" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "learner_id" uuid NOT NULL REFERENCES "learners"("id") ON DELETE CASCADE,
  "actor_user_id" uuid NOT NULL REFERENCES "users"("id"),
  "actor_role" varchar(16) NOT NULL,
  "setting" varchar(16) NOT NULL,
  "observed" text NOT NULL,
  "support_used" text NOT NULL,
  "outcome" varchar(20) NOT NULL,
  "confidence" varchar(8) NOT NULL,
  "client_request_id" varchar(64) NOT NULL,
  "request_digest" varchar(64) NOT NULL,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "care_support_evidence_actor_check" CHECK ("actor_role" IN ('CAREGIVER', 'THERAPIST')),
  CONSTRAINT "care_support_evidence_setting_check" CHECK ("setting" IN ('home', 'school', 'clinic', 'community')),
  CONSTRAINT "care_support_evidence_outcome_check" CHECK ("outcome" IN ('worked-well', 'mixed', 'did-not-help', 'not-sure')),
  CONSTRAINT "care_support_evidence_confidence_check" CHECK ("confidence" IN ('high', 'medium', 'low')),
  CONSTRAINT "care_support_evidence_text_check" CHECK (char_length(btrim("observed")) BETWEEN 1 AND 2000 AND char_length("support_used") <= 2000)
);
--> statement-breakpoint
CREATE UNIQUE INDEX "care_support_evidence_idem_uq" ON "care_support_evidence" ("tenant_id", "actor_user_id", "client_request_id");
--> statement-breakpoint
CREATE INDEX "care_support_evidence_learner_idx" ON "care_support_evidence" ("tenant_id", "learner_id", "created_at");
--> statement-breakpoint
-- No update/delete API is exposed. Deletion remains available to governed
-- retention/erasure work, but updates cannot silently rewrite attribution.
CREATE FUNCTION "care_support_evidence_reject_update"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'care support evidence is immutable' USING ERRCODE = '55000';
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "care_support_evidence_immutable" BEFORE UPDATE ON "care_support_evidence"
FOR EACH ROW EXECUTE FUNCTION "care_support_evidence_reject_update"();
--> statement-breakpoint
ALTER TABLE "care_support_evidence" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "care_support_evidence_tenant" ON "care_support_evidence"
USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

