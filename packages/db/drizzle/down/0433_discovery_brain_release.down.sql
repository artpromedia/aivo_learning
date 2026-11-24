DROP TRIGGER IF EXISTS discovery_session_release ON lesson_sessions;
DROP FUNCTION IF EXISTS discovery_session_release_guard();

DROP TRIGGER IF EXISTS discovery_consent_withdrawal ON consents;
DROP FUNCTION IF EXISTS erase_withdrawn_discovery_trigger();

DROP TRIGGER IF EXISTS discovery_erase_child ON learners;
DROP FUNCTION IF EXISTS erase_discovery_child_trigger();

DROP FUNCTION IF EXISTS drain_discovery_erasures(integer);
DROP FUNCTION IF EXISTS erase_discovery_brain(uuid, uuid, uuid);
DROP FUNCTION IF EXISTS revise_discovery_brain(uuid, uuid, uuid, text, jsonb, uuid, text);

DROP TRIGGER IF EXISTS discovery_profile_immutable ON learner_adaptive_profiles;
DROP FUNCTION IF EXISTS protect_discovery_profile();

DROP TRIGGER IF EXISTS discovery_brain_single_writer ON brain_states;
DROP FUNCTION IF EXISTS protect_discovery_brain();

DROP FUNCTION IF EXISTS approve_discovery_brain(uuid, uuid, uuid, uuid, uuid, integer, uuid, text);
DROP FUNCTION IF EXISTS stage_discovery_brain(uuid, uuid, uuid, uuid, uuid, integer, jsonb);
DROP FUNCTION IF EXISTS discovery_brain_gate(uuid, uuid);
DROP FUNCTION IF EXISTS discovery_has_consent(uuid, uuid);
DROP FUNCTION IF EXISTS next_discovery_profile_version(uuid, uuid);
DROP FUNCTION IF EXISTS reserve_discovery_brain(uuid, uuid);

DROP TABLE IF EXISTS discovery_brain_events;
DROP TABLE IF EXISTS discovery_brain_versions;
DROP TABLE IF EXISTS discovery_brain_erasures;
DROP TABLE IF EXISTS discovery_brain_registry;
