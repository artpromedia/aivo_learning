import { pgTable, uuid, timestamp, boolean, index } from "drizzle-orm/pg-core";
import { tenants } from "./tenants.js";
import { schools } from "./schools.js";

/**
 * Explicit legacy-id mapping for single-school ("school IS a tenant")
 * deployments — school-scope canonicalization
 * (docs/school-scope-canonicalization.md).
 *
 * Historically, B2B_SCHOOL tenants had no `schools` row: the tenant id was
 * used AS the school id, and school-scoped routes authorized with the
 * equality `payload.tenantId === :schoolId`. That equality is banned. This
 * table is the durable, auditable replacement: one row per legacy
 * school-tenant, mapping the id that used to double as a school id
 * (`legacy_tenant_id`) to the canonical `schools` row that now represents
 * that tenant's sole campus.
 *
 * Resolution contract (`resolveSchoolAccessContext` in @aivo/db):
 *   1. a requested school id that matches `schools.id` resolves directly;
 *   2. otherwise a match on `legacy_tenant_id` here resolves to `school_id`
 *      — the request is served under the CANONICAL id from then on;
 *   3. otherwise (pre-migration data only) a `tenants` row of type
 *      B2B_SCHOOL is accepted as its own sole campus.
 * Every step verifies tenant ownership independently; no step compares the
 * school id to the caller's tenant id.
 *
 * `created_school` records whether migration 0234 CREATED the canonical
 * `schools` row (true) or found one already present (false) — the down
 * migration uses it to remove exactly what the up migration added.
 */
export const schoolTenantAliases = pgTable(
  "school_tenant_aliases",
  {
    /** The legacy tenant id that historically doubled as the school id. */
    legacyTenantId: uuid("legacy_tenant_id")
      .primaryKey()
      .references(() => tenants.id, { onDelete: "cascade" }),
    /** The canonical school record for that tenant's sole campus. */
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    /**
     * The owning tenant. For a legacy school-tenant this equals
     * `legacy_tenant_id` — stored explicitly so consumers authorize against
     * a COLUMN, never by re-deriving the equality.
     */
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    /** True when migration 0234 created the schools row this maps to. */
    createdSchool: boolean("created_school").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("idx_school_tenant_aliases_school").on(t.schoolId),
    index("idx_school_tenant_aliases_tenant").on(t.tenantId),
  ],
);

export type SchoolTenantAliasRow = typeof schoolTenantAliases.$inferSelect;
