/**
 * Reviewed curriculum crosswalks (CC-26) — the append-only, content-addressed
 * ledger of how one standard of one authority edition relates to one
 * standard of another edition, and who said so.
 *
 * Truth rules (docs/curriculum-global-sync/CROSSWALKS.md):
 *   * A row with `status = 'candidate'` is SIMILARITY OUTPUT: its relation is
 *     `needs_review`, its band is `candidate_*`, it names no reviewer and is
 *     never learner-facing. The CHECK constraints in migration 0254 refuse
 *     every other combination, so a score can never be stored as an
 *     equivalence.
 *   * A learner-facing mapping (`learnerFacingEligible = true`) is
 *     `reviewed_approved` with an equivalent / broader / narrower relation,
 *     recorded by a `curriculum_expert` who is not the candidate generator,
 *     and not `reviewed_disputed`.
 *   * Rows are IMMUTABLE (append-only trigger): a review, an abstention or a
 *     stale mark is a NEW row naming its predecessor (`supersedesCrosswalkId`,
 *     at most one successor per record). A successor continues its own chain
 *     (the predecessor's `lineageId`, `recordVersion + 1` — row trigger
 *     `curriculum_crosswalks_chain_link`). `supersededBy` is derived by readers.
 *   * `crosswalkId` is the content address of `recordDigest`
 *     (`'cw-' || first 32 hex`); the full wire record lives in `record`.
 *   * Rights are separate: `record` may carry source-card decision REFERENCES
 *     and the fixed `rights.independence` marker, never a training flag.
 *   * Both editions are FKs into the CC-12 graph (exact version evidence).
 *
 * Mirrors migration 0254_curriculum_crosswalks.sql. curriculum-svc
 * (`crosswalks.py`, `store.py`) is the producer; TypeScript services read.
 */
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  timestamp,
  uniqueIndex,
  varchar,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { curriculumAuthorities, curriculumAuthorityVersions } from "./curriculum-authority.js";

/** Relations accepted by the CHECK constraint in migration 0254. */
export const CURRICULUM_CROSSWALK_RELATIONS = [
  "equivalent",
  "broader",
  "narrower",
  "overlaps",
  "prerequisite",
  "progression",
  "no_match",
  "needs_review",
] as const;

/** Relations a planner may ground on — only on `reviewed_approved` rows. */
export const CURRICULUM_CROSSWALK_LEARNER_FACING_RELATIONS = ["equivalent", "broader", "narrower"] as const;

export const CURRICULUM_CROSSWALK_STATUSES = [
  "candidate",
  "reviewed_approved",
  "reviewed_rejected",
  "stale_needs_review",
] as const;

/** Bands a candidate may carry — the prefix makes them unmistakable. */
export const CURRICULUM_CROSSWALK_CANDIDATE_BANDS = [
  "candidate_strong",
  "candidate_moderate",
  "candidate_weak",
] as const;

/** Bands only a review can produce. */
export const CURRICULUM_CROSSWALK_REVIEWED_BANDS = [
  "reviewed_confirmed",
  "reviewed_qualified",
  "reviewed_disputed",
  "reviewed_rejected",
] as const;

/** The only role the decisive reviewer may hold. */
export const CURRICULUM_CROSSWALK_REVIEWER_ROLE = "curriculum_expert" as const;

/** Fixed marker `record.rights.independence` must carry. */
export const CURRICULUM_CROSSWALK_RIGHTS_INDEPENDENCE = "crosswalk_permission_is_not_a_training_right" as const;

export const curriculumCrosswalks = pgTable(
  "curriculum_crosswalks",
  {
    /** Content address: `'cw-' + recordDigest hex[0..32)`. */
    crosswalkId: varchar("crosswalk_id", { length: 64 }).primaryKey(),
    /** Identity of the (source edition+standard, target edition+standard) pair a chain shares. */
    lineageId: varchar("lineage_id", { length: 64 }).notNull(),
    /** 1 for the first record of a chain; each successor increments. */
    recordVersion: integer("record_version").notNull(),
    sourceAuthorityId: varchar("source_authority_id", { length: 64 })
      .notNull()
      .references(() => curriculumAuthorities.authorityId),
    sourceAuthorityVersionId: varchar("source_authority_version_id", { length: 128 })
      .notNull()
      .references(() => curriculumAuthorityVersions.versionId),
    sourceStandardId: varchar("source_standard_id", { length: 256 }).notNull(),
    targetAuthorityId: varchar("target_authority_id", { length: 64 })
      .notNull()
      .references(() => curriculumAuthorities.authorityId),
    targetAuthorityVersionId: varchar("target_authority_version_id", { length: 128 })
      .notNull()
      .references(() => curriculumAuthorityVersions.versionId),
    targetStandardId: varchar("target_standard_id", { length: 256 }).notNull(),
    relation: varchar("relation", { length: 24 }).notNull(),
    status: varchar("status", { length: 32 }).notNull(),
    confidenceBand: varchar("confidence_band", { length: 32 }).notNull(),
    algorithmVersion: varchar("algorithm_version", { length: 64 }).notNull(),
    /** Approved embedding model that contributed, else NULL (no model is approved today). */
    modelVersion: varchar("model_version", { length: 128 }),
    generatedBy: varchar("generated_by", { length: 128 }).notNull(),
    generatedAt: timestamp("generated_at", { withTimezone: true }).notNull(),
    /** Last decisive reviewer; NULL on candidates. Never equals `generatedBy`. */
    reviewer: varchar("reviewer", { length: 128 }),
    reviewerRole: varchar("reviewer_role", { length: 64 }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    /** Forward link only; `supersededBy` is derived by readers, never stored. */
    supersedesCrosswalkId: varchar("supersedes_crosswalk_id", { length: 64 }).references(
      (): AnyPgColumn => curriculumCrosswalks.crosswalkId,
    ),
    /** `{kind, authorityVersionId, supersededByVersionId, detail}` on stale rows. */
    staleReason: jsonb("stale_reason"),
    learnerFacingEligible: boolean("learner_facing_eligible").notNull().default(false),
    /** The full `CurriculumCrosswalkRecord` wire shape. */
    record: jsonb("record").notNull(),
    /** `sha256:<hex>` over the stored fields. */
    recordDigest: varchar("record_digest", { length: 80 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("curriculum_crosswalks_lineage_idx").on(t.lineageId, t.recordVersion),
    index("curriculum_crosswalks_source_idx").on(t.sourceAuthorityVersionId, t.sourceStandardId),
    index("curriculum_crosswalks_target_idx").on(t.targetAuthorityVersionId, t.targetStandardId),
    index("curriculum_crosswalks_status_idx").on(t.status, t.learnerFacingEligible),
    // A record is superseded by at most one successor.
    uniqueIndex("curriculum_crosswalks_supersedes_uq")
      .on(t.supersedesCrosswalkId)
      .where(sql`${t.supersedesCrosswalkId} IS NOT NULL`),
  ],
);
