-- Preserve signed manifests and immutable package digests during rollback.
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM "offline_package_assets" WHERE "kind" = 'explainer') THEN
    RAISE EXCEPTION 'Offline explainer assets are referenced by immutable packages. Restore the pre-migration snapshot or retain the additive migration.';
  END IF;
END $$;
--> statement-breakpoint
ALTER TABLE "offline_package_assets" DROP CONSTRAINT "offline_package_assets_kind_check";
--> statement-breakpoint
ALTER TABLE "offline_package_assets" ADD CONSTRAINT "offline_package_assets_kind_check"
  CHECK ("kind" IN ('lesson_json', 'image', 'audio', 'transcript', 'font'));
