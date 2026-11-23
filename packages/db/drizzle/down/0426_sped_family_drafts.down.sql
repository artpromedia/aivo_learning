DROP TRIGGER IF EXISTS "aivo_privacy_erasure_fence" ON "sped_family_drafts";
DROP INDEX IF EXISTS "sped_family_drafts_owner_learner_idx";
DROP INDEX IF EXISTS "sped_family_drafts_client_uq";
DROP TABLE IF EXISTS "sped_family_drafts";
