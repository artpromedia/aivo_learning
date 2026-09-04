-- Acquisition ledger (CC-23/CC-24). Extends the model-program governance
-- domain ADDITIVELY with the durable, METADATA-ONLY record of every corpus
-- acquisition: the signed plans the downloader obeyed, every run attempt with
-- its signed receipt, the raw snapshots it landed (content identities and
-- review state — never the bytes), the objects inside them, the signed human
-- reviews of a snapshot, and the exclusion / failure ledger.
--
--   * acquisition_plans — one row per signed plan (keyed by its pinned digest).
--     Append-only: a plan is never edited; a changed plan is a new digest.
--   * acquisition_runs — one row per run ATTEMPT (run_id, attempt) with the
--     SIGNED receipt (hash-only; the content guard refuses content-shaped
--     keys). `acquisition_run_outcome_honest()` re-derives the outcome from
--     the receipt's own entries on INSERT: `completed` is accepted only when
--     every entry landed and nothing was refused / failed / cancelled;
--     `partial` needs at least one landed object — a receipt can never claim
--     more than its rows support. A completed run must be signed (or record
--     that unsigned output was explicitly allowed); a non-authoritative
--     landing zone is accepted only in recorded fixture mode; an
--     authoritative zone must report SSE-KMS encryption. Append-only.
--   * raw_snapshots — one row per (source card, version, snapshot id): the
--     content identity (`snapshot_id = raw-<sha256(bytes+terms)[:32]>`),
--     terms snapshot digests, purpose, divergence from the reviewed
--     evidence, `review_state`. FACTS are immutable in place; only
--     review_state / tombstone columns are writable. An APPROVED snapshot can
--     never be overwritten or demoted (only tombstoned or superseded by a new
--     snapshot), and it can only become approved once BOTH review kinds are
--     recorded by ≥ 2 distinct approvers (`raw_snapshots_review_guard`).
--     `raw_snapshot_tombstone(source, version, reason)` is the revocation /
--     deletion propagation hook (edition-exact).
--   * raw_objects — content-addressed object refs of a snapshot; the trigger
--     refuses an object_key that is not `raw/<source>/<version>/<sha256>` of
--     its own snapshot. Append-only.
--   * raw_snapshot_approvals — SIGNED human reviews (legal_rights /
--     educational_data) over the exact snapshot digest; a tombstoned snapshot
--     refuses approvals; distinct (snapshot, kind, approver). Append-only.
--   * acquisition_exclusions — the exclusion / failure ledger rows
--     (refused | failed | excluded | cancelled). Append-only.
CREATE OR REPLACE FUNCTION "acquisition_ledger_has_content_key"(doc jsonb) RETURNS boolean
LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE
  k text;
  v jsonb;
BEGIN
  IF doc IS NULL THEN
    RETURN false;
  END IF;
  IF jsonb_typeof(doc) = 'object' THEN
    FOR k, v IN SELECT key, value FROM jsonb_each(doc) LOOP
      IF k IN ('text', 'content', 'body', 'bodyText', 'payload', 'html', 'extract', 'passage',
               'excerpt', 'rawBytes', 'raw_bytes', 'base64', 'document', 'documentText',
               'answer', 'answers', 'answerKey', 'answer_key', 'solution', 'solutions') THEN
        RETURN true;
      END IF;
      IF acquisition_ledger_has_content_key(v) THEN
        RETURN true;
      END IF;
    END LOOP;
  ELSIF jsonb_typeof(doc) = 'array' THEN
    FOR v IN SELECT value FROM jsonb_array_elements(doc) LOOP
      IF acquisition_ledger_has_content_key(v) THEN
        RETURN true;
      END IF;
    END LOOP;
  END IF;
  RETURN false;
END;
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION "acquisition_ledger_append_only"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '% is append-only: corrections are new rows', TG_TABLE_NAME
    USING ERRCODE = 'integrity_constraint_violation';
END;
$$;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "acquisition_plans" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "plan_id" varchar(128) NOT NULL,
  "plan_digest" char(71) NOT NULL,
  "plan_version" varchar(16) NOT NULL,
  "issued_at" timestamp with time zone NOT NULL,
  "valid_until" timestamp with time zone NOT NULL,
  "issued_by" varchar(160) NOT NULL,
  "source_decision_ledger_digest" char(71) NOT NULL,
  "entries_digest" char(71) NOT NULL,
  "entry_count" integer NOT NULL,
  "budgets" jsonb NOT NULL,
  "approvals" jsonb NOT NULL,
  "signature" jsonb NOT NULL,
  "registered_by" varchar(160) NOT NULL,
  "registered_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "acquisition_plans_digest_ck" CHECK ("plan_digest" ~ '^sha256:[0-9a-f]{64}$'),
  CONSTRAINT "acquisition_plans_entries_digest_ck" CHECK ("entries_digest" ~ '^sha256:[0-9a-f]{64}$'),
  CONSTRAINT "acquisition_plans_window_ck" CHECK ("valid_until" > "issued_at"),
  CONSTRAINT "acquisition_plans_entry_count_ck" CHECK ("entry_count" > 0),
  CONSTRAINT "acquisition_plans_no_content_ck"
    CHECK (NOT acquisition_ledger_has_content_key("budgets") AND NOT acquisition_ledger_has_content_key("approvals"))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "acquisition_plans_digest_uq" ON "acquisition_plans" ("plan_digest");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "acquisition_plans_plan_id_idx" ON "acquisition_plans" ("plan_id", "issued_at");
--> statement-breakpoint
DROP TRIGGER IF EXISTS "acquisition_plans_append_only_trg" ON "acquisition_plans";
--> statement-breakpoint
CREATE TRIGGER "acquisition_plans_append_only_trg"
  BEFORE UPDATE OR DELETE ON "acquisition_plans"
  FOR EACH ROW EXECUTE FUNCTION "acquisition_ledger_append_only"();
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "acquisition_runs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "run_id" varchar(64) NOT NULL,
  "attempt" integer DEFAULT 1 NOT NULL,
  "plan_digest" char(71) NOT NULL REFERENCES "acquisition_plans"("plan_digest"),
  "receipt_digest" char(71) NOT NULL,
  "outcome" varchar(16) NOT NULL,
  "cancelled" boolean DEFAULT false NOT NULL,
  "resumed" boolean DEFAULT false NOT NULL,
  "fixture_mode" boolean DEFAULT false NOT NULL,
  "unsigned_allowed" boolean DEFAULT false NOT NULL,
  "started_at" timestamp with time zone NOT NULL,
  "finished_at" timestamp with time zone NOT NULL,
  "landing_zone" jsonb NOT NULL,
  "budgets_planned" jsonb NOT NULL,
  "budgets_consumed" jsonb NOT NULL,
  "exclusion_ledger_sha256" char(64),
  "exclusion_count" integer DEFAULT 0 NOT NULL,
  "receipt" jsonb NOT NULL,
  "signature" jsonb,
  "registered_by" varchar(160) NOT NULL,
  "registered_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "acquisition_runs_run_id_ck" CHECK ("run_id" ~ '^acqrun-[0-9a-f]{16,32}$'),
  CONSTRAINT "acquisition_runs_attempt_ck" CHECK ("attempt" >= 1),
  CONSTRAINT "acquisition_runs_receipt_digest_ck" CHECK ("receipt_digest" ~ '^sha256:[0-9a-f]{64}$'),
  CONSTRAINT "acquisition_runs_outcome_ck"
    CHECK ("outcome" IN ('completed', 'partial', 'failed', 'cancelled')),
  CONSTRAINT "acquisition_runs_cancelled_ck" CHECK (NOT "cancelled" OR "outcome" = 'cancelled'),
  -- A completed run is signed, or records that unsigned output was explicitly allowed.
  CONSTRAINT "acquisition_runs_completed_signed_ck"
    CHECK ("outcome" <> 'completed' OR "signature" IS NOT NULL OR "unsigned_allowed"),
  -- A non-authoritative landing zone (local test double) is accepted only in
  -- recorded fixture mode; an authoritative zone must be SSE-KMS encrypted.
  CONSTRAINT "acquisition_runs_landing_zone_ck"
    CHECK (
      (coalesce(("landing_zone"->>'authoritative')::boolean, false) OR "fixture_mode" OR "outcome" = 'failed')
      AND (NOT coalesce(("landing_zone"->>'authoritative')::boolean, false)
           OR "landing_zone"->>'encryptionAtRest' = 'sse-kms')
    ),
  CONSTRAINT "acquisition_runs_no_content_ck"
    CHECK (NOT acquisition_ledger_has_content_key("receipt") AND NOT acquisition_ledger_has_content_key("landing_zone"))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "acquisition_runs_attempt_uq" ON "acquisition_runs" ("run_id", "attempt");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "acquisition_runs_receipt_uq" ON "acquisition_runs" ("receipt_digest");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "acquisition_runs_plan_idx" ON "acquisition_runs" ("plan_digest", "started_at");
--> statement-breakpoint
-- The DB twin of CorpusAcquisitionReceipt.derived_outcome(): a receipt may
-- never claim more than its own entries support.
CREATE OR REPLACE FUNCTION "acquisition_run_outcome_honest"() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  v_entry jsonb;
  v_row jsonb;
  v_entries jsonb := coalesce(NEW.receipt->'entries', '[]'::jsonb);
  v_all_landed boolean := true;
  v_landed_any boolean := false;
  v_bad_exclusion boolean := false;
  v_derived text;
  v_rank_claim integer;
  v_rank_derived integer;
BEGIN
  IF jsonb_typeof(v_entries) <> 'array' THEN
    RAISE EXCEPTION 'acquisition_runs: receipt.entries must be an array'
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  IF NEW.receipt->>'outcome' IS DISTINCT FROM NEW.outcome THEN
    RAISE EXCEPTION 'acquisition_runs: outcome column (%) differs from the signed receipt (%)',
      NEW.outcome, NEW.receipt->>'outcome' USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  FOR v_entry IN SELECT value FROM jsonb_array_elements(v_entries) LOOP
    IF v_entry->>'outcome' <> 'landed' THEN
      v_all_landed := false;
    END IF;
    IF coalesce((v_entry->'counts'->>'landed')::integer, 0) > 0 THEN
      v_landed_any := true;
    END IF;
    FOR v_row IN SELECT value FROM jsonb_array_elements(coalesce(v_entry->'exclusions', '[]'::jsonb)) LOOP
      IF v_row->>'kind' IN ('refused', 'failed', 'cancelled') THEN
        v_bad_exclusion := true;
      END IF;
    END LOOP;
  END LOOP;
  IF NEW.cancelled THEN
    v_derived := 'cancelled';
  ELSIF jsonb_array_length(v_entries) = 0 THEN
    v_derived := 'failed';
  ELSIF v_all_landed AND NOT v_bad_exclusion THEN
    v_derived := 'completed';
  ELSIF v_landed_any THEN
    v_derived := 'partial';
  ELSE
    v_derived := 'failed';
  END IF;
  v_rank_claim := CASE NEW.outcome WHEN 'completed' THEN 2 WHEN 'partial' THEN 1 ELSE 0 END;
  v_rank_derived := CASE v_derived WHEN 'completed' THEN 2 WHEN 'partial' THEN 1 ELSE 0 END;
  IF v_rank_claim > v_rank_derived THEN
    RAISE EXCEPTION 'acquisition_runs: outcome % overstates the receipt rows (derived %)',
      NEW.outcome, v_derived USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  IF NEW.outcome = 'completed' AND jsonb_array_length(v_entries) = 0 THEN
    RAISE EXCEPTION 'acquisition_runs: a completed run needs entries'
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "acquisition_runs_outcome_honest_trg" ON "acquisition_runs";
--> statement-breakpoint
CREATE TRIGGER "acquisition_runs_outcome_honest_trg"
  BEFORE INSERT ON "acquisition_runs"
  FOR EACH ROW EXECUTE FUNCTION "acquisition_run_outcome_honest"();
--> statement-breakpoint
DROP TRIGGER IF EXISTS "acquisition_runs_append_only_trg" ON "acquisition_runs";
--> statement-breakpoint
CREATE TRIGGER "acquisition_runs_append_only_trg"
  BEFORE UPDATE OR DELETE ON "acquisition_runs"
  FOR EACH ROW EXECUTE FUNCTION "acquisition_ledger_append_only"();
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "raw_snapshots" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "snapshot_id" varchar(40) NOT NULL,
  "run_id" uuid REFERENCES "acquisition_runs"("id"),
  "source_card_id" varchar(64) NOT NULL,
  "source_card_version" varchar(128) NOT NULL,
  "source_card_digest" char(71) NOT NULL,
  "terms_snapshot_sha256" char(64) NOT NULL,
  "robots_snapshot_sha256" char(64),
  "purpose" varchar(32) NOT NULL,
  "authority_id" varchar(64) NOT NULL,
  "authority_version" varchar(128) NOT NULL,
  "snapshot_digest" char(71) NOT NULL,
  "acquisition_plan_digest" char(71) NOT NULL,
  "acquisition_receipt_digest" char(71),
  "object_count" integer NOT NULL,
  "total_bytes" bigint NOT NULL,
  "review_state" varchar(24) DEFAULT 'awaiting_review' NOT NULL,
  "divergence" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "supersedes_snapshot_id" varchar(40),
  "manifest" jsonb NOT NULL,
  "tombstoned_at" timestamp with time zone,
  "tombstone_reason" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "raw_snapshots_snapshot_id_ck" CHECK ("snapshot_id" ~ '^raw-[0-9a-f]{32}$'),
  CONSTRAINT "raw_snapshots_source_card_id_ck" CHECK ("source_card_id" ~ '^[a-z0-9][a-z0-9._:-]{2,63}$'),
  CONSTRAINT "raw_snapshots_terms_ck" CHECK ("terms_snapshot_sha256" ~ '^[0-9a-f]{64}$'),
  CONSTRAINT "raw_snapshots_purpose_ck"
    CHECK ("purpose" IN ('model_training', 'kt_policy_research', 'reference_retrieval', 'evaluation')),
  CONSTRAINT "raw_snapshots_review_state_ck"
    CHECK ("review_state" IN ('awaiting_review', 'approved', 'superseded', 'tombstoned')),
  CONSTRAINT "raw_snapshots_tombstone_ck"
    CHECK (("review_state" = 'tombstoned') = ("tombstoned_at" IS NOT NULL)),
  CONSTRAINT "raw_snapshots_counts_ck" CHECK ("object_count" > 0 AND "total_bytes" >= 0),
  CONSTRAINT "raw_snapshots_no_content_ck" CHECK (NOT acquisition_ledger_has_content_key("manifest"))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "raw_snapshots_identity_uq"
  ON "raw_snapshots" ("source_card_id", "source_card_version", "snapshot_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "raw_snapshots_state_idx" ON "raw_snapshots" ("review_state", "source_card_id");
--> statement-breakpoint
-- Snapshot FACTS are content identity: immutable in place. Only the review
-- state and tombstone columns move, and an approved snapshot never demotes.
CREATE OR REPLACE FUNCTION "raw_snapshots_review_guard"() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  v_kinds integer;
  v_people integer;
BEGIN
  IF NEW.snapshot_id IS DISTINCT FROM OLD.snapshot_id
     OR NEW.run_id IS DISTINCT FROM OLD.run_id
     OR NEW.source_card_id IS DISTINCT FROM OLD.source_card_id
     OR NEW.source_card_version IS DISTINCT FROM OLD.source_card_version
     OR NEW.source_card_digest IS DISTINCT FROM OLD.source_card_digest
     OR NEW.terms_snapshot_sha256 IS DISTINCT FROM OLD.terms_snapshot_sha256
     OR NEW.robots_snapshot_sha256 IS DISTINCT FROM OLD.robots_snapshot_sha256
     OR NEW.purpose IS DISTINCT FROM OLD.purpose
     OR NEW.authority_id IS DISTINCT FROM OLD.authority_id
     OR NEW.authority_version IS DISTINCT FROM OLD.authority_version
     OR NEW.snapshot_digest IS DISTINCT FROM OLD.snapshot_digest
     OR NEW.acquisition_plan_digest IS DISTINCT FROM OLD.acquisition_plan_digest
     OR NEW.acquisition_receipt_digest IS DISTINCT FROM OLD.acquisition_receipt_digest
     OR NEW.object_count IS DISTINCT FROM OLD.object_count
     OR NEW.total_bytes IS DISTINCT FROM OLD.total_bytes
     OR NEW.divergence IS DISTINCT FROM OLD.divergence
     OR NEW.supersedes_snapshot_id IS DISTINCT FROM OLD.supersedes_snapshot_id
     OR NEW.manifest IS DISTINCT FROM OLD.manifest
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'raw_snapshots facts are immutable (% %@%): changed bytes or terms are a NEW snapshot',
      OLD.snapshot_id, OLD.source_card_id, OLD.source_card_version
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  IF OLD.review_state = 'approved' AND NEW.review_state NOT IN ('approved', 'tombstoned', 'superseded') THEN
    RAISE EXCEPTION 'raw_snapshots: an approved snapshot is never overwritten or demoted (% %@%)',
      OLD.snapshot_id, OLD.source_card_id, OLD.source_card_version
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  IF OLD.review_state = 'tombstoned' AND NEW.review_state <> 'tombstoned' THEN
    RAISE EXCEPTION 'raw_snapshots: a tombstone is sticky (% %@%)',
      OLD.snapshot_id, OLD.source_card_id, OLD.source_card_version
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  IF NEW.review_state = 'approved' AND OLD.review_state <> 'approved' THEN
    SELECT count(DISTINCT a.kind), count(DISTINCT a.approver)
      INTO v_kinds, v_people
      FROM raw_snapshot_approvals a
     WHERE a.snapshot_id = OLD.id;
    IF coalesce(v_kinds, 0) < 2 OR coalesce(v_people, 0) < 2 THEN
      RAISE EXCEPTION 'raw_snapshots: approval needs legal_rights AND educational_data from two distinct approvers (kinds=%, approvers=%)',
        coalesce(v_kinds, 0), coalesce(v_people, 0) USING ERRCODE = 'integrity_constraint_violation';
    END IF;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "raw_snapshots_review_guard_trg" ON "raw_snapshots";
--> statement-breakpoint
CREATE TRIGGER "raw_snapshots_review_guard_trg"
  BEFORE UPDATE ON "raw_snapshots"
  FOR EACH ROW EXECUTE FUNCTION "raw_snapshots_review_guard"();
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "raw_objects" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "snapshot_id" uuid NOT NULL REFERENCES "raw_snapshots"("id") ON DELETE CASCADE,
  "object_ref" varchar(128) NOT NULL,
  "object_key" varchar(400) NOT NULL,
  "sha256" char(64) NOT NULL,
  "byte_size" bigint NOT NULL,
  "media_type" varchar(128) NOT NULL,
  "http_status" integer NOT NULL,
  "final_url_host" varchar(255) NOT NULL,
  "etag" varchar(512),
  "last_modified" varchar(64),
  "retrieved_at" timestamp with time zone NOT NULL,
  "connector_version" varchar(32) NOT NULL,
  "parser_version" varchar(64),
  CONSTRAINT "raw_objects_sha256_ck" CHECK ("sha256" ~ '^[0-9a-f]{64}$'),
  CONSTRAINT "raw_objects_size_ck" CHECK ("byte_size" >= 0),
  CONSTRAINT "raw_objects_status_ck" CHECK ("http_status" BETWEEN 100 AND 599)
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "raw_objects_key_uq" ON "raw_objects" ("snapshot_id", "object_key");
--> statement-breakpoint
-- An object belongs to exactly one content address under its own snapshot's
-- source edition: raw/<source_card_id>/<source_card_version>/<sha256>.
CREATE OR REPLACE FUNCTION "raw_objects_key_guard"() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  v_source text;
  v_version text;
BEGIN
  SELECT s.source_card_id, s.source_card_version INTO v_source, v_version
    FROM raw_snapshots s WHERE s.id = NEW.snapshot_id;
  IF v_source IS NULL THEN
    RAISE EXCEPTION 'raw_objects: unknown snapshot %', NEW.snapshot_id
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  IF NEW.object_key <> 'raw/' || v_source || '/' || v_version || '/' || NEW.sha256 THEN
    RAISE EXCEPTION 'raw_objects: object_key % is not the content address of its bytes under %@%',
      NEW.object_key, v_source, v_version USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "raw_objects_key_guard_trg" ON "raw_objects";
--> statement-breakpoint
CREATE TRIGGER "raw_objects_key_guard_trg"
  BEFORE INSERT ON "raw_objects"
  FOR EACH ROW EXECUTE FUNCTION "raw_objects_key_guard"();
--> statement-breakpoint
DROP TRIGGER IF EXISTS "raw_objects_append_only_trg" ON "raw_objects";
--> statement-breakpoint
CREATE TRIGGER "raw_objects_append_only_trg"
  BEFORE UPDATE OR DELETE ON "raw_objects"
  FOR EACH ROW EXECUTE FUNCTION "acquisition_ledger_append_only"();
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "raw_snapshot_approvals" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "snapshot_id" uuid NOT NULL REFERENCES "raw_snapshots"("id") ON DELETE CASCADE,
  "kind" varchar(24) NOT NULL,
  "approver" varchar(160) NOT NULL,
  "rationale" text NOT NULL,
  "snapshot_digest" char(71) NOT NULL,
  "approved_at" timestamp with time zone NOT NULL,
  "signature" jsonb NOT NULL,
  CONSTRAINT "raw_snapshot_approvals_kind_ck" CHECK ("kind" IN ('legal_rights', 'educational_data')),
  CONSTRAINT "raw_snapshot_approvals_approver_ck" CHECK ("approver" !~ '@' AND length("approver") > 0),
  CONSTRAINT "raw_snapshot_approvals_signature_ck"
    CHECK ("signature" ? 'alg' AND "signature" ? 'keyVersion' AND "signature" ? 'signature' AND "signature" ? 'payloadSha256')
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "raw_snapshot_approvals_uq"
  ON "raw_snapshot_approvals" ("snapshot_id", "kind", "approver");
--> statement-breakpoint
-- An approval names the EXACT snapshot digest it reviewed and can never land
-- on a tombstoned snapshot.
CREATE OR REPLACE FUNCTION "raw_snapshot_approvals_guard"() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  v_digest text;
  v_state text;
BEGIN
  SELECT s.snapshot_digest, s.review_state INTO v_digest, v_state
    FROM raw_snapshots s WHERE s.id = NEW.snapshot_id;
  IF v_digest IS NULL THEN
    RAISE EXCEPTION 'raw_snapshot_approvals: unknown snapshot %', NEW.snapshot_id
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  IF v_state = 'tombstoned' THEN
    RAISE EXCEPTION 'raw_snapshot_approvals: snapshot is tombstoned; nothing under it can be approved'
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  IF NEW.snapshot_digest IS DISTINCT FROM v_digest THEN
    RAISE EXCEPTION 'raw_snapshot_approvals: approval digest % does not name the snapshot digest %',
      NEW.snapshot_digest, v_digest USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "raw_snapshot_approvals_guard_trg" ON "raw_snapshot_approvals";
--> statement-breakpoint
CREATE TRIGGER "raw_snapshot_approvals_guard_trg"
  BEFORE INSERT ON "raw_snapshot_approvals"
  FOR EACH ROW EXECUTE FUNCTION "raw_snapshot_approvals_guard"();
--> statement-breakpoint
DROP TRIGGER IF EXISTS "raw_snapshot_approvals_append_only_trg" ON "raw_snapshot_approvals";
--> statement-breakpoint
CREATE TRIGGER "raw_snapshot_approvals_append_only_trg"
  BEFORE UPDATE OR DELETE ON "raw_snapshot_approvals"
  FOR EACH ROW EXECUTE FUNCTION "acquisition_ledger_append_only"();
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "acquisition_exclusions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "run_id" uuid NOT NULL REFERENCES "acquisition_runs"("id") ON DELETE CASCADE,
  "entry_id" varchar(64) NOT NULL,
  "source_card_id" varchar(64) NOT NULL,
  "source_card_version" varchar(128) NOT NULL,
  "object_ref" varchar(128),
  "kind" varchar(16) NOT NULL,
  "reason" varchar(400) NOT NULL,
  "detail" text DEFAULT '' NOT NULL,
  "excluded_at" timestamp with time zone NOT NULL,
  CONSTRAINT "acquisition_exclusions_kind_ck"
    CHECK ("kind" IN ('refused', 'failed', 'excluded', 'cancelled'))
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "acquisition_exclusions_run_idx"
  ON "acquisition_exclusions" ("run_id", "kind");
--> statement-breakpoint
DROP TRIGGER IF EXISTS "acquisition_exclusions_append_only_trg" ON "acquisition_exclusions";
--> statement-breakpoint
CREATE TRIGGER "acquisition_exclusions_append_only_trg"
  BEFORE UPDATE OR DELETE ON "acquisition_exclusions"
  FOR EACH ROW EXECUTE FUNCTION "acquisition_ledger_append_only"();
--> statement-breakpoint
-- Revocation / deletion propagation hook (edition-exact): every snapshot of
-- (source, version) becomes tombstoned; approved ones included (a tombstone
-- is the one transition an approved snapshot accepts besides superseded).
CREATE OR REPLACE FUNCTION "raw_snapshot_tombstone"(p_source_card_id text, p_source_card_version text, p_reason text)
RETURNS integer
LANGUAGE plpgsql AS $$
DECLARE
  v_count integer;
BEGIN
  UPDATE raw_snapshots
     SET review_state = 'tombstoned',
         tombstoned_at = coalesce(tombstoned_at, now()),
         tombstone_reason = coalesce(tombstone_reason, p_reason)
   WHERE source_card_id = p_source_card_id
     AND source_card_version = p_source_card_version
     AND review_state <> 'tombstoned';
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;
