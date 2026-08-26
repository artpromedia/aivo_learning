-- Canonical language preferences (WS1 — language preference authority).
--
-- Makes a language choice a property of the ACCOUNT rather than of a browser:
--   • user_language_preferences        — the user's own three scopes
--   • organization_language_policies   — the tenant's default / allow list / fallback
--   • language_cascade_batches         — one family cascade, with the values it replaced
--   • learner_language_change_requests — the request path behind a policy-locked scope
--   • language_profiles.*              — the four learner axes, nullable (null = inherit)
--
-- Every locale column holds a SUPPORTED BASE CODE ("es", never "es-MX"). The API boundary
-- normalizes through @aivo/i18n-contract/schema before a value arrives.
--
-- Fully idempotent (IF NOT EXISTS throughout) so it is safe alongside the hand-numbered
-- companion migrations/0057_language_preferences.sql in either order.

CREATE TABLE IF NOT EXISTS "user_language_preferences" (
  "user_id"                  uuid PRIMARY KEY REFERENCES "users"("id") ON DELETE CASCADE,
  "tenant_id"                uuid REFERENCES "tenants"("id"),
  "ui_locale"                varchar(8) NOT NULL,
  "notification_locale"      varchar(8),
  "preferred_content_locale" varchar(8),
  "source"                   varchar(16) NOT NULL DEFAULT 'self',
  -- False for a row seeded from a device hint or backfilled by a migration. The resolver
  -- ranks a non-explicit row BELOW the organization default; without this column a first-run
  -- browser header would be indistinguishable from a deliberate choice and would outrank
  -- every school policy permanently.
  "explicit"                 boolean NOT NULL DEFAULT true,
  "created_at"               timestamp NOT NULL DEFAULT now(),
  "updated_at"               timestamp NOT NULL DEFAULT now()
);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "user_language_preferences_tenant_idx"
  ON "user_language_preferences" ("tenant_id");
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "organization_language_policies" (
  "organization_id"  uuid PRIMARY KEY REFERENCES "tenants"("id") ON DELETE CASCADE,
  "default_locale"   varchar(8) NOT NULL DEFAULT 'en',
  -- Empty array = no restriction. A locale absent from a non-empty list is refused on write
  -- and substituted on read, so narrowing the policy later cannot leave a console rendering
  -- in a language the district never enabled.
  "allowed_locales"  jsonb NOT NULL DEFAULT '[]'::jsonb,
  "fallback_locale"  varchar(8) NOT NULL DEFAULT 'en',
  "updated_by"       uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "created_at"       timestamp NOT NULL DEFAULT now(),
  "updated_at"       timestamp NOT NULL DEFAULT now()
);
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "language_cascade_batches" (
  "id"               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id"        uuid REFERENCES "tenants"("id"),
  "guardian_id"      uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "actor_id"         uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "locale"           varchar(8) NOT NULL,
  "scopes"           jsonb NOT NULL DEFAULT '[]'::jsonb,
  -- Per-learner outcome plus the axis values REPLACED, so Undo restores from the audit
  -- record rather than from client state a closed tab would have lost. Ids and locale codes
  -- only — never a learner's name or any free text.
  "entries"          jsonb NOT NULL DEFAULT '{}'::jsonb,
  "undo_token_hash"  text NOT NULL,
  "undo_expires_at"  timestamp NOT NULL,
  "undone_at"        timestamp,
  "idempotency_key"  varchar(200) NOT NULL,
  "created_at"       timestamp NOT NULL DEFAULT now()
);
--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "language_cascade_batches_idem_uidx"
  ON "language_cascade_batches" ("guardian_id", "idempotency_key");
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "language_cascade_batches_guardian_idx"
  ON "language_cascade_batches" ("guardian_id", "created_at");
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "learner_language_change_requests" (
  "id"               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id"        uuid REFERENCES "tenants"("id"),
  "learner_id"       uuid NOT NULL REFERENCES "learners"("id") ON DELETE CASCADE,
  "requested_by"     uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "scope"            varchar(20) NOT NULL,
  "requested_locale" varchar(8) NOT NULL,
  "status"           varchar(12) NOT NULL DEFAULT 'pending',
  "decided_by"       uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "decided_at"       timestamp,
  "created_at"       timestamp NOT NULL DEFAULT now(),
  "updated_at"       timestamp NOT NULL DEFAULT now()
);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "learner_language_change_requests_learner_idx"
  ON "learner_language_change_requests" ("learner_id", "status");
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "learner_language_change_requests_requester_idx"
  ON "learner_language_change_requests" ("requested_by");
--> statement-breakpoint

-- The three additional learner axes. Nullable BY DESIGN: null means inherit, never a copy of
-- the family value. "This child has their own language" is `value IS NOT NULL`, which stays
-- true when the family later switches to the same language — a copied value could not tell
-- the two states apart, and the cascade's preservation guarantee rests on the difference.
ALTER TABLE "language_profiles" ADD COLUMN IF NOT EXISTS "communication_language" varchar(8);
--> statement-breakpoint
ALTER TABLE "language_profiles" ADD COLUMN IF NOT EXISTS "assessment_language"    varchar(8);
--> statement-breakpoint
ALTER TABLE "language_profiles" ADD COLUMN IF NOT EXISTS "curriculum_language"    varchar(8);
--> statement-breakpoint
ALTER TABLE "language_profiles" ADD COLUMN IF NOT EXISTS "set_by_user_id"         uuid;
--> statement-breakpoint
ALTER TABLE "language_profiles" ADD COLUMN IF NOT EXISTS "set_by_role"            varchar(32);
--> statement-breakpoint
ALTER TABLE "language_profiles" ADD COLUMN IF NOT EXISTS "set_at"                 timestamp;
--> statement-breakpoint

-- Defaults to TRUE so every EXISTING row keeps inheriting, then the backfill below flips the
-- rows that actually carry a choice. Defaulting to false would have declared every legacy
-- learner an override and frozen the whole estate against the first cascade.
ALTER TABLE "language_profiles"
  ADD COLUMN IF NOT EXISTS "follow_family_default" boolean NOT NULL DEFAULT true;
--> statement-breakpoint

-- Legacy compatibility backfill.
--
-- Before this migration the ONLY learner language signal was
-- `preferred_instruction_language`, and it was written unconditionally by the old cascade —
-- so a non-null value is the best available evidence that someone chose it for this child.
-- Marking those rows as overrides preserves them through the first cascade under the new
-- rules; a row that never had one keeps inheriting. Existing profile data is read, never
-- rewritten: no clinical field is touched.
UPDATE "language_profiles"
   SET "follow_family_default" = false
 WHERE "preferred_instruction_language" IS NOT NULL
   AND "preferred_instruction_language" <> '';
