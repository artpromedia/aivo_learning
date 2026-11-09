/**
 * Guardian resource library — per-user saved resources.
 *
 * The editorial resource content itself lives in the i18n catalogs (single
 * source of truth for copy + translations) and is SERVED to clients by
 * /api/parent/resources, so mobile renders server-provided content instead of
 * bundling it. What must be durable per user — which resources a
 * parent/caregiver saved — lives here. No fabricated "saved" fixtures: an
 * empty table renders an honest empty state.
 */
import { pgTable, text, index, uniqueIndex } from "drizzle-orm/pg-core";
import { pk, tenantCol, createdAt } from "./_shared";

export const savedResources = pgTable(
  "saved_resources",
  {
    id: pk(),
    tenantId: tenantCol(),
    /** The saving guardian/caregiver (session user id). */
    userId: text("user_id").notNull(),
    /** Catalog key of the saved item (library entry key or recommendation id). */
    resourceKey: text("resource_key").notNull(),
    /** Title snapshot at save time so the row survives catalog copy edits. */
    title: text("title").notNull().default(""),
    /** Category key (resource-library taxonomy) for the Tag tint. */
    category: text("category").notNull().default(""),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("saved_resources_user_key_uq").on(t.userId, t.resourceKey),
    index("saved_resources_user_idx").on(t.userId),
    index("saved_resources_tenant_idx").on(t.tenantId),
  ],
);
