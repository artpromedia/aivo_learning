-- Run through the transactional migration runner. Locks close the empty-check race.
DO $$ BEGIN
  LOCK TABLE wf_report_destinations, wf_report_exports, wf_report_runs,
    wf_report_release_authority, wf_report_publications IN ACCESS EXCLUSIVE MODE;
  IF EXISTS(SELECT FROM wf_report_publications) OR EXISTS(SELECT FROM wf_report_release_authority)
    OR EXISTS(SELECT FROM wf_report_runs) OR EXISTS(SELECT FROM wf_report_exports)
    OR EXISTS(SELECT FROM wf_report_destinations) THEN
    RAISE EXCEPTION 'Retain published evidence and delivery decisions. Disable admission and roll forward.';
  END IF;
  DROP TABLE wf_report_destinations, wf_report_exports, wf_report_runs, wf_report_release_authority, wf_report_publications;
  DROP FUNCTION wf_report_frozen();
END $$;
