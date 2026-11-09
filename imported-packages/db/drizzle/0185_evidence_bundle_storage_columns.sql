-- SOC 2 evidence bundles — WORM storage + retention columns.
--
-- The drizzle schema (and the nightly bundle writer in
-- services/admin-svc/src/lib/soc2-evidence.ts) gained storage_uri and
-- retention_until when WORM S3 mirroring landed, but no migration ever
-- added the columns — 0028 created the table without them. Because
-- drizzle emits every mapped column, the nightly evidence insert and the
-- compliance routes' selects fail with "column does not exist" on a
-- correctly-migrated database.
--
-- Additive and nullable: historical bundles keep NULL (bundle existed
-- before mirroring; nothing is fabricated).

ALTER TABLE "evidence_bundles" ADD COLUMN IF NOT EXISTS "storage_uri" varchar(2048);
ALTER TABLE "evidence_bundles" ADD COLUMN IF NOT EXISTS "retention_until" timestamp with time zone;
