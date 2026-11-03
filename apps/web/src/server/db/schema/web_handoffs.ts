import { pgTable, text, timestamp, index } from "drizzle-orm/pg-core";

export const webHandoffs = pgTable("web_handoffs", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull(),
  actorUserId: text("actor_user_id").notNull(),
  destination: text("destination").notNull(),
  issuedAt: timestamp("issued_at", { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  completedAt: timestamp("completed_at", { withTimezone: true }),
}, (t) => [index("web_handoffs_actor_issued_idx").on(t.tenantId, t.actorUserId, t.issuedAt)]);
