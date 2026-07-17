/**
 * Shared, distributed rate-limit token bucket (migration 0153).
 *
 * One row per (scope, subject) window. Consumed via @aivo/rate-limit's
 * atomic INSERT ... ON CONFLICT DO UPDATE. Replaces the per-process JS Map
 * limiters that could not hold across replicas.
 */
import { integer, pgTable, timestamp, uniqueIndex, varchar } from "drizzle-orm/pg-core";

export const rateLimits = pgTable(
  "rate_limits",
  {
    scope: varchar("scope", { length: 64 }).notNull(),
    subject: varchar("subject", { length: 255 }).notNull(),
    count: integer("count").notNull().default(0),
    resetAt: timestamp("reset_at", { withTimezone: true }).notNull(),
  },
  (t) => ({
    pk: uniqueIndex("rate_limits_pk").on(t.scope, t.subject),
  }),
);
