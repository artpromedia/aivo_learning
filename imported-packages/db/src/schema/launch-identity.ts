import { pgTable, uuid, varchar, integer, jsonb, timestamp, primaryKey, index } from "drizzle-orm/pg-core";
import { tenants } from "./tenants.js";
import { users } from "./users.js";
import { learners } from "./learners.js";

export const learnerProvisionOperations = pgTable("learner_provision_operations", {
  tenantId: uuid("tenant_id").notNull().references(() => tenants.id),
  actorId: uuid("actor_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  operationHash: varchar("operation_hash", { length: 64 }).notNull(),
  bodyHash: varchar("body_hash", { length: 64 }).notNull(),
  learnerId: uuid("learner_id").notNull().references(() => learners.id, { onDelete: "cascade" }),
  statusCode: integer("status_code").notNull(),
  responseJson: jsonb("response_json").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [primaryKey({ columns: [t.tenantId, t.actorId, t.operationHash] }), index("learner_provision_operations_learner_idx").on(t.learnerId)]);
