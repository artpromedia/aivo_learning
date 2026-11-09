/**
 * Data residency (compliance). Turns the passive `data_residency` label into real enforcement: each
 * tenant declares a home region and the regions its data may be processed in; access from / transfer
 * to other regions is evaluated against that policy. Ported from the legacy residency-svc.
 */
import { pgTable, text, boolean, index } from "drizzle-orm/pg-core";
import { pk, tenantCol, updatedAt } from "./_shared";

export const tenantResidency = pgTable(
  "tenant_residency",
  {
    id: pk(),
    tenantId: tenantCol(),
    homeRegion: text("home_region").notNull().default("us"), // us | eu | in | africa
    allowedRegions: text("allowed_regions").array().notNull().default(["us"]),
    enforce: boolean("enforce").notNull().default(false),
    updatedAt: updatedAt(),
  },
  (t) => [index("tenant_residency_idx").on(t.tenantId)],
);

export type TenantResidencyRow = typeof tenantResidency.$inferSelect;
