ALTER TABLE household_ownership_cases RENAME COLUMN learner_ids TO affected_learner_ids;
DROP TRIGGER IF EXISTS aivo_privacy_erasure_fence ON discovery_brain_erasures;
DROP TRIGGER IF EXISTS aivo_privacy_erasure_fence ON discovery_brain_events;
DROP TRIGGER IF EXISTS aivo_privacy_erasure_fence ON discovery_brain_versions;
DROP TRIGGER IF EXISTS aivo_privacy_erasure_fence ON discovery_brain_registry;
DROP TRIGGER IF EXISTS aivo_privacy_erasure_fence ON discovery_player_runs;
DROP TRIGGER IF EXISTS aivo_privacy_erasure_fence ON prelearner_cycles;
