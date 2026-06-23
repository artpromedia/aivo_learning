/**
 * Shared learner assessment store.
 *
 * One row per (learner, respondent): the parent fills it out during onboarding,
 * and an invited teacher / caregiver / therapist fills out the SAME instrument
 * for the same child. `respondentRole` discriminates who answered, so AIVO can
 * build the child's brain from consistent, comparable multi-rater input. This is
 * the in-process (web BFF/PGlite) home for the role-agnostic instrument.
 */
import { pgTable, text, jsonb, boolean, uniqueIndex } from "drizzle-orm/pg-core";
import { pk, tenantCol, createdAt, updatedAt } from "./_shared";

export const learnerAssessments = pgTable(
  "learner_assessments",
  {
    id: pk(),
    tenantId: tenantCol(),
    learnerId: text("learner_id").notNull(),
    respondentId: text("respondent_id").notNull(),
    // parent | caregiver | teacher | therapist — who provided this assessment.
    respondentRole: text("respondent_role").notNull(),
    // Answers keyed by `${sectionId}.${field}` (matches the ParentAssessment contract).
    responses: jsonb("responses").notNull().default({}),
    completedSections: jsonb("completed_sections").notNull().default([]),
    submitted: boolean("submitted").notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("learner_assessment_respondent_idx").on(t.learnerId, t.respondentId)],
);

export type LearnerAssessment = typeof learnerAssessments.$inferSelect;
