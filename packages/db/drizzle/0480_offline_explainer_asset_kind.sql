-- CC9: the signed offline catalog can carry an optional storyboard asset.
ALTER TABLE "offline_package_assets" DROP CONSTRAINT "offline_package_assets_kind_check";
--> statement-breakpoint
ALTER TABLE "offline_package_assets" ADD CONSTRAINT "offline_package_assets_kind_check"
  CHECK ("kind" IN ('lesson_json', 'image', 'audio', 'transcript', 'font', 'explainer'));
