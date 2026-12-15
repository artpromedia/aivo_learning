-- D20 Phase B Proposal 5: Clever contacts/guardians & idempotent family notices
-- (Choice #7: informational family notice naming the district system, not a consent change).

CREATE TABLE IF NOT EXISTS "roster_guardian_contacts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "provider" text NOT NULL,
  "external_contact_id" text NOT NULL,
  "external_student_id" text NOT NULL,
  "learner_id" uuid REFERENCES "learners"("id") ON DELETE SET NULL,
  "full_name" text NOT NULL,
  "email" text,
  "phone" text,
  "relationship" text,
  "status" text NOT NULL DEFAULT 'active' CHECK ("status" IN ('active', 'inactive')),
  "last_synced_at" timestamptz NOT NULL DEFAULT now(),
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS "uq_roster_guardian_contacts_pair"
  ON "roster_guardian_contacts" ("tenant_id", "provider", "external_contact_id", "external_student_id");

CREATE INDEX IF NOT EXISTS "idx_roster_guardian_contacts_learner"
  ON "roster_guardian_contacts" ("tenant_id", "learner_id");

CREATE TABLE IF NOT EXISTS "integration_family_notices" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "connection_id" uuid NOT NULL REFERENCES "integration_connections"("id") ON DELETE CASCADE,
  "learner_id" uuid NOT NULL REFERENCES "learners"("id") ON DELETE CASCADE,
  "guardian_contact_id" uuid REFERENCES "roster_guardian_contacts"("id") ON DELETE SET NULL,
  "recipient_email" text NOT NULL,
  "provider_display_name" text NOT NULL,
  "notice_kind" text NOT NULL DEFAULT 'district_system_notice',
  "delivery_status" text NOT NULL DEFAULT 'queued' CHECK ("delivery_status" IN ('queued', 'sent', 'failed')),
  "idempotency_key" varchar(128) NOT NULL UNIQUE,
  "sent_at" timestamptz,
  "created_at" timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "idx_integration_family_notices_tenant"
  ON "integration_family_notices" ("tenant_id", "connection_id");
