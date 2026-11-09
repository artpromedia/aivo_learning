/**
 * IDEA secondary-transition compliance (legally mandated for students 16+). Ports the legacy
 * agentic-platform transition machinery: measurable post-secondary goals (education · employment ·
 * independent living), coordinated activities across the 7 IDEA categories, age-of-majority transfer,
 * and exit outcomes for SPP/APR Indicator 13/14 reporting. Tenant-scoped.
 */
import { pgTable, text, integer, boolean, timestamp, index, uniqueIndex } from "drizzle-orm/pg-core";
import { pk, tenantCol, createdAt, updatedAt } from "./_shared";

export const transitionPlans = pgTable(
  "transition_plans",
  {
    id: pk(),
    tenantId: tenantCol(),
    learnerId: text("learner_id").notNull(),
    studentAge: integer("student_age").notNull().default(0),
    eduGoal: text("edu_goal").notNull().default(""), // measurable postsec education/training goal
    employmentGoal: text("employment_goal").notNull().default(""),
    independentGoal: text("independent_goal").notNull().default(""),
    independentNotApplicable: boolean("independent_not_applicable").notNull().default(false),
    transitionAssessmentOn: boolean("transition_assessment_on").notNull().default(false),
    studentInvited: boolean("student_invited").notNull().default(false),
    agencyInvited: boolean("agency_invited").notNull().default(false),
    agencyConsent: boolean("agency_consent").notNull().default(false),
    ageOfMajorityNotifiedAt: timestamp("age_of_majority_notified_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("transition_plan_learner_uq").on(t.tenantId, t.learnerId)],
);

/** Coordinated activities across the 7 IDEA categories (instruction, related services, community
 *  experiences, employment, post-school adult living, daily-living skills, functional vocational eval). */
export const transitionActivities = pgTable(
  "transition_activities",
  {
    id: pk(),
    tenantId: tenantCol(),
    planId: text("plan_id").notNull(),
    learnerId: text("learner_id").notNull(),
    category: text("category").notNull(), // see CATEGORIES
    description: text("description").notNull().default(""),
    responsibleParty: text("responsible_party").notNull().default(""),
    status: text("status").notNull().default("planned"), // planned | in_progress | complete
    dueDate: text("due_date").notNull().default(""),
    createdAt: createdAt(),
  },
  (t) => [index("transition_activity_idx").on(t.tenantId, t.planId)],
);

/** Indicator 14 — post-school outcome survey (~1 yr after the youth leaves secondary). */
export const transitionExitOutcomes = pgTable(
  "transition_exit_outcomes",
  {
    id: pk(),
    tenantId: tenantCol(),
    learnerId: text("learner_id").notNull(),
    exitReason: text("exit_reason").notNull().default("graduated"), // graduated | aged_out | dropped | transferred
    inHigherEd: boolean("in_higher_ed").notNull().default(false),
    competitivelyEmployed: boolean("competitively_employed").notNull().default(false),
    otherEngagement: boolean("other_engagement").notNull().default(false), // other training/employment
    surveyedAt: timestamp("surveyed_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: createdAt(),
  },
  (t) => [index("transition_exit_idx").on(t.tenantId, t.learnerId)],
);

export type TransitionPlanRow = typeof transitionPlans.$inferSelect;
export type TransitionActivityRow = typeof transitionActivities.$inferSelect;
export type TransitionExitOutcomeRow = typeof transitionExitOutcomes.$inferSelect;
