import { sql } from "drizzle-orm";
import {
  pgTable,
  uuid,
  varchar,
  text,
  boolean,
  timestamp,
  index,
  uniqueIndex,
  check,
} from "drizzle-orm/pg-core";
import { tenants } from "./tenants.js";
import { users } from "./users.js";
import { learners } from "./learners.js";

/**
 * Sponsor cohorts & Community Facilitator assignments (CMP10).
 *
 * A sponsoring organization (B2B_NONPROFIT / B2B_FOUNDATION / B2B_DISTRICT)
 * creates cohorts and scopes `COMMUNITY_FACILITATOR` users to specific cohorts
 * via `sponsor_cohort_assignments`. Facilitators can ONLY read summary data
 * for learners actively enrolled in `sponsor_cohort_learners` for their active
 * cohort assignments and log non-clinical check-ins in
 * `facilitator_session_checkins`.
 */
export const sponsorCohorts = pgTable(
  "sponsor_cohorts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 160 }).notNull(),
    siteLabel: varchar("site_label", { length: 160 }).notNull().default(""),
    status: varchar("status", { length: 20 }).notNull().default("active"),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("sponsor_cohorts_tenant_idx").on(t.tenantId, t.status),
    check("sponsor_cohorts_status_chk", sql`${t.status} IN ('active','archived')`),
  ],
);

export const sponsorCohortAssignments = pgTable(
  "sponsor_cohort_assignments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    cohortId: uuid("cohort_id")
      .notNull()
      .references(() => sponsorCohorts.id, { onDelete: "cascade" }),
    facilitatorUserId: uuid("facilitator_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    status: varchar("status", { length: 20 }).notNull().default("active"),
    assignedBy: uuid("assigned_by").references(() => users.id, { onDelete: "set null" }),
    revokedBy: uuid("revoked_by").references(() => users.id, { onDelete: "set null" }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("sponsor_cohort_assignment_one_active")
      .on(t.tenantId, t.cohortId, t.facilitatorUserId)
      .where(sql`${t.status} = 'active'`),
    index("sponsor_cohort_assignment_user_idx").on(t.facilitatorUserId, t.status),
    check("sponsor_cohort_assignment_status_chk", sql`${t.status} IN ('active','revoked')`),
  ],
);

export const sponsorCohortLearners = pgTable(
  "sponsor_cohort_learners",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    cohortId: uuid("cohort_id")
      .notNull()
      .references(() => sponsorCohorts.id, { onDelete: "cascade" }),
    learnerId: uuid("learner_id")
      .notNull()
      .references(() => learners.id, { onDelete: "cascade" }),
    approvedSupportCue: varchar("approved_support_cue", { length: 240 }).notNull().default(""),
    status: varchar("status", { length: 20 }).notNull().default("active"),
    addedBy: uuid("added_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("sponsor_cohort_learner_one_active")
      .on(t.cohortId, t.learnerId)
      .where(sql`${t.status} = 'active'`),
    index("sponsor_cohort_learner_learner_idx").on(t.learnerId, t.status),
    check("sponsor_cohort_learner_status_chk", sql`${t.status} IN ('active','removed')`),
  ],
);

export const facilitatorSessionCheckins = pgTable(
  "facilitator_session_checkins",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    cohortId: uuid("cohort_id")
      .notNull()
      .references(() => sponsorCohorts.id, { onDelete: "cascade" }),
    learnerId: uuid("learner_id")
      .notNull()
      .references(() => learners.id, { onDelete: "cascade" }),
    facilitatorUserId: uuid("facilitator_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    mode: varchar("mode", { length: 32 }).notNull().default("in_person_lab"),
    note: text("note").notNull().default(""),
    needsCalmSupport: boolean("needs_calm_support").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("facilitator_checkins_cohort_idx").on(t.cohortId, t.createdAt),
    index("facilitator_checkins_learner_idx").on(t.learnerId, t.createdAt),
    check(
      "facilitator_checkins_mode_chk",
      sql`${t.mode} IN ('in_person_lab','assisted_homework','device_handoff')`,
    ),
  ],
);
