-- 0338_household_snapshot_campaign.sql
--
-- Red-team audit 2026-10-23, RT-02: household checkout must share the
-- marketing campaign path through the SIGNED server quote, under an explicit
-- non-stacking policy (the provider accepts one discount per session). A
-- campaign code evaluated for a household preview is recorded ON the signed
-- snapshot — selected only when the learner has no positional household
-- discount — and the signature covers it, so checkout can never carry a
-- campaign the parent did not consent to (or drop one they did).
ALTER TABLE "billing_price_snapshots" ADD COLUMN IF NOT EXISTS "campaign_code" varchar(64);
--> statement-breakpoint
ALTER TABLE "billing_price_snapshots" ADD COLUMN IF NOT EXISTS "campaign_discount_pct" integer;
