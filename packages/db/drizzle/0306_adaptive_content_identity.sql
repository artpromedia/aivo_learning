-- Legacy rows intentionally remain unbound. No inferred identity or approval.
ALTER TABLE generated_lesson_scripts ADD COLUMN cache_key varchar(80);
--> statement-breakpoint
ALTER TABLE generated_lesson_scripts ADD COLUMN cache_identity jsonb;
--> statement-breakpoint
CREATE UNIQUE INDEX generated_lesson_scripts_identity_active_idx ON generated_lesson_scripts(cache_key)
WHERE status = 'active' AND retired_at IS NULL;
--> statement-breakpoint
ALTER TABLE authored_variant_certifications ADD COLUMN instruction_key varchar(80);
--> statement-breakpoint
ALTER TABLE authored_variant_certifications ADD COLUMN artifact_hash varchar(80);
--> statement-breakpoint
ALTER TABLE authored_variant_certifications ADD COLUMN source_bundle_hash varchar(80);
