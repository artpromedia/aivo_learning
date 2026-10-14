-- Reviewed inverse of additive 0306; remove only the new binding metadata.
ALTER TABLE authored_variant_certifications DROP COLUMN source_bundle_hash;
ALTER TABLE authored_variant_certifications DROP COLUMN artifact_hash;
ALTER TABLE authored_variant_certifications DROP COLUMN instruction_key;
DROP INDEX generated_lesson_scripts_identity_active_idx;
ALTER TABLE generated_lesson_scripts DROP COLUMN cache_identity;
ALTER TABLE generated_lesson_scripts DROP COLUMN cache_key;
