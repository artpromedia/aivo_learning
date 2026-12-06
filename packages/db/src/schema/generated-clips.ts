import type { ClipGateReceipt } from "@aivo/aivo-intelligence-contracts";
import { date, integer, jsonb, numeric, pgTable, primaryKey, text, timestamp, varchar } from "drizzle-orm/pg-core";

/** Reusable clips contain no learner identity. Scope matches the source explainer. */
export const generatedClipAssets = pgTable(
  "generated_clip_assets",
  {
    contentScope: varchar("content_scope", { length: 160 }).notNull(),
    objectiveCode: varchar("objective_code", { length: 128 }).notNull(),
    deliveryLevel: varchar("delivery_level", { length: 32 }).notNull(),
    locale: varchar("locale", { length: 35 }).notNull(),
    scriptHash: varchar("script_hash", { length: 71 }).notNull(),
    modelSlug: varchar("model_slug", { length: 100 }).notNull(),
    storageKey: text("storage_key").notNull(),
    checksum: varchar("checksum", { length: 71 }).notNull(),
    durationMs: integer("duration_ms").notNull(),
    gateReceipt: jsonb("gate_receipt").$type<ClipGateReceipt>().notNull(),
    status: text("status", { enum: ["approved", "retired"] }).notNull().default("approved"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    retiredAt: timestamp("retired_at", { withTimezone: true }),
    retirementReason: text("retirement_reason"),
  },
  (t) => [
    primaryKey({
      name: "generated_clip_assets_pk",
      columns: [t.contentScope, t.objectiveCode, t.deliveryLevel, t.locale, t.scriptHash, t.modelSlug],
    }),
  ],
);

/** Reservations are shared across workers and charged to a tenant on its UTC day. */
export const videoGenerationBudgetLedger = pgTable(
  "video_generation_budget_ledger",
  {
    tenantId: varchar("tenant_id", { length: 128 }).notNull(),
    day: date("day").notNull(),
    reservedUsd: numeric("reserved_usd").notNull().default("0"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ name: "video_generation_budget_ledger_pk", columns: [t.tenantId, t.day] })],
);
