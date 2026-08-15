/**
 * Model-plane deployment bindings (Workstream A8 + ADR 0018 receipt gate).
 *
 * Faithful drizzle mirror of the EXISTING model_deployment_bindings table
 * (closes audit gap EP-44 — the table previously lived only in migrations
 * 0201_model_deployment_bindings.sql and 0215_binding_receipt_gate.sql and
 * was invisible to the schema-migration parity test and TS consumers).
 * This file changes NOTHING about the table; it only maps it:
 *   * 0201: one row per ModelDeploymentBinding (contracts package) — exact
 *     artifact digest, promotion stage, the scorecard that justifies the
 *     stage, the authenticated gateway route, and the rollback target.
 *     The gateway serves ONLY from active rows.
 *   * 0215: the receipt gate. receipt_status is 'verified' (CHECK: receipt
 *     + receipt_digest present) or 'unverified_legacy' (pre-gate rows —
 *     visible, named, barred from further promotion; never silently
 *     grandfathered as verified).
 *   * NOTE: timestamps here are WITHOUT time zone (0201 predates the
 *     timestamptz convention) — mirrored as-is, not "fixed".
 */
import { boolean, char, index, jsonb, pgTable, text, timestamp, varchar } from "drizzle-orm/pg-core";

export const modelDeploymentBindings = pgTable(
  "model_deployment_bindings",
  {
    deploymentId: text("deployment_id").primaryKey(),
    modelId: text("model_id").notNull(),
    modelVersion: text("model_version").notNull(),
    /** sha256:<hex> of the bound artifact (text in 0201, not char(71)). */
    artifactDigest: text("artifact_digest").notNull(),
    /** DEPLOYMENT_STAGES: offline | shadow | staging | canary | production */
    stage: text("stage").notNull(),
    /** The scorecard justifying the stage (with evaluation data origin). */
    scorecard: jsonb("scorecard").notNull(),
    gatewayRoute: text("gateway_route").notNull(),
    /** timestamp WITHOUT time zone — 0201 as shipped. */
    activatedAt: timestamp("activated_at").notNull().defaultNow(),
    rollbackDeploymentId: text("rollback_deployment_id"),
    active: boolean("active").notNull().default(true),
    /** timestamp WITHOUT time zone — 0201 as shipped. */
    createdAt: timestamp("created_at").notNull().defaultNow(),
    /** 0215: verified SIGNED TrainingReceipt document. */
    receipt: jsonb("receipt"),
    receiptDigest: char("receipt_digest", { length: 71 }),
    /** verified | unverified_legacy (CHECKs in 0215). */
    receiptStatus: varchar("receipt_status", { length: 20 }).notNull(),
  },
  (t) => [index("model_deployment_bindings_model_idx").on(t.modelId, t.stage, t.active)],
);

export type ModelDeploymentBindingRow = typeof modelDeploymentBindings.$inferSelect;
