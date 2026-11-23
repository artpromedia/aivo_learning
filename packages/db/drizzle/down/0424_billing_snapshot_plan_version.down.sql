-- Export non-null plan versions before dropping the column (destructive-exports.json).
ALTER TABLE "billing_price_snapshots" DROP COLUMN IF EXISTS "plan_version";
