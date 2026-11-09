-- Launch red-team B05 (G-043, G-063): email suppression list. Owner: comms-svc.
-- Additive.
--
-- One row per (recipient, category) that must not receive mail:
--   category '*'          — provider hard bounce / spam complaint / invalid
--                           address: no mail except the governed
--                           authentication templates (verify, reset, MFA).
--   category 'optional:*' — the recipient opted out of every non-transactional
--                           category (provider-level unsubscribe).
--   any other category    — a signed List-Unsubscribe / footer link for that
--                           category (e.g. 'marketing', 'team_reminders').
--
-- The address is stored only as sha256(lowercase(trim(address))) hex, the same
-- normalization the comms-svc log hash uses, so the list never holds a
-- plaintext address. The drain worker checks it before every provider call.
CREATE TABLE IF NOT EXISTS "email_suppressions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "address_hash" text NOT NULL,
  "category" text NOT NULL,
  "reason" text NOT NULL,
  "source" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "email_suppressions_address_category_uidx" ON "email_suppressions" USING btree ("address_hash","category");
