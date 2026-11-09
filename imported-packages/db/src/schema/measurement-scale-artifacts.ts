/**
 * Calibration (scale) artifacts — implementation contract §5.8 (four-area
 * Discovery P02).
 *
 * One row per artifact VERSION (`measurement-scale-artifact/1`, @aivo/scoring
 * `MeasurementScaleArtifact`): what a reporting scale means, how θ maps onto
 * it, at what resolution, for which bank / estimator / population, backed by
 * which study and approval. A reporting-scale point is honest only through a
 * validated, pinned, applicable artifact; no production artifact ships.
 *
 *   * Written only by packages/db/scripts/import-scale-artifact.ts
 *     (validates with @aivo/scoring `validateScaleArtifact`, recomputes the
 *     digest, refuses to change an existing version).
 *   * `document` is the artifact exactly as imported minus `digest` and the
 *     withdrawal facts — every field the digest covers — so a loader
 *     recomputes the digest from the row; every other content column is a
 *     typed projection of it, CHECKed against it by the migration (the
 *     instants as the document's own ISO strings cast to timestamptz).
 *   * IMMUTABLE: the migration's trigger refuses every UPDATE except
 *     withdrawing a row once (`withdrawnAt` + `withdrawnReason`), and refuses
 *     DELETE and TRUNCATE.
 *   * `scope` `production` requires an approval; `test_only` artifacts are
 *     refused by every production / staging loader.
 *
 * Mirrors migration 0298_p02_measurement_scale_artifacts.sql.
 */
import {
  char,
  doublePrecision,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

export const measurementScaleArtifacts = pgTable(
  "measurement_scale_artifacts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** The artifact document's `artifactId` (contracts CalibrationArtifactRef.artifactId); unique. */
    artifactId: varchar("artifact_id", { length: 96 }).notNull(),
    artifactKey: varchar("artifact_key", { length: 96 }).notNull(),
    version: varchar("version", { length: 32 }).notNull(),
    /** `sha256:<hex64>` over the canonical document (recomputed at import and at load). */
    digest: char("digest", { length: 71 }).notNull(),
    /** test_only | production (contracts CALIBRATION_ARTIFACT_SCOPES). */
    scope: varchar("scope", { length: 16 }).notNull(),
    /** Canonical academic subject key (math / reading / writing). */
    subjectKey: text("subject_key").notNull(),
    /** Reporting unit (contracts MEASUREMENT_UNITS). */
    unit: varchar("unit", { length: 32 }).notNull(),
    /** { kind, sampleSize, studyRefs }. */
    method: jsonb("method").notNull(),
    /** Bank / estimator / population the calibration holds for. */
    applicability: jsonb("applicability").notNull(),
    /** Ordered, strictly increasing [{ theta, value }] knots. */
    conversion: jsonb("conversion").notNull(),
    /** Reporting granularity (every knot value is a multiple). */
    resolution: doublePrecision("resolution").notNull(),
    validityFrom: timestamp("validity_from", { withTimezone: true }).notNull(),
    validityTo: timestamp("validity_to", { withTimezone: true }),
    /** Approval (all three or none; required for production). */
    approvedBy: text("approved_by"),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    approvalRefs: jsonb("approval_refs"),
    /** The artifact document as imported, minus `digest` / `withdrawnAt` / `withdrawnReason`. */
    document: jsonb("document").notNull(),
    /** The only mutable facts: set once, together, to withdraw the artifact. */
    withdrawnAt: timestamp("withdrawn_at", { withTimezone: true }),
    withdrawnReason: text("withdrawn_reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    uqVersion: uniqueIndex("uq_measurement_scale_artifact_version").on(t.artifactKey, t.version),
    uqArtifactId: uniqueIndex("uq_measurement_scale_artifact_id").on(t.artifactId),
    uqDigest: uniqueIndex("uq_measurement_scale_artifact_digest").on(t.digest),
    subjectIdx: index("measurement_scale_artifacts_subject_idx").on(t.subjectKey, t.scope, t.withdrawnAt),
  }),
);
