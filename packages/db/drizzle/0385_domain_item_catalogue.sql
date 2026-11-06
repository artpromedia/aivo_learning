-- Admin item bank paging and filters (BK-F4,
-- docs/admin/bk-f4-item-bank-paging-design.md).
-- Owner: learning-svc — GET /api/learning/domain-items filters on these
-- columns, POST /api/learning/domain-items records them (validated).
--
-- Catalogue metadata for a domain item: canonical subject id
-- (vocabulary.ts SUBJECT_IDS), catalogue grade (PRE_K, K, 1-12, ADULT),
-- catalogue sub-domain slug and item surface slug. Nullable: NULL means
-- not recorded. No existing row is rewritten, so an item imported before
-- this migration matches only a list with that filter unset.
ALTER TABLE "domain_items" ADD COLUMN IF NOT EXISTS "subject" text;
--> statement-breakpoint
ALTER TABLE "domain_items" ADD COLUMN IF NOT EXISTS "grade" text;
--> statement-breakpoint
ALTER TABLE "domain_items" ADD COLUMN IF NOT EXISTS "sub_domain" text;
--> statement-breakpoint
ALTER TABLE "domain_items" ADD COLUMN IF NOT EXISTS "surface" text;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_domain_items_catalogue" ON "domain_items" ("subject", "grade", "sub_domain");
