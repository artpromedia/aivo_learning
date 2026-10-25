/**
 * NCES district + zip→district lookup tables (Sprint A — completion plan).
 *
 * REVISED in 0038: renamed from `districts` / `zip_district` to
 * `nces_districts` / `zip_nces_district` after the first names
 * collided with an existing production `districts` table that uses
 * a different schema (state_code + nces_district_id rather than
 * state + nces_id). The legacy table is intentionally left alone;
 * we publish a parallel NCES-anchored set under distinct names.
 *
 * Sourced from NCES Common Core of Data (CCD) and EDGE geocode. Seeded
 * by `scripts/seed-nces-districts.mjs`. Read-only from the application
 * tier; rows are never mutated at request time.
 *
 * `nces_districts` is keyed by NCES `lea_id` (string, 7 digits) so we
 * can round-trip identity with public federal data and survive
 * cross-year district boundary changes. `zip_nces_district` is a
 * many-to-many: real US zips often span multiple districts;
 * `dominant` flags the highest-coverage match for the cheap default.
 * `weight` is the population-weighted overlap from EDGE
 * (`0.0`..`1.0`), used to rank the disambiguation list when a parent
 * picks from the override.
 */
import { pgTable, varchar, real, boolean, timestamp, index, bigserial, uuid, check } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export const ncesDistricts = pgTable(
  "nces_districts",
  {
    /** NCES Local Education Agency ID (`lea_id` / `leaid`). 7-digit string. */
    ncesId: varchar("nces_id", { length: 16 }).primaryKey(),
    name: varchar("name", { length: 255 }).notNull(),
    state: varchar("state", { length: 2 }).notNull(),
    countyFips: varchar("county_fips", { length: 5 }),
    /** CCD `lea_type`: 1=regular, 2=supervisory, 3=non-op, etc. Kept as string for forward-compat. */
    leaType: varchar("lea_type", { length: 8 }),
    city: varchar("city", { length: 100 }),
    /** Optional convenience for parent-facing rendering. */
    websiteUrl: varchar("website_url", { length: 500 }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [
    index("idx_nces_districts_state").on(table.state),
    index("idx_nces_districts_name").on(table.name),
  ],
);

export const zipNcesDistrict = pgTable(
  "zip_nces_district",
  {
    /** 5-digit US zip. Composite PK with `nces_id` (one zip → many districts). */
    zip: varchar("zip", { length: 5 }).notNull(),
    ncesId: varchar("nces_id", { length: 16 })
      .references(() => ncesDistricts.ncesId)
      .notNull(),
    /** EDGE population-weighted overlap (0..1). Higher = more of the zip's population sits in this district. */
    weight: real("weight").notNull().default(0),
    /** True for the single highest-weight district per zip. Cheap default for the auto-fill path. */
    dominant: boolean("dominant").notNull().default(false),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("idx_zip_nces_district_zip").on(table.zip),
    index("idx_zip_nces_district_dominant").on(table.zip, table.dominant),
  ],
);

/**
 * District-id aliases (BX10, migration 0349). The NCES LEAID is the ONE
 * canonical district id; this table maps every other id family AIVO has
 * persisted onto it:
 *   - `catalogue_slug` — curriculum-svc catalogue ids ("tx-houston-isd"),
 *   - `legacy_static`  — identity-svc's old static prefix-map ids ("HISD"),
 *   - `nces`           — a canonical LEAID's self row ("4823640").
 * Rows are generated from in-repo data only by
 * `scripts/build-district-id-aliases.mjs` (same rows as
 * `data/nces/district-id-aliases.json`) and seeded by the migration.
 * No FK to `nces_districts`: that table depends on an operator seed step.
 */
export const DISTRICT_ID_ALIAS_KINDS = ["nces", "legacy_static", "catalogue_slug"] as const;
export type DistrictIdAliasKind = (typeof DISTRICT_ID_ALIAS_KINDS)[number];

export const districtIdAliases = pgTable(
  "district_id_aliases",
  {
    alias: varchar("alias", { length: 100 }).primaryKey(),
    /** Canonical 7-digit NCES LEAID. */
    canonicalNcesId: varchar("canonical_nces_id", { length: 16 }).notNull(),
    /** nces | legacy_static | catalogue_slug */
    kind: varchar("kind", { length: 24 }).notNull(),
    /** Where the pair comes from (file + match evidence). */
    source: varchar("source", { length: 255 }).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("idx_district_id_aliases_canonical").on(table.canonicalNcesId),
    check("district_id_aliases_kind_chk", sql`${table.kind} IN ('nces', 'legacy_static', 'catalogue_slug')`),
    check("district_id_aliases_leaid_chk", sql`${table.canonicalNcesId} ~ '^[0-9]{7}$'`),
    check(
      "district_id_aliases_nces_self_chk",
      sql`${table.kind} <> 'nces' OR ${table.alias} = ${table.canonicalNcesId}`,
    ),
  ],
);

/**
 * Restore log for the 0349 backfill: one row per `learners.district_id` /
 * DISTRICT-scope `curriculum_assignments.scope_id` / DISTRICT-scope
 * `school_calendars.scope_id` value the migration changed. `outcome` is
 * `rewritten` (alias -> canonical LEAID) or `unverified_prefix_guess` (a
 * learner's legacy_static id whose LEAID the learner's own ZIP does not
 * overlap: withdrawn to NULL, with the guessed `previous_name`; the family
 * picks at affiliation). The down migration restores from it; operators
 * count affected rows from it.
 */
export const DISTRICT_ID_BACKFILL_OUTCOMES = ["rewritten", "unverified_prefix_guess"] as const;
export type DistrictIdBackfillOutcome = (typeof DISTRICT_ID_BACKFILL_OUTCOMES)[number];

export const districtIdBackfillLog = pgTable(
  "district_id_backfill_log",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    /** learners | curriculum_assignments | school_calendars */
    tableName: varchar("table_name", { length: 64 }).notNull(),
    rowId: uuid("row_id").notNull(),
    previousValue: varchar("previous_value", { length: 128 }).notNull(),
    /** learners.district_name before a withdrawn guess (NULL otherwise). */
    previousName: varchar("previous_name", { length: 255 }),
    /** The alias's canonical LEAID (written for `rewritten`; NOT written for a withdrawn guess). */
    canonicalValue: varchar("canonical_value", { length: 16 }).notNull(),
    aliasKind: varchar("alias_kind", { length: 24 }).notNull(),
    outcome: varchar("outcome", { length: 32 }).notNull().default("rewritten"),
    backfilledAt: timestamp("backfilled_at").defaultNow().notNull(),
  },
  (table) => [
    check(
      "district_id_backfill_log_outcome_chk",
      sql`${table.outcome} IN ('rewritten', 'unverified_prefix_guess')`,
    ),
  ],
);
