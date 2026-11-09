-- Dataset release families (CC-28). Extends the model-program governance
-- domain ADDITIVELY with the CANONICAL registry of versioned dataset
-- releases — METADATA ONLY. Records, shards and indexes live in the
-- authoritative object store under the family's prefix behind the family's
-- principal; this schema holds refs, digests, descriptors, gate summaries,
-- signed receipts, signed two-person approvals, status and consumers.
--
--   * dataset_releases — one row per (family, dataset, version). The family
--     is a CLOSED vocabulary; the manifest kind and the storage prefix are
--     CHECKed against the family through dataset_release_manifest_kind() /
--     dataset_release_key_prefix(), so a reference-graph release can never be
--     recorded under a training prefix (or vice versa) and the API/reader can
--     never confuse them. Facts (family, digests, prefix, seed digest) are
--     immutable in place (trigger); status moves along a closed vocabulary
--     and a status gate (trigger) lets a release into service only from
--     released / superseded / rolled_back, only when approved by two people,
--     and never while it carries a revoked source or deleted records.
--     `previous_release_id` — the only rollback target a row can ever have —
--     is gated (trigger) to a release of the SAME family and dataset, so a
--     rollback never crosses families. `release_manifest.clockSource` is
--     a closed vocabulary (wall-clock | override) repeated by the receipt.
--     `receipt` is the SIGNED release receipt (hash-only) and
--     `release_manifest` the manifest it signs (metadata only): every fact
--     column is CHECKed against them (receipt-binding / manifest-binding),
--     so the registry never holds a digest, count, prefix, gate summary or
--     artifact ref the signed receipt does not vouch for. The content guard
--     refuses any content-shaped key in any of them.
--   * dataset_release_shards — content-addressed shard refs; append-only;
--     every storage_key must lie under the release's family prefix AND be a
--     shard the release's signed receipt binds (trigger); at commit the rows
--     are exactly the receipt's shards (deferred constraint trigger).
--   * dataset_release_indexes — record / search / vector / graph index
--     DESCRIPTORS (built | not_built with its reason); no content; each one
--     bound by the receipt (trigger + the deferred completeness check).
--   * dataset_release_approvals — legal_rights + educational_data, each a
--     SIGNED block over the exact release-manifest and reports digests the
--     approver saw; distinct approvers; never the seeder (trigger); append-only.
--   * dataset_release_source_refs — the source cards (id, version, digest,
--     classification) each release rests on; revocation propagation joins here.
--   * dataset_release_consumers — campaigns / retrieval indexes / evaluation
--     runs bound to a release; flagged on revocation or deletion, and the
--     0250 `training_campaigns.contains_revoked_source` flag is raised for a
--     bound campaign.
--   * dataset_release_events — append-only audit log.
CREATE OR REPLACE FUNCTION "dataset_release_manifest_kind"(p_family text) RETURNS text
LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE p_family
    WHEN 'curriculum_reference_graph'   THEN 'aivo.release.curriculum-reference-graph/1'
    WHEN 'aivo_educore_sft'             THEN 'aivo.release.aivo-educore-sft/1'
    WHEN 'aivo_embed_pairs'             THEN 'aivo.release.aivo-embed-pairs/1'
    WHEN 'aivo_kt_event_sequences'      THEN 'aivo.release.aivo-kt-event-sequences/1'
    WHEN 'aivo_policy_logged_decisions' THEN 'aivo.release.aivo-policy-logged-decisions/1'
    WHEN 'evaluation_only_suites'       THEN 'aivo.release.evaluation-only-suite/1'
    ELSE NULL END;
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION "dataset_release_key_prefix"(p_family text) RETURNS text
LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE p_family
    WHEN 'curriculum_reference_graph'   THEN 'retrieval-index/reference-graph/'
    WHEN 'aivo_educore_sft'             THEN 'released-shards/aivo-educore-sft/'
    WHEN 'aivo_embed_pairs'             THEN 'released-shards/aivo-embed-pairs/'
    WHEN 'aivo_kt_event_sequences'      THEN 'interaction-research/kt-event-sequences/'
    WHEN 'aivo_policy_logged_decisions' THEN 'interaction-research/policy-logged-decisions/'
    WHEN 'evaluation_only_suites'       THEN 'evaluation/released-suites/'
    ELSE NULL END;
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION "dataset_release_principal"(p_family text) RETURNS text
LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE p_family
    WHEN 'curriculum_reference_graph'   THEN 'aivo-retrieval-index-rw'
    WHEN 'aivo_educore_sft'             THEN 'aivo-model-training-rw'
    WHEN 'aivo_embed_pairs'             THEN 'aivo-model-training-rw'
    WHEN 'aivo_kt_event_sequences'      THEN 'aivo-interaction-research-rw'
    WHEN 'aivo_policy_logged_decisions' THEN 'aivo-interaction-research-rw'
    WHEN 'evaluation_only_suites'       THEN 'aivo-evaluation-registry-rw'
    ELSE NULL END;
$$;
--> statement-breakpoint
-- Content guard: no JSON column in this domain may carry record text.
CREATE OR REPLACE FUNCTION "dataset_release_has_content_key"(doc jsonb) RETURNS boolean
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
      IF k IN ('records', 'content', 'text', 'prompt', 'response', 'item', 'answer', 'answers',
               'anchor', 'positive', 'objectiveText', 'passage', 'completion', 'rubric',
               'events', 'canonicalText', 'canonical_text') THEN
        RETURN true;
      END IF;
      IF dataset_release_has_content_key(v) THEN
        RETURN true;
      END IF;
    END LOOP;
  ELSIF jsonb_typeof(doc) = 'array' THEN
    FOR v IN SELECT value FROM jsonb_array_elements(doc) LOOP
      IF dataset_release_has_content_key(v) THEN
        RETURN true;
      END IF;
    END LOOP;
  END IF;
  RETURN false;
END;
$$;
--> statement-breakpoint
-- The record count the signed receipt vouches for: the sum of its shards.
CREATE OR REPLACE FUNCTION "dataset_release_receipt_record_count"(receipt jsonb) RETURNS bigint
LANGUAGE sql IMMUTABLE AS $$
  SELECT COALESCE(SUM((s->>'recordCount')::bigint), 0)
    FROM jsonb_array_elements(COALESCE(receipt->'shards', '[]'::jsonb)) AS s;
$$;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "dataset_releases" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "release_id" varchar(200) NOT NULL,
  "family" varchar(40) NOT NULL,
  "manifest_kind" varchar(80) NOT NULL,
  "dataset_name" varchar(64) NOT NULL,
  "dataset_version" varchar(64) NOT NULL,
  "release_manifest_digest" char(71) NOT NULL,
  "release_manifest_key" text NOT NULL,
  "dataset_manifest_digest" char(71) NOT NULL,
  "reports_digest" char(71) NOT NULL,
  "report_digests" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "store_kind" varchar(32) NOT NULL,
  "principal" varchar(64) NOT NULL,
  "storage_prefix" text NOT NULL,
  "gate_summary" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "splits" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "record_count" bigint NOT NULL,
  "receipt" jsonb NOT NULL,
  "release_manifest" jsonb NOT NULL,
  "artifact_digests" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "seed_digest" char(71) NOT NULL,
  "status" varchar(16) DEFAULT 'released' NOT NULL,
  "approval_state" varchar(16) DEFAULT 'pending' NOT NULL,
  "contains_revoked_source" boolean DEFAULT false NOT NULL,
  "contains_deleted_records" boolean DEFAULT false NOT NULL,
  "deleted_record_count" bigint DEFAULT 0 NOT NULL,
  "previous_release_id" uuid REFERENCES "dataset_releases"("id"),
  "releaser" varchar(160) NOT NULL,
  "released_at" timestamp with time zone NOT NULL,
  "seeded_by" uuid NOT NULL REFERENCES "users"("id"),
  "seeded_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "dataset_releases_family_ck"
    CHECK ("family" IN ('curriculum_reference_graph', 'aivo_educore_sft', 'aivo_embed_pairs',
                        'aivo_kt_event_sequences', 'aivo_policy_logged_decisions',
                        'evaluation_only_suites')),
  CONSTRAINT "dataset_releases_manifest_kind_ck"
    CHECK ("manifest_kind" = dataset_release_manifest_kind("family")),
  CONSTRAINT "dataset_releases_prefix_ck"
    CHECK ("storage_prefix" LIKE dataset_release_key_prefix("family") || '%'
       AND "storage_prefix" NOT LIKE '%/latest/%' AND "storage_prefix" NOT LIKE '%/current/%'),
  CONSTRAINT "dataset_releases_principal_ck"
    CHECK ("principal" = dataset_release_principal("family")),
  CONSTRAINT "dataset_releases_manifest_key_ck"
    CHECK ("release_manifest_key" LIKE dataset_release_key_prefix("family") || '%'),
  CONSTRAINT "dataset_releases_release_id_ck"
    CHECK ("release_id" = "family" || '/' || "dataset_name" || '/' || "dataset_version"),
  CONSTRAINT "dataset_releases_digests_ck"
    CHECK ("release_manifest_digest" ~ '^sha256:[0-9a-f]{64}$'
       AND "dataset_manifest_digest" ~ '^sha256:[0-9a-f]{64}$'
       AND "reports_digest" ~ '^sha256:[0-9a-f]{64}$'
       AND "seed_digest" ~ '^sha256:[0-9a-f]{64}$'),
  CONSTRAINT "dataset_releases_status_ck"
    CHECK ("status" IN ('released', 'active', 'superseded', 'rolled_back', 'revoked', 'deleted')),
  CONSTRAINT "dataset_releases_approval_state_ck"
    CHECK ("approval_state" IN ('pending', 'approved')),
  CONSTRAINT "dataset_releases_receipt_signed_ck"
    CHECK ("receipt" ? 'signature' AND jsonb_typeof("receipt"->'signature') = 'object'
       AND "receipt"->'signature' ? 'signature' AND "receipt"->'signature' ? 'payloadSha256'),
  CONSTRAINT "dataset_releases_no_content_ck"
    CHECK (NOT dataset_release_has_content_key("receipt")
       AND NOT dataset_release_has_content_key("release_manifest")
       AND NOT dataset_release_has_content_key("artifact_digests")
       AND NOT dataset_release_has_content_key("gate_summary")
       AND NOT dataset_release_has_content_key("report_digests")
       AND NOT dataset_release_has_content_key("splits")),
  -- Receipt binding: every fact column repeats what the SIGNED receipt says.
  CONSTRAINT "dataset_releases_receipt_binding_ck"
    CHECK ("receipt"->>'outcome' = 'released'
       AND "receipt"->>'releaseId' = "release_id"
       AND "receipt"->>'family' = "family"
       AND "receipt"->>'manifestKind' = "manifest_kind"
       AND "receipt"->>'releaseManifestDigest' = "release_manifest_digest"
       AND "receipt"->>'releaseManifestKey' = "release_manifest_key"
       AND "receipt"->>'reportsDigest' = "reports_digest"
       AND "receipt"->>'storagePrefix' = "storage_prefix"
       AND "receipt"->>'releaser' = "releaser"
       AND jsonb_typeof("receipt"->'shards') = 'array'
       AND jsonb_array_length("receipt"->'shards') > 0
       AND "record_count" = dataset_release_receipt_record_count("receipt")
       AND jsonb_typeof("receipt"->'artifacts') = 'object'
       AND "artifact_digests" = "receipt"->'artifacts'
       AND "receipt"->>'clockSource' = "release_manifest"->>'clockSource'),
  -- Manifest binding: the manifest the receipt signs says the same.
  CONSTRAINT "dataset_releases_manifest_binding_ck"
    CHECK ("release_manifest"->>'releaseId' = "release_id"
       AND "release_manifest"->>'family' = "family"
       AND "release_manifest"->>'manifestKind' = "manifest_kind"
       AND "release_manifest"->>'datasetName' = "dataset_name"
       AND "release_manifest"->>'datasetVersion' = "dataset_version"
       AND "release_manifest"->>'datasetManifestDigest' = "dataset_manifest_digest"
       AND "release_manifest"->>'reportsDigest' = "reports_digest"
       AND "release_manifest"->'reportDigests' = "report_digests"
       AND "release_manifest"->>'storeKind' = "store_kind"
       AND "release_manifest"->>'principal' = "principal"
       AND "release_manifest"->>'storagePrefix' = "storage_prefix"
       AND "release_manifest"->'gateSummary' = "gate_summary"
       AND "release_manifest"->'splits'->'counts' = "splits"
       AND ("release_manifest"->>'recordCount')::bigint = "record_count"
       AND "release_manifest"->>'releaser' = "releaser"
       AND "release_manifest"->'artifacts' = "artifact_digests"
       AND "release_manifest"->>'clockSource' IN ('wall-clock', 'override')),
  CONSTRAINT "dataset_releases_previous_self_ck"
    CHECK ("previous_release_id" IS NULL OR "previous_release_id" <> "id"),
  CONSTRAINT "dataset_releases_record_count_ck"
    CHECK ("record_count" > 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "dataset_releases_release_id_uq"
  ON "dataset_releases" ("release_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "dataset_releases_family_dataset_version_uq"
  ON "dataset_releases" ("family", "dataset_name", "dataset_version");
--> statement-breakpoint
-- At most ONE active release per (family, dataset): activation supersedes.
CREATE UNIQUE INDEX IF NOT EXISTS "dataset_releases_one_active_uq"
  ON "dataset_releases" ("family", "dataset_name") WHERE "status" = 'active';
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "dataset_releases_status_idx"
  ON "dataset_releases" ("family", "status");
--> statement-breakpoint
CREATE OR REPLACE FUNCTION "dataset_releases_facts_immutable"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.release_id IS DISTINCT FROM OLD.release_id
     OR NEW.family IS DISTINCT FROM OLD.family
     OR NEW.manifest_kind IS DISTINCT FROM OLD.manifest_kind
     OR NEW.dataset_name IS DISTINCT FROM OLD.dataset_name
     OR NEW.dataset_version IS DISTINCT FROM OLD.dataset_version
     OR NEW.release_manifest_digest IS DISTINCT FROM OLD.release_manifest_digest
     OR NEW.release_manifest_key IS DISTINCT FROM OLD.release_manifest_key
     OR NEW.dataset_manifest_digest IS DISTINCT FROM OLD.dataset_manifest_digest
     OR NEW.reports_digest IS DISTINCT FROM OLD.reports_digest
     OR NEW.report_digests IS DISTINCT FROM OLD.report_digests
     OR NEW.store_kind IS DISTINCT FROM OLD.store_kind
     OR NEW.principal IS DISTINCT FROM OLD.principal
     OR NEW.storage_prefix IS DISTINCT FROM OLD.storage_prefix
     OR NEW.gate_summary IS DISTINCT FROM OLD.gate_summary
     OR NEW.record_count IS DISTINCT FROM OLD.record_count
     OR NEW.receipt IS DISTINCT FROM OLD.receipt
     OR NEW.release_manifest IS DISTINCT FROM OLD.release_manifest
     OR NEW.artifact_digests IS DISTINCT FROM OLD.artifact_digests
     OR NEW.seed_digest IS DISTINCT FROM OLD.seed_digest
     OR NEW.releaser IS DISTINCT FROM OLD.releaser
     OR NEW.released_at IS DISTINCT FROM OLD.released_at
     OR NEW.seeded_by IS DISTINCT FROM OLD.seeded_by
     OR NEW.seeded_at IS DISTINCT FROM OLD.seeded_at THEN
    RAISE EXCEPTION 'dataset_releases facts are immutable (%): a different release is a new version',
      OLD.release_id
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "dataset_releases_facts_immutable_trg" ON "dataset_releases";
--> statement-breakpoint
CREATE TRIGGER "dataset_releases_facts_immutable_trg"
  BEFORE UPDATE ON "dataset_releases"
  FOR EACH ROW EXECUTE FUNCTION "dataset_releases_facts_immutable"();
--> statement-breakpoint
-- Previous-release gate: previous_release_id — the one rollback target a
-- release can ever have — must name an existing release of the SAME family
-- and dataset, never itself. A rollback can therefore never cross families
-- or datasets (family confusion refused), whichever route sets the column.
CREATE OR REPLACE FUNCTION "dataset_release_previous_gate"() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  p record;
BEGIN
  IF NEW.previous_release_id IS NULL THEN
    RETURN NEW;
  END IF;
  IF NEW.previous_release_id = NEW.id THEN
    RAISE EXCEPTION 'dataset_releases: % names itself as its previous release', NEW.release_id
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  SELECT family, dataset_name, release_id INTO p
    FROM dataset_releases WHERE id = NEW.previous_release_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'dataset_releases: % names an unknown previous release %',
      NEW.release_id, NEW.previous_release_id USING ERRCODE = 'foreign_key_violation';
  END IF;
  IF p.family <> NEW.family OR p.dataset_name <> NEW.dataset_name THEN
    RAISE EXCEPTION 'dataset_releases: % names previous release % of another family or dataset (a rollback never crosses families; family confusion refused)',
      NEW.release_id, p.release_id USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "dataset_releases_previous_gate_trg" ON "dataset_releases";
--> statement-breakpoint
CREATE TRIGGER "dataset_releases_previous_gate_trg"
  BEFORE INSERT OR UPDATE OF "previous_release_id" ON "dataset_releases"
  FOR EACH ROW EXECUTE FUNCTION "dataset_release_previous_gate"();
--> statement-breakpoint
-- Status gate: a release goes (back) into service only from released /
-- superseded / rolled_back, only when approved by two people over the two
-- approval kinds, and NEVER while it carries a revoked source or deleted
-- records — a re-release without them is the only way back into service.
-- An active release that gains either flag must leave `active` in the
-- same statement (revocation → revoked, deletion → deleted).
CREATE OR REPLACE FUNCTION "dataset_release_status_gate"() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  v_kinds integer;
  v_people integer;
BEGIN
  IF NEW.status = 'active' AND OLD.status IS DISTINCT FROM 'active' THEN
    IF NEW.contains_revoked_source THEN
      RAISE EXCEPTION 'dataset_releases: % contains a revoked source and cannot be activated',
        OLD.release_id USING ERRCODE = 'integrity_constraint_violation';
    END IF;
    IF NEW.contains_deleted_records THEN
      RAISE EXCEPTION 'dataset_releases: % contains deleted records and cannot be activated (re-release without them)',
        OLD.release_id USING ERRCODE = 'integrity_constraint_violation';
    END IF;
    IF OLD.status NOT IN ('released', 'superseded', 'rolled_back') THEN
      RAISE EXCEPTION 'dataset_releases: % cannot be activated from status %',
        OLD.release_id, OLD.status USING ERRCODE = 'integrity_constraint_violation';
    END IF;
    IF NEW.approval_state <> 'approved' THEN
      RAISE EXCEPTION 'dataset_releases: % is not approved', OLD.release_id
        USING ERRCODE = 'integrity_constraint_violation';
    END IF;
    SELECT count(DISTINCT a.kind), count(DISTINCT a.approver) INTO v_kinds, v_people
      FROM dataset_release_approvals a WHERE a.release_id = NEW.id;
    IF v_kinds < 2 OR v_people < 2 THEN
      RAISE EXCEPTION 'dataset_releases: % needs legal_rights + educational_data from two distinct people before activation',
        OLD.release_id USING ERRCODE = 'integrity_constraint_violation';
    END IF;
  ELSIF NEW.status = 'active' AND (NEW.contains_revoked_source OR NEW.contains_deleted_records) THEN
    RAISE EXCEPTION 'dataset_releases: % cannot stay active with a revoked source or deleted records',
      OLD.release_id USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "dataset_releases_status_gate_trg" ON "dataset_releases";
--> statement-breakpoint
CREATE TRIGGER "dataset_releases_status_gate_trg"
  BEFORE UPDATE ON "dataset_releases"
  FOR EACH ROW EXECUTE FUNCTION "dataset_release_status_gate"();
--> statement-breakpoint
-- Receipt completeness (deferred to commit): the shard and index rows of a
-- release are exactly the ones its signed receipt lists — no fewer (the
-- per-row gates below refuse any extra or altered one).
CREATE OR REPLACE FUNCTION "dataset_release_receipt_complete"() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  v_shards bigint;
  v_indexes bigint;
  v_bound_shards integer;
  v_bound_indexes integer;
BEGIN
  SELECT count(*) INTO v_shards FROM dataset_release_shards WHERE release_id = NEW.id;
  SELECT count(*) INTO v_indexes FROM dataset_release_indexes WHERE release_id = NEW.id;
  v_bound_shards := jsonb_array_length(COALESCE(NEW.receipt->'shards', '[]'::jsonb));
  v_bound_indexes := jsonb_array_length(COALESCE(NEW.receipt->'indexes', '[]'::jsonb));
  IF v_shards <> v_bound_shards THEN
    RAISE EXCEPTION 'dataset_releases: % registers % shard(s) but its signed receipt binds %',
      NEW.release_id, v_shards, v_bound_shards USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  IF v_indexes <> v_bound_indexes THEN
    RAISE EXCEPTION 'dataset_releases: % registers % index(es) but its signed receipt binds %',
      NEW.release_id, v_indexes, v_bound_indexes USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "dataset_releases_receipt_complete_trg" ON "dataset_releases";
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "dataset_releases_receipt_complete_trg"
  AFTER INSERT ON "dataset_releases"
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION "dataset_release_receipt_complete"();
--> statement-breakpoint
CREATE OR REPLACE FUNCTION "dataset_release_append_only"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '% is append-only: corrections are new rows', TG_TABLE_NAME
    USING ERRCODE = 'integrity_constraint_violation';
END;
$$;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "dataset_release_shards" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "release_id" uuid NOT NULL REFERENCES "dataset_releases"("id") ON DELETE CASCADE,
  "shard_index" integer NOT NULL,
  "sha256" char(64) NOT NULL,
  "byte_size" bigint NOT NULL,
  "record_count" bigint NOT NULL,
  "storage_key" text NOT NULL,
  "split" varchar(16) NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "dataset_release_shards_sha256_ck" CHECK ("sha256" ~ '^[0-9a-f]{64}$'),
  CONSTRAINT "dataset_release_shards_split_ck"
    CHECK ("split" IN ('train', 'validation', 'eval', 'reference')),
  CONSTRAINT "dataset_release_shards_key_digest_ck"
    CHECK (position('/' || "sha256" || '/' IN "storage_key") > 0
       AND "storage_key" NOT LIKE '%/latest/%' AND "storage_key" NOT LIKE '%/current/%'),
  CONSTRAINT "dataset_release_shards_sizes_ck" CHECK ("byte_size" > 0 AND "record_count" > 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "dataset_release_shards_release_index_uq"
  ON "dataset_release_shards" ("release_id", "shard_index");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "dataset_release_shards_sha_idx"
  ON "dataset_release_shards" ("sha256");
--> statement-breakpoint
-- A shard key must lie under ITS release's family prefix, and the shard
-- must be one the release's SIGNED receipt binds (same key, digest, size,
-- record count and split): a shard the receipt does not vouch for is
-- never registered.
CREATE OR REPLACE FUNCTION "dataset_release_shard_gate"() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  v_prefix text;
  v_receipt jsonb;
  v_bound boolean;
BEGIN
  SELECT r.storage_prefix, r.receipt INTO v_prefix, v_receipt
    FROM dataset_releases r WHERE r.id = NEW.release_id;
  IF v_prefix IS NULL THEN
    RAISE EXCEPTION 'dataset_release_shards: unknown release %', NEW.release_id
      USING ERRCODE = 'foreign_key_violation';
  END IF;
  IF position(v_prefix IN NEW.storage_key) <> 1 THEN
    RAISE EXCEPTION 'dataset_release_shards: key % is outside the release prefix % (family confusion refused)',
      NEW.storage_key, v_prefix
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  SELECT EXISTS (
    SELECT 1 FROM jsonb_array_elements(COALESCE(v_receipt->'shards', '[]'::jsonb)) AS s
     WHERE s->>'storageKey' = NEW.storage_key
       AND s->>'sha256' = NEW.sha256
       AND (s->>'byteSize')::bigint = NEW.byte_size
       AND (s->>'recordCount')::bigint = NEW.record_count
       AND s->>'split' = NEW.split
  ) INTO v_bound;
  IF NOT v_bound THEN
    RAISE EXCEPTION 'dataset_release_shards: shard % is not bound by the release''s signed receipt',
      NEW.storage_key USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "dataset_release_shards_gate_trg" ON "dataset_release_shards";
--> statement-breakpoint
CREATE TRIGGER "dataset_release_shards_gate_trg"
  BEFORE INSERT ON "dataset_release_shards"
  FOR EACH ROW EXECUTE FUNCTION "dataset_release_shard_gate"();
--> statement-breakpoint
DROP TRIGGER IF EXISTS "dataset_release_shards_append_only_trg" ON "dataset_release_shards";
--> statement-breakpoint
CREATE TRIGGER "dataset_release_shards_append_only_trg"
  BEFORE UPDATE OR DELETE ON "dataset_release_shards"
  FOR EACH ROW EXECUTE FUNCTION "dataset_release_append_only"();
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "dataset_release_indexes" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "release_id" uuid NOT NULL REFERENCES "dataset_releases"("id") ON DELETE CASCADE,
  "index_kind" varchar(24) NOT NULL,
  "status" varchar(16) NOT NULL,
  "digest" char(71),
  "storage_key" text,
  "descriptor" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "dataset_release_indexes_kind_ck"
    CHECK ("index_kind" IN ('record_index', 'search_index', 'vector_index', 'graph_index')),
  CONSTRAINT "dataset_release_indexes_status_ck" CHECK ("status" IN ('built', 'not_built')),
  CONSTRAINT "dataset_release_indexes_built_ck"
    CHECK (("status" = 'built' AND "digest" ~ '^sha256:[0-9a-f]{64}$' AND "storage_key" IS NOT NULL)
        OR ("status" = 'not_built' AND "digest" IS NULL AND "storage_key" IS NULL
            AND "descriptor" ? 'reason')),
  CONSTRAINT "dataset_release_indexes_no_content_ck"
    CHECK (NOT dataset_release_has_content_key("descriptor"))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "dataset_release_indexes_release_kind_uq"
  ON "dataset_release_indexes" ("release_id", "index_kind");
--> statement-breakpoint
-- An index descriptor must be one the release's signed receipt binds
-- (kind, status, digest and key).
CREATE OR REPLACE FUNCTION "dataset_release_index_gate"() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  v_receipt jsonb;
  v_bound boolean;
BEGIN
  SELECT r.receipt INTO v_receipt FROM dataset_releases r WHERE r.id = NEW.release_id;
  IF v_receipt IS NULL THEN
    RAISE EXCEPTION 'dataset_release_indexes: unknown release %', NEW.release_id
      USING ERRCODE = 'foreign_key_violation';
  END IF;
  SELECT EXISTS (
    SELECT 1 FROM jsonb_array_elements(COALESCE(v_receipt->'indexes', '[]'::jsonb)) AS i
     WHERE i->>'indexKind' = NEW.index_kind
       AND COALESCE(i->>'status', 'built') = NEW.status
       AND i->>'digest' IS NOT DISTINCT FROM NEW.digest::text
       AND i->>'storageKey' IS NOT DISTINCT FROM NEW.storage_key
  ) INTO v_bound;
  IF NOT v_bound THEN
    RAISE EXCEPTION 'dataset_release_indexes: index % is not bound by the release''s signed receipt',
      NEW.index_kind USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "dataset_release_indexes_gate_trg" ON "dataset_release_indexes";
--> statement-breakpoint
CREATE TRIGGER "dataset_release_indexes_gate_trg"
  BEFORE INSERT ON "dataset_release_indexes"
  FOR EACH ROW EXECUTE FUNCTION "dataset_release_index_gate"();
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "dataset_release_source_refs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "release_id" uuid NOT NULL REFERENCES "dataset_releases"("id") ON DELETE CASCADE,
  "source_card_id" varchar(64) NOT NULL,
  "source_card_version" varchar(64) NOT NULL,
  "card_digest" char(71),
  "classification" varchar(40),
  "rights_source_id" varchar(64) NOT NULL,
  "rights_record_digest" char(71),
  "record_count" bigint NOT NULL,
  "tombstoned" boolean DEFAULT false NOT NULL,
  "tombstoned_at" timestamp with time zone,
  "tombstone_reason" text,
  CONSTRAINT "dataset_release_source_refs_classification_ck"
    CHECK ("classification" IS NULL OR "classification" IN
           ('TRAINING_CANDIDATE', 'REFERENCE_OR_RAG_ONLY', 'KT_POLICY_RESEARCH_CANDIDATE',
            'EVALUATION_ONLY', 'HOLD_RIGHTS_UNCLEAR', 'REJECTED')),
  CONSTRAINT "dataset_release_source_refs_tombstone_ck"
    CHECK (NOT "tombstoned" OR ("tombstoned_at" IS NOT NULL AND "tombstone_reason" IS NOT NULL))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "dataset_release_source_refs_uq"
  ON "dataset_release_source_refs" ("release_id", "source_card_id", "source_card_version");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "dataset_release_source_refs_card_idx"
  ON "dataset_release_source_refs" ("source_card_id", "source_card_version");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "dataset_release_approvals" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "release_id" uuid NOT NULL REFERENCES "dataset_releases"("id") ON DELETE CASCADE,
  "kind" varchar(24) NOT NULL,
  "approver" varchar(160) NOT NULL,
  "recorded_by" uuid NOT NULL REFERENCES "users"("id"),
  "release_manifest_digest_seen" char(71) NOT NULL,
  "reports_digest_seen" char(71) NOT NULL,
  "rationale" text NOT NULL,
  "decided_at" timestamp with time zone NOT NULL,
  "signature" jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "dataset_release_approvals_kind_ck"
    CHECK ("kind" IN ('legal_rights', 'educational_data')),
  CONSTRAINT "dataset_release_approvals_digests_ck"
    CHECK ("release_manifest_digest_seen" ~ '^sha256:[0-9a-f]{64}$'
       AND "reports_digest_seen" ~ '^sha256:[0-9a-f]{64}$'),
  CONSTRAINT "dataset_release_approvals_signature_ck"
    CHECK ("signature" ? 'alg' AND "signature" ? 'signature' AND "signature" ? 'payloadSha256'
       AND "signature" ? 'signer'),
  CONSTRAINT "dataset_release_approvals_rationale_ck" CHECK (length(trim("rationale")) > 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "dataset_release_approvals_release_kind_uq"
  ON "dataset_release_approvals" ("release_id", "kind");
--> statement-breakpoint
-- The approver signs WHAT THEY SAW, is not the releaser, and the two kinds
-- are two different people.
CREATE OR REPLACE FUNCTION "dataset_release_approval_gate"() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  r record;
  v_other text;
BEGIN
  SELECT release_manifest_digest, reports_digest, releaser INTO r
    FROM dataset_releases WHERE id = NEW.release_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'dataset_release_approvals: unknown release %', NEW.release_id
      USING ERRCODE = 'foreign_key_violation';
  END IF;
  IF NEW.release_manifest_digest_seen <> r.release_manifest_digest
     OR NEW.reports_digest_seen <> r.reports_digest THEN
    RAISE EXCEPTION 'dataset_release_approvals: approval names digests other than the release''s'
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  IF NEW.approver = r.releaser THEN
    RAISE EXCEPTION 'dataset_release_approvals: self-approval refused (approver is the releaser)'
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  IF NEW.signature->>'signer' IS DISTINCT FROM NEW.approver THEN
    RAISE EXCEPTION 'dataset_release_approvals: signature signer must be the approver'
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  SELECT a.approver INTO v_other FROM dataset_release_approvals a
   WHERE a.release_id = NEW.release_id AND a.kind <> NEW.kind LIMIT 1;
  IF v_other IS NOT NULL AND v_other = NEW.approver THEN
    RAISE EXCEPTION 'dataset_release_approvals: legal_rights and educational_data need two distinct approvers'
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "dataset_release_approvals_gate_trg" ON "dataset_release_approvals";
--> statement-breakpoint
CREATE TRIGGER "dataset_release_approvals_gate_trg"
  BEFORE INSERT ON "dataset_release_approvals"
  FOR EACH ROW EXECUTE FUNCTION "dataset_release_approval_gate"();
--> statement-breakpoint
DROP TRIGGER IF EXISTS "dataset_release_approvals_append_only_trg" ON "dataset_release_approvals";
--> statement-breakpoint
CREATE TRIGGER "dataset_release_approvals_append_only_trg"
  BEFORE UPDATE OR DELETE ON "dataset_release_approvals"
  FOR EACH ROW EXECUTE FUNCTION "dataset_release_append_only"();
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "dataset_release_consumers" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "release_id" uuid NOT NULL REFERENCES "dataset_releases"("id") ON DELETE CASCADE,
  "consumer_kind" varchar(24) NOT NULL,
  "consumer_ref" varchar(200) NOT NULL,
  "campaign_id" uuid REFERENCES "training_campaigns"("id"),
  "contains_revoked_source" boolean DEFAULT false NOT NULL,
  "contains_deleted_records" boolean DEFAULT false NOT NULL,
  "bound_by" uuid NOT NULL REFERENCES "users"("id"),
  "bound_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "dataset_release_consumers_kind_ck"
    CHECK ("consumer_kind" IN ('training_campaign', 'retrieval_index', 'evaluation_run'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "dataset_release_consumers_uq"
  ON "dataset_release_consumers" ("release_id", "consumer_kind", "consumer_ref");
--> statement-breakpoint
-- A training campaign may only consume a training or interaction-research
-- family; reference and evaluation releases are refused as campaign inputs.
CREATE OR REPLACE FUNCTION "dataset_release_consumer_gate"() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  v_family text;
BEGIN
  SELECT family INTO v_family FROM dataset_releases WHERE id = NEW.release_id;
  IF v_family IS NULL THEN
    RAISE EXCEPTION 'dataset_release_consumers: unknown release %', NEW.release_id
      USING ERRCODE = 'foreign_key_violation';
  END IF;
  IF NEW.consumer_kind = 'training_campaign'
     AND v_family IN ('curriculum_reference_graph', 'evaluation_only_suites') THEN
    RAISE EXCEPTION 'dataset_release_consumers: a training campaign may not consume a % release',
      v_family USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  IF NEW.consumer_kind <> 'training_campaign' AND NEW.campaign_id IS NOT NULL THEN
    RAISE EXCEPTION 'dataset_release_consumers: campaign_id only with consumer_kind training_campaign'
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "dataset_release_consumers_gate_trg" ON "dataset_release_consumers";
--> statement-breakpoint
CREATE TRIGGER "dataset_release_consumers_gate_trg"
  BEFORE INSERT ON "dataset_release_consumers"
  FOR EACH ROW EXECUTE FUNCTION "dataset_release_consumer_gate"();
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "dataset_release_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "release_id" uuid REFERENCES "dataset_releases"("id") ON DELETE CASCADE,
  "kind" varchar(32) NOT NULL,
  "from_status" varchar(16),
  "to_status" varchar(16),
  "actor" uuid NOT NULL REFERENCES "users"("id"),
  "reason" text,
  "details" jsonb,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "dataset_release_events_no_content_ck"
    CHECK (NOT dataset_release_has_content_key("details"))
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "dataset_release_events_release_idx"
  ON "dataset_release_events" ("release_id", "created_at");
--> statement-breakpoint
DROP TRIGGER IF EXISTS "dataset_release_events_append_only_trg" ON "dataset_release_events";
--> statement-breakpoint
CREATE TRIGGER "dataset_release_events_append_only_trg"
  BEFORE UPDATE OR DELETE ON "dataset_release_events"
  FOR EACH ROW EXECUTE FUNCTION "dataset_release_append_only"();
--> statement-breakpoint
-- Revocation propagation: tombstone every release resting on the card —
-- one edition, or EVERY edition when p_source_card_version = '*' — flag
-- every bound consumer, and raise the 0250 flag on bound campaigns.
-- Descendant cards are separate targets (the CLI expands them from the
-- card ledger). Returns the affected release ids.
CREATE OR REPLACE FUNCTION "dataset_release_tombstone_source"(
  p_source_card_id text, p_source_card_version text, p_reason text, p_actor uuid)
RETURNS SETOF uuid
LANGUAGE plpgsql AS $$
DECLARE
  v_release uuid;
BEGIN
  IF p_reason IS NULL OR length(trim(p_reason)) = 0 THEN
    RAISE EXCEPTION 'dataset_release_tombstone_source: reason required'
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  FOR v_release IN
    SELECT DISTINCT s.release_id FROM dataset_release_source_refs s
     WHERE s.source_card_id = p_source_card_id
       AND (p_source_card_version = '*' OR s.source_card_version = p_source_card_version)
  LOOP
    UPDATE dataset_release_source_refs
       SET tombstoned = true, tombstoned_at = now(), tombstone_reason = p_reason
     WHERE release_id = v_release AND source_card_id = p_source_card_id
       AND (p_source_card_version = '*' OR source_card_version = p_source_card_version)
       AND NOT tombstoned;
    UPDATE dataset_releases
       SET contains_revoked_source = true,
           status = CASE WHEN status = 'active' THEN 'revoked' ELSE status END
     WHERE id = v_release;
    UPDATE dataset_release_consumers SET contains_revoked_source = true, updated_at = now()
     WHERE release_id = v_release;
    UPDATE training_campaigns SET contains_revoked_source = true, updated_at = now()
     WHERE id IN (SELECT campaign_id FROM dataset_release_consumers
                   WHERE release_id = v_release AND campaign_id IS NOT NULL);
    INSERT INTO dataset_release_events (release_id, kind, actor, reason, details)
    VALUES (v_release, 'tombstone-source', p_actor, p_reason,
            jsonb_build_object('sourceCardId', p_source_card_id,
                               'sourceCardVersion', p_source_card_version));
    RETURN NEXT v_release;
  END LOOP;
  RETURN;
END;
$$;
