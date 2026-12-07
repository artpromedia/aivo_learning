import { sql } from "drizzle-orm";
import {
  pgTable,
  uuid,
  varchar,
  timestamp,
  jsonb,
  text,
  integer,
  index,
  uniqueIndex,
  foreignKey,
  date,
  bigserial,
} from "drizzle-orm/pg-core";
import { users } from "./users.js";
import { tenants } from "./tenants.js";
import { learners } from "./learners.js";
import { schools } from "./schools.js";
import { ncesDistricts } from "./districts.js";

export { schools } from "./schools.js";

export const classrooms = pgTable(
  "classrooms",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    schoolId: uuid("school_id")
      .references(() => schools.id)
      .notNull(),
    name: varchar("name", { length: 255 }).notNull(),
    gradeLevel: varchar("grade_level", { length: 20 }),
    subject: varchar("subject", { length: 100 }),
    teacherId: uuid("teacher_id").references(() => users.id),
    capacity: integer("capacity"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    tenantId: uuid("tenant_id").notNull(),
  },
  (table) => [
    index("idx_classrooms_school").on(table.schoolId),
    index("idx_classrooms_tenant").on(table.tenantId),
    foreignKey({
      name: "classrooms_school_tenant_fk",
      columns: [table.schoolId, table.tenantId],
      foreignColumns: [schools.id, schools.tenantId],
    }),
  ],
);

export const classroomEnrollments = pgTable(
  "classroom_enrollments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    classroomId: uuid("classroom_id")
      .references(() => classrooms.id)
      .notNull(),
    learnerId: uuid("learner_id")
      .references(() => learners.id)
      .notNull(),
    enrolledAt: timestamp("enrolled_at").defaultNow().notNull(),
    schoolSupportEpoch: uuid("school_support_epoch").defaultRandom().notNull(),
    removedAt: timestamp("removed_at"),
  },
  (table) => [
    uniqueIndex("idx_classroom_enrollment_unique").on(table.classroomId, table.learnerId),
  ],
);

export const staffAssignments = pgTable(
  "staff_assignments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .references(() => users.id)
      .notNull(),
    schoolId: uuid("school_id")
      .references(() => schools.id)
      .notNull(),
    roleAtSchool: varchar("role_at_school", { length: 50 }),
    assignedAt: timestamp("assigned_at").defaultNow().notNull(),
    removedAt: timestamp("removed_at"),
  },
  (table) => [uniqueIndex("idx_staff_assignment_unique").on(table.userId, table.schoolId)],
);

export const districtSettings = pgTable("district_settings", {
  id: uuid("id").defaultRandom().primaryKey(),
  tenantId: uuid("tenant_id")
    .references(() => tenants.id)
    .notNull()
    .unique(),
  notificationPrefs: jsonb("notification_prefs").default({}),
  ssoConfig: jsonb("sso_config").default({}),
  branding: jsonb("branding").default({}),
  featureOverrides: jsonb("feature_overrides").default({}),
  // IEP collaboration policy (Phase C). Default: case manager + parent + gen-ed
  // teacher must sign before an IEP can transition to `finalised`.
  iepRequiredSignerRoles: jsonb("iep_required_signer_roles").default([
    "case_manager",
    "parent",
    "gen_ed_teacher",
  ]),
  // Wave C (G5): recommendation-approval delegation. Parents are always
  // authoritative; this only ADDS teacher/caregiver approval for the
  // delegable types (see @aivo/enterprise-core). Default: parent-only.
  approvalPolicy: jsonb("approval_policy").default({
    teacherApproval: false,
    caregiverApproval: false,
  }),
  // Whole-learner district policy (migration 0384): the district's legal
  // jurisdiction, captured at district setup. NULL country = unknown, and an
  // unknown jurisdiction serves no sensitive health/SEL content (design §4.2).
  // ISO 3166-1 alpha-2 country; ISO 3166-2 subdivision code part ("CA"),
  // null outside federations. For US districts the NCES district verifies
  // the state (`jurisdiction_verified_at` set when nces_districts.state
  // equals the subdivision).
  jurisdictionCountry: varchar("jurisdiction_country", { length: 2 }),
  jurisdictionSubdivision: varchar("jurisdiction_subdivision", { length: 8 }),
  jurisdictionNcesId: varchar("jurisdiction_nces_id", { length: 16 }).references(() => ncesDistricts.ncesId),
  jurisdictionVerifiedAt: timestamp("jurisdiction_verified_at", { withTimezone: true }),
  jurisdictionSetBy: uuid("jurisdiction_set_by"),
  jurisdictionSetAt: timestamp("jurisdiction_set_at", { withTimezone: true }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const districtActivityLog = pgTable(
  "district_activity_log",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    seq: bigserial("seq", { mode: "number" }).notNull(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id)
      .notNull(),
    action: varchar("action", { length: 100 }).notNull(),
    actorId: uuid("actor_id")
      .references(() => users.id)
      .notNull(),
    actorName: varchar("actor_name", { length: 255 }),
    onBehalfOfId: uuid("on_behalf_of_id").references(() => users.id),
    resourceType: varchar("resource_type", { length: 50 }).notNull(),
    resourceId: varchar("resource_id", { length: 255 }),
    details: jsonb("details"),
    prevHash: varchar("prev_hash", { length: 64 }),
    hash: varchar("hash", { length: 64 }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [index("idx_district_activity_tenant").on(table.tenantId, table.createdAt)],
);

export const iepRecords = pgTable(
  "iep_records",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    learnerId: uuid("learner_id")
      .references(() => learners.id)
      .notNull(),
    status: varchar("status", { length: 50 }).notNull().default("active"),
    startDate: date("start_date").notNull(),
    reviewDate: date("review_date").notNull(),
    expiryDate: date("expiry_date"),
    caseManagerId: uuid("case_manager_id").references(() => users.id),
    disabilityCategory: varchar("disability_category", { length: 100 }),
    placement: varchar("placement", { length: 100 }),
    accommodations: jsonb("accommodations").default([]),
    goals: jsonb("goals").default([]),
    services: jsonb("services").default([]),
    documentsUrl: jsonb("documents_url").default([]),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [
    index("idx_iep_learner").on(table.learnerId),
    index("idx_iep_review").on(table.reviewDate),
  ],
);

// Sprint 8: invites for delegated district admin management.
// Sprint 1 (invite-flows): also used for SCHOOL_ADMIN invites. The `role`
// column distinguishes the two; `schoolId` is required for SCHOOL_ADMIN
// and must reference a school within the same tenant.
export const districtAdminInvites = pgTable(
  "district_admin_invites",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id)
      .notNull(),
    email: varchar("email", { length: 255 }).notNull(),
    name: varchar("name", { length: 255 }).notNull(),
    role: varchar("role", { length: 32 }).notNull().default("DISTRICT_ADMIN"),
    schoolId: uuid("school_id").references(() => schools.id),
    // §24/§12 — set when a PARENT/guardian invite grants a specific provisioned
    // learner. On accept the guardian is linked to this learner and routed into
    // the parent-assessment + learner-baseline onboarding for that child.
    learnerId: uuid("learner_id").references(() => learners.id, { onDelete: "set null" }),
    invitedBy: uuid("invited_by")
      .references(() => users.id)
      .notNull(),
    tokenHash: varchar("token_hash", { length: 128 }).notNull(),
    expiresAt: timestamp("expires_at").notNull(),
    acceptedAt: timestamp("accepted_at"),
    acceptedUserId: uuid("accepted_user_id").references(() => users.id),
    revokedAt: timestamp("revoked_at"),
    declinedAt: timestamp("declined_at", { withTimezone: true }),
    declinedBy: uuid("declined_by").references(() => users.id),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("idx_district_admin_invites_tenant").on(table.tenantId),
    index("idx_district_admin_invites_token").on(table.tokenHash),
    index("idx_district_admin_invites_school").on(table.schoolId),
    index("idx_district_admin_invites_learner").on(table.learnerId),
  ],
);

// Sprint 9: seat self-service requests routed to billing.
export const seatRequests = pgTable(
  "seat_requests",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id)
      .notNull(),
    requestedBy: uuid("requested_by")
      .references(() => users.id)
      .notNull(),
    currentSeats: integer("current_seats").notNull(),
    requestedSeats: integer("requested_seats").notNull(),
    justification: text("justification"),
    status: varchar("status", { length: 32 }).default("pending").notNull(),
    resolvedAt: timestamp("resolved_at"),
    resolvedBy: uuid("resolved_by").references(() => users.id),
    resolutionNotes: text("resolution_notes"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [index("idx_seat_requests_tenant").on(table.tenantId, table.createdAt)],
);

export const interventions = pgTable(
  "interventions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    learnerId: uuid("learner_id")
      .references(() => learners.id)
      .notNull(),
    type: varchar("type", { length: 50 }).notNull(),
    tier: integer("tier").notNull().default(2),
    description: text("description"),
    startDate: date("start_date").notNull(),
    endDate: date("end_date"),
    status: varchar("status", { length: 50 }).default("active"),
    assignedBy: uuid("assigned_by").references(() => users.id),
    progressNotes: jsonb("progress_notes").default([]),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    /**
     * DB-21 (0492). NOT NULL in the database; an insert that leaves it out
     * takes the learner's tenant (trigger), so it stays optional here for the
     * writers that predate it. A tenant other than the learner's is refused.
     */
    tenantId: uuid("tenant_id").references(() => tenants.id),
    /**
     * DB-21 (0492): the learner's mtss_tier2 or mtss_tier3 plan
     * (`sped_iep_plans`, foreign key in the database). The tier must match it.
     */
    spedPlanId: uuid("sped_plan_id"),
  },
  (table) => [
    index("idx_interventions_learner").on(table.learnerId),
    index("idx_interventions_tenant_learner").on(table.tenantId, table.learnerId),
    index("idx_interventions_sped_plan").on(table.spedPlanId).where(sql`${table.spedPlanId} IS NOT NULL`),
  ],
);
