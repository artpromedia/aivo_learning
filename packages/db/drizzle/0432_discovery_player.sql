-- The run is the durable work queue. A pending advance and the accepted answer
-- commit together. A worker lease can expire without losing a serving or answer.
CREATE TABLE discovery_player_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id),
  learner_id uuid NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
  enrolled_grade text NOT NULL,
  repeats_run uuid UNIQUE REFERENCES discovery_player_runs(id) ON DELETE SET NULL,
  preparation_scope jsonb,
  reported jsonb NOT NULL,
  engine_context jsonb NOT NULL,
  phase text NOT NULL CHECK (phase IN ('advance','activity','paused','finalizing','review','approved','needs_evidence')),
  pause_requested boolean NOT NULL DEFAULT false,
  resume_phase text CHECK (resume_phase IN ('advance','activity')),
  ordinal integer NOT NULL DEFAULT 0 CHECK (ordinal >= 0),
  current_item uuid,
  lease uuid,
  retry_at timestamptz NOT NULL DEFAULT now(),
  failures integer NOT NULL DEFAULT 0 CHECK (failures >= 0),
  error_kind text CHECK (error_kind IN ('model','configuration','consent','unsupported')),
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  report_id uuid UNIQUE,
  profile_revision uuid UNIQUE,
  profile_version integer CHECK (profile_version > 0),
  report jsonb,
  CHECK ((phase = 'paused') = (resume_phase IS NOT NULL)),
  CHECK ((report IS NULL AND report_id IS NULL AND profile_revision IS NULL AND profile_version IS NULL)
     OR (report IS NOT NULL AND report_id IS NOT NULL AND ((profile_revision IS NOT NULL AND profile_version IS NOT NULL) OR (phase='needs_evidence' AND profile_revision IS NULL AND profile_version IS NULL)))),
  CHECK ((phase IN ('review','approved','needs_evidence')) = (report IS NOT NULL))
);
--> statement-breakpoint
CREATE UNIQUE INDEX discovery_player_unfinished ON discovery_player_runs (learner_id)
 WHERE phase NOT IN ('approved','needs_evidence');
--> statement-breakpoint
CREATE INDEX discovery_player_due ON discovery_player_runs(retry_at) WHERE phase IN ('advance','finalizing');
--> statement-breakpoint
CREATE INDEX discovery_player_latest ON discovery_player_runs(learner_id,created_at DESC,id);
--> statement-breakpoint
CREATE TABLE discovery_player_servings (
  id uuid PRIMARY KEY, run_id uuid NOT NULL REFERENCES discovery_player_runs(id) ON DELETE CASCADE,
  ordinal integer NOT NULL CHECK (ordinal >= 0),
  private_issue jsonb NOT NULL,
  issued_at timestamptz NOT NULL DEFAULT now(),
  attempt_id text CHECK (length(attempt_id) BETWEEN 1 AND 100),
  response jsonb, score jsonb, submitted_at timestamptz, actor_id uuid, capability text,
  UNIQUE(run_id,ordinal), UNIQUE(run_id,attempt_id), UNIQUE(run_id,id),
  CHECK ((attempt_id IS NULL AND response IS NULL AND score IS NULL AND submitted_at IS NULL AND actor_id IS NULL AND capability IS NULL)
   OR (attempt_id IS NOT NULL AND response IS NOT NULL AND score IS NOT NULL AND submitted_at IS NOT NULL AND actor_id IS NOT NULL AND capability IS NOT NULL))
);
--> statement-breakpoint
ALTER TABLE discovery_player_runs ADD CONSTRAINT discovery_current_item_belongs_to_run
 FOREIGN KEY (id,current_item) REFERENCES discovery_player_servings(run_id,id) DEFERRABLE INITIALLY DEFERRED;
--> statement-breakpoint
-- Existing clients can finish their interrupted baseline but cannot start a
-- second old-format assessment while this child has an unfinished generated one.
CREATE FUNCTION discovery_block_overlapping_baseline() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.status IN ('in_progress','awaiting_finalization') THEN
   PERFORM pg_advisory_xact_lock(hashtext('aivo.baseline_consent_gate'),hashtext(NEW.learner_id::text));
   IF EXISTS (SELECT 1 FROM discovery_player_runs WHERE learner_id=NEW.learner_id AND phase NOT IN ('approved','needs_evidence')) THEN
     RAISE EXCEPTION 'Generated discovery already in progress' USING ERRCODE='23505';
   END IF;
 END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER discovery_no_parallel_legacy BEFORE INSERT ON adaptive_baseline_sessions
FOR EACH ROW EXECUTE FUNCTION discovery_block_overlapping_baseline();
--> statement-breakpoint
CREATE TABLE discovery_player_report_history (
  report_id uuid PRIMARY KEY,
  run_id uuid NOT NULL REFERENCES discovery_player_runs(id) ON DELETE CASCADE,
  report jsonb NOT NULL,
  reported jsonb NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE FUNCTION discovery_freeze_report() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.report_id IS NOT NULL AND (OLD.report_id IS DISTINCT FROM NEW.report_id) THEN
   INSERT INTO discovery_player_report_history(report_id,run_id,report,reported) VALUES(NEW.report_id,NEW.id,NEW.report,NEW.reported);
 ELSIF NEW.report IS DISTINCT FROM OLD.report THEN
   RAISE EXCEPTION 'Changing a discovery report requires a new reviewed revision';
 END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER discovery_snapshot_report AFTER UPDATE OF report,report_id ON discovery_player_runs
FOR EACH ROW EXECUTE FUNCTION discovery_freeze_report();
--> statement-breakpoint
CREATE TABLE discovery_player_drafts (
  run_id uuid NOT NULL, activity_id uuid NOT NULL, author_id uuid NOT NULL,
  draft jsonb NOT NULL, saved_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(run_id,activity_id,author_id),
  FOREIGN KEY(run_id,activity_id) REFERENCES discovery_player_servings(run_id,id) ON DELETE CASCADE
);
