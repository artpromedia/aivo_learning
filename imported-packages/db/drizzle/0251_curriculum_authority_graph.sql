-- CC-12 — versioned curriculum authority graph (replaces country-level placeholders).
--
-- Until now the only durable registry was `curriculum_frameworks`: one row
-- per COUNTRY code (US, GB, IN, DE, AE, CA_INT, …) naming one framework.
-- That shape cannot express that Scotland is not England, that a Texas
-- district served CCSS packs does not follow TEKS, or that a Dubai private
-- school may deliver a British curriculum under KHDA — and a row in it was
-- routinely read as "curriculum is seeded for this country".
--
-- This migration is ADDITIVE and backwards compatible:
--
--   * `curriculum_authorities`          — stable authority_id slugs with type,
--                                          ISO-3166 jurisdiction path, parent,
--                                          framework family, languages, scheme.
--   * `curriculum_authority_versions`   — IMMUTABLE edition rows (version_id
--                                          pins, effective dates, forward
--                                          `supersedes_version_id`). A trigger
--                                          refuses UPDATE/DELETE: a new edition
--                                          is a new row; old standards are never
--                                          mutated in place.
--   * `curriculum_jurisdiction_defaults`— countries / ISO-3166-2 subdivisions
--                                          with exactly one governing authority
--                                          (NULL default = selection required).
--   * `curriculum_authority_aliases`    — the OLD country codes and what each
--                                          collapsed. Existing `curriculum_frameworks`
--                                          rows are migrated here verbatim with
--                                          `lossy` NULL ("unknown, treat as lossy")
--                                          until the graph import reconciles them.
--   * `curriculum_authority_pins`       — explicit school / district / homeschool
--                                          learner assignments the resolver honours.
--                                          Nothing is ever inferred from ZIP/country.
--   * `curriculum_content_packs.authority_version_id` — exact edition attribution
--                                          for a pack (NULL = unattributed).
--
-- Nothing here asserts seeded / crosswalked / grounded / training-eligible /
-- certified curriculum: coverage is DERIVED from the served catalogue at
-- read time (curriculum-svc `coverage.py`). Populating the graph tables is
-- the job of `services/curriculum-svc/scripts/import_authority_graph.py`,
-- which emits idempotent SQL from the committed JSON artifact and a
-- lossy-mapping report.
--
-- Every statement is guarded so the migration is idempotent.

CREATE TABLE IF NOT EXISTS "curriculum_authorities" (
  "authority_id"          varchar(64)  PRIMARY KEY,
  "display_name"          text         NOT NULL,
  "authority_type"        varchar(32)  NOT NULL,
  "country"               varchar(8),
  "jurisdiction_path"     jsonb        NOT NULL DEFAULT '[]'::jsonb,
  "parent_authority_id"   varchar(64)
    REFERENCES "curriculum_authorities"("authority_id") ON DELETE RESTRICT,
  "framework_family_id"   varchar(96),
  "framework_family_name" text,
  "legacy_framework_code" varchar(64),
  "languages"             jsonb        NOT NULL DEFAULT '[]'::jsonb,
  "grade_scheme_id"       varchar(64),
  "subjects"              jsonb        NOT NULL DEFAULT '[]'::jsonb,
  "source_card_ids"       jsonb        NOT NULL DEFAULT '[]'::jsonb,
  "sync_source_ids"       jsonb        NOT NULL DEFAULT '[]'::jsonb,
  "selectable"            boolean      NOT NULL DEFAULT true,
  "notes"                 text         NOT NULL DEFAULT '',
  "graph_version"         varchar(32)  NOT NULL DEFAULT '',
  "created_at"            timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at"            timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "curriculum_authorities_type_check" CHECK (
    "authority_type" IN (
      'national', 'federal_context', 'constituent_nation', 'state', 'province',
      'territory', 'land', 'emirate', 'board', 'district', 'consortium',
      'coordination', 'regulator', 'school_framework', 'homeschool', 'platform'
    )
  )
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "curriculum_authorities_country_idx"
  ON "curriculum_authorities" ("country", "authority_type");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "curriculum_authorities_family_idx"
  ON "curriculum_authorities" ("framework_family_id");
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "curriculum_authority_versions" (
  "version_id"             varchar(128) PRIMARY KEY,
  "authority_id"           varchar(64)  NOT NULL
    REFERENCES "curriculum_authorities"("authority_id") ON DELETE RESTRICT,
  "edition"                varchar(64)  NOT NULL,
  "effective_from"         date,
  "effective_to"           date,
  "supersedes_version_id"  varchar(128)
    REFERENCES "curriculum_authority_versions"("version_id") ON DELETE RESTRICT,
  "languages"              jsonb        NOT NULL DEFAULT '[]'::jsonb,
  "grade_scheme_id"        varchar(64),
  "subjects"               jsonb        NOT NULL DEFAULT '[]'::jsonb,
  "source_card_ids"        jsonb        NOT NULL DEFAULT '[]'::jsonb,
  "evidence"               text         NOT NULL DEFAULT '',
  "record_digest"          varchar(80)  NOT NULL DEFAULT '',
  "created_at"             timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "curriculum_authority_versions_dates_check"
    CHECK ("effective_to" IS NULL OR "effective_from" IS NULL OR "effective_to" > "effective_from")
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "curriculum_authority_versions_authority_idx"
  ON "curriculum_authority_versions" ("authority_id", "effective_from");
--> statement-breakpoint
-- A version row is a historical fact: a correction is a NEW row that
-- supersedes it. UPDATE / DELETE / TRUNCATE are refused at the database
-- layer so a learner's pinned edition can never change under them.
CREATE OR REPLACE FUNCTION curriculum_authority_versions_no_mutate() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'curriculum_authority_versions is append-only — % blocked (new editions are new rows)', TG_OP
    USING ERRCODE = 'insufficient_privilege';
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "curriculum_authority_versions_no_mutate" ON "curriculum_authority_versions";
--> statement-breakpoint
CREATE TRIGGER "curriculum_authority_versions_no_mutate"
  BEFORE UPDATE OR DELETE OR TRUNCATE ON "curriculum_authority_versions"
  FOR EACH STATEMENT EXECUTE FUNCTION curriculum_authority_versions_no_mutate();
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "curriculum_jurisdiction_defaults" (
  "code"                       varchar(16) PRIMARY KEY,
  "country"                    varchar(8)  NOT NULL,
  "kind"                       varchar(16) NOT NULL,
  "name"                       text        NOT NULL,
  "aliases"                    jsonb       NOT NULL DEFAULT '[]'::jsonb,
  "default_authority_id"       varchar(64)
    REFERENCES "curriculum_authorities"("authority_id") ON DELETE RESTRICT,
  "selection_required_reason"  text,
  "graph_version"              varchar(32) NOT NULL DEFAULT '',
  "created_at"                 timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at"                 timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "curriculum_jurisdiction_defaults_kind_check" CHECK ("kind" IN ('country', 'subdivision'))
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "curriculum_jurisdiction_defaults_country_idx"
  ON "curriculum_jurisdiction_defaults" ("country");
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "curriculum_authority_aliases" (
  "alias"                       varchar(16)  PRIMARY KEY,
  "alias_kind"                  varchar(32)  NOT NULL DEFAULT 'legacy_country_code',
  "iso_country"                 varchar(8),
  "default_authority_id"        varchar(64)
    REFERENCES "curriculum_authorities"("authority_id") ON DELETE RESTRICT,
  "candidate_authority_ids"     jsonb        NOT NULL DEFAULT '[]'::jsonb,
  -- NULL = lossiness not yet established by the graph import. Consumers
  -- MUST treat NULL as lossy (fail closed); only the import may set false.
  "lossy"                       boolean,
  "loss_reason"                 text,
  "legacy_framework_name"       varchar(256) NOT NULL DEFAULT '',
  "legacy_framework_code"       varchar(64)  NOT NULL DEFAULT '',
  "legacy_grade_scheme"         varchar(64)  NOT NULL DEFAULT '',
  "migrated_from_frameworks_row" boolean     NOT NULL DEFAULT false,
  "graph_version"               varchar(32)  NOT NULL DEFAULT '',
  "created_at"                  timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at"                  timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
-- Migrate every existing country-level row into the alias table VERBATIM.
-- `lossy` stays NULL (unknown → treated as lossy) until the graph import
-- reconciles it; nothing is collapsed or defaulted silently.
INSERT INTO "curriculum_authority_aliases" (
  "alias", "alias_kind", "legacy_framework_name", "legacy_framework_code",
  "legacy_grade_scheme", "migrated_from_frameworks_row", "loss_reason"
)
SELECT
  upper("country"), 'legacy_country_code', "framework", "standards_code",
  "grade_band_scheme", true,
  'migrated from curriculum_frameworks; lossiness pending import_authority_graph.py'
FROM "curriculum_frameworks"
ON CONFLICT ("alias") DO NOTHING;
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "curriculum_authority_pins" (
  "id"                    uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "scope_type"            varchar(24)  NOT NULL,
  "scope_id"              varchar(128) NOT NULL,
  "authority_id"          varchar(64)  NOT NULL
    REFERENCES "curriculum_authorities"("authority_id") ON DELETE RESTRICT,
  "authority_version_id"  varchar(128)
    REFERENCES "curriculum_authority_versions"("version_id") ON DELETE RESTRICT,
  "effective_from"        date,
  "effective_to"          date,
  "assigned_by"           varchar(128),
  "evidence_ref"          text,
  "created_at"            timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "curriculum_authority_pins_scope_check"
    CHECK ("scope_type" IN ('school', 'district', 'learner_homeschool')),
  CONSTRAINT "curriculum_authority_pins_dates_check"
    CHECK ("effective_to" IS NULL OR "effective_from" IS NULL OR "effective_to" > "effective_from")
);
--> statement-breakpoint
-- One row per (scope, authority, effective_from); an undated pin is one row.
CREATE UNIQUE INDEX IF NOT EXISTS "curriculum_authority_pins_uq"
  ON "curriculum_authority_pins" (
    "scope_type", "scope_id", "authority_id", (COALESCE("effective_from", DATE '1970-01-01'))
  );
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "curriculum_authority_pins_scope_idx"
  ON "curriculum_authority_pins" ("scope_type", "scope_id");
--> statement-breakpoint

-- Exact edition attribution for a content pack (NULL = unattributed; the
-- coverage derivation then uses the owning authority's sole edition or
-- reports the version as null — it never guesses).
ALTER TABLE "curriculum_content_packs"
  ADD COLUMN IF NOT EXISTS "authority_version_id" varchar(128)
    REFERENCES "curriculum_authority_versions"("version_id") ON DELETE SET NULL;
