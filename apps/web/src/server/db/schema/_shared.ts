/**
 * Shared schema primitives — tenancy root + reusable column kits.
 *
 * Every domain table carries `tenant_id` (multi-tenant isolation, mirrored from the
 * legacy AIVO-LMS convention `tenant_id uuid().references(tenants.id).notNull()`).
 * IDs are app-generated UUIDs (portable across PGlite and Postgres 16).
 */
import { pgTable, text, timestamp, boolean } from "drizzle-orm/pg-core";

/** Primary-key column with an app-generated UUID default. */
export const pk = () => text("id").primaryKey().$defaultFn(() => crypto.randomUUID());
/** Tenant-scoping column — asserted on every tenant-scoped query (see core/tenant.ts). */
export const tenantCol = () => text("tenant_id").notNull();
export const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
export const updatedAt = () => timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();

/** Tenant root. type ∈ district | school | family. */
export const tenants = pgTable("tenants", {
  id: pk(),
  name: text("name").notNull(),
  type: text("type").notNull(),
  plan: text("plan").notNull().default("district"),
  createdAt: createdAt(),
});

/**
 * Learner directory (the child record). Tenant-scoped; the spine of IEP + progress.
 * Mirrors legacy `learners` (functioning level 1–5, guardian links).
 */
export const learners = pgTable("learners", {
  id: pk(),
  tenantId: tenantCol(),
  firstName: text("first_name").notNull(),
  lastName: text("last_name").notNull(),
  grade: text("grade").notNull().default("3"),
  caseManager: text("case_manager").notNull().default(""),
  functioningLevel: text("functioning_level").notNull().default("STANDARD"),
  avatarColor: text("avatar_color").notNull().default("#7C3AED"),
  schoolYear: text("school_year").notNull().default("2025–2026"),
  guardianIds: text("guardian_ids").array().notNull().default([]),
  // Chosen instruction language (BCP-47 base code, e.g. "de"). Null = inherit /
  // none → English. Set family-wide (cascades to guardians' learners) or per
  // learner. The Brain Clone serves the learner in this language.
  preferredLanguage: text("preferred_language"),
  // A per-learner override: when true, a family-wide cascade will NOT overwrite
  // this learner's language (e.g. one child in an immersion program).
  languageLocked: boolean("language_locked").notNull().default(false),
  // Learner stage PIN (scrypt hash, never the raw PIN). Set during onboarding's
  // Create-PIN step; verified by the kid-safe PIN gate before signing the learner
  // into the stage. Null = no PIN set yet (gate denies until one exists).
  pinHash: text("pin_hash"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/**
 * People directory — staff/parents/providers referenced as IEP signers, team members,
 * service providers, and audit actors. Tenant-scoped; role is a free string.
 */
export const people = pgTable("people", {
  id: pk(),
  tenantId: tenantCol(),
  name: text("name").notNull(),
  email: text("email").notNull().default(""),
  role: text("role").notNull(),
  avatarColor: text("avatar_color").notNull().default("#7C3AED"),
  createdAt: createdAt(),
});

export type Learner = typeof learners.$inferSelect;
export type Person = typeof people.$inferSelect;
export type Tenant = typeof tenants.$inferSelect;
