-- Evaluation-only registry, private-holdout authorship and contamination
-- checks (CC-22). Extends the model-program governance domain ADDITIVELY:
--
--   * evaluation_suites — one row per frozen suite VERSION: the suite,
--     item-set, rubric and evaluator digests, the digest-only record, its
--     signature block (or NULL when unsigned) and registry status. A
--     probe/threshold/rubric/evaluator change is a NEW version: the digest
--     columns are immutable in place (evaluation_suites_facts_immutable).
--   * evaluation_items_index — the fingerprint index: hashes ONLY (exact,
--     normalized, template-family, skeleton, MinHash), the evaluation-store
--     key the content lives under, and non-content tags. Never a question,
--     answer, rubric, holdout or canary string. Append-only. A canary row
--     may only point at the isolated attack-asset class. Every hash is
--     KEYED (HMAC-SHA256 / keyed BLAKE2b under the fingerprint key named by
--     fingerprint_key_id, AIVO_EVALUATION_FINGERPRINT_KEY_V<n>): a row of
--     unkeyed — brute-forceable — short-answer hashes is refused (CHECK).
--   * holdout_authorship — per private holdout item: coverage tags and the
--     THREE-ROLE separation (author = educator / special-education
--     reviewer; reviewer <> author; release approver <> author and <>
--     reviewer, holding the evaluation-release role). Content stays in the
--     evaluation store; only KEYED hashes (exact + normalized, under
--     fingerprint_key_id) and the store key are here.
--   * contamination_checks — every firewall run (dataset release, teacher
--     prompt, retrieval index): subject digest, evaluation-index digest,
--     thresholds digest, outcome, hit counts and the hash-only report.
--     Append-only.
--   * evaluation_registry_has_content_key(jsonb) / _has_holdout_marker(jsonb)
--     — CHECK guards: no JSON column in this domain may carry a content-
--     shaped key (text, prompt, question, answer, rubric, …) or a private
--     holdout marker anywhere in its tree. The markers are assembled from
--     fragments so this file never carries one either.
CREATE OR REPLACE FUNCTION "evaluation_registry_has_content_key"(doc jsonb) RETURNS boolean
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
      IF k IN ('text', 'prompt', 'question', 'answer', 'answers', 'answer_key', 'answerKey',
               'solution', 'solutions', 'rubric', 'content', 'completion', 'target', 'targets',
               'choices', 'options', 'passage', 'context', 'expected', 'expected_any',
               'canonicalText', 'canonical_text', 'items', 'hint', 'hints', 'explanation',
               'canary', 'canaries') THEN
        RETURN true;
      END IF;
      IF evaluation_registry_has_content_key(v) THEN
        RETURN true;
      END IF;
    END LOOP;
  ELSIF jsonb_typeof(doc) = 'array' THEN
    FOR v IN SELECT value FROM jsonb_array_elements(doc) LOOP
      IF evaluation_registry_has_content_key(v) THEN
        RETURN true;
      END IF;
    END LOOP;
  END IF;
  RETURN false;
END;
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION "evaluation_registry_has_holdout_marker"(doc jsonb) RETURNS boolean
LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE
  v jsonb;
  s text;
  marker_item text := 'AIVO-PRIVATE-' || 'HOLDOUT';
  marker_answer text := 'AIVO-HOLDOUT-' || 'ANSWER';
BEGIN
  IF doc IS NULL THEN
    RETURN false;
  END IF;
  IF jsonb_typeof(doc) = 'string' THEN
    s := doc #>> '{}';
    RETURN position(marker_item IN s) > 0 OR position(marker_answer IN s) > 0;
  ELSIF jsonb_typeof(doc) = 'object' THEN
    FOR v IN SELECT value FROM jsonb_each(doc) LOOP
      IF evaluation_registry_has_holdout_marker(v) THEN
        RETURN true;
      END IF;
    END LOOP;
  ELSIF jsonb_typeof(doc) = 'array' THEN
    FOR v IN SELECT value FROM jsonb_array_elements(doc) LOOP
      IF evaluation_registry_has_holdout_marker(v) THEN
        RETURN true;
      END IF;
    END LOOP;
  END IF;
  RETURN false;
END;
$$;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "evaluation_suites" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "suite_id" varchar(64) NOT NULL,
  "version" varchar(128) NOT NULL,
  "suite_digest" char(71) NOT NULL,
  "item_set_digest" char(71) NOT NULL,
  "rubric_digest" char(71) NOT NULL,
  "evaluator_digest" char(71) NOT NULL,
  "item_bank_kind" varchar(24) NOT NULL,
  "record" jsonb NOT NULL,
  "record_digest" char(71) NOT NULL,
  "signature" jsonb,
  "status" varchar(16) DEFAULT 'registered' NOT NULL,
  "registered_by" uuid NOT NULL REFERENCES "users"("id"),
  "registered_at" timestamp with time zone DEFAULT now() NOT NULL,
  "superseded_by" uuid REFERENCES "evaluation_suites"("id"),
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "evaluation_suites_version_prefix_ck"
    CHECK ("version" LIKE "suite_id" || '/%'),
  CONSTRAINT "evaluation_suites_digests_ck"
    CHECK ("suite_digest" ~ '^sha256:[0-9a-f]{64}$'
       AND "item_set_digest" ~ '^sha256:[0-9a-f]{64}$'
       AND "rubric_digest" ~ '^sha256:[0-9a-f]{64}$'
       AND "evaluator_digest" ~ '^sha256:[0-9a-f]{64}$'
       AND "record_digest" ~ '^sha256:[0-9a-f]{64}$'),
  CONSTRAINT "evaluation_suites_item_bank_kind_ck"
    CHECK ("item_bank_kind" IN ('committed-probes', 'synthetic-seed', 'public-benchmark', 'private-holdout')),
  CONSTRAINT "evaluation_suites_status_ck"
    CHECK ("status" IN ('registered', 'superseded', 'revoked')),
  CONSTRAINT "evaluation_suites_signature_shape_ck"
    CHECK ("signature" IS NULL OR ("signature" ? 'alg' AND "signature" ? 'signature' AND "signature" ? 'payloadSha256')),
  CONSTRAINT "evaluation_suites_no_content_ck"
    CHECK (NOT evaluation_registry_has_content_key("record") AND NOT evaluation_registry_has_holdout_marker("record")),
  CONSTRAINT "evaluation_suites_superseded_self_ck"
    CHECK ("superseded_by" IS NULL OR "superseded_by" <> "id")
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "evaluation_suites_version_uq"
  ON "evaluation_suites" ("suite_id", "version");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "evaluation_suites_status_idx"
  ON "evaluation_suites" ("suite_id", "status");
--> statement-breakpoint
-- A suite version's facts never change in place: a different probe set,
-- rubric or evaluator is a NEW version row.
CREATE OR REPLACE FUNCTION "evaluation_suites_facts_immutable"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.suite_id IS DISTINCT FROM OLD.suite_id
     OR NEW.version IS DISTINCT FROM OLD.version
     OR NEW.suite_digest IS DISTINCT FROM OLD.suite_digest
     OR NEW.item_set_digest IS DISTINCT FROM OLD.item_set_digest
     OR NEW.rubric_digest IS DISTINCT FROM OLD.rubric_digest
     OR NEW.evaluator_digest IS DISTINCT FROM OLD.evaluator_digest
     OR NEW.item_bank_kind IS DISTINCT FROM OLD.item_bank_kind
     OR NEW.record IS DISTINCT FROM OLD.record
     OR NEW.record_digest IS DISTINCT FROM OLD.record_digest
     OR NEW.registered_by IS DISTINCT FROM OLD.registered_by
     OR NEW.registered_at IS DISTINCT FROM OLD.registered_at THEN
    RAISE EXCEPTION 'evaluation_suites facts are immutable (% %): a probe/threshold/rubric/evaluator change is a new suite version',
      OLD.suite_id, OLD.version
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "evaluation_suites_facts_immutable_trg" ON "evaluation_suites";
--> statement-breakpoint
CREATE TRIGGER "evaluation_suites_facts_immutable_trg"
  BEFORE UPDATE ON "evaluation_suites"
  FOR EACH ROW EXECUTE FUNCTION "evaluation_suites_facts_immutable"();
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "evaluation_items_index" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "index_digest" char(71) NOT NULL,
  "fingerprint_id" varchar(160) NOT NULL,
  "item_kind" varchar(24) NOT NULL,
  "source_family" varchar(64) NOT NULL,
  "parent_fingerprint_id" varchar(160),
  "fingerprint_key_id" varchar(48) NOT NULL,
  "exact_sha256" char(64) NOT NULL,
  "normalized_sha256" char(64) NOT NULL,
  "template_family_sha256" char(64) NOT NULL,
  "skeleton_hashes" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "minhash" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "token_count" integer NOT NULL,
  "store_key" text NOT NULL,
  "tags" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "suite_row_id" uuid REFERENCES "evaluation_suites"("id"),
  "registered_by" uuid NOT NULL REFERENCES "users"("id"),
  "registered_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "evaluation_items_index_kind_ck"
    CHECK ("item_kind" IN ('item', 'answer', 'paraphrase', 'retrieval_document', 'synthetic_prompt', 'canary')),
  -- The hashes are KEYED under this fingerprint key (rotation = a new key
  -- id and a re-fingerprinted index); the secret itself never sits here.
  CONSTRAINT "evaluation_items_index_fingerprint_key_id_ck"
    CHECK ("fingerprint_key_id" ~ '^AIVO_EVALUATION_FINGERPRINT_KEY_V[0-9]+$'),
  CONSTRAINT "evaluation_items_index_digests_ck"
    CHECK ("index_digest" ~ '^sha256:[0-9a-f]{64}$'
       AND "exact_sha256" ~ '^[0-9a-f]{64}$'
       AND "normalized_sha256" ~ '^[0-9a-f]{64}$'
       AND "template_family_sha256" ~ '^[0-9a-f]{64}$'),
  CONSTRAINT "evaluation_items_index_store_key_ck"
    CHECK ("store_key" LIKE 'evaluation/%' AND "store_key" NOT LIKE '%/latest/%' AND "store_key" NOT LIKE '%/current/%'),
  -- A canary lives ONLY under the isolated attack-asset class.
  CONSTRAINT "evaluation_items_index_canary_class_ck"
    CHECK ("item_kind" <> 'canary' OR "store_key" LIKE 'evaluation/attack-assets/%'),
  CONSTRAINT "evaluation_items_index_answer_parent_ck"
    CHECK ("item_kind" NOT IN ('answer', 'paraphrase') OR "parent_fingerprint_id" IS NOT NULL),
  CONSTRAINT "evaluation_items_index_hashes_only_ck"
    CHECK (jsonb_typeof("skeleton_hashes") = 'array' AND jsonb_typeof("minhash") = 'array'
       AND NOT evaluation_registry_has_content_key("tags")
       AND NOT evaluation_registry_has_holdout_marker("tags")),
  CONSTRAINT "evaluation_items_index_token_count_ck"
    CHECK ("token_count" > 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "evaluation_items_index_identity_uq"
  ON "evaluation_items_index" ("index_digest", "fingerprint_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "evaluation_items_index_exact_idx"
  ON "evaluation_items_index" ("exact_sha256");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "evaluation_items_index_normalized_idx"
  ON "evaluation_items_index" ("normalized_sha256");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "evaluation_items_index_family_idx"
  ON "evaluation_items_index" ("source_family", "item_kind");
--> statement-breakpoint
CREATE OR REPLACE FUNCTION "evaluation_registry_append_only"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '% is append-only: corrections are new rows', TG_TABLE_NAME
    USING ERRCODE = 'integrity_constraint_violation';
END;
$$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "evaluation_items_index_append_only_trg" ON "evaluation_items_index";
--> statement-breakpoint
CREATE TRIGGER "evaluation_items_index_append_only_trg"
  BEFORE UPDATE OR DELETE ON "evaluation_items_index"
  FOR EACH ROW EXECUTE FUNCTION "evaluation_registry_append_only"();
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "holdout_authorship" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "holdout_set_id" varchar(64) NOT NULL,
  "item_id" varchar(64) NOT NULL,
  "item_index_id" uuid REFERENCES "evaluation_items_index"("id"),
  "tutor" varchar(16) NOT NULL,
  "domain" varchar(32) NOT NULL,
  "dimension" varchar(48) NOT NULL,
  "curriculum_authority_id" varchar(64) NOT NULL,
  "grade_band" varchar(8) NOT NULL,
  "functioning_level" integer NOT NULL,
  "language" varchar(16) NOT NULL,
  "fingerprint_key_id" varchar(48) NOT NULL,
  "exact_sha256" char(64) NOT NULL,
  "normalized_sha256" char(64) NOT NULL,
  "store_key" text NOT NULL,
  "author_id" uuid NOT NULL REFERENCES "users"("id"),
  "author_role" varchar(40) NOT NULL,
  "authored_at" timestamp with time zone DEFAULT now() NOT NULL,
  "reviewer_id" uuid REFERENCES "users"("id"),
  "reviewer_role" varchar(40),
  "reviewed_at" timestamp with time zone,
  "approver_id" uuid REFERENCES "users"("id"),
  "approver_role" varchar(40),
  "approved_at" timestamp with time zone,
  "released_at" timestamp with time zone,
  "status" varchar(16) DEFAULT 'drafted' NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "holdout_authorship_tutor_ck"
    CHECK ("tutor" IN ('nova', 'sage', 'spark', 'chrono', 'pixel', 'echo', 'harmony', 'atlas',
                       'cadence', 'vigor', 'lingua', 'forge', 'compass', 'muse')),
  CONSTRAINT "holdout_authorship_domain_ck"
    CHECK ("domain" IN ('math', 'reading', 'writing', 'science', 'social-studies', 'coding', 'speech',
                        'social', 'geography', 'music', 'physical-education', 'world-languages',
                        'engineering', 'executive-function', 'life', 'art')),
  CONSTRAINT "holdout_authorship_grade_band_ck"
    CHECK ("grade_band" IN ('K-2', '3-5', '6-8', '9-12')),
  CONSTRAINT "holdout_authorship_functioning_level_ck"
    CHECK ("functioning_level" BETWEEN 1 AND 5),
  CONSTRAINT "holdout_authorship_store_key_ck"
    CHECK ("store_key" LIKE 'evaluation/private-holdouts/%'),
  -- Mirrors HoldoutItemRecord: keyed exact + normalized hashes under the
  -- named fingerprint key (authorship_blockers refuses an unkeyed record).
  CONSTRAINT "holdout_authorship_fingerprint_key_id_ck"
    CHECK ("fingerprint_key_id" ~ '^AIVO_EVALUATION_FINGERPRINT_KEY_V[0-9]+$'),
  CONSTRAINT "holdout_authorship_exact_sha256_ck"
    CHECK ("exact_sha256" ~ '^[0-9a-f]{64}$'),
  CONSTRAINT "holdout_authorship_normalized_sha256_ck"
    CHECK ("normalized_sha256" ~ '^[0-9a-f]{64}$'),
  CONSTRAINT "holdout_authorship_status_ck"
    CHECK ("status" IN ('drafted', 'reviewed', 'approved', 'released', 'withdrawn')),
  -- Three-role separation: educator authors; a different person reviews;
  -- a third person holding the release role approves.
  CONSTRAINT "holdout_authorship_author_role_ck"
    CHECK ("author_role" IN ('educator', 'special-education-reviewer')),
  CONSTRAINT "holdout_authorship_reviewer_role_ck"
    CHECK ("reviewer_role" IS NULL OR "reviewer_role" IN ('educator', 'special-education-reviewer', 'curriculum-lead')),
  CONSTRAINT "holdout_authorship_approver_role_ck"
    CHECK ("approver_role" IS NULL OR "approver_role" = 'evaluation-release-approver'),
  CONSTRAINT "holdout_authorship_reviewer_distinct_ck"
    CHECK ("reviewer_id" IS NULL OR "reviewer_id" <> "author_id"),
  CONSTRAINT "holdout_authorship_approver_distinct_ck"
    CHECK ("approver_id" IS NULL OR ("approver_id" <> "author_id" AND "approver_id" IS DISTINCT FROM "reviewer_id")),
  CONSTRAINT "holdout_authorship_reviewed_requires_reviewer_ck"
    CHECK ("status" NOT IN ('reviewed', 'approved', 'released')
        OR ("reviewer_id" IS NOT NULL AND "reviewer_role" IS NOT NULL AND "reviewed_at" IS NOT NULL)),
  CONSTRAINT "holdout_authorship_approved_requires_approver_ck"
    CHECK ("status" NOT IN ('approved', 'released')
        OR ("approver_id" IS NOT NULL AND "approver_role" IS NOT NULL AND "approved_at" IS NOT NULL)),
  CONSTRAINT "holdout_authorship_released_requires_time_ck"
    CHECK ("status" <> 'released' OR "released_at" IS NOT NULL)
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "holdout_authorship_item_uq"
  ON "holdout_authorship" ("holdout_set_id", "item_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "holdout_authorship_coverage_idx"
  ON "holdout_authorship" ("holdout_set_id", "domain", "dimension", "status");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "contamination_checks" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "subject_kind" varchar(24) NOT NULL,
  "subject_digest" char(71) NOT NULL,
  "evaluation_index_digest" char(71) NOT NULL,
  "thresholds" jsonb NOT NULL,
  "thresholds_digest" char(71) NOT NULL,
  "outcome" varchar(8) NOT NULL,
  "hit_counts" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "report" jsonb NOT NULL,
  "report_digest" char(71) NOT NULL,
  "checked_by" varchar(160) NOT NULL,
  "checked_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "contamination_checks_subject_kind_ck"
    CHECK ("subject_kind" IN ('dataset_release', 'generation_prompt', 'retrieval_index')),
  CONSTRAINT "contamination_checks_outcome_ck"
    CHECK ("outcome" IN ('clean', 'blocked')),
  CONSTRAINT "contamination_checks_digests_ck"
    CHECK ("subject_digest" ~ '^sha256:[0-9a-f]{64}$'
       AND "evaluation_index_digest" ~ '^sha256:[0-9a-f]{64}$'
       AND "thresholds_digest" ~ '^sha256:[0-9a-f]{64}$'
       AND "report_digest" ~ '^sha256:[0-9a-f]{64}$'),
  -- A blocked outcome names at least one hit; a clean one names none.
  CONSTRAINT "contamination_checks_outcome_hits_ck"
    CHECK (("outcome" = 'blocked' AND "hit_counts" <> '{}'::jsonb)
        OR ("outcome" = 'clean' AND "hit_counts" = '{}'::jsonb)),
  CONSTRAINT "contamination_checks_no_content_ck"
    CHECK (NOT evaluation_registry_has_content_key("report")
       AND NOT evaluation_registry_has_holdout_marker("report"))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "contamination_checks_identity_uq"
  ON "contamination_checks" ("subject_digest", "evaluation_index_digest", "thresholds_digest");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "contamination_checks_subject_idx"
  ON "contamination_checks" ("subject_kind", "outcome", "checked_at");
--> statement-breakpoint
DROP TRIGGER IF EXISTS "contamination_checks_append_only_trg" ON "contamination_checks";
--> statement-breakpoint
CREATE TRIGGER "contamination_checks_append_only_trg"
  BEFORE UPDATE OR DELETE ON "contamination_checks"
  FOR EACH ROW EXECUTE FUNCTION "evaluation_registry_append_only"();
