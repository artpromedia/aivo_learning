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

/**
 * Multi-workspace admin membership (DISTRICT-ADMIN multi-tenant switching).
 *
 * `users.tenant_id` is a single "home" tenant — correct for the common case
 * where an admin operates one district/program. It cannot express an admin who
 * legitimately operates MORE than one organization (e.g. an NGO coordinator who
 * runs two sponsored programs, or a shared services administrator covering
 * several districts).
 *
 * This table is the authoritative store of the EXTRA tenants a user may act in.
 * The home tenant (`users.tenant_id`) remains implicit and is always included
 * by the memberships read — this table only holds the additional grants, so a
 * single-tenant admin has zero rows here and sees no workspace switcher.
 *
 * Security: switching workspace re-scopes the user's access token to the target
 * tenant. The switch endpoint authorizes the move SERVER-SIDE against this table
 * (the target must be the home tenant or an `active` row here) before minting a
 * token for the new tenant — a client can never widen its own scope. `role` is
 * the role the user holds in THAT tenant (it may differ per tenant), and is the
 * role baked into the re-scoped token. Stored as varchar (not the user_role
 * enum) so adding a role never requires a coupled enum migration.
 */
export const tenantMemberships = pgTable(
  "tenant_memberships",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    /** The role the user holds in this tenant (baked into the re-scoped token). */
    role: varchar("role", { length: 40 }).notNull(),
    /** `active` | `suspended` | `revoked`. Only `active` grants a switch. */
    status: varchar("status", { length: 20 }).notNull().default("active"),
    grantedBy: uuid("granted_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    // Hot path: list every membership for a given user (the switcher).
    index("idx_tenant_memberships_user").on(t.userId, t.status),
    // Reverse lookup: every user with a membership in a given tenant.
    index("idx_tenant_memberships_tenant").on(t.tenantId, t.status),
    // A user has at most one membership row per tenant.
    uniqueIndex("uq_tenant_memberships_user_tenant").on(t.userId, t.tenantId),
  ],
);

export type TenantMembershipRow = typeof tenantMemberships.$inferSelect;
export type TenantMembershipInsert = typeof tenantMemberships.$inferInsert;
