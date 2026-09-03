-- CC-26 — reviewed curriculum crosswalks (append-only, content-addressed).
--
-- One row = one immutable crosswalk RECORD: how one standard of one
-- authority edition relates to one standard of another edition, and who
-- said so. The domain (curriculum-svc `crosswalks.py`) is the producer;
-- this table stores the wire-shaped record verbatim in `record` next to
-- the columns the database can enforce invariants on.
--
-- Truth rules (docs/curriculum-global-sync/CROSSWALKS.md):
--   * a CANDIDATE (similarity output) is `status = 'candidate'`,
--     `relation = 'needs_review'`, a `candidate_*` band, no reviewer and
--     never learner-facing — the CHECKs below refuse any other combination,
--     so a score can never be stored as an equivalence;
--   * a learner-facing mapping (`learner_facing_eligible = true`) is
--     `reviewed_approved` with an equivalent / broader / narrower relation,
--     a reviewer whose role is `curriculum_expert`, a reviewer who is NOT
--     the candidate generator, and a band that is not `reviewed_disputed`;
--   * every change is a NEW row naming its predecessor
--     (`supersedes_crosswalk_id`, at most one successor per record); a
--     successor continues ITS OWN chain — the predecessor's `lineage_id`
--     and `record_version + 1` (row trigger `curriculum_crosswalks_chain_link`,
--     since a CHECK cannot read another row); the statement trigger
--     refuses UPDATE / DELETE / TRUNCATE;
--   * `crosswalk_id` IS the content address (`'cw-' || first 32 hex of the
--     record digest`) — a row cannot be stored under a foreign id;
--   * rights are separate: `record` may carry source-card decision
--     REFERENCES and the fixed `rights.independence` marker, and may NOT
--     carry any training flag. Mapping never widens a source card.
--   * both editions are FKs into the CC-12 graph tables (exact version
--     evidence); a superseded edition makes its mappings
--     `stale_needs_review` through the domain's impact analysis.
--
-- Additive: depends on migration 0251 (curriculum_authorities /
-- curriculum_authority_versions); touches no existing table. Every
-- statement is guarded so the migration is idempotent.

CREATE TABLE IF NOT EXISTS "curriculum_crosswalks" (
  "crosswalk_id"                 varchar(64)  PRIMARY KEY,
  "lineage_id"                   varchar(64)  NOT NULL,
  "record_version"               integer      NOT NULL,
  "source_authority_id"          varchar(64)  NOT NULL
    REFERENCES "curriculum_authorities"("authority_id") ON DELETE RESTRICT,
  "source_authority_version_id"  varchar(128) NOT NULL
    REFERENCES "curriculum_authority_versions"("version_id") ON DELETE RESTRICT,
  "source_standard_id"           varchar(256) NOT NULL,
  "target_authority_id"          varchar(64)  NOT NULL
    REFERENCES "curriculum_authorities"("authority_id") ON DELETE RESTRICT,
  "target_authority_version_id"  varchar(128) NOT NULL
    REFERENCES "curriculum_authority_versions"("version_id") ON DELETE RESTRICT,
  "target_standard_id"           varchar(256) NOT NULL,
  "relation"                     varchar(24)  NOT NULL,
  "status"                       varchar(32)  NOT NULL,
  "confidence_band"              varchar(32)  NOT NULL,
  "algorithm_version"            varchar(64)  NOT NULL,
  -- Embedding model, when an APPROVED one contributed; NULL otherwise.
  "model_version"                varchar(128),
  "generated_by"                 varchar(128) NOT NULL,
  "generated_at"                 timestamp with time zone NOT NULL,
  -- The last decisive (approve / reject) reviewer; NULL on candidates.
  "reviewer"                     varchar(128),
  "reviewer_role"                varchar(64),
  "reviewed_at"                  timestamp with time zone,
  "supersedes_crosswalk_id"      varchar(64)
    REFERENCES "curriculum_crosswalks"("crosswalk_id") ON DELETE RESTRICT,
  "stale_reason"                 jsonb,
  "learner_facing_eligible"      boolean      NOT NULL DEFAULT false,
  -- The full wire-shaped record (CurriculumCrosswalkRecord contract).
  "record"                       jsonb        NOT NULL,
  "record_digest"                varchar(80)  NOT NULL,
  "created_at"                   timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "curriculum_crosswalks_relation_check" CHECK (
    "relation" IN ('equivalent', 'broader', 'narrower', 'overlaps', 'prerequisite',
                   'progression', 'no_match', 'needs_review')
  ),
  CONSTRAINT "curriculum_crosswalks_status_check" CHECK (
    "status" IN ('candidate', 'reviewed_approved', 'reviewed_rejected', 'stale_needs_review')
  ),
  CONSTRAINT "curriculum_crosswalks_band_check" CHECK (
    "confidence_band" IN ('candidate_strong', 'candidate_moderate', 'candidate_weak',
                          'reviewed_confirmed', 'reviewed_qualified', 'reviewed_disputed',
                          'reviewed_rejected')
  ),
  CONSTRAINT "curriculum_crosswalks_record_version_check" CHECK ("record_version" >= 1),
  -- A chain link is a chain link: version 1 has no predecessor, later ones must.
  CONSTRAINT "curriculum_crosswalks_chain_check" CHECK (
    ("record_version" = 1) = ("supersedes_crosswalk_id" IS NULL)
  ),
  -- A crosswalk relates two DIFFERENT editions.
  CONSTRAINT "curriculum_crosswalks_distinct_editions_check" CHECK (
    "source_authority_version_id" <> "target_authority_version_id"
  ),
  -- Similarity output is visibly a candidate and nothing more.
  CONSTRAINT "curriculum_crosswalks_candidate_check" CHECK (
    "status" <> 'candidate' OR (
      "relation" = 'needs_review'
      AND "confidence_band" IN ('candidate_strong', 'candidate_moderate', 'candidate_weak')
      AND "reviewer" IS NULL AND "reviewer_role" IS NULL AND "reviewed_at" IS NULL
      AND "learner_facing_eligible" = false
      AND "stale_reason" IS NULL
    )
  ),
  -- A reviewed record names its human reviewer and carries a reviewed band.
  CONSTRAINT "curriculum_crosswalks_reviewed_check" CHECK (
    "status" NOT IN ('reviewed_approved', 'reviewed_rejected') OR (
      "reviewer" IS NOT NULL AND "reviewer_role" IS NOT NULL AND "reviewed_at" IS NOT NULL
      AND "confidence_band" IN ('reviewed_confirmed', 'reviewed_qualified',
                                'reviewed_disputed', 'reviewed_rejected')
      AND "stale_reason" IS NULL
    )
  ),
  CONSTRAINT "curriculum_crosswalks_approved_relation_check" CHECK (
    "status" <> 'reviewed_approved' OR (
      "relation" IN ('equivalent', 'broader', 'narrower', 'overlaps', 'prerequisite', 'progression')
      AND "confidence_band" <> 'reviewed_rejected'
    )
  ),
  CONSTRAINT "curriculum_crosswalks_rejected_check" CHECK (
    "status" <> 'reviewed_rejected' OR (
      "relation" = 'no_match' AND "confidence_band" = 'reviewed_rejected'
    )
  ),
  -- Learner-facing planning may only read reviewed, undisputed, learner-facing relations.
  CONSTRAINT "curriculum_crosswalks_learner_facing_check" CHECK (
    "learner_facing_eligible" = false OR (
      "status" = 'reviewed_approved'
      AND "relation" IN ('equivalent', 'broader', 'narrower')
      AND "confidence_band" IN ('reviewed_confirmed', 'reviewed_qualified')
    )
  ),
  -- Stale rows name why, name what they supersede, and are never learner-facing.
  CONSTRAINT "curriculum_crosswalks_stale_check" CHECK (
    "status" <> 'stale_needs_review' OR (
      "stale_reason" IS NOT NULL
      AND "supersedes_crosswalk_id" IS NOT NULL
      AND "learner_facing_eligible" = false
    )
  ),
  -- Identity separation: the candidate generator never reviews its own candidate.
  CONSTRAINT "curriculum_crosswalks_reviewer_not_generator_check" CHECK (
    "reviewer" IS NULL OR "reviewer" <> "generated_by"
  ),
  -- Only a curriculum expert may be the decisive reviewer.
  CONSTRAINT "curriculum_crosswalks_reviewer_role_check" CHECK (
    "reviewer_role" IS NULL OR "reviewer_role" = 'curriculum_expert'
  ),
  -- Rights separation: no training flag of any name; the independence marker is fixed.
  CONSTRAINT "curriculum_crosswalks_no_training_flag_check" CHECK (
    NOT ("record" ? 'trainingEligible')
    AND NOT ("record" ? 'trainingUseAllowed')
    AND NOT ("record" ? 'modelTrainingUseAllowed')
    AND NOT ("record" ? 'modelTraining')
    AND NOT (("record" -> 'rights') ? 'trainingEligible')
    AND NOT (("record" -> 'rights') ? 'modelTraining')
    AND NOT (("record" -> 'rights') ? 'modelTrainingUseAllowed')
    AND ("record" #>> '{rights,independence}') = 'crosswalk_permission_is_not_a_training_right'
  ),
  -- The id is the content address of the digest the service computed.
  CONSTRAINT "curriculum_crosswalks_content_address_check" CHECK (
    "record_digest" ~ '^sha256:[0-9a-f]{64}$'
    AND "crosswalk_id" = 'cw-' || substr("record_digest", 8, 32)
    AND ("record" ->> 'crosswalkId') = "crosswalk_id"
    AND ("record" ->> 'recordDigest') = "record_digest"
    AND ("record" ->> 'status') = "status"
    AND ("record" ->> 'relation') = "relation"
    AND ("record" ->> 'confidenceBand') = "confidence_band"
  )
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "curriculum_crosswalks_lineage_idx"
  ON "curriculum_crosswalks" ("lineage_id", "record_version");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "curriculum_crosswalks_source_idx"
  ON "curriculum_crosswalks" ("source_authority_version_id", "source_standard_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "curriculum_crosswalks_target_idx"
  ON "curriculum_crosswalks" ("target_authority_version_id", "target_standard_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "curriculum_crosswalks_status_idx"
  ON "curriculum_crosswalks" ("status", "learner_facing_eligible");
--> statement-breakpoint
-- A record is superseded by at most ONE successor.
CREATE UNIQUE INDEX IF NOT EXISTS "curriculum_crosswalks_supersedes_uq"
  ON "curriculum_crosswalks" ("supersedes_crosswalk_id")
  WHERE "supersedes_crosswalk_id" IS NOT NULL;
--> statement-breakpoint
-- A crosswalk record is a historical fact: a review, an abstention or a
-- stale mark is a NEW row naming its predecessor. UPDATE / DELETE /
-- TRUNCATE are refused at the database layer.
CREATE OR REPLACE FUNCTION curriculum_crosswalks_no_mutate() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'curriculum_crosswalks is append-only — % blocked (changes are new records that supersede the old one)', TG_OP
    USING ERRCODE = 'insufficient_privilege';
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "curriculum_crosswalks_no_mutate" ON "curriculum_crosswalks";
--> statement-breakpoint
CREATE TRIGGER "curriculum_crosswalks_no_mutate"
  BEFORE UPDATE OR DELETE OR TRUNCATE ON "curriculum_crosswalks"
  FOR EACH STATEMENT EXECUTE FUNCTION curriculum_crosswalks_no_mutate();
--> statement-breakpoint
-- A successor continues ITS OWN chain: the same lineage (source / target
-- pair) as its predecessor and the next record version. A CHECK cannot
-- read another row, so this is a BEFORE INSERT row trigger. It raises with
-- an integrity-constraint SQLSTATE (class 23) and its own constraint name,
-- so curriculum-svc maps it to the same 409 conflict as the partial unique
-- index and the FKs. An unknown predecessor is left to the FK.
CREATE OR REPLACE FUNCTION curriculum_crosswalks_chain_link() RETURNS trigger AS $$
DECLARE
  pred RECORD;
BEGIN
  IF NEW."supersedes_crosswalk_id" IS NULL THEN
    RETURN NEW;
  END IF;
  SELECT "lineage_id", "record_version" INTO pred
    FROM "curriculum_crosswalks"
    WHERE "crosswalk_id" = NEW."supersedes_crosswalk_id";
  IF NOT FOUND THEN
    RETURN NEW;
  END IF;
  IF pred."lineage_id" <> NEW."lineage_id" THEN
    RAISE EXCEPTION 'curriculum_crosswalks_chain_link: % (lineage %) cannot supersede % (lineage %) — a successor continues its own chain',
      NEW."crosswalk_id", NEW."lineage_id", NEW."supersedes_crosswalk_id", pred."lineage_id"
      USING ERRCODE = 'integrity_constraint_violation',
            CONSTRAINT = 'curriculum_crosswalks_chain_link';
  END IF;
  IF NEW."record_version" <> pred."record_version" + 1 THEN
    RAISE EXCEPTION 'curriculum_crosswalks_chain_link: % (recordVersion %) does not continue % (recordVersion %)',
      NEW."crosswalk_id", NEW."record_version", NEW."supersedes_crosswalk_id", pred."record_version"
      USING ERRCODE = 'integrity_constraint_violation',
            CONSTRAINT = 'curriculum_crosswalks_chain_link';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "curriculum_crosswalks_chain_link" ON "curriculum_crosswalks";
--> statement-breakpoint
CREATE TRIGGER "curriculum_crosswalks_chain_link"
  BEFORE INSERT ON "curriculum_crosswalks"
  FOR EACH ROW EXECUTE FUNCTION curriculum_crosswalks_chain_link();
