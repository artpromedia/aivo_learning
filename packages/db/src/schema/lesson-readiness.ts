import {
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { learners } from "./learners.js";
import { tenants } from "./tenants.js";

/**
 * B01 (frontend audit F02): durable lesson-preparation requests.
 *
 * "preparing" in the lesson-shell readiness projection is only honest when a
 * real request/job stands behind it. This table IS that record: one active
 * row per (learner, tutor, objective, objective version), created by
 * POST /api/learning/lesson-shell/prepare-request (idempotent) and moved to
 * `ready` when a serve for the same (learner, tutor) commits — the readiness
 * projection and the B04 "tell me when it's ready" producer both read it.
 *
 * `objective_id`/`objective_version` use '' (not NULL) for "no bound
 * objective" so the uniqueness key stays a plain unique index.
 */
export const lessonPreparationRequests = pgTable(
  "lesson_preparation_requests",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    learnerId: uuid("learner_id")
      .notNull()
      .references(() => learners.id, { onDelete: "cascade" }),
    tutorSlug: text("tutor_slug").notNull(),
    /** Graph skill id of the projected next target; '' when unbound. */
    objectiveId: text("objective_id").notNull().default(""),
    objectiveVersion: text("objective_version").notNull().default(""),
    /** requested | running | ready | failed | outdated */
    status: text("status").notNull().default("requested"),
    requestedBy: uuid("requested_by"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("lesson_preparation_requests_cell_uidx").on(
      t.learnerId,
      t.tutorSlug,
      t.objectiveId,
      t.objectiveVersion,
    ),
    index("lesson_preparation_requests_learner_idx").on(t.learnerId, t.status),
  ],
);
