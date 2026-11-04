import { pgTable, uuid, varchar, timestamp, jsonb, text, integer } from "drizzle-orm/pg-core";
import { tenantTypeEnum } from "./enums.js";

export const tenants = pgTable("tenants", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  type: tenantTypeEnum("type").notNull().default("B2C_FAMILY"),
  // Licensing model (sprint task #12). Distinguishes:
  //   - B2C_PARENT_PAY: parent-pay, single-learner, no district seat
  //     allotment. Default for B2C_FAMILY tenants.
  //   - B2B_SEAT_LICENSED: district-licensed, multi-learner, capped
  //     by seat_limit. Default for B2B_SCHOOL / B2B_DISTRICT tenants.
  // Stored as varchar so we can grow the model without migrating an
  // enum. Default backfilled from `type` for existing rows.
  licensingTier: varchar("licensing_tier", { length: 30 }),
  // Maximum learner seats allowed under this tenant. NULL means
  // unlimited (used for B2C_PARENT_PAY where the cap is enforced
  // separately as 1 learner per parent).
  seatLimit: integer("seat_limit"),
  settings: jsonb("settings").default({}),
  // Adult-authentication routing policy for this tenant (ADR 0022):
  //   - "legacy": password/SSO via identity-svc only (default; all existing
  //     district tenants stay here until explicitly migrated).
  //   - "dual":  both legacy and Clerk sign-in accepted (pilot cohorts).
  //   - "clerk": Clerk is the only adult sign-in; legacy password login is
  //     refused (break-glass excepted). Learner PIN is unaffected in every
  //     mode. Stored as varchar + CHECK so the set can grow without an enum
  //     migration.
  authProvider: varchar("auth_provider", { length: 16 }).default("legacy").notNull(),
  status: varchar("status", { length: 20 }).default("active"),
  // SEC-4 (migration 0382): the tenant's legal jurisdiction for sensitive
  // whole-learner content — ISO 3166-1 alpha-2 country and optional ISO
  // 3166-2 subdivision. Platform-set (verification review / platform
  // admin), never by the district itself. NULL = unknown ⇒ nothing
  // sensitive is ever served.
  jurisdictionCountry: varchar("jurisdiction_country", { length: 2 }),
  jurisdictionSubdivision: varchar("jurisdiction_subdivision", { length: 6 }),
  // SEC-4 (migration 0383): verification of SELF-REGISTERED district /
  // school tenants. pending | verified | rejected. Existing and
  // platform-provisioned tenants are `verified` (the default). A tenant that
  // is not verified cannot hold learners (trigger on learners) or act as the
  // school consent authority. Set by the platform review queue only.
  verificationStatus: varchar("verification_status", { length: 16 }).default("verified").notNull(),
  verificationRequestedAt: timestamp("verification_requested_at", { withTimezone: true }),
  verificationDecidedAt: timestamp("verification_decided_at", { withTimezone: true }),
  verificationDecidedBy: uuid("verification_decided_by"),
  verificationReason: text("verification_reason"),
  suspendedAt: timestamp("suspended_at"),
  suspensionReason: text("suspension_reason"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});
