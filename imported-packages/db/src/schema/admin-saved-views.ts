import {
  pgTable,
  uuid,
  varchar,
  timestamp,
  index,
  uniqueIndex,
  jsonb,
  boolean,
} from "drizzle-orm/pg-core";
import { tenants } from "./tenants.js";
import { users } from "./users.js";
import { schools } from "./district.js";

/**
 * Durable saved directory views (admin-estate Prompt 5, item 8).
 *
 * A saved view is a NAMED QUERY over one admin directory surface — the
 * filters, search text, sort, column choices and page size an administrator
 * uses often — persisted server-side so it survives logout/login and follows
 * the administrator across devices (localStorage does neither).
 *
 * Scope model:
 *   - Every view is pinned to a tenant AND a campus (`schoolId`): the two
 *     shipping surfaces (school learner + staff directories) are always
 *     campus-scoped, and a view saved for Lincoln Elementary must never
 *     surface at Roosevelt Middle.
 *   - `ownerId` is the administrator who saved it. Personal views are
 *     visible to their owner only.
 *   - `shared = true` publishes the view to every administrator of that
 *     campus + surface. Publishing (and deleting another owner's shared
 *     view) is permission-gated in identity-svc — a view's QUERY is only
 *     UI state, but pushing defaults onto colleagues is a management act.
 *
 * `query` stores the surface's URL-parameter representation (string keys →
 * string values), NOT parsed structures: applying a view replays those
 * params through the surface's existing validator, so a stale or hand-edited
 * row can never crash a directory — unknown keys and bad values coerce to
 * defaults exactly like a mangled URL would.
 */
export const adminSavedViews = pgTable(
  "admin_saved_views",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** Directory surface key, e.g. "school-learners" | "school-staff". */
    surface: varchar("surface", { length: 64 }).notNull(),
    label: varchar("label", { length: 80 }).notNull(),
    /** URL-param representation of the view (string → string). */
    query: jsonb("query").notNull(),
    shared: boolean("shared").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    // Hot path: everything visible on one surface of one campus (owner's
    // personal views + the campus's shared views are both under this scope).
    index("idx_admin_saved_views_scope").on(t.tenantId, t.schoolId, t.surface),
    // Saving under an existing label is an UPDATE of that view, enforced
    // even against concurrent saves.
    uniqueIndex("uq_admin_saved_views_owner_label").on(
      t.ownerId,
      t.schoolId,
      t.surface,
      t.label,
    ),
  ],
);

export type AdminSavedViewRow = typeof adminSavedViews.$inferSelect;
export type AdminSavedViewInsert = typeof adminSavedViews.$inferInsert;
