-- Down migration for 0233_co_parent_caregiver_backfill.sql.
--
-- Exactly reversible: 0233 only INSERTed learner_parents rows stamped
-- source='caregiver_migration' (no other writer uses that source value),
-- and left learner_caregivers untouched. Deleting those rows restores the
-- pre-0233 state. Any co-parent activity recorded AGAINST the migrated seat
-- while it existed (acceptances, assessments keyed by relationship id) is
-- not deleted by this file — those rows keep their history; only the seat
-- row itself is removed.
DELETE FROM "learner_parents" WHERE "source" = 'caregiver_migration';
