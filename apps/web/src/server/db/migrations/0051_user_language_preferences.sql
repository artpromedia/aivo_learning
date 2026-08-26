-- Web-local user language preferences (WS1 — language preference authority).
--
-- The in-app web backend's half of the account-scoped language record. identity-svc owns the
-- same record for the microservice topology; `resolveUserLanguageRepository` picks exactly one
-- of the two per deployment, so a preference always has a single writer.
--
-- `notification_locale` / `preferred_content_locale` are nullable and a NULL means "follow
-- ui_locale". That is a different statement from "equal to the current value of ui_locale":
-- a parent who never touched their notification language keeps following the interface
-- language when they later switch it, while one who explicitly chose English keeps English.
CREATE TABLE IF NOT EXISTS "web_user_language_preferences" (
  "user_id" text PRIMARY KEY NOT NULL,
  "tenant_id" text NOT NULL,
  "ui_locale" text NOT NULL,
  "notification_locale" text,
  "preferred_content_locale" text,
  "source" text DEFAULT 'self' NOT NULL,
  -- False for a row seeded from a browser hint. The resolver ranks a non-explicit row BELOW
  -- the organization default, so a first-run Accept-Language guess cannot outrank a school's
  -- policy for the lifetime of the account.
  "explicit" boolean DEFAULT true NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "web_user_language_preferences_tenant_user_idx" ON "web_user_language_preferences" USING btree ("tenant_id","user_id");
