-- DOWN migration for journaled migration 0338_household_snapshot_campaign
-- Reverses: drizzle/0338_household_snapshot_campaign.sql
-- LOSSY for issued-but-unconsumed snapshots that selected a campaign (the
-- rolled-back verifier recomputes the signature without the campaign fields,
-- so such snapshots fail verification and the parent requests a fresh quote
-- — fail-closed, never a wrong price).
ALTER TABLE "billing_price_snapshots" DROP COLUMN IF EXISTS "campaign_discount_pct";
--> statement-breakpoint
ALTER TABLE "billing_price_snapshots" DROP COLUMN IF EXISTS "campaign_code";
