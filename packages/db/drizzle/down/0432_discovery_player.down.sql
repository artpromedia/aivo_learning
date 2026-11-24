DROP TABLE IF EXISTS discovery_player_drafts;

DROP TRIGGER IF EXISTS discovery_snapshot_report ON discovery_player_runs;
DROP FUNCTION IF EXISTS discovery_freeze_report();
DROP TABLE IF EXISTS discovery_player_report_history;

DROP TRIGGER IF EXISTS discovery_no_parallel_legacy ON adaptive_baseline_sessions;
DROP FUNCTION IF EXISTS discovery_block_overlapping_baseline();

ALTER TABLE IF EXISTS discovery_player_runs
  DROP CONSTRAINT IF EXISTS discovery_current_item_belongs_to_run;

DROP TABLE IF EXISTS discovery_player_servings;
DROP INDEX IF EXISTS discovery_player_latest;
DROP INDEX IF EXISTS discovery_player_due;
DROP INDEX IF EXISTS discovery_player_unfinished;
DROP TABLE IF EXISTS discovery_player_runs;
