-- Older snapshots have no recorded offer version; leave them unchanged.
ALTER TABLE "billing_price_snapshots"
  ADD COLUMN IF NOT EXISTS "plan_version" varchar(40);
