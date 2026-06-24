/**
 * Teacher ↔ learner collaboration links — the web-side mirror of family-svc's
 * `learner_teachers` (services/family-svc + packages/db collaboration schema).
 *
 * This is the scoping spine for the two teacher onboarding tracks:
 *  - TRACK 1 (district): a district-provisioned teacher enrolls a learner → a link
 *    with source "district" (optionally tied to a classroom).
 *  - TRACK 2 (parent invite): a parent invites a teacher for ONE learner → a link
 *    with source "parent_invite", scoping that teacher to exactly that learner.
 * A learner reachable both ways collapses to source "both" — matching the unified
 * `/api/teacher/roster` the family service returns (source="both").
 *
 * family-svc remains the authority for the live roster; this table lets the web app
 * answer "can THIS teacher see THIS learner?" for teacher-initiated flows via
 * `teacherCanAccessLearner` (server/core/scope.ts) without a cross-service hop.
 */
import { pgTable, text, varchar, index } from "drizzle-orm/pg-core";
import { pk, tenantCol, createdAt, updatedAt } from "./_shared";

/** A teacher's link to a learner. PENDING until the relevant invite is accepted. */
export const learnerTeachers = pgTable(
  "learner_teachers",
  {
    id: pk(),
    tenantId: tenantCol(),
    learnerId: text("learner_id").notNull(),
    teacherId: text("teacher_id").notNull(), // people.id / identity-svc user id
    status: varchar("status", { length: 20 }).notNull().default("PENDING"), // PENDING | ACCEPTED | REVOKED
    source: varchar("source", { length: 20 }).notNull().default("district"), // district | parent_invite | both
    classroomId: text("classroom_id"), // nullable — set for district classroom enrollment
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("learner_teachers_teacher_idx").on(t.tenantId, t.teacherId),
    index("learner_teachers_learner_idx").on(t.tenantId, t.learnerId),
  ],
);

export type LearnerTeacher = typeof learnerTeachers.$inferSelect;
