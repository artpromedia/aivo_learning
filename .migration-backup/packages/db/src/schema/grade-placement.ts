/**
 * Onboarding: date of birth and grade (migration 0382,
 * docs/onboarding/dob-grade-design.md).
 *
 * - `grade_rollovers`: one row per learner per school year, written by the
 *   new-school-year job (identity-svc scripts/school-year-rollover.ts). The
 *   unique key makes the job idempotent: a second run in the same school
 *   year finds the row and changes nothing.
 * - `user_onboarding_confirmations`: the welcome screen's terms acceptance
 *   and guardian attestation, one row per user, kind and document version.
 *   Each kind is its own record; they are never merged into one consent.
 */
import { pgTable, uuid, varchar, timestamp, integer, boolean, index, uniqueIndex } from "drizzle-orm/pg-core";
import { learners } from "./learners.js";
import { users } from "./users.js";
import { tenants } from "./tenants.js";

export const gradeRollovers = pgTable(
  "grade_rollovers",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    learnerId: uuid("learner_id")
      .references(() => learners.id, { onDelete: "cascade" })
      .notNull(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id)
      .notNull(),
    /** The school year the learner moved INTO (`2027-28`). */
    schoolYear: varchar("school_year", { length: 9 }).notNull(),
    /** Stored grade spelling before and after (`Grade 3` -> `Grade 4`). */
    fromGrade: varchar("from_grade", { length: 20 }).notNull(),
    toGrade: varchar("to_grade", { length: 20 }).notNull(),
    /** Grades ahead (+) or behind (-) the age-expected grade; null without a date of birth. */
    gradeOffset: integer("grade_offset"),
    /** Grade 12: no change, flagged for the transition track. */
    atTop: boolean("at_top").notNull().default(false),
    ruleVersion: varchar("rule_version", { length: 128 }),
    /** When the parent's notice was queued on the transactional outbox. */
    notifiedAt: timestamp("notified_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("uniq_grade_rollovers_learner_year").on(t.learnerId, t.schoolYear),
    index("idx_grade_rollovers_tenant_year").on(t.tenantId, t.schoolYear),
  ],
);

export type GradeRollover = typeof gradeRollovers.$inferSelect;

export const ONBOARDING_CONFIRMATION_KINDS = ["terms", "guardian_attestation"] as const;
export type OnboardingConfirmationKind = (typeof ONBOARDING_CONFIRMATION_KINDS)[number];

export const userOnboardingConfirmations = pgTable(
  "user_onboarding_confirmations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    tenantId: uuid("tenant_id").references(() => tenants.id),
    /** terms | guardian_attestation */
    kind: varchar("kind", { length: 48 }).notNull(),
    documentVersion: varchar("document_version", { length: 64 }).notNull(),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("uniq_user_onboarding_confirmations_version").on(t.userId, t.kind, t.documentVersion)],
);

export type UserOnboardingConfirmation = typeof userOnboardingConfirmations.$inferSelect;
