/**
 * Curriculum authority graph (CC-12) — the versioned registry that replaced
 * the country-level `curriculum_frameworks` placeholders.
 *
 * Truth rules (docs/curriculum-global-sync/AUTHORITY_GRAPH.md):
 *   * A row in `curriculum_authorities` means REGISTERED and nothing more.
 *     Seeded / crosswalked / grounded / training-eligible / certified
 *     coverage is DERIVED from the served catalogue at read time by
 *     curriculum-svc; no column here may be read as a coverage claim.
 *   * `curriculum_authority_versions` rows are IMMUTABLE (append-only trigger
 *     in migration 0251): a new edition is a new row that names its
 *     predecessor through `supersedesVersionId`; a learner pinned to an old
 *     edition keeps it.
 *   * `curriculum_authority_aliases` carries the OLD country codes. `lossy`
 *     NULL means "not yet reconciled by the graph import" and MUST be
 *     treated as lossy; a lossy alias never has a default authority.
 *   * `curriculum_authority_pins` are the ONLY way a school, district or
 *     homeschool learner receives an authority other than its jurisdiction
 *     default. Nothing is ever inferred from a ZIP code or a country.
 *
 * Mirrors migration 0251_curriculum_authority_graph.sql. The bundled JSON
 * artifact (`services/curriculum-svc/src/curriculum_svc/data/
 * curriculum_authorities.json`) is the source of truth; these tables are
 * populated from it by `scripts/import_authority_graph.py`.
 */
import {
  boolean,
  date,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

/** Authority types accepted by the CHECK constraint in migration 0251. */
export const CURRICULUM_AUTHORITY_GRAPH_TYPES = [
  "national",
  "federal_context",
  "constituent_nation",
  "state",
  "province",
  "territory",
  "land",
  "emirate",
  "board",
  "district",
  "consortium",
  "coordination",
  "regulator",
  "school_framework",
  "homeschool",
  "platform",
] as const;

/** The coverage ladder as curriculum-svc derives it (never stored here). */
export const CURRICULUM_COVERAGE_STATES = [
  "registered",
  "source_discovered",
  "reference_ingested",
  "crosswalked",
  "content_grounded",
  "training_eligible",
  "certified",
] as const;

export const CURRICULUM_AUTHORITY_PIN_SCOPES = ["school", "district", "learner_homeschool"] as const;

export const curriculumAuthorities = pgTable(
  "curriculum_authorities",
  {
    /** Stable slug, e.g. "us-tx-tea", "gb-sct-es", "ae-du-khda". */
    authorityId: varchar("authority_id", { length: 64 }).primaryKey(),
    displayName: text("display_name").notNull(),
    authorityType: varchar("authority_type", { length: 32 }).notNull(),
    /** ISO-3166 alpha-2; NULL for international publishers (IBO, Cambridge). */
    country: varchar("country", { length: 8 }),
    /** ["US","US-TX"] / ["GB","GB-ENG"] / [] for international. */
    jurisdictionPath: jsonb("jurisdiction_path").notNull().default([]),
    parentAuthorityId: varchar("parent_authority_id", { length: 64 }).references(
      (): AnyPgColumn => curriculumAuthorities.authorityId,
    ),
    frameworkFamilyId: varchar("framework_family_id", { length: 96 }),
    frameworkFamilyName: text("framework_family_name"),
    /** The OLD registry code this family carried ("US-CCSS", "UK-NC"), if any. */
    legacyFrameworkCode: varchar("legacy_framework_code", { length: 64 }),
    languages: jsonb("languages").notNull().default([]),
    gradeSchemeId: varchar("grade_scheme_id", { length: 64 }),
    /**
     * Platform subject ids the framework is EVIDENCED to cover (artifact
     * `subjects`, written by import_authority_graph.py). `[]` means the
     * artifact's `subjectsEvidence` is "not_evidenced" — never "all subjects".
     */
    subjects: jsonb("subjects").notNull().default([]),
    /** CC-11 source card ids — referenced by id only. */
    sourceCardIds: jsonb("source_card_ids").notNull().default([]),
    /** curriculum-sync source descriptor ids that name this authority. */
    syncSourceIds: jsonb("sync_source_ids").notNull().default([]),
    /** False for regulators / coordination bodies / federal context — never a pin. */
    selectable: boolean("selectable").notNull().default(true),
    notes: text("notes").notNull().default(""),
    graphVersion: varchar("graph_version", { length: 32 }).notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("curriculum_authorities_country_idx").on(t.country, t.authorityType),
    index("curriculum_authorities_family_idx").on(t.frameworkFamilyId),
  ],
);

/** Append-only edition rows; see the trigger in migration 0251. */
export const curriculumAuthorityVersions = pgTable(
  "curriculum_authority_versions",
  {
    /** "<authorityId>:<edition>", e.g. "gb-eng-dfe:nc-2014". */
    versionId: varchar("version_id", { length: 128 }).primaryKey(),
    authorityId: varchar("authority_id", { length: 64 })
      .notNull()
      .references(() => curriculumAuthorities.authorityId),
    edition: varchar("edition", { length: 64 }).notNull(),
    effectiveFrom: date("effective_from"),
    effectiveTo: date("effective_to"),
    /** Forward link only; `supersededBy` is derived by readers, never stored. */
    supersedesVersionId: varchar("supersedes_version_id", { length: 128 }).references(
      (): AnyPgColumn => curriculumAuthorityVersions.versionId,
    ),
    languages: jsonb("languages").notNull().default([]),
    gradeSchemeId: varchar("grade_scheme_id", { length: 64 }),
    /** Subject ids this edition covers (artifact `editions[].subjects`); part of `record_digest`. */
    subjects: jsonb("subjects").notNull().default([]),
    sourceCardIds: jsonb("source_card_ids").notNull().default([]),
    /** "registered_only" until a source card evidences the edition. */
    evidence: text("evidence").notNull().default(""),
    /**
     * sha256 of the stored fields — the proof a successor never mutated it.
     * The import SQL re-verifies every stored digest against the artifact
     * inside its transaction and aborts on drift (`--check-sql` does the
     * same read-only), so a stale row can never hide behind a re-import.
     */
    recordDigest: varchar("record_digest", { length: 80 }).notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("curriculum_authority_versions_authority_idx").on(t.authorityId, t.effectiveFrom)],
);

/** Countries / ISO-3166-2 subdivisions and their single default authority (NULL = selection required). */
export const curriculumJurisdictionDefaults = pgTable(
  "curriculum_jurisdiction_defaults",
  {
    /** "GB" or "GB-ENG". */
    code: varchar("code", { length: 16 }).primaryKey(),
    country: varchar("country", { length: 8 }).notNull(),
    /** country | subdivision */
    kind: varchar("kind", { length: 16 }).notNull(),
    name: text("name").notNull(),
    aliases: jsonb("aliases").notNull().default([]),
    defaultAuthorityId: varchar("default_authority_id", { length: 64 }).references(
      () => curriculumAuthorities.authorityId,
    ),
    selectionRequiredReason: text("selection_required_reason"),
    graphVersion: varchar("graph_version", { length: 32 }).notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("curriculum_jurisdiction_defaults_country_idx").on(t.country)],
);

/** The OLD country-level registry codes and what each collapsed. */
export const curriculumAuthorityAliases = pgTable("curriculum_authority_aliases", {
  alias: varchar("alias", { length: 16 }).primaryKey(),
  aliasKind: varchar("alias_kind", { length: 32 }).notNull().default("legacy_country_code"),
  isoCountry: varchar("iso_country", { length: 8 }),
  defaultAuthorityId: varchar("default_authority_id", { length: 64 }).references(
    () => curriculumAuthorities.authorityId,
  ),
  candidateAuthorityIds: jsonb("candidate_authority_ids").notNull().default([]),
  /** NULL = not yet reconciled → treat as lossy. */
  lossy: boolean("lossy"),
  lossReason: text("loss_reason"),
  legacyFrameworkName: varchar("legacy_framework_name", { length: 256 }).notNull().default(""),
  legacyFrameworkCode: varchar("legacy_framework_code", { length: 64 }).notNull().default(""),
  legacyGradeScheme: varchar("legacy_grade_scheme", { length: 64 }).notNull().default(""),
  migratedFromFrameworksRow: boolean("migrated_from_frameworks_row").notNull().default(false),
  graphVersion: varchar("graph_version", { length: 32 }).notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Explicit school / district / homeschool-learner authority assignments. */
export const curriculumAuthorityPins = pgTable(
  "curriculum_authority_pins",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    scopeType: varchar("scope_type", { length: 24 }).notNull(),
    scopeId: varchar("scope_id", { length: 128 }).notNull(),
    authorityId: varchar("authority_id", { length: 64 })
      .notNull()
      .references(() => curriculumAuthorities.authorityId),
    /** Exact edition pin; NULL = the edition effective on the resolution date. */
    authorityVersionId: varchar("authority_version_id", { length: 128 }).references(
      () => curriculumAuthorityVersions.versionId,
    ),
    effectiveFrom: date("effective_from"),
    effectiveTo: date("effective_to"),
    assignedBy: varchar("assigned_by", { length: 128 }),
    evidenceRef: text("evidence_ref"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    // An undated pin is one row: NULL effective_from folds to the epoch.
    uniqueIndex("curriculum_authority_pins_uq").on(
      t.scopeType,
      t.scopeId,
      t.authorityId,
      sql`(COALESCE(${t.effectiveFrom}, DATE '1970-01-01'))`,
    ),
    index("curriculum_authority_pins_scope_idx").on(t.scopeType, t.scopeId),
  ],
);

// Migration 0251 also adds `curriculum_content_packs.authority_version_id`
// (exact edition attribution; NULL = unattributed). The column is declared on
// `curriculumContentPacks` in ./curriculum.ts; its FK to
// `curriculum_authority_versions.version_id` is enforced by the migration
// (kept out of the TS definition to avoid a module cycle between the two files).
