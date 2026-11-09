/**
 * Web hand-offs (round 2 / D2, migration 0375): a task the mobile app hands
 * to the web app, and the web app's completion of it.
 *
 * One row per hand-off, owned by family-svc. It is minted by the
 * authenticated principal, bound to that principal for its whole life,
 * short-lived (`expiresAt`) and single-use: `state` leaves `pending` exactly
 * once, to `completed` (the web completion call) or `cancelled` (the mobile
 * app). `expired` is derived on read (pending and past `expiresAt`), never
 * stored.
 */
import { index, pgTable, text, timestamp, uuid, varchar } from "drizzle-orm/pg-core";
import { tenants } from "./tenants.js";

export const WEB_HANDOFF_STORED_STATES = ["pending", "completed", "cancelled"] as const;
export const WEB_HANDOFF_OUTCOMES = ["succeeded", "failed", "abandoned"] as const;

export const webHandoffs = pgTable(
  "web_handoffs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id)
      .notNull(),
    principalUserId: uuid("principal_user_id").notNull(),
    principalRole: varchar("principal_role", { length: 32 }).notNull(),
    purpose: varchar("purpose", { length: 40 }).notNull(),
    targetPath: text("target_path").notNull(),
    learnerId: uuid("learner_id"),
    state: varchar("state", { length: 16 }).notNull().default("pending"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    createOperationId: uuid("create_operation_id"),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    outcome: varchar("outcome", { length: 16 }),
    resultRefType: varchar("result_ref_type", { length: 64 }),
    resultRefId: varchar("result_ref_id", { length: 128 }),
    /** sha256 of the canonical completion body, so a repeat is recognised as the same completion. */
    completionDigest: varchar("completion_digest", { length: 64 }),
    completionOperationId: uuid("completion_operation_id"),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    cancelOperationId: uuid("cancel_operation_id"),
  },
  (t) => [index("idx_web_handoffs_principal_created").on(t.tenantId, t.principalUserId, t.createdAt)],
);

export type WebHandoffRow = typeof webHandoffs.$inferSelect;
