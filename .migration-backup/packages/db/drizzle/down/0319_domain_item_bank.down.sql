-- DOWN migration for journaled migration 0319_domain_item_bank
-- Reverses: drizzle/0319_domain_item_bank.sql

DROP TABLE IF EXISTS "domain_item_stats";
DROP TABLE IF EXISTS "domain_response_reviews";
DROP TABLE IF EXISTS "domain_item_responses";
DROP TABLE IF EXISTS "domain_items";
