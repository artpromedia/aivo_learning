import {
  pgTable,
  text,
  jsonb,
  uuid,
  timestamp,
  index,
  check,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
export const modelServingCapacityPools = pgTable(
  "model_serving_capacity_pools",
  { id: text("id").primaryKey(), policy: jsonb("policy").notNull() },
);
export const modelServingCapacityRequests = pgTable(
  "model_serving_capacity_requests",
  {
    id: uuid("id").primaryKey(),
    poolId: text("pool_id")
      .notNull()
      .references(() => modelServingCapacityPools.id),
    tenantBoundary: text("tenant_boundary").notNull(),
    workloadClass: text("workload_class").notNull(),
    state: text("state").notNull().default("queued"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    deadlineAt: timestamp("deadline_at", { withTimezone: true }).notNull(),
    activeAt: timestamp("active_at", { withTimezone: true }),
    leaseUntil: timestamp("lease_until", { withTimezone: true }),
  },
  (t) => [
    index("model_serving_capacity_pool_state_idx").on(
      t.poolId,
      t.state,
      t.tenantBoundary,
    ),
    check(
      "model_serving_capacity_requests_workload_class_check",
      sql`${t.workloadClass} IN ('interactive','background')`,
    ),
    check(
      "model_serving_capacity_requests_state_check",
      sql`${t.state} IN ('queued','active','released','expired')`,
    ),
  ],
);
