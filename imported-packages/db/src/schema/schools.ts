import { index, jsonb, pgTable, text, timestamp, uuid, varchar, integer, unique } from "drizzle-orm/pg-core";
import { tenants } from "./tenants.js";

/**
 * School is kept in its own module because both district records and learner
 * records reference it. Co-locating it with district records created a
 * district -> learners -> district ESM cycle that could fail during startup.
 */
export const schools = pgTable(
  "schools",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id)
      .notNull(),
    name: varchar("name", { length: 255 }).notNull(),
    address: text("address"),
    city: varchar("city", { length: 100 }),
    state: varchar("state", { length: 50 }),
    zip: varchar("zip", { length: 20 }),
    phone: varchar("phone", { length: 50 }),
    principalName: varchar("principal_name", { length: 255 }),
    principalEmail: varchar("principal_email", { length: 255 }),
    enrollmentCapacity: integer("enrollment_capacity"),
    gradeLevels: jsonb("grade_levels").default([]),
    status: varchar("status", { length: 20 }).default("active"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [
    index("idx_schools_tenant").on(table.tenantId),
    unique("schools_id_tenant_id_unique").on(table.id, table.tenantId),
  ],
);
