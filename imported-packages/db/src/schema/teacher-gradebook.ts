/**
 * Teacher points/letter-grade gradebook — distinct from the mastery `gradebook_entries`
 * (skill mastery) and from `teacher_lesson_assignments` (tutored lessons). Teacher-scoped:
 * a teacher defines weighted grade categories, authors point-based assignments, and records
 * per-learner scores; weighted averages + letter grades are computed at read time.
 */
import { pgTable, uuid, varchar, text, timestamp, real, integer, index, uniqueIndex } from "drizzle-orm/pg-core";
import { tenants } from "./tenants.js";
import { users } from "./users.js";
import { learners } from "./learners.js";

/** Weighted grade buckets (e.g. Homework 20%, Exams 70%). `weight` is relative — normalised at compute time. */
export const gradeCategories = pgTable(
  "grade_categories",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id").references(() => tenants.id).notNull(),
    teacherUserId: uuid("teacher_user_id").references(() => users.id).notNull(),
    name: varchar("name", { length: 120 }).notNull(),
    weight: real("weight").notNull().default(1),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    /** Version token for If-Match optimistic concurrency (0190). */
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [index("idx_grade_categories_teacher").on(t.tenantId, t.teacherUserId)],
);

/** A point-based assignment (homework / quiz / exam) authored by a teacher. */
export const gradeAssignments = pgTable(
  "grade_assignments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id").references(() => tenants.id).notNull(),
    teacherUserId: uuid("teacher_user_id").references(() => users.id).notNull(),
    categoryId: uuid("category_id").references(() => gradeCategories.id),
    title: varchar("title", { length: 255 }).notNull(),
    maxPoints: real("max_points").notNull().default(100),
    dueDate: timestamp("due_date"),
    status: varchar("status", { length: 20 }).notNull().default("published"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [index("idx_grade_assignments_teacher").on(t.tenantId, t.teacherUserId)],
);

/** Per-learner score for an assignment (one row per learner per assignment). */
export const gradeScores = pgTable(
  "grade_scores",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id").references(() => tenants.id).notNull(),
    assignmentId: uuid("assignment_id").references(() => gradeAssignments.id).notNull(),
    learnerId: uuid("learner_id").references(() => learners.id).notNull(),
    pointsEarned: real("points_earned"),
    notes: text("notes"),
    gradedAt: timestamp("graded_at").defaultNow().notNull(),
  },
  (t) => [
    index("idx_grade_scores_assignment").on(t.assignmentId),
    uniqueIndex("uq_grade_scores_assignment_learner").on(t.assignmentId, t.learnerId),
  ],
);
