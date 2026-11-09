/**
 * Shared schema primitives — tenancy root + reusable column kits.
 *
 * Every domain table carries `tenant_id` (multi-tenant isolation, mirrored from the
 * legacy AIVO-LMS convention `tenant_id uuid().references(tenants.id).notNull()`).
 * IDs are app-generated UUIDs (portable across PGlite and Postgres 16).
 */
import { pgTable, text, timestamp, boolean, date } from "drizzle-orm/pg-core";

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
  // NOTE: when identity-svc is the authoritative PIN store, this stays NULL and
  // the PIN lives in identity-svc's learner_pin_credentials — see stagePinSetAt.
  pinHash: text("pin_hash"),
  // Set whenever a stage PIN is provisioned for this learner, REGARDLESS of
  // which store (local pin_hash OR identity-svc). This is the durable signal the
  // per-device sign-in chooser uses so a returning learner appears even when the
  // PIN is stored remotely and pin_hash is null.
  stagePinSetAt: timestamp("stage_pin_set_at", { withTimezone: true }),
  // Onboarding date of birth and grade provenance (0070; docs/onboarding/
  // dob-grade-wire-contract.md). The date of birth is a CALENDAR date read
  // and written as 'YYYY-MM-DD' (mode "string"): it never passes through a
  // JS Date, so no time zone can move it by a day. It stays inside this
  // store and identity-svc: AI payloads, analytics and logs only ever get
  // the age band derived from it. Null = the parent has not given it yet
  // (`needsDateOfBirth`).
  dateOfBirth: date("date_of_birth", { mode: "string" }),
  // How the stored grade was chosen (@aivo/grade-placement GradeSource):
  // suggested_auto | suggested_confirmed | parent_selected | parent_override
  // | legacy_band | legacy_default. Null on rows that pre-date 0070.
  gradeSource: text("grade_source"),
  /** School year the grade was chosen for, e.g. "2026-27". */
  gradeSchoolYear: text("grade_school_year"),
  /** Rule + cutoff-table version that chose the grade (traceability). */
  gradeRuleVersion: text("grade_rule_version"),
  /** Asked once, never blocking: near a cutoff, the default rule, or a legacy band. */
  gradeNeedsConfirmation: boolean("grade_needs_confirmation").notNull().default(false),
  /** in_school | homeschool | hybrid | not_in_school | unknown, as the parent gave it. */
  schoolingMode: text("schooling_mode"),
  /** US five-digit ZIP the parent gave at onboarding (prefill only). */
  postalCode: text("postal_code"),
  /** ISO 3166-1 alpha-2 country the parent gave at onboarding (prefill only). */
  country: text("country"),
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
