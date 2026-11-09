import { sql } from "drizzle-orm";
import {
  pgTable,
  uuid,
  varchar,
  timestamp,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { tenants } from "./tenants.js";
import { users } from "./users.js";
import { schools } from "./district.js";

/**
 * School-scoped role assignments (ADMIN-SCOPE-001 / sections 5 + 7 of
 * docs/admin-review).
 *
 * `users.school_id` is a single-school pin — fine for the simple case where a
 * principal owns one school, but it can't express:
 *   - A SPED lead who covers multiple schools in a district.
 *   - A school admin who temporarily covers an additional school.
 *   - A school admin who's been moved between schools (assignment history).
 *
 * This table is the authoritative store for those assignments. The legacy
 * `users.school_id` keeps working as the "primary" school (the JWT
 * `schoolId` claim is still derived from it for wire compatibility); this
 * table carries the FULL set so identity-svc + the BFF can list every
 * school an admin may act on. Soft-deletes (`removedAt`) preserve history,
 * and the partial unique index keeps "active" rows free of duplicates
 * while allowing a removed-then-re-added cycle.
 *
 * Scope is enforced server-side: the assignments lookup is always
 * tenant-filtered (`tenantId`) so a cross-tenant lookup leak is impossible.
 */
export const schoolAdminAssignments = pgTable(
  "school_admin_assignments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    /**
     * The role this assignment scopes. Currently SCHOOL_ADMIN or SPED_LEAD.
     * Varchar (not the user_role enum) so adding a new school-scoped role
     * doesn't require a coupled enum migration.
     */
    role: varchar("role", { length: 40 }).notNull(),
    assignedAt: timestamp("assigned_at", { withTimezone: true }).defaultNow().notNull(),
    /**
     * The actor (platform-admin, district-admin, or self via a system
     * backfill) who created this assignment. FK is nullable on delete to
     * preserve history when the assigning admin is removed.
     */
    assignedBy: uuid("assigned_by").references(() => users.id, { onDelete: "set null" }),
    removedAt: timestamp("removed_at", { withTimezone: true }),
    removedBy: uuid("removed_by").references(() => users.id, { onDelete: "set null" }),
  },
  (t) => [
    // Hot path: list every active school for a given user.
    index("idx_school_admin_assignments_user_active").on(t.userId, t.removedAt),
    // Hot path: list every active admin for a given school (used by the
    // school dashboard's "staff" view to show co-administrators).
    index("idx_school_admin_assignments_school_active").on(t.schoolId, t.role, t.removedAt),
    // Cross-tenant filter for tenant-scoped admin listings.
    index("idx_school_admin_assignments_tenant").on(t.tenantId, t.role),
    // Active assignments are unique on (user, school, role); soft-deleted
    // rows are excluded so a re-add after removal doesn't collide. Drizzle
    // emits this as a partial unique index in the migration SQL below.
    uniqueIndex("uq_school_admin_assignments_active")
      .on(t.userId, t.schoolId, t.role)
      .where(sql`removed_at IS NULL`),
  ],
);

export type SchoolAdminAssignmentRow = typeof schoolAdminAssignments.$inferSelect;
export type SchoolAdminAssignmentInsert = typeof schoolAdminAssignments.$inferInsert;
